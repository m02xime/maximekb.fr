/**
 * Simulation fourmis contre mites : castes, métabolisme, combats, transport coopératif de nourriture
 * et stigmergie (8 canaux de phéromones). Module pur : aucun accès au DOM ni à Math.random,
 * tout l'aléa passe par le RNG du monde (même seed, même histoire). Un appel à `step` = un pas fixe.
 */
import { CHANNELS, PheromoneGrid } from "./pheromones";
import { mulberry32, range, type Rng } from "./rng";
import { SpatialGrid } from "./spatial";

export { CHANNELS };
export const TICKS_PER_SECOND = 60;
const DT = 1 / TICKS_PER_SECOND;

export type Species = "ant" | "mite";
export type AntCaste = "worker" | "soldier" | "queen";
export type MiteCaste = "female" | "male";
export type Caste = AntCaste | MiteCaste;
export type AgentState = "idle" | "seeking" | "returning" | "transporting" | "escaping" | "resting";
export type Point = { x: number; y: number };

export interface Agent {
  id: number;
  species: Species;
  caste: Caste;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  maxHealth: number;
  health: number;
  speed: number;
  vision: number;
  attack: number;
  /** secondes avant la prochaine attaque */
  cooldown: number;
  memory: number;
  knownFood: Point | null;
  knownFoodStrength: number;
  state: AgentState;
  carrying: number | null;
  energy: number;
  maxEnergy: number;
  /** en pas */
  age: number;
  lifespan: number;
  fatigue: number;
  receptivity: number;
  levyAngle: number;
  levyCount: number;
  territory: Point | null;
  aggression: number;
}

export interface Food {
  id: number;
  x: number;
  y: number;
  radius: number;
  requiredCarriers: number;
  carrySpeed: number;
  maxMass: number;
  load: number;
  carriers: number[];
  carrierSpecies: Species | null;
  carried: boolean;
  delivered: boolean;
}

export interface Nest {
  species: Species;
  x: number;
  y: number;
  radius: number;
  stock: number;
  eggs: number;
  births: number;
}

export type TerrainKind = "rock" | "brush" | "water" | "tree";
export interface Terrain {
  kind: TerrainKind;
  x: number;
  y: number;
  radius: number;
}

export interface World {
  width: number;
  height: number;
  tick: number;
  maxAgents: number;
  minFoods: number;
  rng: Rng;
  pher: PheromoneGrid;
  agents: Agent[];
  byId: Map<number, Agent>;
  foods: Food[];
  foodById: Map<number, Food>;
  terrain: Terrain[];
  nestA: Nest;
  nestM: Nest;
  nextId: number;
  nextFoodId: number;
  agentGrid: SpatialGrid<Agent>;
  scratch: Agent[];
}

/* ---------------------------------------------------------------- castes */

type CasteSpec = {
  radius: number;
  health: number;
  speed: number;
  vision: number;
  attack: number;
  energy: number;
  receptivity: number;
  /** secondes */
  lifespan: number;
};

/** Valeurs de l'original (main.ts / BIOLOGICAL_MODEL.md). */
export const CASTES: Readonly<Record<Caste, CasteSpec>> = {
  queen: { radius: 6, health: 18, speed: 0.6, vision: 60, attack: 0.5, energy: 150, receptivity: 0.3, lifespan: 10800 },
  soldier: { radius: 4.5, health: 15, speed: 1.8, vision: 150, attack: 3.5, energy: 110, receptivity: 1.2, lifespan: 3600 },
  worker: { radius: 4, health: 11, speed: 1.55, vision: 135, attack: 2.1, energy: 100, receptivity: 1.0, lifespan: 3600 },
  female: { radius: 4, health: 11, speed: 1.4, vision: 115, attack: 2.4, energy: 110, receptivity: 1.0, lifespan: 4800 },
  male: { radius: 3.5, health: 9, speed: 1.65, vision: 130, attack: 1.8, energy: 90, receptivity: 1.3, lifespan: 2400 },
};

/** Métabolisme, en énergie par seconde (BIOLOGICAL_MODEL.md §4). */
const COST = { idle: 0.015, active: 0.045, resting: 0.002 };
const REST_RECOVERY = 0.12;
const FATIGUE_GAIN = 0.05;
const FATIGUE_DECAY = 0.08;
/** Un repas pris au nid : 1 unité de stock. */
const MEAL = 40;
const STOCK_PER_MASS = 1 / 16;
const TERRITORY_RADIUS = 120;
const MAX_FOODS = 40;

/* ------------------------------------------------------------- helpers */

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}

function setDir(a: Agent, dx: number, dy: number): void {
  const l = Math.sqrt(dx * dx + dy * dy);
  if (!(l > 0) || !Number.isFinite(l)) return;
  a.vx = dx / l;
  a.vy = dy / l;
}

function steer(a: Agent, tx: number, ty: number, strength: number): void {
  const dx = tx - a.x;
  const dy = ty - a.y;
  const l = Math.sqrt(dx * dx + dy * dy) || 1;
  const nx = a.vx + (dx / l) * strength;
  const ny = a.vy + (dy / l) * strength;
  setDir(a, nx, ny);
}

/**
 * Lévy-flight : direction uniforme, durée de vol tirée d'une loi de Pareto d'exposant mu
 * (beaucoup de petits pas, quelques longues traversées).
 */
function levy(w: World, a: Agent, mu: number): void {
  if (a.levyCount > 0) {
    a.levyCount--;
    return;
  }
  a.levyAngle = w.rng() * Math.PI * 2;
  const u = Math.max(1e-6, 1 - w.rng());
  a.levyCount = Math.min(300, Math.ceil(8 * Math.pow(u, -1 / mu)));
  a.vx = Math.cos(a.levyAngle);
  a.vy = Math.sin(a.levyAngle);
}

function kill(w: World, a: Agent, deathMark: number): void {
  a.health = 0;
  w.pher.deposit("death", a.x, a.y, deathMark);
}

function alive(a: Agent): boolean {
  return a.health > 0;
}

/* -------------------------------------------------------------- création */

export function makeAgent(w: World, species: Species, caste: Caste, x: number, y: number): Agent {
  const s = CASTES[caste];
  const angle = w.rng() * Math.PI * 2;
  return {
    id: w.nextId++,
    species,
    caste,
    x: clamp(x, 0, w.width),
    y: clamp(y, 0, w.height),
    vx: Math.cos(angle),
    vy: Math.sin(angle),
    radius: s.radius,
    maxHealth: s.health,
    health: s.health,
    speed: s.speed,
    vision: s.vision,
    attack: s.attack,
    cooldown: 0,
    memory: 0,
    knownFood: null,
    knownFoodStrength: 0,
    state: "idle",
    carrying: null,
    energy: s.energy,
    maxEnergy: s.energy,
    age: 0,
    lifespan: s.lifespan * TICKS_PER_SECOND,
    fatigue: 0,
    receptivity: s.receptivity,
    levyAngle: angle,
    levyCount: 0,
    territory: null,
    aggression: 0,
  };
}

function addAgent(w: World, a: Agent): boolean {
  if (w.agents.length >= w.maxAgents) return false;
  w.agents.push(a);
  w.byId.set(a.id, a);
  return true;
}

function makeFood(w: World, x: number, y: number, mass: number, radius: number): Food {
  return {
    id: w.nextFoodId++,
    x: clamp(x, radius, w.width - radius),
    y: clamp(y, radius, w.height - radius),
    radius,
    maxMass: mass,
    requiredCarriers: clamp(Math.ceil(mass / 18), 1, 6),
    carrySpeed: clamp(1.0 - mass / 140, 0.45, 1.0),
    load: 0,
    carriers: [],
    carrierSpecies: null,
    carried: false,
    delivered: false,
  };
}

function pushFood(w: World, f: Food): boolean {
  if (w.foods.length >= MAX_FOODS) return false;
  w.foods.push(f);
  w.foodById.set(f.id, f);
  return true;
}

/** Taille logique du monde et limites selon la place disponible (mobile : moins d'agents). */
export function worldOptionsFor(cssWidth: number, cssHeight: number) {
  const w = Math.max(1, cssWidth);
  const h = Math.max(1, cssHeight);
  const width = Math.round(Math.max(w, 640));
  const height = Math.round((width * h) / w);
  const area = width * height;
  const k = clamp(area / (960 * 600), 0.5, 1.4);
  const small = cssWidth < 600;
  return {
    width,
    height,
    populationScale: (small ? 0.6 : 0.8) * k,
    maxAgents: small ? 150 : Math.round(clamp(260 * k, 180, 320)),
    // Résolution de la grille de phéromones bornée (~1 300 cellules par canal) pour rester fluide.
    cellSize: Math.max(18, Math.ceil(Math.sqrt(area / 1300))),
  };
}

export type WorldOptions = {
  width: number;
  height: number;
  seed: number;
  maxAgents?: number;
  populationScale?: number;
  cellSize?: number;
};

export function createWorld(opts: WorldOptions): World {
  const width = Math.max(200, opts.width);
  const height = Math.max(150, opts.height);
  const rng = mulberry32(opts.seed);
  const scale = opts.populationScale ?? 0.8;
  const areaScale = (width * height) / (1920 * 950);
  const w: World = {
    width,
    height,
    tick: 0,
    maxAgents: opts.maxAgents ?? 260,
    minFoods: 0,
    rng,
    pher: new PheromoneGrid(width, height, opts.cellSize ?? 18),
    agents: [],
    byId: new Map(),
    foods: [],
    foodById: new Map(),
    terrain: [],
    nestA: { species: "ant", x: Math.min(85, width * 0.12), y: height * 0.52, radius: 22, stock: 12, eggs: 0, births: 0 },
    nestM: { species: "mite", x: width - Math.min(85, width * 0.12), y: height * 0.48, radius: 22, stock: 8, eggs: 0, births: 0 },
    nextId: 1,
    nextFoodId: 1,
    agentGrid: new SpatialGrid(width, height, 16),
    scratch: [],
  };

  // Terrain : rochers, eau et arbres bloquent, broussailles décoratives.
  const kinds: TerrainKind[] = ["rock", "brush", "water", "tree"];
  const terrainCount = Math.max(6, Math.round(24 * Math.min(1, areaScale * 1.6)));
  for (let i = 0; i < terrainCount; i++) {
    const kind = kinds[i % kinds.length];
    let x = range(rng, 80, width - 80);
    let y = range(rng, 70, height - 70);
    for (let t = 0; t < 16; t++) {
      if (dist(x, y, w.nestA.x, w.nestA.y) >= 120 && dist(x, y, w.nestM.x, w.nestM.y) >= 120) break;
      x = range(rng, 80, width - 80);
      y = range(rng, 70, height - 70);
    }
    const radius = kind === "tree" ? range(rng, 18, 26) : kind === "water" ? range(rng, 24, 44) : range(rng, 14, 28);
    w.terrain.push({ kind, x, y, radius });
  }

  // Nourriture : un gros morceau sur trois.
  const foodCount = Math.max(5, Math.round(12 * Math.min(1, areaScale * 1.6)));
  w.minFoods = Math.ceil(foodCount / 2);
  for (let i = 0; i < foodCount; i++) {
    const mass = i % 3 === 0 ? range(rng, 60, 120) : range(rng, 18, 45);
    const radius = clamp(10 + mass / 7, 8, 26);
    let x = range(rng, 100, width - 100);
    let y = range(rng, 80, height - 80);
    for (let t = 0; t < 18; t++) {
      const blocked = w.terrain.some((p) => dist(p.x, p.y, x, y) < p.radius + radius + 18);
      const nearNest = dist(x, y, w.nestA.x, w.nestA.y) < 140 || dist(x, y, w.nestM.x, w.nestM.y) < 140;
      if (!blocked && !nearNest) break;
      x = range(rng, 100, width - 100);
      y = range(rng, 80, height - 80);
    }
    pushFood(w, makeFood(w, x, y, mass, radius));
  }

  // Colonies : 1 reine, ~11 % de soldates, le reste ouvrières ; mites 60/40 femelles/mâles.
  const ants = Math.max(12, Math.round(90 * scale));
  const soldiers = Math.max(2, Math.round(ants * 0.11));
  const mites = Math.max(8, Math.round(75 * scale));
  const nearA = () => [w.nestA.x + range(rng, -18, 18), w.nestA.y + range(rng, -18, 18)] as const;
  addAgent(w, makeAgent(w, "ant", "queen", w.nestA.x + range(rng, -10, 10), w.nestA.y + range(rng, -10, 10)));
  for (let i = 0; i < soldiers; i++) addAgent(w, makeAgent(w, "ant", "soldier", ...nearA()));
  for (let i = 0; i < ants - soldiers - 1; i++) addAgent(w, makeAgent(w, "ant", "worker", ...nearA()));
  for (let i = 0; i < mites; i++) {
    const caste: MiteCaste = i < mites * 0.6 ? "female" : "male";
    const m = makeAgent(w, "mite", caste, w.nestM.x + range(rng, -18, 18), w.nestM.y + range(rng, -18, 18));
    m.territory = randomTerritory(w);
    addAgent(w, m);
  }
  // Âges étalés pour éviter une mort synchronisée de toute la génération initiale.
  for (const a of w.agents) a.age = Math.floor(rng() * a.lifespan * 0.5);
  return w;
}

function randomTerritory(w: World): Point {
  return {
    x: clamp(w.nestM.x + range(w.rng, -w.width * 0.45, 40), 20, w.width - 20),
    y: clamp(w.nestM.y + range(w.rng, -w.height * 0.4, w.height * 0.4), 20, w.height - 20),
  };
}

/* ------------------------------------------------------- interactions */

export function addFood(w: World, x: number, y: number): boolean {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  const mass = range(w.rng, 28, 110);
  const radius = clamp(10 + mass / 7, 8, 24);
  return pushFood(w, makeFood(w, x, y, mass, radius));
}

/** Ajoute jusqu'à `count` mites (70 % de femelles) qui revendiquent le territoire autour du point. */
export function addMites(w: World, x: number, y: number, count = 6): number {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return 0;
  let added = 0;
  for (let i = 0; i < count; i++) {
    const caste: MiteCaste = w.rng() < 0.7 ? "female" : "male";
    const m = makeAgent(w, "mite", caste, x + range(w.rng, -16, 16), y + range(w.rng, -16, 16));
    m.territory = { x: m.x, y: m.y };
    if (!addAgent(w, m)) break;
    added++;
  }
  return added;
}

/* ------------------------------------------------------------ physique */

function feedAtNest(a: Agent, nest: Nest): void {
  if (nest.stock >= 1 && a.energy < a.maxEnergy - MEAL * 0.5 && dist(a.x, a.y, nest.x, nest.y) < nest.radius + 8) {
    nest.stock -= 1;
    a.energy = Math.min(a.maxEnergy, a.energy + MEAL);
  }
}

function updateBase(w: World, a: Agent): void {
  a.age++;
  if (a.age >= a.lifespan) {
    kill(w, a, 2.0);
    return;
  }
  const cost = a.state === "idle" ? COST.idle : a.state === "resting" ? COST.resting : COST.active;
  a.energy = Math.max(0, a.energy - cost * DT);
  if (a.energy < 20) a.fatigue = Math.min(1, a.fatigue + FATIGUE_GAIN * DT);
  if (a.state === "resting" && a.fatigue > 0) {
    a.fatigue = Math.max(0, a.fatigue - FATIGUE_DECAY * DT);
    a.energy = Math.min(a.maxEnergy, a.energy + REST_RECOVERY * DT);
  }
  if (a.cooldown > 0) a.cooldown = Math.max(0, a.cooldown - DT);
  if (a.knownFoodStrength > 0) a.knownFoodStrength = Math.max(0, a.knownFoodStrength - 0.035);
  if (a.memory > 0) a.memory = Math.max(0, a.memory - DT);
  if (a.energy <= 0) {
    kill(w, a, 3.0);
    return;
  }
  a.x += a.vx * a.speed;
  a.y += a.vy * a.speed;
  avoidTerrain(w, a);
  handleBounds(w, a);
}

function handleBounds(w: World, a: Agent): void {
  if (!Number.isFinite(a.x) || !Number.isFinite(a.y)) {
    a.x = w.width / 2;
    a.y = w.height / 2;
  }
  if (a.x < 0) { a.x = 0; a.vx *= -0.45; }
  if (a.y < 0) { a.y = 0; a.vy *= -0.45; }
  if (a.x > w.width) { a.x = w.width; a.vx *= -0.45; }
  if (a.y > w.height) { a.y = w.height; a.vy *= -0.45; }
}

function avoidTerrain(w: World, a: Agent): void {
  for (const p of w.terrain) {
    if (p.kind === "brush") continue;
    const dx = a.x - p.x;
    const dy = a.y - p.y;
    const limit = p.radius + a.radius + 2;
    if (dx > limit || dx < -limit || dy > limit || dy < -limit) continue;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d > 0 && d < limit) {
      const push = (limit - d) / limit;
      a.x += (dx / d) * push * 1.2;
      a.y += (dy / d) * push * 1.2;
      setDir(a, a.vx + (dx / d) * push * 0.35, a.vy + (dy / d) * push * 0.35);
    }
  }
}

function nearestFood(w: World, a: Agent): { food: Food | null; d: number } {
  let food: Food | null = null;
  let best = Infinity;
  for (const f of w.foods) {
    if (f.delivered) continue;
    const d = dist(a.x, a.y, f.x, f.y);
    if (d < best) {
      best = d;
      food = f;
    }
  }
  return { food, d: best };
}

/** Une porteuse arrive au nid avec un morceau : il est grignoté (8 unités de masse) puis lâché. */
function nibble(w: World, a: Agent, food: Food, nest: Nest, mass: number, memory: number): void {
  const before = food.load;
  food.load = clamp(food.load + mass, 0, food.maxMass);
  if (food.load >= food.maxMass) food.delivered = true;
  nest.stock += (food.load - before) * STOCK_PER_MASS;
  food.carriers = food.carriers.filter((id) => id !== a.id);
  a.carrying = null;
  a.knownFood = { x: food.x, y: food.y };
  a.knownFoodStrength = memory;
  feedAtNest(a, nest);
}

/* --------------------------------------------------------------- fourmis */

function updateQueen(w: World, a: Agent): void {
  const nest = w.nestA;
  a.speed = 0.4;
  if (dist(a.x, a.y, nest.x, nest.y) > 30) {
    steer(a, nest.x, nest.y, 0.9);
  } else {
    a.vx = 0;
    a.vy = 0;
    a.state = "idle";
    if (nest.stock >= 1 && a.energy <= 80 + 25) {
      nest.stock -= 1;
      a.energy = Math.min(a.maxEnergy, a.energy + MEAL);
    }
    if (a.energy > 80 && w.rng() < 0.008) {
      a.energy -= 25;
      nest.eggs += 1;
    }
  }
  updateBase(w, a);
}

function updateAnt(w: World, a: Agent): void {
  if (a.caste === "queen") return updateQueen(w, a);
  const nest = w.nestA;
  const soldier = a.caste === "soldier";
  a.speed = a.carrying !== null ? (soldier ? 1.5 : 1.15) : soldier ? 1.8 : 1.55;

  const alarm = w.pher.sample("alarm", a.x, a.y) * a.receptivity;
  const alarmDir = soldier && alarm > 0.3 ? w.pher.direction("alarm", a.x, a.y) : null;
  if (soldier && alarm > 1.5) w.pher.deposit("aggression", a.x, a.y, 1.2);
  feedAtNest(a, nest);

  if (a.fatigue > 0.7 || a.energy < 20 || (a.state === "resting" && a.fatigue > 0)) {
    a.state = "resting";
    a.vx = 0;
    a.vy = 0;
  } else if (a.health < a.maxHealth * 0.35 || (!soldier && alarm > 1.2)) {
    // Repli vers le nid (l'original fuyait *loin* de son propre nid).
    setDir(a, nest.x - a.x, nest.y - a.y);
    a.speed = soldier ? 2.2 : 2.0;
    a.state = "escaping";
  } else if (alarmDir) {
    // Les soldates remontent le gradient d'alarme : défense recrutée par phéromone.
    setDir(a, alarmDir.x, alarmDir.y);
    a.state = "seeking";
  } else if (a.carrying !== null) {
    const food = w.foodById.get(a.carrying);
    if (!food || food.delivered) {
      a.carrying = null;
    } else {
      a.state = "transporting";
      steer(a, nest.x, nest.y, 0.8);
      w.pher.deposit("trail", a.x, a.y, 0.65);
      if (dist(a.x, a.y, nest.x, nest.y) < nest.radius + 8) nibble(w, a, food, nest, 8, 12);
    }
  } else if (a.energy < 35 && nest.stock >= 1) {
    // Retour au nid guidé par la phéromone « home », à défaut en ligne droite.
    a.state = "returning";
    const home = w.pher.direction("home", a.x, a.y);
    if (home && w.rng() < 0.5) setDir(a, home.x, home.y);
    else steer(a, nest.x, nest.y, 0.8);
  } else {
    const { food, d } = nearestFood(w, a);
    if (food && d < a.vision * 0.8) {
      a.knownFood = { x: food.x, y: food.y };
      a.knownFoodStrength = 14;
      a.state = "seeking";
      steer(a, food.x, food.y, 0.65);
      if (d < food.radius + 5) {
        w.pher.deposit("trail", food.x, food.y, 0.14);
        w.pher.deposit("recruitment", food.x, food.y, 0.08);
      }
    } else if (a.knownFood && a.knownFoodStrength > 1) {
      a.state = "seeking";
      const trail = w.pher.direction("trail", a.x, a.y);
      if (trail) setDir(a, trail.x, trail.y);
      else steer(a, a.knownFood.x, a.knownFood.y, 0.45);
    } else {
      // Exploration en vol de Lévy. (L'original suivait aussi le gradient « home » au repos, ce qui,
      // une fois la diffusion corrigée, piège toute la colonie sur le nid : réservé ici au retour.)
      a.state = "idle";
      levy(w, a, 1.5);
    }
  }

  antennation(w, a);
  tandemRun(w, a);
  antCombat(w, a);
  w.pher.deposit("home", a.x, a.y, 0.018);
  w.pher.deposit("territory", a.x, a.y, 0.008);
  updateBase(w, a);
}

/** Antennation (< 8 px) : transmission de la position de nourriture, et trophallaxie. */
function antennation(w: World, a: Agent): void {
  for (const o of w.agentGrid.query(a.x, a.y, 8, w.scratch)) {
    if (o === a || o.species !== "ant" || !alive(o)) continue;
    if (dist(a.x, a.y, o.x, o.y) >= 8) continue;
    if (a.knownFood && !o.knownFood) {
      o.knownFood = { x: a.knownFood.x, y: a.knownFood.y };
      o.knownFoodStrength = a.knownFoodStrength * 0.9;
      o.memory = 6;
    }
    if (a.energy < 30 && o.energy > 60) {
      const transfer = Math.min(15, o.energy - 40);
      if (transfer > 0) {
        o.energy -= transfer;
        a.energy = Math.min(a.maxEnergy, a.energy + transfer * 0.9);
      }
    }
  }
}

/** Tandem-running : une ouvrière qui rentre en connaissant une source recrute les naïves proches. */
function tandemRun(w: World, a: Agent): void {
  if (a.state !== "returning" || a.carrying !== null || a.knownFoodStrength <= 3 || !a.knownFood) return;
  for (const o of w.agentGrid.query(a.x, a.y, 12, w.scratch)) {
    if (o === a || o.species !== "ant" || o.state !== "idle" || !alive(o)) continue;
    if (w.rng() < 0.15) {
      o.memory = 8;
      o.knownFood = { x: a.knownFood.x, y: a.knownFood.y };
      o.knownFoodStrength = a.knownFoodStrength * 0.8;
      w.pher.deposit("recruitment", a.x, a.y, 0.3);
    }
  }
}

function antCombat(w: World, a: Agent): void {
  for (const foe of w.agentGrid.query(a.x, a.y, 14, w.scratch)) {
    if (foe.species !== "mite" || !alive(foe) || !alive(a)) continue;
    if (dist(a.x, a.y, foe.x, foe.y) >= 12) continue;
    w.pher.deposit("alarm", foe.x, foe.y, 1.5);
    if (a.cooldown <= 0) {
      foe.health -= a.attack;
      a.cooldown = a.caste === "soldier" ? 0.3 : 0.45;
      if (foe.health <= 0) {
        kill(w, foe, 2.5);
        a.knownFoodStrength += 2;
      }
    }
    if (a.health < a.maxHealth * 0.5) {
      setDir(a, a.x - foe.x, a.y - foe.y);
      a.state = "escaping";
    }
  }
}

/* ----------------------------------------------------------------- mites */

function updateMite(w: World, a: Agent): void {
  const nest = w.nestM;
  a.speed = CASTES[a.caste].speed;
  if (!a.territory) a.territory = { x: a.x, y: a.y };
  const alarm = w.pher.sample("alarm", a.x, a.y);
  feedAtNest(a, nest);

  if (a.health < a.maxHealth * 0.35 || alarm * a.receptivity > 0.9) {
    setDir(a, nest.x - a.x, nest.y - a.y);
    a.speed = a.caste === "male" ? 2.1 : 1.85;
    a.state = "escaping";
  } else if (a.carrying !== null) {
    const food = w.foodById.get(a.carrying);
    if (!food || food.delivered) {
      a.carrying = null;
    } else {
      a.state = "transporting";
      setDir(a, nest.x - a.x, nest.y - a.y);
      w.pher.deposit("trail", a.x, a.y, 0.5);
      if (dist(a.x, a.y, nest.x, nest.y) < nest.radius + 8) nibble(w, a, food, nest, 7, 10);
    }
  } else if (a.energy < 35 && nest.stock >= 1) {
    a.state = "returning";
    setDir(a, nest.x - a.x, nest.y - a.y);
  } else {
    const { food, d } = nearestFood(w, a);
    if (food && d < a.vision * 0.9) {
      a.knownFood = { x: food.x, y: food.y };
      a.knownFoodStrength = 12;
      a.state = "seeking";
      setDir(a, food.x - a.x, food.y - a.y);
    } else if (a.knownFood && a.knownFoodStrength > 1) {
      const trail = w.pher.direction("trail", a.x, a.y);
      if (trail) setDir(a, trail.x, trail.y);
      else setDir(a, a.knownFood.x - a.x, a.knownFood.y - a.y);
      a.state = "seeking";
    } else {
      a.state = "idle";
      // Les mâles suivent les phéromones sexuelles, sinon errance de Lévy.
      const sex = a.caste === "male" && w.rng() < 0.05 ? w.pher.direction("sex", a.x, a.y) : null;
      if (sex) setDir(a, sex.x, sex.y);
      else levy(w, a, 1.6);
      // Défense du territoire : retour vers la revendication quand on s'en éloigne trop.
      if (dist(a.x, a.y, a.territory.x, a.territory.y) > TERRITORY_RADIUS) {
        setDir(a, a.territory.x - a.x, a.territory.y - a.y);
        a.levyCount = 0;
      }
    }
  }

  // Marquage : territoire (femelles plus fort) et phéromone sexuelle.
  const female = a.caste === "female";
  w.pher.deposit("territory", a.x, a.y, female ? 0.15 : 0.12);
  w.pher.deposit("sex", a.x, a.y, female ? 0.05 : 0.08);

  if (alarm > 0.8) {
    a.aggression = Math.min(1, a.aggression + 0.1);
    w.pher.deposit("aggression", a.x, a.y, 0.8);
  } else {
    a.aggression = Math.max(0, a.aggression - 0.05);
  }
  if (a.caste === "male") a.aggression = Math.min(1, a.aggression + 0.05);

  if (female && a.energy > 80 && w.rng() < 0.0035) {
    a.energy -= 30;
    nest.eggs += 1;
  }
  miteCombat(w, a);
  w.pher.deposit("home", a.x, a.y, 0.01);
  updateBase(w, a);
}

function miteCombat(w: World, a: Agent): void {
  for (const foe of w.agentGrid.query(a.x, a.y, 14, w.scratch)) {
    if (foe.species !== "ant" || !alive(foe) || !alive(a)) continue;
    if (dist(a.x, a.y, foe.x, foe.y) >= 12) continue;
    if (a.cooldown <= 0) {
      foe.health -= a.attack;
      a.cooldown = a.caste === "male" ? 0.5 : 0.45;
      if (foe.health <= 0) kill(w, foe, 2.0);
    }
    if (a.health < a.maxHealth * 0.45) {
      setDir(a, a.x - foe.x, a.y - foe.y);
      a.state = "escaping";
    }
  }
}

/* ------------------------------------------------- transport coopératif */

function resolveFoodTransport(w: World): void {
  for (const food of w.foods) {
    if (food.delivered) continue;
    if (!food.carried) {
      for (const e of w.agentGrid.query(food.x, food.y, food.radius + 16, w.scratch)) {
        if (food.carriers.length >= food.requiredCarriers) break;
        if (!alive(e) || e.caste === "queen" || e.carrying !== null) continue;
        if (food.carrierSpecies !== null && e.species !== food.carrierSpecies) continue;
        if (dist(e.x, e.y, food.x, food.y) > food.radius + 8) continue;
        food.carrierSpecies = e.species;
        food.carriers.push(e.id);
        if (food.carriers.length >= food.requiredCarriers) food.carried = true;
        e.carrying = food.id;
        e.state = "transporting";
        e.knownFood = { x: food.x, y: food.y };
        e.knownFoodStrength = 12;
      }
      continue;
    }
    const carriers: Agent[] = [];
    for (const id of food.carriers) {
      const c = w.byId.get(id);
      if (c && alive(c) && c.carrying === food.id) carriers.push(c);
    }
    if (carriers.length < food.requiredCarriers) {
      for (const id of food.carriers) {
        const c = w.byId.get(id);
        if (c && c.carrying === food.id) c.carrying = null;
      }
      food.carried = false;
      food.carriers = [];
      food.carrierSpecies = null;
      continue;
    }
    let cx = 0;
    let cy = 0;
    for (const c of carriers) {
      cx += c.x;
      cy += c.y;
    }
    cx /= carriers.length;
    cy /= carriers.length;
    const nest = food.carrierSpecies === "mite" ? w.nestM : w.nestA;
    const l = Math.hypot(nest.x - cx, nest.y - cy) || 1;
    const step = food.carrySpeed * 0.95;
    food.x = clamp(food.x + ((nest.x - cx) / l) * step, 0, w.width);
    food.y = clamp(food.y + ((nest.y - cy) / l) * step, 0, w.height);
    for (const c of carriers) {
      c.state = "transporting";
      c.knownFood = { x: food.x, y: food.y };
      c.knownFoodStrength = 15;
      setDir(c, nest.x - c.x, nest.y - c.y);
      w.pher.deposit("trail", c.x, c.y, 0.65);
    }
    if (dist(food.x, food.y, nest.x, nest.y) < nest.radius + 8) {
      nest.stock += Math.max(1, Math.ceil((food.maxMass - food.load) * STOCK_PER_MASS));
      food.load = food.maxMass;
      food.delivered = true;
      food.carried = false;
      food.carriers = [];
      food.carrierSpecies = null;
      for (const c of carriers) {
        c.carrying = null;
        c.knownFoodStrength = 0;
        feedAtNest(c, nest);
      }
    }
  }
}

/* ---------------------------------------------------------- démographie */

function hatch(w: World, nest: Nest): void {
  if (nest.eggs <= 0 || w.agents.length >= w.maxAgents) return;
  // Chaque œuf éclot indépendamment (p = 0,003 / pas pour les fourmis, 0,0028 pour les mites).
  const p = nest.species === "ant" ? 0.003 : 0.0028;
  if (w.rng() >= 1 - Math.pow(1 - p, nest.eggs)) return;
  let caste: Caste;
  if (nest.species === "ant") {
    let soldiers = 0;
    for (const a of w.agents) if (a.caste === "soldier" && alive(a)) soldiers++;
    caste = soldiers < 12 && w.rng() < 0.3 ? "soldier" : "worker";
  } else {
    caste = w.rng() < 0.7 ? "female" : "male";
  }
  const a = makeAgent(w, nest.species, caste, nest.x + range(w.rng, -12, 12), nest.y + range(w.rng, -12, 12));
  if (nest.species === "mite") a.territory = randomTerritory(w);
  // Les jeunes naissent avec des réserves partielles : il faut être nourri au nid pour se reproduire
  // (sans quoi chaque femelle mite pondait « gratuitement » et la population explosait).
  a.energy = a.maxEnergy * 0.6;
  if (addAgent(w, a)) {
    nest.eggs--;
    nest.births++;
  }
}

function regrowFood(w: World): void {
  if (w.tick % (TICKS_PER_SECOND * 8) !== 0 || w.foods.length >= w.minFoods) return;
  const mass = range(w.rng, 24, 90);
  const radius = clamp(10 + mass / 7, 8, 24);
  let x = range(w.rng, 100, w.width - 100);
  let y = range(w.rng, 80, w.height - 80);
  for (let t = 0; t < 12; t++) {
    const blocked = w.terrain.some((p) => p.kind !== "brush" && dist(p.x, p.y, x, y) < p.radius + radius + 10);
    if (!blocked) break;
    x = range(w.rng, 100, w.width - 100);
    y = range(w.rng, 80, w.height - 80);
  }
  pushFood(w, makeFood(w, x, y, mass, radius));
}

/* ----------------------------------------------------------------- pas */

export function step(w: World): void {
  w.agentGrid.clear();
  for (const a of w.agents) w.agentGrid.insert(a);

  for (const a of w.agents) {
    if (!alive(a)) continue;
    if (a.species === "ant") updateAnt(w, a);
    else updateMite(w, a);
  }

  resolveFoodTransport(w);
  w.pher.step();

  if (w.agents.some((a) => !alive(a))) {
    w.agents = w.agents.filter((a) => {
      if (alive(a)) return true;
      w.byId.delete(a.id);
      return false;
    });
  }
  if (w.foods.some((f) => f.delivered)) {
    w.foods = w.foods.filter((f) => {
      if (!f.delivered) return true;
      w.foodById.delete(f.id);
      return false;
    });
  }
  hatch(w, w.nestA);
  hatch(w, w.nestM);
  w.tick++;
  regrowFood(w);
}

/* ---------------------------------------------------------- statistiques */

export type WorldStats = {
  ants: number;
  mites: number;
  queen: boolean;
  stock: number;
  miteStock: number;
  births: number;
  seconds: number;
  foods: number;
};

export function getStats(w: World): WorldStats {
  let ants = 0;
  let mites = 0;
  let queen = false;
  for (const a of w.agents) {
    if (!alive(a)) continue;
    if (a.species === "ant") {
      ants++;
      if (a.caste === "queen") queen = true;
    } else mites++;
  }
  return {
    ants,
    mites,
    queen,
    stock: Math.floor(w.nestA.stock),
    miteStock: Math.floor(w.nestM.stock),
    births: w.nestA.births + w.nestM.births,
    seconds: Math.floor(w.tick / TICKS_PER_SECOND),
    foods: w.foods.length,
  };
}
