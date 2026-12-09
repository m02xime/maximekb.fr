/**
 * Universe : rendu Three.js (0.187). Lit l'état pur du monde et le dessine ; ne simule rien.
 * Porté de D:\games\Universe\src\main.ts + sim/{dayNight,materials}.ts (Three.js 0.160).
 */

import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CAPS, MAX_FOOD, type EntityKind, type FoodKind, type World } from "./ecosystem";
import { BOUNDS, dayFactor, inBounds, nextRandom, sunAltitude, type RngState } from "./world";

export type UniverseView = {
  controls: OrbitControls;
  /** Reconstruit la végétation (après une réinitialisation du monde). */
  setWorld: (w: World) => void;
  /** Recopie positions / lumières depuis l'état du monde. */
  sync: (w: World) => void;
  render: () => void;
  resize: (width: number, height: number) => void;
  /** Point du sol sous un pointeur (coordonnées client), ou null. */
  pickGround: (clientX: number, clientY: number) => { x: number; z: number } | null;
  dispose: () => void;
};

/** Texture « papier kraft » procédurale de l'original, partagée par tous les matériaux. */
function paperTexture(seed: number): THREE.CanvasTexture {
  const r: RngState = { s: seed };
  const size = 96;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "rgb(235, 225, 205)";
    ctx.fillRect(0, 0, size, size);
    const img = ctx.getImageData(0, 0, size, size);
    const d = img.data;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const n = (nextRandom(r) - 0.5) * 18;
        const fiber = (Math.sin(x * 0.35 + y * 0.12) + 1) * 0.5 * 10;
        d[i] = THREE.MathUtils.clamp(d[i] + n + fiber, 0, 255);
        d[i + 1] = THREE.MathUtils.clamp(d[i + 1] + n + fiber * 0.6, 0, 255);
        d[i + 2] = THREE.MathUtils.clamp(d[i + 2] + n, 0, 255);
        d[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/** Facettes nettes : on casse le partage des sommets puis on bruite légèrement. */
function lowPoly(geom: THREE.BufferGeometry, jitter: number, r: RngState): THREE.BufferGeometry {
  const g = geom.index ? geom.toNonIndexed() : geom;
  if (g !== geom) geom.dispose();
  const pos = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    pos.setXYZ(
      i,
      pos.getX(i) + (nextRandom(r) - 0.5) * jitter,
      pos.getY(i) + (nextRandom(r) - 0.5) * jitter,
      pos.getZ(i) + (nextRandom(r) - 0.5) * jitter,
    );
  }
  g.computeVertexNormals();
  return g;
}

const ENTITY_COLOR: Record<EntityKind, number> = { human: 0x8ab8ff, deer: 0xe6cfaa, wolf: 0x9ca3af, bird: 0xffffff };
const FOOD_COLOR: Record<FoodKind, number> = { apple: 0xe0473a, berry: 0x7c3aed, carrot: 0xf59e0b, meat: 0x9f1239 };

export function createView(canvas: HTMLCanvasElement, initial: World, theme: { bg: string; line: string }): UniverseView {
  // Lève une exception si WebGL 2 n'est pas disponible : l'appelant affiche alors un message.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(new THREE.Color(theme.bg), 1);
  renderer.shadowMap.enabled = false; // pas d'ombres : coût trop élevé sur mobile, et l'original n'en avait pas

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0b1020, 30, 180);
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  camera.position.set(22, 20, 30);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.maxPolarAngle = Math.PI * 0.48; // ne pas passer sous le sol
  controls.minDistance = 6;
  controls.maxDistance = 160;

  const rng: RngState = { s: 1337 };
  const disposables: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);

  const paper = keep(paperTexture(1337));
  const mat = (color: number, roughness = 0.98, repeat = 1) => {
    const map = repeat === 1 ? paper : keep(paper.clone());
    if (repeat !== 1) map.repeat.set(repeat, repeat);
    return keep(new THREE.MeshStandardMaterial({ color, roughness, metalness: 0, map, flatShading: true }));
  };

  // Lumières + ciel (dayNight.ts). Le shader Sky de l'original est remplacé par une couleur de fond
  // interpolée : moins coûteux, et le ciel nocturne reste sobre.
  const hemi = new THREE.HemisphereLight(0xbdd7ff, 0x111827, 0.6);
  const sun = new THREE.DirectionalLight(0xffffff, 1.2);
  scene.add(hemi, sun);
  const nightSky = new THREE.Color(0x070a14);
  const daySky = new THREE.Color(0x87b7ff);
  const fogNight = new THREE.Color(0x0b1020);
  const fogDay = new THREE.Color(0xb9d7ff);
  const sky = new THREE.Color();
  scene.background = sky;

  const starPos = new Float32Array(900 * 3);
  for (let i = 0; i < 900; i++) {
    const theta = 2 * Math.PI * nextRandom(rng);
    const phi = Math.acos(2 * nextRandom(rng) - 1);
    starPos[i * 3] = 420 * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = Math.abs(420 * Math.cos(phi));
    starPos[i * 3 + 2] = 420 * Math.sin(phi) * Math.sin(theta);
  }
  const starGeo = keep(new THREE.BufferGeometry());
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const starMat = keep(new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, transparent: true, opacity: 0, depthWrite: false, fog: false }));
  const stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  scene.add(stars);

  // Sol + grille
  const size = BOUNDS.maxX - BOUNDS.minX + 30;
  const groundGeo = keep(lowPoly(new THREE.PlaneGeometry(size, size, 30, 30), 0.06, rng));
  const ground = new THREE.Mesh(groundGeo, mat(0x6f9e4f, 1, 14));
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);
  const grid = new THREE.GridHelper(size, Math.round(size / 4), new THREE.Color(theme.line), new THREE.Color(theme.line));
  const gridMat = grid.material as THREE.Material;
  gridMat.transparent = true;
  gridMat.opacity = 0.18;
  grid.position.y = 0.02;
  keep(grid.geometry);
  keep(gridMat);
  scene.add(grid);

  // Végétation, nourriture, entités : un InstancedMesh par forme (quelques appels de dessin seulement).
  const dummy = new THREE.Object3D();
  const instanced = (geo: THREE.BufferGeometry, material: THREE.Material, capacity: number) => {
    const m = new THREE.InstancedMesh(keep(geo), material, Math.max(1, capacity));
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.frustumCulled = false;
    scene.add(m);
    disposables.push(m);
    return m;
  };

  const trunkGeo = lowPoly(new THREE.CylinderGeometry(0.35, 0.5, 4.2, 6, 2), 0.02, rng);
  const crownGeo = lowPoly(new THREE.IcosahedronGeometry(2.2, 0), 0.08, rng);
  const bushGeo = lowPoly(new THREE.DodecahedronGeometry(1.15, 0), 0.07, rng);
  const patchGeo = lowPoly(new THREE.CircleGeometry(2, 8), 0.03, rng);
  const leaves = mat(0x4f8a3c, 0.95);
  // Le nombre de producteurs ne change qu'à la création du monde : capacité fixée sur le monde initial.
  const nOf = (k: string) => initial.producers.filter((p) => p.kind === k).length;
  const trunks = instanced(trunkGeo, mat(0x7a5536, 1), nOf("tree"));
  const crowns = instanced(crownGeo, leaves, nOf("tree"));
  const bushes = instanced(bushGeo, mat(0x3f7a34, 0.96), nOf("bush"));
  const patches = instanced(patchGeo, mat(0x5b4a34, 1, 2.5), nOf("patch"));

  const foodGeo = lowPoly(new THREE.SphereGeometry(0.28, 7, 6), 0.01, rng);
  const foods = instanced(foodGeo, mat(0xffffff, 0.92), MAX_FOOD);
  const foodColor = new THREE.Color();
  foods.setColorAt(0, foodColor.setHex(0xffffff)); // crée l'attribut de couleur dès le départ

  const capsule = (radius: number, height: number) => lowPoly(new THREE.CapsuleGeometry(radius, height, 3, 6), 0.015, rng);
  const entityMeshes: Record<EntityKind, THREE.InstancedMesh> = {
    human: instanced(capsule(0.32, 1.1), mat(ENTITY_COLOR.human, 0.92), CAPS.human),
    deer: instanced(capsule(0.28, 0.9), mat(ENTITY_COLOR.deer), CAPS.deer),
    wolf: instanced(capsule(0.32, 0.85), mat(ENTITY_COLOR.wolf, 0.97), CAPS.wolf),
    bird: instanced(lowPoly(new THREE.SphereGeometry(0.22, 6, 5), 0.01, rng), mat(ENTITY_COLOR.bird, 0.95), CAPS.bird),
  };

  function rebuildStatic(w: World) {
    const fill = (mesh: THREE.InstancedMesh, kind: string, y: number, flat = false) => {
      const list = w.producers.filter((p) => p.kind === kind).slice(0, mesh.instanceMatrix.count);
      list.forEach((p, i) => {
        dummy.position.set(p.x, y * p.scale, p.z);
        dummy.rotation.set(flat ? -Math.PI / 2 : 0, flat ? 0 : p.rot, flat ? p.rot : 0);
        dummy.scale.setScalar(p.scale);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.count = list.length;
      mesh.instanceMatrix.needsUpdate = true;
    };
    fill(trunks, "tree", 2.1);
    fill(crowns, "tree", 4.6);
    fill(bushes, "bush", 0.9);
    fill(patches, "patch", 0.01, true);
  }

  const sunDir = new THREE.Vector3();
  function sync(w: World) {
    // Jour / nuit
    const df = dayFactor(w.hour);
    const alt = sunAltitude(w.hour);
    const az = (w.hour / 24) * Math.PI * 2 * 0.55 + 1.2;
    sunDir.set(Math.cos(az), alt, Math.sin(az)).normalize();
    sun.position.copy(sunDir).multiplyScalar(120);
    sun.intensity = 0.05 + df * 1.25;
    hemi.intensity = 0.15 + df * 0.55;
    sky.copy(nightSky).lerp(daySky, df);
    (scene.fog as THREE.Fog).color.copy(fogNight).lerp(fogDay, df);
    starMat.opacity = Math.pow(1 - df, 1.8) * 0.9;

    // Nourriture (petit flottement comme l'original)
    const n = Math.min(w.foods.length, MAX_FOOD);
    const tt = w.hour * 30;
    for (let i = 0; i < n; i++) {
      const f = w.foods[i];
      dummy.position.set(f.x, 0.22 + Math.sin(f.id * 0.8 + tt) * 0.02, f.z);
      dummy.rotation.set(0, f.id + tt * 0.3, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      foods.setMatrixAt(i, dummy.matrix);
      foods.setColorAt(i, foodColor.setHex(FOOD_COLOR[f.kind]));
    }
    foods.count = n;
    foods.instanceMatrix.needsUpdate = true;
    if (foods.instanceColor) foods.instanceColor.needsUpdate = true;

    // Entités
    const idx: Record<EntityKind, number> = { human: 0, deer: 0, wolf: 0, bird: 0 };
    for (const e of w.entities) {
      const mesh = entityMeshes[e.kind];
      const i = idx[e.kind];
      if (i >= mesh.instanceMatrix.count) continue;
      dummy.position.set(e.x, e.y, e.z);
      dummy.rotation.set(0, e.yaw, e.resting ? Math.PI / 2 : 0); // couché quand il dort
      if (e.resting) dummy.position.y = 0.35;
      dummy.scale.setScalar(e.ageDays < 10 ? 0.6 : 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      idx[e.kind] = i + 1;
    }
    for (const k of Object.keys(entityMeshes) as EntityKind[]) {
      entityMeshes[k].count = idx[k];
      entityMeshes[k].instanceMatrix.needsUpdate = true;
    }
  }

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  function pickGround(clientX: number, clientY: number) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -(((clientY - rect.top) / rect.height) * 2 - 1));
    raycaster.setFromCamera(ndc, camera);
    if (!raycaster.ray.intersectPlane(groundPlane, hit)) return null;
    return inBounds(hit.x, hit.z) ? { x: hit.x, z: hit.z } : null;
  }

  function resize(width: number, height: number) {
    if (width <= 0 || height <= 0) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function render() {
    renderer.render(scene, camera);
  }

  function setWorld(w: World) {
    rebuildStatic(w);
    sync(w);
  }

  function dispose() {
    controls.dispose();
    for (const d of disposables) d.dispose();
    disposables.length = 0;
    scene.clear();
    renderer.renderLists.dispose();
    renderer.dispose();
  }

  setWorld(initial);
  return { controls, setWorld, sync, render, resize, pickGround, dispose };
}
