/**
 * Universe : écosystème pur (aucun import Three.js), positions et états en nombres.
 * Porté de D:\games\Universe\src\sim\{entities,ecosystem}.ts : mêmes espèces, mêmes régimes,
 * mêmes constantes de faim / énergie / sommeil / prédation / reproduction. Différences :
 * hasard à graine (déterministe), plafonds de population pour le mobile, nourriture gardée dans le monde.
 */

import {
  BOUNDS,
  HOURS_PER_SECOND,
  clamp,
  dayFactor,
  growthMultiplier,
  nextRandom,
  randRange,
  wrapHour,
  type Bounds,
  type RngState,
} from "./world";

export type EntityKind = "human" | "deer" | "wolf" | "bird";
export type FoodKind = "apple" | "berry" | "carrot" | "meat";
export type ProducerKind = "tree" | "bush" | "patch";

export const ENTITY_KINDS: readonly EntityKind[] = ["human", "deer", "wolf", "bird"];
export const FOOD_KINDS: readonly FoodKind[] = ["apple", "berry", "carrot", "meat"];

export type Entity = {
  id: number;
  kind: EntityKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  maxSpeed: number;
  wanderAngle: number;
  orbitAngle: number;
  hunger: number; // 0 = rassasié, 1 = affamé
  health: number; // 0..100
  energy: number; // 0..100
  sleepiness: number; // 0..1
  ageDays: number;
  sex: "m" | "f";
  pregnant: boolean;
  dueDay: number;
  nextReproDay: number;
  resting: boolean;
  dead: boolean;
};

export type Food = { id: number; kind: FoodKind; x: number; z: number; nutrition: number };

export type Producer = {
  kind: ProducerKind;
  x: number;
  z: number;
  rot: number;
  scale: number;
  timer: number;
  interval: number;
  maxNearby: number;
  food: FoodKind;
  nutrition: number;
  scatter: number;
};

export type Counts = Record<EntityKind, number>;

/** Plafonds par espèce : garde le coût par image raisonnable sur mobile. */
export const CAPS: Counts = { human: 24, deer: 40, wolf: 12, bird: 16 };
export const MAX_FOOD = 360;

export type World = {
  bounds: Bounds;
  rng: RngState;
  hour: number; // [0, 24)
  day: number;
  lastAgedDay: number;
  nextId: number;
  entities: Entity[];
  foods: Food[];
  producers: Producer[];
  targets: Counts;
};

export type WorldOptions = {
  seed?: number;
  hour?: number;
  counts?: Partial<Counts>;
  trees?: number;
  bushes?: number;
  patches?: number;
};

const GROUND_Y: Record<EntityKind, number> = { human: 0.85, deer: 0.75, wolf: 0.72, bird: 10 };
const MAX_SPEED: Record<EntityKind, number> = { human: 3.2, deer: 3.9, wolf: 4.4, bird: 6.5 };
const DIET: Record<EntityKind, readonly FoodKind[]> = {
  human: ["apple", "berry", "carrot", "meat"],
  deer: ["apple", "berry", "carrot"],
  wolf: ["meat"],
  bird: ["berry"],
};
const MATURITY: Record<EntityKind, number> = { deer: 25, wolf: 35, human: 60, bird: 10 };
const GESTATION: Record<EntityKind, number> = { deer: 7, wolf: 9, human: 10, bird: 4 };
const ACCEL = 7.5;

type V = { x: number; z: number };

function norm(v: V, len = 1): V {
  const l = Math.hypot(v.x, v.z);
  if (l === 0) return { x: 0, z: 0 };
  return { x: (v.x / l) * len, z: (v.z / l) * len };
}

function add(a: V, b: V, k = 1): V {
  return { x: a.x + b.x * k, z: a.z + b.z * k };
}

function d2(a: { x: number; z: number }, b: { x: number; z: number }): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return dx * dx + dz * dz;
}

function clampInto(b: Bounds, x: number, z: number): V {
  return { x: clamp(x, b.minX, b.maxX), z: clamp(z, b.minZ, b.maxZ) };
}

// ---------------------------------------------------------------- création

export function createWorld(opts: WorldOptions = {}): World {
  const w: World = {
    bounds: { ...BOUNDS },
    rng: { s: (opts.seed ?? 20240611) | 0 },
    hour: wrapHour(opts.hour ?? 8),
    day: 0,
    lastAgedDay: 0,
    nextId: 1,
    entities: [],
    foods: [],
    producers: [],
    targets: { human: 6, deer: 12, wolf: 3, bird: 10 },
  };
  const r = w.rng;
  const b = w.bounds;
  const place = () => ({ x: randRange(r, b.minX, b.maxX), z: randRange(r, b.minZ, b.maxZ) });

  const producer = (kind: ProducerKind, n: number) => {
    for (let i = 0; i < n; i++) {
      const p = place();
      const base = {
        kind,
        ...p,
        rot: randRange(r, 0, Math.PI * 2),
        scale: kind === "patch" ? 1 : randRange(r, 0.85, 1.25),
      };
      if (kind === "tree")
        w.producers.push({ ...base, timer: randRange(r, 0, 8), interval: randRange(r, 10, 18), maxNearby: 4, food: "apple", nutrition: 30, scatter: 3.2 });
      else if (kind === "bush")
        w.producers.push({ ...base, timer: randRange(r, 0, 6), interval: randRange(r, 7, 12), maxNearby: 5, food: "berry", nutrition: 18, scatter: 2.6 });
      else
        w.producers.push({ ...base, timer: randRange(r, 0, 10), interval: randRange(r, 14, 22), maxNearby: 3, food: "carrot", nutrition: 26, scatter: 2.1 });
    }
  };
  // Un peu moins de végétation que l'original (55/35/18) pour le mobile.
  producer("tree", opts.trees ?? 40);
  producer("bush", opts.bushes ?? 26);
  producer("patch", opts.patches ?? 12);

  const counts: Counts = { ...w.targets, ...opts.counts };
  for (const kind of ENTITY_KINDS) {
    for (let i = 0; i < counts[kind]; i++) spawnEntity(w, kind);
  }
  return w;
}

/** Fait apparaître une entité (au hasard si x/z absents). Renvoie null si le plafond est atteint. */
export function spawnEntity(w: World, kind: EntityKind, x?: number, z?: number, newborn = false): Entity | null {
  if (countKind(w, kind) >= CAPS[kind]) return null;
  const r = w.rng;
  const b = w.bounds;
  const p = clampInto(b, x ?? randRange(r, b.minX, b.maxX), z ?? randRange(r, b.minZ, b.maxZ));
  const maxSpeed = MAX_SPEED[kind];
  const dir = norm({ x: randRange(r, -1, 1), z: randRange(r, -1, 1) }, maxSpeed * 0.25);
  const e: Entity = {
    id: w.nextId++,
    kind,
    x: p.x,
    y: kind === "bird" ? randRange(r, 7.5, 12.5) : GROUND_Y[kind],
    z: p.z,
    vx: dir.x,
    vz: dir.z,
    yaw: 0,
    maxSpeed,
    wanderAngle: randRange(r, 0, Math.PI * 2),
    orbitAngle: randRange(r, 0, Math.PI * 2),
    hunger: randRange(r, 0.15, 0.55),
    health: 100,
    energy: randRange(r, 55, 95),
    sleepiness: randRange(r, 0.05, 0.35),
    ageDays: newborn ? 0 : randRange(r, 12, 120),
    sex: nextRandom(r) < 0.5 ? "m" : "f",
    pregnant: false,
    dueDay: 0,
    nextReproDay: w.day + randRange(r, 2, 10),
    resting: false,
    dead: false,
  };
  w.entities.push(e);
  return e;
}

export function countKind(w: World, kind: EntityKind): number {
  let c = 0;
  for (const e of w.entities) if (e.kind === kind && !e.dead) c++;
  return c;
}

export function countAll(w: World): Counts {
  const c: Counts = { human: 0, deer: 0, wolf: 0, bird: 0 };
  for (const e of w.entities) if (!e.dead) c[e.kind]++;
  return c;
}

/** Règle l'heure (curseur de la barre d'outils) sans changer le jour. */
export function setHour(w: World, hour: number) {
  w.hour = wrapHour(hour);
}

// ---------------------------------------------------------------- nourriture

function spawnFood(w: World, kind: FoodKind, x: number, z: number, nutrition: number) {
  if (w.foods.length >= MAX_FOOD) return;
  const p = clampInto(w.bounds, x, z);
  w.foods.push({ id: w.nextId++, kind, x: p.x, z: p.z, nutrition });
}

function spawnMeatAt(w: World, x: number, z: number, pieces: number) {
  for (let i = 0; i < pieces; i++) {
    spawnFood(w, "meat", x + randRange(w.rng, -0.8, 0.8), z + randRange(w.rng, -0.8, 0.8), 34);
  }
}

function nearestFood(w: World, e: Entity, kinds: readonly FoodKind[], maxDist: number): Food | undefined {
  let best: Food | undefined;
  let bestD2 = maxDist * maxDist;
  for (const f of w.foods) {
    if (!kinds.includes(f.kind)) continue;
    const d = d2(e, f);
    if (d <= bestD2) {
      bestD2 = d;
      best = f;
    }
  }
  return best;
}

function tryConsume(w: World, e: Entity, radius: number, kinds: readonly FoodKind[]): Food | undefined {
  const r2 = radius * radius;
  const i = w.foods.findIndex((f) => kinds.includes(f.kind) && d2(e, f) <= r2);
  if (i < 0) return undefined;
  const [f] = w.foods.splice(i, 1);
  return f;
}

function updateProducers(w: World, dt: number) {
  const g = clamp(growthMultiplier(w.day, w.hour), 0.25, 2);
  for (const p of w.producers) {
    p.timer += dt * g;
    if (p.timer < p.interval) continue;
    p.timer = 0;
    const r2 = (p.scatter + 0.8) ** 2;
    let near = 0;
    for (const f of w.foods) if (f.kind === p.food && d2(p, f) <= r2) near++;
    if (near >= p.maxNearby) continue;
    spawnFood(w, p.food, p.x + randRange(w.rng, -p.scatter, p.scatter), p.z + randRange(w.rng, -p.scatter, p.scatter), p.nutrition);
  }
}

// ---------------------------------------------------------------- comportements (steering)

function seek(e: Entity, to: V, speed: number): V {
  return norm({ x: to.x - e.x, z: to.z - e.z }, speed);
}

function flee(e: Entity, threat: V, speed: number): V {
  return norm({ x: e.x - threat.x, z: e.z - threat.z }, speed);
}

function wander(w: World, e: Entity, dt: number): V {
  e.wanderAngle += randRange(w.rng, -1, 1) * 2.4 * dt;
  const fwd = e.vx * e.vx + e.vz * e.vz > 0.001 ? norm({ x: e.vx, z: e.vz }, 2) : { x: 0, z: 2 };
  return norm(add(fwd, { x: Math.sin(e.wanderAngle) * 1.4, z: Math.cos(e.wanderAngle) * 1.4 }), e.maxSpeed);
}

function neighbors(w: World, e: Entity, range: number): Entity[] {
  const r2 = range * range;
  return w.entities.filter((o) => o !== e && !o.dead && d2(e, o) <= r2);
}

function nearestOfKind(w: World, e: Entity, kind: EntityKind, range: number): Entity | undefined {
  let best: Entity | undefined;
  let bestD2 = range * range;
  for (const o of w.entities) {
    if (o.kind !== kind || o.dead || o === e) continue;
    const d = d2(e, o);
    if (d <= bestD2) {
      bestD2 = d;
      best = o;
    }
  }
  return best;
}

function separation(e: Entity, neigh: Entity[], desired: number): V {
  let sx = 0;
  let sz = 0;
  let count = 0;
  for (const n of neigh) {
    const d = Math.sqrt(d2(e, n));
    if (d > 0 && d < desired) {
      const u = norm({ x: e.x - n.x, z: e.z - n.z });
      sx += u.x / d;
      sz += u.z / d;
      count++;
    }
  }
  if (count === 0) return { x: 0, z: 0 };
  return norm({ x: sx / count, z: sz / count }, e.maxSpeed);
}

function steerHuman(w: World, e: Entity, dt: number): V {
  let desired = wander(w, e, dt);
  const wolf = nearestOfKind(w, e, "wolf", 18);
  if (wolf) desired = add(desired, flee(e, wolf, e.maxSpeed), 1.2);
  return add(desired, separation(e, neighbors(w, e, 3.2), 2.2), 0.7);
}

function steerDeer(w: World, e: Entity, dt: number): V {
  const wolf = nearestOfKind(w, e, "wolf", 22);
  if (wolf) {
    const f = flee(e, wolf, e.maxSpeed * 1.4);
    return add(f, separation(e, neighbors(w, e, 4.5), 2.4), 0.9);
  }
  const neigh = neighbors(w, e, 9);
  let cx = 0;
  let cz = 0;
  let ax = 0;
  let az = 0;
  let count = 0;
  for (const n of neigh) {
    if (n.kind !== "deer") continue;
    cx += n.x;
    cz += n.z;
    ax += n.vx;
    az += n.vz;
    count++;
  }
  let desired = norm(wander(w, e, dt), e.maxSpeed * 0.55);
  if (count > 0) {
    desired = add(desired, seek(e, { x: cx / count, z: cz / count }, e.maxSpeed), 0.55);
    if (ax * ax + az * az > 1e-8) desired = add(desired, norm({ x: ax, z: az }, e.maxSpeed * 0.45));
  }
  return add(desired, separation(e, neigh, 2.2), 0.85);
}

function steerWolf(w: World, e: Entity, dt: number): V {
  const prey = nearestOfKind(w, e, "deer", 40);
  const desired = prey ? seek(e, prey, e.maxSpeed) : wander(w, e, dt);
  return add(desired, separation(e, neighbors(w, e, 4), 2), 0.9);
}

function steerBird(w: World, e: Entity, dt: number): V {
  e.orbitAngle += dt * randRange(w.rng, 0.25, 0.45);
  const r = 18 + 10 * Math.sin(e.orbitAngle * 0.7);
  return norm({ x: Math.cos(e.orbitAngle) * r - e.x, z: Math.sin(e.orbitAngle) * r - e.z }, e.maxSpeed);
}

// ---------------------------------------------------------------- pas de simulation

/** Avance le monde de `dt` secondes simulées. À appeler avec un pas fixe. */
export function stepWorld(w: World, dt: number) {
  if (!(dt > 0)) return;
  const prevHour = w.hour;
  w.hour = wrapHour(w.hour + dt * HOURS_PER_SECOND);
  if (w.hour < prevHour) w.day++;
  const isNight = dayFactor(w.hour) < 0.18;

  updateProducers(w, dt);

  // Métabolisme : faim, énergie, somnolence.
  for (const e of w.entities) {
    const rate = e.kind === "wolf" ? 0.03 : e.kind === "deer" ? 0.02 : e.kind === "human" ? 0.018 : 0.01;
    e.hunger = clamp(e.hunger + rate * (isNight ? 0.75 : 1) * dt, 0, 1);
    const speed = Math.hypot(e.vx, e.vz);
    const base = e.kind === "wolf" ? 0.65 : e.kind === "deer" ? 0.55 : e.kind === "human" ? 0.5 : 0.3;
    const moveCost = speed * (e.kind === "bird" ? 0.18 : 0.12);
    e.energy = clamp(e.energy - (base + moveCost) * (isNight ? 0.85 : 1) * dt, 0, 100);
    const sleepyUp = e.kind === "wolf" ? 0.01 : e.kind === "deer" ? 0.013 : e.kind === "human" ? 0.014 : 0.007;
    if (!isNight) e.sleepiness = clamp(e.sleepiness + sleepyUp * dt, 0, 1);
  }

  const b = w.bounds;
  const t = 1 - Math.exp(-ACCEL * dt);
  for (const e of w.entities) {
    if (e.dead) continue;

    // Repos nocturne
    e.resting = isNight && e.sleepiness > 0.55 && e.kind !== "bird";
    if (e.resting) {
      const damp = Math.exp(-6 * dt);
      e.vx *= damp;
      e.vz *= damp;
      const recover = e.kind === "wolf" ? 2.2 : e.kind === "deer" ? 2 : 1.9;
      e.energy = clamp(e.energy + recover * dt, 0, 100);
      e.sleepiness = clamp(e.sleepiness - 0.14 * dt, 0, 1);
      if (e.hunger < 0.85) e.health = Math.min(100, e.health + 0.45 * dt);
    }

    let desired =
      e.kind === "human" ? steerHuman(w, e, dt) : e.kind === "deer" ? steerDeer(w, e, dt) : e.kind === "wolf" ? steerWolf(w, e, dt) : steerBird(w, e, dt);

    // Chercher / manger
    if (e.hunger > 0.35) {
      const diet = DIET[e.kind];
      const target = nearestFood(w, e, diet, e.kind === "bird" ? 38 : 28);
      if (target) desired = add(desired, seek(e, target, e.maxSpeed), 1.25);
      const eaten = tryConsume(w, e, e.kind === "bird" ? 1.2 : 1, diet);
      if (eaten) {
        e.hunger = clamp(e.hunger - eaten.nutrition / 100, 0, 1);
        e.health = Math.min(100, e.health + eaten.nutrition * 0.12);
        e.energy = clamp(e.energy + eaten.nutrition * 0.8, 0, 100);
      }
    }

    // Famine
    if (e.hunger > 0.92 && e.energy < 12) e.health -= 4 * dt;
    if (e.health <= 0) {
      if (e.kind === "deer" || e.kind === "human") spawnMeatAt(w, e.x, e.z, 3);
      e.dead = true;
      continue;
    }

    if (!e.resting) {
      e.vx += (desired.x - e.vx) * t;
      e.vz += (desired.z - e.vz) * t;
    }
    const sp = Math.hypot(e.vx, e.vz);
    if (sp > e.maxSpeed) {
      e.vx *= e.maxSpeed / sp;
      e.vz *= e.maxSpeed / sp;
    }
    e.x += e.vx * dt;
    e.z += e.vz * dt;

    // Contraintes : rebond sur les bords (les oiseaux aussi restent dans le monde).
    const cx = clamp(e.x, b.minX, b.maxX);
    const cz = clamp(e.z, b.minZ, b.maxZ);
    if (cx !== e.x) e.vx *= -0.6;
    if (cz !== e.z) e.vz *= -0.6;
    e.x = cx;
    e.z = cz;
    e.y = e.kind === "bird" ? 9.5 + 2.2 * Math.sin(e.orbitAngle * 1.3 + e.id) : GROUND_Y[e.kind];
    if (e.vx * e.vx + e.vz * e.vz > 0.0003) e.yaw = Math.atan2(e.vx, e.vz);
  }

  // Chaîne alimentaire : le loup affamé blesse le cerf au contact.
  for (const wolf of w.entities) {
    if (wolf.kind !== "wolf" || wolf.dead || wolf.hunger < 0.35) continue;
    let victim: Entity | undefined;
    let best = 1.1 * 1.1;
    for (const deer of w.entities) {
      if (deer.kind !== "deer" || deer.dead) continue;
      const d = d2(wolf, deer);
      if (d <= best) {
        best = d;
        victim = deer;
      }
    }
    if (!victim) continue;
    victim.health -= (20 + wolf.hunger * 20) * dt;
    if (victim.health <= 0) {
      victim.dead = true;
      spawnMeatAt(w, victim.x, victim.z, 4);
      wolf.hunger = clamp(wolf.hunger - 0.18, 0, 1);
    }
  }

  w.entities = w.entities.filter((e) => !e.dead);

  // Vieillissement et naissances : une fois par nouveau jour.
  if (w.day !== w.lastAgedDay) {
    w.lastAgedDay = w.day;
    reproduce(w, isNight);
  }
}

function reproduce(w: World, isNight: boolean) {
  for (const e of w.entities) e.ageDays += 1;
  const counts = countAll(w);
  const pressure = (kind: EntityKind) => (counts[kind] <= 0 ? 1 : clamp(w.targets[kind] / counts[kind], 0.2, 1.4));

  for (const e of w.entities.slice()) {
    if (e.sex !== "f" || e.kind === "bird" || e.ageDays < MATURITY[e.kind]) continue;

    if (e.pregnant && w.day >= e.dueDay) {
      const litter = e.kind === "deer" ? (nextRandom(w.rng) < 0.7 ? 1 : 2) : e.kind === "wolf" ? (nextRandom(w.rng) < 0.6 ? 1 : 2) : 1;
      for (let i = 0; i < litter; i++) {
        spawnEntity(w, e.kind, e.x + randRange(w.rng, -1.2, 1.2), e.z + randRange(w.rng, -1.2, 1.2), true);
      }
      e.pregnant = false;
      e.nextReproDay = w.day + (e.kind === "deer" ? 10 : e.kind === "wolf" ? 12 : 14);
      e.energy = clamp(e.energy - 18, 0, 100);
      continue;
    }
    if (e.pregnant || w.day < e.nextReproDay || e.energy < 70 || e.hunger > 0.45) continue;
    if (isNight && e.kind !== "wolf") continue;

    const base = e.kind === "deer" ? 0.1 : e.kind === "wolf" ? 0.08 : 0.05;
    if (nextRandom(w.rng) > clamp(base * pressure(e.kind), 0, 0.22)) continue;

    const mate = w.entities.find((o) => o.kind === e.kind && o.sex === "m" && o.ageDays >= MATURITY[e.kind] && d2(e, o) <= 100);
    if (!mate) continue;
    e.pregnant = true;
    e.dueDay = w.day + GESTATION[e.kind];
    e.energy = clamp(e.energy - 8, 0, 100);
  }
}
