const STAT_KEYS = ["runs", "enemiesKilled", "enemiesSpawned", "bossesDefeated", "hitsTaken", "shieldHits", "hullHits", "damageDealt", "wavesCleared", "noHitWaves", "scrapEarned", "scrapSpent", "highestWave", "bestScore", "powerUpsCollected", "shopPurchases"];
function freshStats() { const o = {}; for (const k of STAT_KEYS) o[k] = 0; return o; }
(() => {
'use strict';
const canvas = document.getElementById('game');
const stage = document.getElementById('stage');
const ui = document.getElementById('ui');
const hudBtns = document.getElementById('hudbtns');
let stars = [];
let run = null;
let mode = 'hangar';
let draft = [];
let rerolls = 0;
let muted = false;
let save = freshSave();
const TAU = Math.PI * 2;
const SAVE_KEY = "emil_space_shooter_v01";
const SHIPS = {
  viper: { name: "Viper Mk.IV", role: "Interceptor", speed: 1.22, hull: 80, shield: 18, regen: 1, hitR: 7, color: "#4de3ff", blurb: "Fast and nimble with a tight hitbox. Twin Pulse cannons and a built-in crit bonus, but a lighter hull.", tags: ["Twin Pulse", "+10% crit", "Light hull"] },
  bastion: { name: "Bastion", role: "Dreadnought", speed: 0.86, hull: 150, shield: 36, regen: 0.9, hitR: 13, color: "#ffb347", blurb: "Heavy hull and shield with a Tri-Spread Cannon. Missiles and nova hit 30% harder. Steady, slower handling.", tags: ["Tri-Spread", "+30% blast", "Heavy hull"] },
  swarm: { name: "Swarmkeeper", role: "Carrier", speed: 1, hull: 110, shield: 26, regen: 1.6, hitR: 10, color: "#9dff6a", blurb: "Balanced hull that launches with 2 Orbital Gun Drones and fast shield regen. Drones and arc deal 25% more.", tags: ["2 drones", "Fast regen", "Balanced"] }
};
const WEAPONS = {
  cannon: { name: "Main Cannon", desc: ["", "Starter barrels", "Extra barrel", "+25% damage", "Faster fire rate", "Full spread, +damage"] },
  missiles: { name: "Homing Micro-Missiles", desc: ["", "2 seeking missiles", "3 missiles", "+40% damage", "4 missiles, bigger splash", "5 missiles, heavy warheads"] },
  arc: { name: "Arc Lightning Coil", desc: ["", "Chains to 2 enemies", "Chains to 3", "+damage", "Chains to 4", "Chains to 6, heavy arcs"] },
  rail: { name: "Piercing Railgun", desc: ["", "One piercing beam", "Wider beam", "+damage", "Twin beams", "Triple beams, heavy"] },
  drones: { name: "Orbital Gun Drones", desc: ["", "1 circling drone", "2 drones", "Faster drone fire", "3 drones", "4 drones, +damage"] },
  nova: { name: "EMP / Plasma Nova", desc: ["", "Radial pulse, clears bullets", "Wider pulse", "+damage", "Faster pulse", "Huge pulse, heavy"] }
};
const PASSIVES = {
  hull: { name: "Hull Repair", desc: "Repair 30 hull and add +12 max hull" },
  shield: { name: "Shield Capacitor", desc: "+10 max shield, faster regen, refill shield" },
  magnet: { name: "Magnet Core", desc: "+45% scrap magnet range" },
  crit: { name: "Crit Optics", desc: "+8% critical hit chance" }
};
const TECH = [
  { id: "fire", group: "Weapons", name: "Base Firepower", max: 5, costs: [35, 75, 130, 210, 320], desc: "+8% damage to all weapons per rank" },
  { id: "rate", group: "Weapons", name: "Fire Rate", max: 4, costs: [50, 105, 180, 280], desc: "+6% fire rate per rank" },
  { id: "start", group: "Weapons", name: "Starting Weapon Lv", max: 2, costs: [220, 480], desc: "Main cannon starts one level higher per rank" },
  { id: "hull", group: "Defense", name: "Max Hull", max: 5, costs: [35, 75, 130, 210, 320], desc: "+12 max hull per rank" },
  { id: "regen", group: "Defense", name: "Shield Regen", max: 4, costs: [45, 95, 165, 260], desc: "+15% shield regen per rank" },
  { id: "magnet", group: "Systems", name: "Magnet Range", max: 4, costs: [25, 60, 110, 180], desc: "+20% scrap pickup range per rank" },
  { id: "reroll", group: "Systems", name: "Draft Rerolls", max: 3, costs: [70, 160, 300], desc: "+1 reroll per draft per rank" },
  { id: "scrap", group: "Economy", name: "Scrap Multiplier", max: 5, costs: [45, 95, 160, 250, 370], desc: "+10% scrap from all sources per rank" },
  { id: "salvage", group: "Economy", name: "Boss Salvage", max: 3, costs: [90, 200, 350], desc: "+25 bonus scrap per boss per rank" }
];
const GROUPS = ["Weapons", "Defense", "Systems", "Economy"];

const PRIMARIES = {
  twin: { name: "Twin Pulse", desc: "Fast twin shots with a crit bonus" },
  spread: { name: "Tri-Spread", desc: "Wide 3-way burst, heavy hits up close" },
  prail: { name: "Piercing Rail", desc: "Slow, heavy lance that pierces a column" }
};
const PRIMARY_IDS = ["twin", "spread", "prail"];
const AUX_IDS = ["missiles", "arc", "drones", "nova"];
const CORES = {
  glass: { name: "Glass Cannon Core", desc: "+40% all damage, -25% max hull" },
  aegis: { name: "Aegis Reactor", desc: "+60% max shield and +50% shield regen, -15% fire rate" },
  salvage: { name: "Salvage Core", desc: "+50% scrap and +60% magnet range, -15% max hull" },
  overclock: { name: "Overclock Core", desc: "+30% fire rate and move speed, -30% max shield" }
};
const CORE_IDS = ["glass", "aegis", "salvage", "overclock"];
const PUPS = {
  overdrive: { name: "OVERDRIVE", dur: 8, color: "#ffd23f", desc: "+75% fire rate" },
  aegis: { name: "AEGIS", dur: 7, color: "#4de3ff", desc: "Invulnerable bubble" },
  magnet: { name: "MAGNET 2X", dur: 10, color: "#5dffc2", desc: "Vacuum + double scrap" },
  emp: { name: "EMP SURGE", dur: 6, color: "#c8a2ff", desc: "Shockwaves clear bullets" }
};
const PUP_IDS = ["overdrive", "aegis", "magnet", "emp"];
const BOSSES = {
  dread: { name: "IRONCLAD DREADNOUGHT", sub: "Aegis Core", mul: 3.5, color: "#ff8c42" },
  hive: { name: "HIVE SOVEREIGN", sub: "Swarm Mother", mul: 4.5, color: "#b6ff4d" },
  prism: { name: "PRISM SENTINEL", sub: "Vortex Lancer", mul: 5.5, color: "#7fd4ff" }
};
const ROMAN = ["", "", "Mk.II", "Mk.III", "Mk.IV", "Mk.V", "Mk.VI", "Mk.VII", "Mk.VIII"];
function bossInfo(n) {
  const idx = Math.round(n / 3) - 1;
  const type = ["dread", "hive", "prism"][((idx % 3) + 3) % 3];
  const mk = Math.floor(idx / 3) + 1;
  return { type, mk, label: mk > 1 ? " " + (ROMAN[mk] || "Mk." + mk) : "" };
}
const MUTS = [
  { id: "asteroids", name: "Asteroid Field", desc: "Drifting rocks break into fragments" },
  { id: "swarm", name: "Swarm Surge", desc: "More scouts, coming faster" },
  { id: "elite", name: "Elite Patrol", desc: "Armored elites join the fight" },
  { id: "bounty", name: "Bounty Sector", desc: "+40% scrap this wave" },
  { id: "crossfire", name: "Crossfire Ambush", desc: "Flankers sweep in from the sides" },
  { id: "ion", name: "Ion Drift", desc: "Ion currents push your ship sideways" }
];
function freshSave() {
  return { scrap: 0, tech: { fire: 0, rate: 0, start: 0, hull: 0, regen: 0, magnet: 0, reroll: 0, scrap: 0, salvage: 0 }, ship: "viper", bestWave: 0, bestScore: 0, muted: false, stats: freshStats() };
}
function loadSave() {
  const s = freshSave();
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return s;
    const o = JSON.parse(raw);
    if (typeof o.scrap === "number") s.scrap = Math.max(0, Math.floor(o.scrap));
    if (typeof o.bestWave === "number") s.bestWave = o.bestWave;
    if (typeof o.bestScore === "number") s.bestScore = o.bestScore;
    if (o.ship === "viper" || o.ship === "bastion" || o.ship === "swarm") s.ship = o.ship;
    if (typeof o.muted === "boolean") s.muted = o.muted;
    if (o.stats && typeof o.stats === "object") { for (const k of STAT_KEYS) { const v = o.stats[k]; if (typeof v === "number" && isFinite(v)) s.stats[k] = Math.max(0, v); } }
    if (o.tech) {
      for (const t of TECH) {
        const v = o.tech[t.id];
        if (typeof v === "number") s.tech[t.id] = Math.max(0, Math.min(t.max, Math.floor(v)));
      }
    }
  } catch (_e) {
  }
  return s;
}
function storeSave(s) {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(s));
  } catch (_e) {
  }
}
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);
function newRun(ship, save, w, h) {
  const s = SHIPS[ship];
  const maxHull = s.hull + 12 * save.tech.hull;
  const lv = { cannon: 1 + save.tech.start, missiles: 0, arc: 0, rail: 0, drones: ship === "swarm" ? 2 : 0, nova: 0 };
  const primary = ship === "bastion" ? "spread" : "twin";
  const aux = ship === "swarm" ? [{ id: "drones", lv: 2 }] : [];
  const auxSlots = ship === "swarm" ? 3 : 2;
  return {
    ship,
    w,
    h,
    t: 0,
    px: w / 2,
    py: h * 0.8,
    hull: maxHull,
    maxHull,
    shield: s.shield,
    maxShield: s.shield,
    regenDelay: 0,
    inv: 0,
    speed: s.speed,
    hitR: s.hitR,
    crit: ship === "viper" ? 0.2 : 0.08,
    critMul: ship === "viper" ? 2.2 : 2,
    blastMul: ship === "bastion" ? 1.3 : 1,
    droneMul: ship === "swarm" ? 1.25 : 1,
    magnet: 95 * (1 + 0.2 * save.tech.magnet),
    regen: s.regen * (1 + 0.15 * save.tech.regen),
    lv,
    primary,
    primaryLv: 1 + save.tech.start,
    aux,
    auxSlots,
    core: null,
    baseHull: maxHull,
    baseShield: s.shield,
    baseSpeed: s.speed,
    dmgBoost: 0,
    shopRerolls: 0,
    shopBuys: { patch: 0, over: 0 },
    pups: [],
    pu: { overdrive: 0, aegis: 0, magnet: 0, emp: 0 },
    empT: 0,
    bossType: "",
    bossMk: 1,
    bossLabel: "",
    blink: 0,
    flankT: 0,
    st: freshStats(),
    scrapEarned: 0,
    waveHits: 0,
    hullFlash: 0,
    shieldFlash: 0,
    vignette: 0,
    clearPhase: "",
    flyV: 0,
    intro: 0,
    mortars: [],
    mines: [],
    grids: [],
    pas: { hull: 0, shield: 0, magnet: 0, crit: 0 },
    fireCd: 0,
    misCd: 1.2,
    arcCd: 1.5,
    railCd: 2,
    novaCd: 5,
    drones: [],
    wave: 0,
    waveT: 0,
    spawnT: 0,
    spawned: 0,
    quota: 0,
    mutator: "",
    mutIdx: -1,
    lastMut: -1,
    banner: "",
    bannerSub: "",
    bannerT: 0,
    clearT: 0,
    graceT: 0,
    astT: 0,
    sideT: 0,
    enemies: [],
    pshots: [],
    eshots: [],
    missiles: [],
    scraps: [],
    parts: [],
    pops: [],
    beams: [],
    arcs: [],
    novas: [],
    boss: null,
    bossPhase: 0,
    tele: [],
    teleCd: 0,
    scrap: 0,
    score: 0,
    shake: 0,
    keys: {},
    drag: null,
    drift: 0,
    dead: false,
    ionWarn: 0
  };
}
let actx = null;
function ensureAudio() {
  try {
    if (!actx) {
      const w = window;
      const C = w.AudioContext || w.webkitAudioContext;
      if (C) actx = new C();
    }
    if (actx && actx.state === "suspended") void actx.resume();
  } catch (_e) {
    actx = null;
  }
}
function tone(kind, f0, f1, dur, vol) {
  if (!actx) return;
  try {
    const t = actx.currentTime;
    const g = actx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
    g.connect(actx.destination);
    if (kind === "boom" || kind === "hit") {
      const n = Math.floor(actx.sampleRate * dur);
      const buf = actx.createBuffer(1, n, actx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const src = actx.createBufferSource();
      src.buffer = buf;
      const flt = actx.createBiquadFilter();
      flt.type = "lowpass";
      flt.frequency.setValueAtTime(f0, t);
      flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
      src.connect(flt);
      flt.connect(g);
      src.start(t);
      src.stop(t + dur);
    } else {
      const o = actx.createOscillator();
      o.type = kind;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      o.connect(g);
      o.start(t);
      o.stop(t + dur);
    }
  } catch (_e) {
  }
}
function poly(c, pts) {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
}
function drawShip(c, id, x, y, sc, tt, thrust) {
  c.save();
  c.translate(x, y);
  c.scale(sc, sc);
  if (thrust) {
    const fl = 10 + Math.sin(tt * 40) * 4 + Math.random() * 3;
    c.fillStyle = "#ff9a3c";
    poly(c, [-5, 12, 0, 12 + fl, 5, 12]);
    c.fill();
    c.fillStyle = "#fff3b0";
    poly(c, [-2.5, 12, 0, 12 + fl * 0.55, 2.5, 12]);
    c.fill();
  }
  const col = SHIPS[id].color;
  c.lineWidth = 1.4;
  c.strokeStyle = "#e8f6ff";
  if (id === "viper") {
    c.fillStyle = col;
    poly(c, [0, -20, 5, -6, 16, 10, 6, 7, 0, 11, -6, 7, -16, 10, -5, -6]);
    c.fill();
    c.stroke();
    c.fillStyle = "#0b1a33";
    poly(c, [0, -13, 3, -4, 0, 0, -3, -4]);
    c.fill();
    c.fillStyle = "#ffffff";
    c.fillRect(-12, 2, 2, 6);
    c.fillRect(10, 2, 2, 6);
  } else if (id === "bastion") {
    c.fillStyle = col;
    poly(c, [-8, -18, 8, -18, 12, -8, 22, 2, 22, 12, 10, 9, 0, 13, -10, 9, -22, 12, -22, 2, -12, -8]);
    c.fill();
    c.stroke();
    c.fillStyle = "#3a2208";
    c.fillRect(-16, -2, 5, 12);
    c.fillRect(11, -2, 5, 12);
    c.fillRect(-2.5, -20, 5, 8);
    c.fillStyle = "#fff1c9";
    c.fillRect(-1, -22, 2, 6);
    c.fillRect(-15, -6, 3, 5);
    c.fillRect(12, -6, 3, 5);
    c.fillStyle = "#1a1206";
    poly(c, [0, -12, 5, -4, 0, 4, -5, -4]);
    c.fill();
  } else {
    c.fillStyle = col;
    poly(c, [0, -18, 9, -8, 12, 8, 6, 13, -6, 13, -12, 8, -9, -8]);
    c.fill();
    c.stroke();
    c.fillStyle = "#1d3a12";
    c.fillRect(-22, -4, 9, 16);
    c.fillRect(13, -4, 9, 16);
    c.strokeRect(-22, -4, 9, 16);
    c.strokeRect(13, -4, 9, 16);
    c.fillStyle = "#0e2610";
    poly(c, [0, -12, 4, -3, 0, 3, -4, -3]);
    c.fill();
    c.fillStyle = "#eaffd6";
    c.fillRect(-18.5, -2, 2, 4);
    c.fillRect(16.5, -2, 2, 4);
  }
  c.restore();
}
function drawEnemy(c, e, tt) {
  c.save();
  c.translate(e.x, e.y);
  c.lineWidth = 1.4;
  const flash = e.flash > 0;
  const stroke = flash ? "#ffffff" : "rgba(255,255,255,0.75)";
  c.strokeStyle = stroke;
  switch (e.kind) {
    case "scout": {
      c.fillStyle = flash ? "#ffffff" : "#ff4d6d";
      poly(c, [0, 13, 11, -9, 4, -5, 0, -10, -4, -5, -11, -9]);
      c.fill();
      c.stroke();
      c.fillStyle = "#ffe0e6";
      c.beginPath();
      c.arc(0, 0, 2.2, 0, TAU);
      c.fill();
      break;
    }
    case "weaver": {
      c.rotate(Math.sin(e.t * 3 + e.ph) * 0.4);
      c.fillStyle = flash ? "#ffffff" : "#c77dff";
      poly(c, [0, 14, 8, 2, 14, -8, 5, -4, 0, -10, -5, -4, -14, -8, -8, 2]);
      c.fill();
      c.stroke();
      c.fillStyle = "#f3e6ff";
      c.fillRect(-1.5, -2, 3, 6);
      break;
    }
    case "gunship": {
      c.fillStyle = flash ? "#ffffff" : "#ff8c42";
      poly(c, [-20, -8, -10, -13, 10, -13, 20, -8, 16, 8, 6, 12, -6, 12, -16, 8]);
      c.fill();
      c.stroke();
      c.fillStyle = "#3b1c08";
      c.fillRect(-15, 4, 5, 9);
      c.fillRect(10, 4, 5, 9);
      c.fillRect(-2.5, 6, 5, 9);
      c.fillStyle = "#ffe2cc";
      c.fillRect(-8, -9, 16, 3);
      if (e.shieldHp > 0) { c.strokeStyle = "rgba(140,210,255," + (0.4 + 0.5 * Math.min(1, e.shieldHp / 40)).toFixed(2) + ")"; c.lineWidth = 3; c.beginPath(); c.arc(0, 4, 27, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
      break;
    }
    case "sniper": {
      c.fillStyle = flash ? "#ffffff" : "#ff3b3b";
      poly(c, [0, 16, 7, 0, 12, -10, 3, -6, -3, -6, -12, -10, -7, 0]); c.fill(); c.stroke();
      c.fillStyle = "#fff"; c.beginPath(); c.arc(0, 2, 2.5, 0, TAU); c.fill();
      break;
    }
    case "sdrone": {
      c.rotate(e.t * 4 + e.ph);
      c.fillStyle = flash ? "#ffffff" : "#b6ff4d";
      poly(c, [0, -9, 8, -3, 5, 8, -5, 8, -8, -3]); c.fill(); c.stroke();
      break;
    }
    case "pod": {
      c.fillStyle = flash ? "#ffffff" : "#6fae2a";
      c.beginPath(); c.ellipse(0, 0, 11, 14, 0, 0, TAU); c.fill(); c.stroke();
      c.strokeStyle = "#d8ff9a"; c.beginPath(); c.moveTo(-8, 0); c.lineTo(8, 0); c.moveTo(0, -12); c.lineTo(0, 12); c.stroke();
      break;
    }
    case "turret": {
      c.fillStyle = flash ? "#ffffff" : "#c0c6d4";
      poly(c, [-13, -10, 13, -10, 15, 6, 6, 13, -6, 13, -15, 6]); c.fill(); c.stroke();
      c.fillStyle = "#3a3f4d"; c.fillRect(-3, 6, 6, 14);
      c.fillStyle = "#ff5d73"; c.beginPath(); c.arc(0, -2, 4, 0, TAU); c.fill();
      break;
    }
    case "splitter": {
      c.rotate(e.t * 0.8);
      c.fillStyle = flash ? "#ffffff" : "#3ddc97";
      poly(c, [0, -16, 16, 0, 0, 16, -16, 0]);
      c.fill();
      c.stroke();
      c.strokeStyle = "#0d3b2a";
      c.beginPath();
      c.moveTo(0, -16);
      c.lineTo(0, 16);
      c.moveTo(-16, 0);
      c.lineTo(16, 0);
      c.stroke();
      break;
    }
    case "frag": {
      c.rotate(e.t * 2 + e.ph);
      c.fillStyle = flash ? "#ffffff" : "#3ddc97";
      poly(c, [0, -8, 8, 0, 0, 8, -8, 0]);
      c.fill();
      c.stroke();
      break;
    }
    case "elite": {
      c.fillStyle = flash ? "#ffffff" : "#ffd23f";
      poly(c, [0, 18, 10, 6, 20, -2, 12, -12, 0, -8, -12, -12, -20, -2, -10, 6]);
      c.fill();
      c.strokeStyle = "#fff6c2";
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = "#5a3b00";
      poly(c, [0, 8, 6, -2, 0, -5, -6, -2]);
      c.fill();
      break;
    }
    case "side": {
      c.rotate(e.vx > 0 ? -Math.PI / 2 : Math.PI / 2);
      c.fillStyle = flash ? "#ffffff" : "#ff5fd1";
      poly(c, [0, 12, 10, -8, 0, -4, -10, -8]);
      c.fill();
      c.stroke();
      break;
    }
    case "asteroid": {
      c.rotate(e.t * 0.6 + e.ph);
      c.fillStyle = flash ? "#d9d9d9" : "#7d7468";
      const r = e.r;
      poly(c, [0, -r, r * 0.8, -r * 0.6, r, r * 0.2, r * 0.5, r * 0.9, -r * 0.4, r, -r * 0.95, r * 0.3, -r * 0.7, -r * 0.7]);
      c.fill();
      c.strokeStyle = "#b9ad9c";
      c.stroke();
      c.fillStyle = "#5b544b";
      c.beginPath();
      c.arc(-r * 0.2, r * 0.1, r * 0.22, 0, TAU);
      c.fill();
      c.beginPath();
      c.arc(r * 0.35, -r * 0.3, r * 0.15, 0, TAU);
      c.fill();
      break;
    }
    case "boss": {
      const ph = e.hp / e.maxHp;
      if (e.btype === "hive") {
        c.rotate(Math.sin(e.t * 2) * 0.08);
        c.fillStyle = flash ? "#ffffff" : ph > 0.33 ? "#6fae2a" : "#c6e04a";
        c.beginPath();
        for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + Math.PI / 6; const rr = 46 + (k % 2) * 6; if (k === 0) c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.8); else c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.8); }
        c.closePath(); c.fill(); c.strokeStyle = "#e6ffb0"; c.lineWidth = 2; c.stroke();
        c.fillStyle = "#2c4a10";
        for (const hx of [[-22, -8], [22, -8], [-14, 16], [14, 16], [0, -20]]) { c.beginPath(); c.arc(hx[0], hx[1], 7, 0, TAU); c.fill(); }
        c.fillStyle = "#ffe066"; c.beginPath(); c.ellipse(0, 2, 10, 7, 0, 0, TAU); c.fill();
        c.fillStyle = "#1a1a1a"; c.beginPath(); c.arc(-3, 2, 2.5, 0, TAU); c.arc(4, 2, 2.5, 0, TAU); c.fill();
        c.strokeStyle = "#d8ff9a"; c.lineWidth = 2;
        c.beginPath(); c.moveTo(-40, 10); c.quadraticCurveTo(-60, 30 + Math.sin(e.t * 5) * 6, -50, 46); c.moveTo(40, 10); c.quadraticCurveTo(60, 30 + Math.cos(e.t * 5) * 6, 50, 46); c.stroke();
      } else if (e.btype === "prism") {
        if (e.state === "blink") c.globalAlpha = 0.35 + 0.3 * Math.sin(e.t * 40);
        c.rotate(e.t * 0.6);
        c.fillStyle = flash ? "#ffffff" : ph > 0.33 ? "#3f8fd6" : "#9b6bff";
        poly(c, [0, -52, 34, 0, 0, 52, -34, 0]); c.fill(); c.strokeStyle = "#dff4ff"; c.lineWidth = 2; c.stroke();
        c.fillStyle = "rgba(255,255,255,0.25)"; poly(c, [0, -52, 34, 0, 0, 0]); c.fill();
        c.rotate(-e.t * 1.8);
        c.strokeStyle = "#bff0ff"; c.lineWidth = 2; poly(c, [0, -22, 22, 0, 0, 22, -22, 0]); c.stroke();
        c.fillStyle = "#ffffff"; c.beginPath(); c.arc(0, 0, 6, 0, TAU); c.fill();
        c.globalAlpha = 1;
      } else {
        c.fillStyle = flash ? "#ffffff" : ph > 0.66 ? "#8d99ae" : ph > 0.33 ? "#c26a3a" : "#ff5400";
        poly(c, [0, 36, 26, 24, 70, 34, 92, 6, 80, -20, 40, -14, 22, -30, -22, -30, -40, -14, -80, -20, -92, 6, -70, 34, -26, 24]);
        c.fill(); c.strokeStyle = "#f1f3f8"; c.lineWidth = 2; c.stroke();
        c.fillStyle = "#2b2f3a"; c.fillRect(-70, 4, 16, 22); c.fillRect(54, 4, 16, 22);
        c.fillStyle = "#1a1d26"; poly(c, [0, 24, 16, 0, 0, -18, -16, 0]); c.fill();
        const glow = 0.6 + 0.4 * Math.sin(tt * 8);
        c.fillStyle = "rgba(255,120,60," + glow.toFixed(2) + ")"; c.beginPath(); c.arc(0, 2, 8, 0, TAU); c.fill();
        c.strokeStyle = "rgba(255,255,255,0.35)"; c.lineWidth = 1;
        c.beginPath(); c.moveTo(-60, -6); c.lineTo(-30, 0); c.moveTo(60, -6); c.lineTo(30, 0); c.stroke();
      }
      break;
    }
  }
  c.restore();
}
  let result = { wave: 0, score: 0, scrap: 0, best: false };
  let confirmReset = false;
  let size = { w: 400, h: 760 };
  const setMode = (m) => {
    mode = m;
    renderUI();
  };
  const commitSave = (s) => {
    save = s;
    storeSave(s);
    renderUI();
  };
  const sfx = (kind, f0, f1, dur, vol) => {
    if (!muted) tone(kind, f0, f1, dur, vol);
  };
  (() => {
    const s = loadSave();
    save = s;
    muted = s.muted;
  })();
  const measure = () => {
    const vv = window.visualViewport;
    const vw = vv && vv.width > 0 ? vv.width : window.innerWidth;
    const vh = vv && vv.height > 0 ? vv.height : window.innerHeight;
    const nw = Math.round(Math.min(vw, 480)), nh = Math.round(vh);
    if (nw > 10 && nh > 10 && !(size.w === nw && size.h === nh)) { size = { w: nw, h: nh }; onResize(); }
  };
  const onResize = () => {
    stage.style.width = size.w + 'px';
    stage.style.height = size.h + 'px';
    const run2 = run;
    if (run2) {
      const fy = run2.py / run2.h;
      run2.w = size.w; run2.h = size.h; run2.py = fy * size.h;
      run2.px = clamp(run2.px, 16, size.w - 16);
      run2.py = clamp(run2.py, 60, size.h - 30);
    }
  };
;
  (() => {
    const dn = (e) => {
      const run2 = run;
      if (!run2) return;
      const k = e.key.toLowerCase();
      if (["arrowleft", "arrowright", "arrowup", "arrowdown", "w", "a", "s", "d", " "].includes(k)) e.preventDefault();
      run2.keys[k] = true;
      if ((k === "p" || k === "escape") && mode === "play") setMode("pause");
    };
    const up = (e) => {
      const run2 = run;
      if (run2) run2.keys[e.key.toLowerCase()] = false;
    };
    window.addEventListener("keydown", dn);
    window.addEventListener("keyup", up);
    
  })();
  const rollDraft = (run2) => {
    const pool = [];
    const tierFor = (l) => (l >= 4 ? "Epic" : l >= 2 ? "Rare" : "Common");
    PRIMARY_IDS.forEach((id) => {
      if (id === run2.primary) {
        if (run2.primaryLv < 5) pool.push({ kind: "primary", id, tier: tierFor(run2.primaryLv), title: PRIMARIES[id].name + " Lv " + (run2.primaryLv + 1), desc: "Upgrade your Primary Mount" });
      } else {
        pool.push({ kind: "primary", id, tier: "Rare", title: PRIMARIES[id].name, desc: "SWAP PRIMARY: replaces " + PRIMARIES[run2.primary].name + " (keeps Lv " + run2.primaryLv + "). " + PRIMARIES[id].desc });
      }
    });
    AUX_IDS.forEach((id) => {
      const l = auxLv(run2, id);
      if (l >= 5) return;
      if (l > 0) { pool.push({ kind: "aux", id, tier: tierFor(l), title: WEAPONS[id].name + " Lv " + (l + 1), desc: WEAPONS[id].desc[l + 1] }); return; }
      const full = run2.aux.length >= run2.auxSlots;
      pool.push({ kind: "aux", id, tier: id === "drones" ? "Common" : "Rare", title: WEAPONS[id].name, desc: (full ? "AUX FULL: tap to choose a slot to replace. " : "New aux weapon. ") + WEAPONS[id].desc[1], full });
    });
    CORE_IDS.forEach((id) => {
      if (id === run2.core) return;
      pool.push({ kind: "core", id, tier: "Epic", title: CORES[id].name, desc: CORES[id].desc + (run2.core ? ". CORE: replaces " + CORES[run2.core].name : ". Fits your Core Module slot") });
    });
    Object.keys(PASSIVES).forEach((id) => {
      const l = run2.pas[id];
      if (l >= 5 && id !== "hull") return;
      pool.push({ kind: "passive", id, tier: l >= 3 ? "Rare" : "Common", title: PASSIVES[id].name, desc: PASSIVES[id].desc });
    });
    const picks = [];
    while (picks.length < 3 && pool.length > 0) {
      const roll = Math.random();
      const want = roll < 0.14 + run2.wave * 0.01 ? "Epic" : roll < 0.45 ? "Rare" : "Common";
      let cands = pool.filter((c2) => c2.tier === want);
      if (cands.length === 0) cands = pool;
      const c = cands[Math.floor(Math.random() * cands.length)];
      picks.push(c);
      pool.splice(pool.indexOf(c), 1);
    }
    return picks;
  };
  let pendingAux = null;
  const startWave = (run2, n) => {
    run2.wave = n;
    run2.waveT = 0;
    run2.spawnT = 0.6;
    run2.spawned = 0;
    run2.clearT = 0;
    run2.clearPhase = "";
    run2.waveHits = 0;
    run2.mortars = []; run2.mines = []; run2.grids = [];
    run2.px = run2.w / 2;
    run2.py = run2.h + 50;
    run2.intro = 0.7;
    run2.drag = null;
    run2.graceT = 2.2;
    run2.eshots = [];
    const bossWave = n % 3 === 0;
    run2.tele = [];
    if (bossWave) {
      run2.mutator = "boss";
      const info = bossInfo(n);
      const prev = 700 + 380 * (n / 3 - 1) + 60 * n;
      const hp = Math.round(prev * BOSSES[info.type].mul * (1 + 0.3 * (info.mk - 1)) * 1.6);
      run2.st.enemiesSpawned++;
      const b = { kind: "boss", btype: info.type, x: run2.w / 2, y: -90, vx: 60, vy: 60, hp, maxHp: hp, r: info.type === "dread" ? 56 : 46, t: 0, ph: 0, fire: 1.6, fire2: 3, fire3: 4, flash: 0, elite: true, score: 1500 * (n / 3), scrap: 40 + 10 * info.mk, dmg: 25, state: "in", st: 0, tx: run2.w / 2, ty: 130, spin: 0 };
      run2.enemies.push(b);
      run2.boss = b;
      run2.bossType = info.type;
      run2.bossMk = info.mk;
      run2.bossLabel = BOSSES[info.type].name + info.label;
      run2.bossPhase = 1;
      run2.teleCd = 4;
      run2.quota = 0;
      if (info.type === "dread") {
        for (const sd of [-1, 1]) {
          const th = Math.round(hp * 0.16);
          run2.enemies.push({ kind: "turret", side: sd, x: b.x + sd * 62, y: b.y + 6, vx: 0, vy: 0, hp: th, maxHp: th, r: 15, t: 0, ph: 0, fire: 2 + (sd > 0 ? 0.8 : 0), flash: 0, elite: false, score: 400, scrap: 6, dmg: 18 });
        }
      }
      run2.banner = "WAVE " + n + "  \u00B7  " + run2.bossLabel;
      run2.bannerSub = BOSSES[info.type].sub + (info.type === "dread" ? " \u00B7 destroy the wing turrets" : info.type === "hive" ? " \u00B7 watch the swarm pods" : " \u00B7 it blinks between anchors");
        } else {
      let mi = Math.floor(Math.random() * MUTS.length);
      if (n === 1) mi = Math.floor(Math.random() * 2);
      if (mi === run2.lastMut) mi = (mi + 1) % MUTS.length;
      run2.lastMut = mi;
      run2.mutIdx = mi;
      run2.mutator = MUTS[mi].id;
      run2.quota = run2.mutator === "swarm" ? 22 + n * 5 : 13 + n * 4;
      run2.flankT = 5;
      run2.astT = 1;
      run2.sideT = 2;
      run2.banner = "WAVE " + n + "  \xB7  " + MUTS[mi].name.toUpperCase();
      run2.bannerSub = MUTS[mi].desc;
    }
    run2.bannerT = 2.4;
  };
  const launch = () => {
    ensureAudio();
    const run2 = newRun(save.ship, save, size.w, size.h);
    run = run2;
    startWave(run2, 1);
    sfx("triangle", 220, 660, 0.3, 0.08);
    setMode("play");
  };
  const endRun = (run2) => {
    const s = save;
    const best = run2.score > s.bestScore;
    const ns = { ...s, scrap: s.scrap + run2.scrap, bestScore: Math.max(s.bestScore, run2.score), bestWave: Math.max(s.bestWave, run2.wave - (run2.clearPhase ? 0 : 1)) };
    const L = { ...freshStats(), ...(s.stats || {}) };
    const R = run2.st;
    for (const k of STAT_KEYS) if (k !== "runs" && k !== "highestWave" && k !== "bestScore") L[k] += R[k] || 0;
    L.runs += 1;
    L.highestWave = Math.max(L.highestWave, R.highestWave, ns.bestWave);
    L.bestScore = Math.max(L.bestScore, Math.floor(run2.score), s.bestScore);
    ns.stats = L;
    commitSave(ns);
    result = ({ wave: run2.wave, score: Math.floor(run2.score), scrap: run2.scrap, best, st: { ...R }, run: run2 });
    setMode("over");
  };
  const finishDraft = (run2) => {
    pendingAux = null;
    sfx("triangle", 440, 880, 0.18, 0.08);
    startWave(run2, run2.wave + 1);
    setMode("play");
  };
  const applyCard = (card) => {
    const run2 = run;
    if (!run2) return;
    ensureAudio();
    if (card.kind === "aux" && auxLv(run2, card.id) === 0 && run2.aux.length >= run2.auxSlots) { pendingAux = card; renderUI(); return; }
    if (card.kind === "primary") {
      if (card.id === run2.primary) run2.primaryLv = Math.min(5, run2.primaryLv + 1);
      else run2.primary = card.id;
    } else if (card.kind === "aux") {
      const a = run2.aux.find((x) => x.id === card.id);
      if (a) a.lv = Math.min(5, a.lv + 1); else run2.aux.push({ id: card.id, lv: 1 });
    } else if (card.kind === "core") {
      run2.core = card.id; recompute(run2);
    } else if (card.id === "hull") {
      run2.pas.hull++;
      run2.baseHull += 12;
      recompute(run2);
      run2.hull = Math.min(run2.maxHull, run2.hull + 30);
    } else if (card.id === "shield") {
      run2.pas.shield++;
      run2.baseShield += 10;
      recompute(run2);
      run2.shield = run2.maxShield;
    } else if (card.id === "magnet") {
      run2.pas.magnet++;
    } else if (card.id === "crit") {
      run2.pas.crit++;
      run2.crit += 0.08;
    }
    finishDraft(run2);
  };
  const replaceAux = (slot) => {
    const run2 = run;
    if (!run2 || !pendingAux) return;
    if (slot >= 0 && slot < run2.aux.length) run2.aux[slot] = { id: pendingAux.id, lv: 1 };
    finishDraft(run2);
  };
  const reroll = () => {
    const run2 = run;
    if (!run2) return;
    if (rerolls > 0) rerolls--;
    else {
      const c = rerollCost(run2);
      if (run2.scrap < c) return;
      run2.scrap -= c; run2.shopRerolls++; spendStat(run2, c);
    }
    pendingAux = null;
    draft = rollDraft(run2);
    sfx("square", 300, 600, 0.12, 0.05);
    renderUI();
  };
  const spendStat = (run2, c) => { run2.st.scrapSpent += c; run2.st.shopPurchases++; };
  const buyCap = () => {
    const run2 = run; if (!run2) return;
    const c = capCost(run2);
    if (run2.scrap < c || run2.shield >= run2.maxShield) return;
    run2.scrap -= c; run2.shopBuys.cap = (run2.shopBuys.cap || 0) + 1; spendStat(run2, c);
    run2.shield = Math.min(run2.maxShield, run2.shield + Math.round(run2.maxShield * 0.6));
    sfx("sine", 700, 1400, 0.2, 0.07);
    renderUI();
  };
  const buyCharge = () => {
    const run2 = run; if (!run2) return;
    const c = chargeCost(run2);
    if (run2.scrap < c || (run2.overcharge || 0) >= 3) return;
    run2.scrap -= c; run2.shopBuys.charge = (run2.shopBuys.charge || 0) + 1; run2.overcharge = (run2.overcharge || 0) + 1; spendStat(run2, c);
    run2.crit += 0.06;
    sfx("sawtooth", 300, 1400, 0.3, 0.06);
    renderUI();
  };
  const buyPatch = () => {
    const run2 = run; if (!run2) return;
    const c = patchCost(run2);
    if (run2.scrap < c || run2.hull >= run2.maxHull) return;
    run2.scrap -= c; run2.shopBuys.patch++; spendStat(run2, c);
    run2.hull = Math.min(run2.maxHull, run2.hull + Math.round(run2.maxHull * 0.3));
    sfx("sine", 500, 900, 0.2, 0.07);
    renderUI();
  };
  const buyOver = () => {
    const run2 = run; if (!run2) return;
    const c = overCost(run2);
    if (run2.scrap < c || run2.dmgBoost >= 5) return;
    run2.scrap -= c; run2.shopBuys.over++; run2.dmgBoost++; spendStat(run2, c);
    sfx("sawtooth", 400, 1200, 0.25, 0.06);
    renderUI();
  };
  const burst = (run2, x, y, color, n, spd, life, size2) => {
    for (let i = 0; i < n; i++) {
      if (run2.parts.length > 80) break;
      const a = Math.random() * TAU;
      const s = rnd(spd * 0.3, spd);
      run2.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life, max: life, size: rnd(size2 * 0.5, size2), color, kind: Math.random() < 0.3 ? "spark" : "dot" });
    }
  };
  const pop = (run2, x, y, text, color, size2) => {
    if (run2.pops.length > 40) run2.pops.shift();
    run2.pops.push({ x, y, text, color, life: 0.9, size: size2 });
  };
  const scrapMul = (run2) => (1 + 0.1 * save.tech.scrap) * (run2.mutator === "bounty" ? 1.4 : 1) * (run2.core === "salvage" ? 1.5 : 1);
  const auxLv = (run2, id) => { const a = run2.aux.find((x) => x.id === id); return a ? a.lv : 0; };
  const rateMulOf = (run2) => (1 + 0.06 * save.tech.rate) * (run2.core === "overclock" ? 1.3 : 1) * (run2.core === "aegis" ? 0.85 : 1) * (run2.pu.overdrive > 0 ? 1.75 : 1);
  const recompute = (run2) => {
    const hullFrac = run2.hull / Math.max(1, run2.maxHull);
    let mh = run2.baseHull;
    if (run2.core === "glass") mh *= 0.75;
    if (run2.core === "salvage") mh *= 0.85;
    run2.maxHull = Math.max(10, Math.round(mh));
    run2.hull = Math.min(run2.maxHull, Math.max(1, Math.round(run2.maxHull * hullFrac)));
    let ms = run2.baseShield;
    if (run2.core === "aegis") ms *= 1.6;
    if (run2.core === "overclock") ms *= 0.7;
    run2.maxShield = Math.round(ms);
    run2.shield = Math.min(run2.shield, run2.maxShield);
    run2.speed = run2.baseSpeed * (run2.core === "overclock" ? 1.3 : 1);
    run2.regen = SHIPS[run2.ship].regen * (1 + 0.15 * save.tech.regen) * (run2.core === "aegis" ? 1.5 : 1);
  };
  const rerollCost = (run2) => 12 + 6 * run2.shopRerolls + 2 * run2.wave;
  const patchCost = (run2) => 20 + 6 * run2.wave + 8 * run2.shopBuys.patch;
  const overCost = (run2) => 26 + 7 * run2.wave + 14 * run2.shopBuys.over;
  const capCost = (run2) => 18 + 5 * run2.wave + 6 * (run2.shopBuys.cap || 0);
  const chargeCost = (run2) => 40 + 10 * run2.wave + 20 * (run2.shopBuys.charge || 0);
  const dropScrap = (run2, x, y, amount) => {
    let left = Math.round(amount * scrapMul(run2) * 0.5);
    if (left <= 0) { if (Math.random() < amount * scrapMul(run2) * 0.5) left = 1; else return; }
    while (left > 0) {
      const v = Math.min(left, left > 6 ? 5 : left);
      left -= v;
      run2.scraps.push({ x: x + rnd(-8, 8), y: y + rnd(-8, 8), vx: rnd(-50, 50), vy: rnd(-60, 10), v });
    }
  };
  const killEnemy = (run2, e) => {
    const big = e.kind === "boss" || e.kind === "elite" || e.kind === "gunship" || e.kind === "splitter";
    const col = e.kind === "asteroid" ? "#b9ad9c" : e.kind === "boss" ? "#ff7bd5" : "#ffb347";
    burst(run2, e.x, e.y, col, big ? 26 : 12, big ? 220 : 150, big ? 0.8 : 0.5, big ? 5 : 3.5);
    run2.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.35, max: 0.35, size: e.r * (big ? 3 : 2.2), color: "#fff1c9", kind: "ring" });
    run2.shake = Math.min(14, run2.shake + (e.kind === "boss" ? 14 : big ? 6 : 2.5));
    run2.score += e.score;
    if (e.kind !== "asteroid" && e.kind !== "turret") run2.st.enemiesKilled++;
    if (e.kind === "boss") run2.st.bossesDefeated++;
    if (e.kind !== "asteroid" || Math.random() < 0.5) dropScrap(run2, e.x, e.y, e.scrap);
    if (e.kind !== "asteroid" && e.kind !== "boss" && e.kind !== "turret" && e.kind !== "pod") {
      const elite = e.kind === "elite" || e.kind === "sdrone";
      if ((elite || Math.random() < 0.13) && run2.pups.length < 6) {
        const k = PUP_IDS[Math.floor(Math.random() * PUP_IDS.length)];
        run2.pups.push({ x: e.x, y: e.y, vy: 55, kind: k, t: 0 });
      }
    }
    if (e.kind === "splitter") {
      for (let k = 0; k < 2; k++) run2.enemies.push(mkEnemy(run2, "frag", e.x + (k === 0 ? -10 : 10), e.y, k === 0 ? -60 : 60));
    }
    if (e.kind === "asteroid" && e.r > 20) {
      for (let k = 0; k < 2; k++) {
        const f = mkEnemy(run2, "asteroid", e.x, e.y, rnd(-70, 70));
        f.r = e.r * 0.55;
        f.hp = f.maxHp = 8;
        f.vy = rnd(60, 110);
        run2.enemies.push(f);
      }
    }
    if (e.kind === "turret" && run2.boss) { pop(run2, e.x, e.y - 20, "TURRET DOWN", "#ffd23f", 13); }
    if (e.kind === "boss") {
      run2.boss = null;
      run2.tele = [];
      for (const o of run2.enemies) if (o.kind === "turret") o.hp = 0;
      const bonus = 25 * save.tech.salvage;
      if (bonus > 0) {
        dropScrap(run2, e.x, e.y, bonus / scrapMul(run2));
        pop(run2, e.x, e.y - 40, "BOSS SALVAGE +" + bonus, "#ffd23f", 16);
      }
      run2.eshots = [];
      sfx("boom", 900, 60, 1.1, 0.35);
    } else {
      sfx("boom", big ? 700 : 1100, 80, big ? 0.45 : 0.22, big ? 0.18 : 0.08);
    }
  };
  const damageEnemy = (run2, e, dmg, crit) => {
    if (e.hp <= 0) return;
    run2.st.damageDealt += Math.min(dmg, e.hp + (e.shieldHp || 0));
    if (e.shieldHp > 0) {
      const a = Math.min(e.shieldHp, dmg);
      e.shieldHp -= a; dmg -= a; e.flash = 0.08;
      if (e.shieldHp <= 0) { pop(run2, e.x, e.y + e.r + 12, "SHIELD DOWN", "#9fd8ff", 11); burst(run2, e.x, e.y + e.r * 0.6, "#9fd8ff", 10, 140, 0.4, 3); }
      if (dmg <= 0) return;
    }
    e.hp -= dmg;
    e.flash = 0.08;
    if (crit) pop(run2, e.x + rnd(-6, 6), e.y - e.r, "CRIT " + Math.round(dmg), "#ffe066", 13);
    if (e.hp <= 0) killEnemy(run2, e);
    else if (Math.random() < 0.5) sfx("hit", 2400, 900, 0.05, 0.025);
  };
  const rollDmg = (run2, base) => {
    const crit = Math.random() < run2.crit;
    const d = base * (1 + 0.08 * save.tech.fire) * (1 + 0.1 * run2.dmgBoost) * (run2.core === "glass" ? 1.4 : 1) * (crit ? run2.critMul : 1) * (1 + 0.05 * (run2.overcharge || 0));
    return { d, crit };
  };
  function mkEnemy(run2, kind, x, y, vx) {
    const n = run2.wave;
    const hpS = 1 + 0.27 * (n - 1) + 0.012 * (n - 1) * (n - 1);
    const base = { kind, x, y, vx, vy: 70, hp: 10, maxHp: 10, r: 12, t: 0, ph: Math.random() * TAU, fire: rnd(1, 2.5), flash: 0, elite: false, score: 50, scrap: 1, dmg: 12 };
    switch (kind) {
      case "scout":
        base.hp = 12 * hpS;
        base.vy = rnd(110, 150) + n * 3;
        base.r = 11;
        base.score = 40;
        break;
      case "weaver":
        base.hp = 22 * hpS;
        base.vy = 70 + n * 2;
        base.r = 13;
        base.score = 70;
        base.scrap = 2;
        break;
      case "gunship":
        base.hp = 60 * hpS;
        base.vy = 40;
        base.r = 20;
        base.score = 150;
        base.scrap = 3;
        base.dmg = 16;
        if (n >= 3 && Math.random() < 0.45) { base.shielded = true; base.shieldHp = Math.round(base.hp * 0.6); }
        break;
      case "sniper":
        base.hp = 26 * hpS;
        base.vy = 70;
        base.r = 13;
        base.score = 120;
        base.scrap = 3;
        base.elite = false;
        base.aim = 0;
        base.aimAng = Math.PI / 2;
        base.fire = rnd(1.2, 2.2);
        break;
      case "sdrone":
        base.hp = 16 * hpS;
        base.vy = 60;
        base.r = 11;
        base.score = 90;
        base.scrap = 3;
        base.elite = true;
        base.dmg = 10;
        break;
      case "pod":
        base.hp = 14 * hpS;
        base.vy = 120;
        base.r = 10;
        base.score = 30;
        base.scrap = 1;
        base.dmg = 12;
        break;
      case "splitter":
        base.hp = 45 * hpS;
        base.vy = 55;
        base.r = 16;
        base.score = 110;
        base.scrap = 2;
        break;
      case "frag":
        base.hp = 10 * hpS;
        base.vy = 95;
        base.r = 8;
        base.score = 25;
        base.dmg = 8;
        break;
      case "elite":
        base.hp = 130 * hpS;
        base.vy = 38;
        base.r = 20;
        base.score = 300;
        base.scrap = 6;
        base.elite = true;
        base.dmg = 20;
        break;
      case "asteroid":
        base.hp = 30 * hpS;
        base.vy = rnd(50, 90);
        base.r = rnd(22, 32);
        base.score = 30;
        base.scrap = 1;
        base.dmg = 18;
        break;
      case "side":
        base.hp = 18 * hpS;
        base.vy = 0;
        base.r = 12;
        base.score = 60;
        base.scrap = 2;
        break;
      default:
        break;
    }
    base.maxHp = base.hp;
    if (kind !== "asteroid" && kind !== "turret") run2.st.enemiesSpawned++;
    return base;
  }
  const spawnOne = (run2) => {
    const n = run2.wave;
    const roll = Math.random();
    let kind = "scout";
    if (n >= 4 && roll < 0.16) kind = "splitter";
    else if (n >= 2 && roll < 0.34) kind = "gunship";
    else if (roll < 0.64) kind = "weaver";
    if (run2.mutator === "swarm" && Math.random() < 0.6) kind = "scout";
    if (n >= 2 && Math.random() < 0.22 && kind !== "gunship") {
      // flanking pair: two scouts diving in from opposite edges
      const yl = rnd(-40, -10);
      const a1 = mkEnemy(run2, "scout", 20, yl, 70); a1.flank = 1;
      const a2 = mkEnemy(run2, "scout", run2.w - 20, yl - 20, -70); a2.flank = -1;
      run2.enemies.push(a1, a2);
    } else {
      const e = mkEnemy(run2, kind, rnd(30, run2.w - 30), -30, 0);
      if (run2.mutator === "swarm") e.vy *= 1.2;
      run2.enemies.push(e);
    }
    if (n >= 3 && run2.spawned % 5 === 4) run2.enemies.push(mkEnemy(run2, "sniper", rnd(50, run2.w - 50), -40, 0));
    if (run2.mutator === "elite" && run2.spawned % 4 === 3) run2.enemies.push(mkEnemy(run2, "elite", rnd(50, run2.w - 50), -60, 0));
  };
  const eShotSpd = (run2, base) => base * (1.22 + Math.min(0.4, run2.wave * 0.035));
  const eShoot = (run2, x, y, ang, spd, dmg) => {
    if (run2.eshots.length > 260) return;
    run2.eshots.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 4.5, dmg: Math.round(dmg * 1.25) });
  };
  const aim = (run2, x, y) => Math.atan2(run2.py - y, run2.px - x);
  const hurtPlayer = (run2, dmg) => {
    if (run2.inv > 0 || run2.dead) return;
    if (run2.pu.aegis > 0) return;
    if (run2.clearPhase) return;
    let d = dmg;
    run2.st.hitsTaken++; run2.waveHits++;
    const hadShield = run2.shield > 0;
    if (run2.shield > 0) {
      const a = Math.min(run2.shield, d);
      run2.shield -= a;
      d -= a;
    }
    if (hadShield) { run2.st.shieldHits++; run2.shieldFlash = 0.35; }
    if (hadShield && run2.shield <= 0) {
      run2.parts.push({ x: run2.px, y: run2.py, vx: 0, vy: 0, life: 0.45, max: 0.45, size: 60, color: "#7fe3ff", kind: "ring" });
      burst(run2, run2.px, run2.py, "#7fe3ff", 16, 200, 0.45, 3);
      pop(run2, run2.px, run2.py - 44, "SHIELD DOWN", "#7fe3ff", 14);
      sfx("sine", 1800, 300, 0.35, 0.12);
    }
    if (d > 0) { run2.st.hullHits++; run2.hullFlash = 0.4; run2.vignette = 0.55; }
    run2.hull -= d;
    run2.inv = 0.9;
    run2.regenDelay = 5.0;
    run2.shake = Math.min(16, run2.shake + 9);
    burst(run2, run2.px, run2.py, "#ff4d6d", 14, 160, 0.4, 3);
    sfx("boom", 500, 90, 0.35, 0.2);
    if (run2.hull <= 0) {
      run2.hull = 0;
      run2.dead = true;
      burst(run2, run2.px, run2.py, "#ffb347", 50, 280, 1.2, 6);
      run2.parts.push({ x: run2.px, y: run2.py, vx: 0, vy: 0, life: 0.6, max: 0.6, size: 90, color: "#ffffff", kind: "ring" });
      run2.shake = 18;
      sfx("boom", 1200, 40, 1.3, 0.4);
      endRun(run2);
    }
  };
  const beamLine = (run2, tl, dmg, r) => {
    for (let d = 0; d < 1200; d += 34) {
      const bx = tl.x + Math.cos(tl.ang) * d, by = tl.y + Math.sin(tl.ang) * d;
      if (bx < -20 || bx > run2.w + 20 || by > run2.h + 20 || by < -20) break;
      run2.eshots.push({ x: bx, y: by, vx: Math.cos(tl.ang) * 230, vy: Math.sin(tl.ang) * 230, r: 6, dmg: dmg });
    }
    run2.shake = Math.min(14, run2.shake + 6);
    sfx("sawtooth", 600, 80, 0.4, 0.14);
  };
  const updateTeles = (run2, dt) => {
    for (const tl of run2.tele) {
      if (tl.follow && tl.follow.hp > 0) { tl.x = tl.follow.x + (tl.ox || 0); tl.y = tl.follow.y + (tl.oy || 0); }
      tl.t -= dt;
      if (tl.track && tl.t > tl.lock) tl.ang = aim(run2, tl.x, tl.y);
      if (tl.t <= 0 && !tl.fired) {
        tl.fired = true;
        if (tl.sweep) {
          // sweep beam is handled by the boss
        } else if (tl.lance) {
          // fast piercing lance: a burst of quick bolts along the sightline
          for (let k = 0; k < 3; k++) run2.eshots.push({ x: tl.x, y: tl.y, vx: Math.cos(tl.ang) * (620 + k * 40), vy: Math.sin(tl.ang) * (620 + k * 40), r: 6, dmg: 20 });
          sfx("sawtooth", 1400, 200, 0.3, 0.1);
        } else beamLine(run2, tl, 22, 7);
      }
    }
    run2.tele = run2.tele.filter((tl) => tl.sweep ? true : tl.t > -0.12);
  };
  const PHASE_CALL = {
    dread: ["", "PHASE 2 \u2014 SIEGE BEAMS & MORTARS", "PHASE 3 \u2014 OVERLOAD"],
    hive: ["", "PHASE 2 \u2014 DASH MINES & NEEDLES", "PHASE 3 \u2014 OVERLOAD"],
    prism: ["", "PHASE 2 \u2014 PRISM GRID & SHARDS", "PHASE 3 \u2014 OVERLOAD"],
  };
  const PHASE_SUB = {
    dread: ["", "Dodge the sweeping beams, keep moving from mortar blasts", "Everything at once"],
    hive: ["", "Dash strafes drop mine walls; needles are aimed at you", "Everything at once"],
    prism: ["", "Laser grid sweeps the field; shard rings expand", "Everything at once"],
  };
  const mortar = (run2, x, y, tx, ty, t) => { run2.mortars.push({ x, y, sx: x, sy: y, tx, ty, t, T: t }); };
  const updateHazards = (run2, dt) => {
    for (const m of run2.mortars) {
      m.t -= dt;
      const k = 1 - Math.max(0, m.t) / m.T;
      m.x = m.sx + (m.tx - m.sx) * k; m.y = m.sy + (m.ty - m.sy) * k;
      if (m.t <= 0 && !m.done) {
        m.done = true;
        burst(run2, m.tx, m.ty, "#ffb347", 14, 180, 0.45, 4);
        run2.parts.push({ x: m.tx, y: m.ty, vx: 0, vy: 0, life: 0.3, max: 0.3, size: 46, color: "#ffb347", kind: "ring" });
        const n = 8;
        for (let q = 0; q < n; q++) eShoot(run2, m.tx, m.ty, q * TAU / n + 0.2, eShotSpd(run2, 170), 12);
        if (dist2(m.tx, m.ty, run2.px, run2.py) < 46 * 46) hurtPlayer(run2, 20);
        sfx("boom", 400, 80, 0.3, 0.12);
      }
    }
    run2.mortars = run2.mortars.filter((m) => !m.done);
    for (const m of run2.mines) {
      m.life -= dt;
      m.arm = Math.max(0, (m.arm || 0) - dt);
      if (m.arm <= 0 && dist2(m.x, m.y, run2.px, run2.py) < (m.r + run2.hitR + 4) * (m.r + run2.hitR + 4)) { hurtPlayer(run2, 16); m.life = 0; burst(run2, m.x, m.y, "#b6ff4d", 8, 120, 0.3, 3); }
    }
    run2.mines = run2.mines.filter((m) => m.life > 0);
    for (const g of run2.grids) {
      g.t += dt;
      if (g.t > g.warn) {
        const pos = g.p0 + g.dir * g.spd * (g.t - g.warn);
        g.pos = pos;
        const d = g.horiz ? Math.abs(run2.py - pos) : Math.abs(run2.px - pos);
        if (d < g.w / 2 + run2.hitR) hurtPlayer(run2, 18);
        if (g.horiz ? (pos < -20 || pos > run2.h + 20) : (pos < -20 || pos > run2.w + 20)) g.dead = true;
      }
    }
    run2.grids = run2.grids.filter((g) => !g.dead);
  };
  const updateBoss = (run2, b, dt) => {
    const frac = b.hp / b.maxHp;
    const phase = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
    const mkb = 1 + 0.12 * (run2.bossMk - 1);
    if (phase !== run2.bossPhase) {
      run2.bossPhase = phase;
      run2.banner = PHASE_CALL[b.btype][phase - 1];
      run2.bannerSub = PHASE_SUB[b.btype][phase - 1];
      run2.bannerT = 2.2;
      run2.tele = [];
      b.fire = 0.8; b.fire2 = 1.4; b.fire3 = 1.8; b.fire4 = 2.2; b.sweepT = 0;
      sfx("sawtooth", 300, 900, 0.4, 0.08);
    }
    if (b.y < 125 && b.state === "in") { b.y += 60 * dt; if (b.y >= 125) b.state = "fight"; return; }
    const spd = eShotSpd(run2, 185 + run2.wave * 5) * mkb;
    const useP1 = phase === 1 || phase === 3;
    const useP2 = phase === 2 || phase === 3;
    const fast = phase === 3 ? 0.75 : 1;
    b.spin += dt * (0.6 + phase * 0.25);
    if (b.btype === "dread") {
      b.x += b.vx * dt * (phase === 3 ? 1.4 : 1) * (b.sweeping ? 0.2 : 1);
      if (b.x < 95) { b.x = 95; b.vx = Math.abs(b.vx); }
      if (b.x > run2.w - 95) { b.x = run2.w - 95; b.vx = -Math.abs(b.vx); }
      b.y = 125 + Math.sin(b.t * 0.8) * 10;
      // P1: rotating radial rings + aimed fan (turrets fire broadsides themselves)
      if (useP1) {
        b.fire -= dt;
        if (b.fire <= 0) {
          b.alt = (b.alt || 0) + 1;
          if (b.alt % 2 === 1) {
            const n = 14 + phase * 2;
            for (let k = 0; k < n; k++) eShoot(run2, b.x, b.y + 10, b.spin + k * TAU / n, spd * 0.8, 11);
            b.fire = 1.35 * fast;
          } else {
            const a = aim(run2, b.x, b.y + 20);
            for (let k = -2; k <= 2; k++) eShoot(run2, b.x, b.y + 26, a + k * 0.18, spd, 12);
            b.fire = 1.3 * fast;
          }
        }
      }
      // P2: sweeping dual siege beams + aimed plasma mortar clusters
      if (useP2) {
        run2.teleCd -= dt;
        if (!b.sweeping && run2.teleCd <= 0) {
          b.sweeping = true; b.sweepT = 0;
          const fromLeft = Math.random() < 0.5;
          b.sw0 = fromLeft ? Math.PI / 2 - 0.75 : Math.PI / 2 + 0.75;
          b.sw1 = fromLeft ? Math.PI / 2 + 0.75 : Math.PI / 2 - 0.75;
          run2.tele.push({ x: b.x - 34, y: b.y + 24, ox: -34, oy: 24, follow: b, ang: b.sw0, w: 34, t: 1.0, lock: 0, track: false, sweep: true });
          run2.tele.push({ x: b.x + 34, y: b.y + 24, ox: 34, oy: 24, follow: b, ang: b.sw0, w: 34, t: 1.0, lock: 0, track: false, sweep: true });
          run2.teleCd = 99;
          sfx("sine", 700, 1400, 0.6, 0.05);
        }
        if (b.sweeping && b.sweepT >= 0) {
          // telegraphs follow the sweep start
          const tl = run2.tele.filter((t) => t.sweep);
          if (tl.length && tl[0].fired) {
            b.sweepT += dt;
            const k = Math.min(1, b.sweepT / 1.6);
            const ang = b.sw0 + (b.sw1 - b.sw0) * k;
            b.beamAng = ang;
            for (const sd of [-1, 1]) {
              const bx = b.x + sd * 34, by = b.y + 24;
              // distance from player to beam ray
              const vx = Math.cos(ang), vy = Math.sin(ang);
              const rx = run2.px - bx, ry = run2.py - by;
              const along = rx * vx + ry * vy;
              const perp = Math.abs(rx * vy - ry * vx);
              if (along > 0 && perp < 17 + run2.hitR) hurtPlayer(run2, 22);
            }
            if (k >= 1) { b.sweeping = false; b.sweepT = -1; run2.teleCd = (phase === 3 ? 2.6 : 3.6); run2.tele = run2.tele.filter((t) => !t.sweep); }
          }
        }
        b.fire2 -= dt;
        if (b.fire2 <= 0) {
          b.fire2 = (phase === 3 ? 2.4 : 3.0);
          const px = run2.px, py = run2.py;
          const lead = run2.drag ? 0 : 0;
          for (let k = 0; k < 3; k++) mortar(run2, b.x, b.y + 20, clamp(px + (k - 1) * 70 + lead, 20, run2.w - 20), clamp(py + (k === 1 ? 0 : 30), 60, run2.h - 40), 1.25 + k * 0.12);
          pop(run2, b.x, b.y + 60, "MORTARS", "#ffb347", 12);
        }
      }
    } else if (b.btype === "hive") {
      b.st -= dt;
      if (b.state === "fight") {
        b.x += b.vx * dt * 0.8;
        if (b.x < 80) { b.x = 80; b.vx = Math.abs(b.vx); }
        if (b.x > run2.w - 80) { b.x = run2.w - 80; b.vx = -Math.abs(b.vx); }
        b.y = 130 + Math.sin(b.t * 1.3) * 16;
        if (useP2 && b.st <= 0) { b.state = "dash"; b.tx = b.x < run2.w / 2 ? run2.w - 70 : 70; b.st = 0; b.mineDrop = 0; b.dashRow = (b.dashRow || 0) + 1; pop(run2, b.x, b.y + 50, "DASH", "#b6ff4d", 12); }
      } else if (b.state === "dash") {
        const dx = b.tx - b.x;
        const prevX = b.x;
        b.x += Math.sign(dx) * Math.min(Math.abs(dx), 560 * dt);
        b.y = 130 + Math.sin(b.t * 1.3) * 16;
        // staggered mine wall left behind along the dash
        b.mineDrop = (b.mineDrop || 0) + Math.abs(b.x - prevX);
        if (b.mineDrop > 26 && run2.mines.length < 70) {
          b.mineDrop = 0;
          const row = Math.floor(b.x / 52) % 2;
          const my = run2.h * (row ? 0.5 : 0.68) + rnd(-10, 10);
          run2.mines.push({ x: b.x, y: my, r: 9, life: 7, arm: 0.6 });
          if (run2.mines.length < 70) run2.mines.push({ x: b.x + 26, y: my + (row ? 70 : -70), r: 9, life: 7, arm: 0.6 });
        }
        if (Math.random() < 0.6 && run2.parts.length < 80) run2.parts.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 0.25, max: 0.25, size: 10, color: "#b6ff4d", kind: "dot" });
        if (Math.abs(dx) < 4) {
          b.state = "fight"; b.st = phase === 3 ? 2.4 : 3.0;
          const a = aim(run2, b.x, b.y);
          for (let k = -3; k <= 3; k++) eShoot(run2, b.x, b.y + 20, a + k * 0.14, spd * 1.25, 12);
        }
      }
      // P1: twin counter-rotating bio-spirals
      if (useP1 && b.state !== "dash") {
        b.fire -= dt;
        if (b.fire <= 0) {
          for (let k = 0; k < 2; k++) { const a = b.spin * 1.8 + k * Math.PI; eShoot(run2, b.x, b.y + 8, a, spd * 0.85, 11); eShoot(run2, b.x, b.y + 8, -a, spd * 0.85, 11); }
          b.fire = phase === 3 ? 0.1 : 0.12;
        }
      }
      // P1: swarm pods
      if (useP1) {
        b.fire2 -= dt;
        if (b.fire2 <= 0) {
          b.fire2 = phase === 3 ? 5.0 : 6.0;
          const pods = phase === 3 ? 2 : 1;
          for (let k = 0; k < pods; k++) { const p = mkEnemy(run2, "pod", b.x + (k - (pods - 1) / 2) * 40, b.y + 30, rnd(-40, 40)); run2.enemies.push(p); }
          pop(run2, b.x, b.y + 50, "SWARM POD", "#b6ff4d", 12);
        }
      }
      // P2: aimed needle fans between dashes
      if (useP2 && b.state !== "dash") {
        b.fire3 -= dt;
        if (b.fire3 <= 0) {
          b.fire3 = phase === 3 ? 1.6 : 1.9;
          const a = aim(run2, b.x, b.y);
          for (let k = -3; k <= 3; k++) run2.eshots.push({ x: b.x, y: b.y + 20, vx: Math.cos(a + k * 0.11) * spd * 1.45, vy: Math.sin(a + k * 0.11) * spd * 1.45, r: 3.5, dmg: 15, needle: true });
          sfx("sawtooth", 1600, 500, 0.15, 0.05);
        }
      }
    } else {
      // prism
      b.st -= dt;
      if (b.state === "fight" && b.st <= 0 && useP1) {
        b.state = "blink"; b.st = 0.5;
        const anchors = [[run2.w * 0.22, 120], [run2.w * 0.5, 160], [run2.w * 0.78, 120], [run2.w * 0.35, 200], [run2.w * 0.65, 200]];
        const an = anchors[Math.floor(Math.random() * anchors.length)];
        b.tx = an[0]; b.ty = an[1];
        burst(run2, b.x, b.y, "#7fd4ff", 12, 150, 0.4, 3);
        sfx("sine", 1600, 400, 0.3, 0.05);
      } else if (b.state === "blink") {
        if (b.st <= 0) {
          b.x = b.tx; b.y = b.ty; b.state = "fight"; b.st = phase === 3 ? 1.7 : 2.8;
          burst(run2, b.x, b.y, "#7fd4ff", 12, 150, 0.4, 3);
          const n = 10;
          for (let k = 0; k < n; k++) { const a = k * TAU / n + Math.PI / n; eShoot(run2, b.x, b.y, a, spd * 1.25, 11); }
        }
      } else if (b.state === "fight") {
        b.x += Math.sin(b.t * 1.1) * 20 * dt;
        if (b.st <= 0) b.st = 1;
      }
      if (b.state !== "blink") {
        // P1: telegraphed rail lances
        if (useP1) {
          run2.teleCd -= dt;
          if (run2.teleCd <= 0) {
            run2.tele.push({ x: b.x, y: b.y, follow: b, ang: aim(run2, b.x, b.y), w: 18, t: 0.95, lock: 0.3, track: true, lance: true });
            if (phase === 3) run2.tele.push({ x: b.x, y: b.y, follow: b, ang: aim(run2, b.x, b.y) + 0.35, w: 14, t: 1.15, lock: 0.3, track: false, lance: true });
            run2.teleCd = phase === 3 ? 1.5 : 2.3;
            sfx("sine", 1200, 1800, 0.3, 0.03);
          }
        }
        // P2: crisscrossing prism laser-grid beams + expanding refracting shard rings
        if (useP2) {
          b.fire2 -= dt;
          if (b.fire2 <= 0) {
            b.fire2 = phase === 3 ? 3.2 : 3.8;
            b.gridAlt = (b.gridAlt || 0) + 1;
            if (b.gridAlt % 2 === 1) {
              run2.grids.push({ horiz: true, p0: 70, dir: 1, spd: 150 * mkb, t: 0, warn: 0.9, w: 14, pos: 70 });
              run2.grids.push({ horiz: false, p0: run2.w - 10, dir: -1, spd: 120 * mkb, t: 0, warn: 0.9, w: 14, pos: run2.w - 10 });
            } else {
              run2.grids.push({ horiz: true, p0: run2.h - 40, dir: -1, spd: 150 * mkb, t: 0, warn: 0.9, w: 14, pos: run2.h - 40 });
              run2.grids.push({ horiz: false, p0: 10, dir: 1, spd: 120 * mkb, t: 0, warn: 0.9, w: 14, pos: 10 });
            }
            pop(run2, b.x, b.y + 56, "PRISM GRID", "#c79bff", 12);
            sfx("sine", 900, 1600, 0.5, 0.05);
          }
          b.fire3 -= dt;
          if (b.fire3 <= 0) {
            b.fire3 = phase === 3 ? 2.6 : 3.2;
            b.shardA = (b.shardA || 0) + 0.35;
            const n = 16;
            for (let k = 0; k < n; k++) { if (k % 8 === 3) continue; eShoot(run2, b.x, b.y, b.shardA + k * TAU / n, spd * 0.7, 11); }
            for (let k = 0; k < n; k++) { if (k % 8 === 6) continue; eShoot(run2, b.x, b.y, -b.shardA + k * TAU / n, spd * 0.5, 11); }
          }
        }
      }
    }
  };
  const fireWeapons = (run2, dt) => {
    const rateMul = rateMulOf(run2);

    run2.fireCd -= dt;
    if (run2.fireCd <= 0) {
      const l = run2.primaryLv;
      const P = run2.primary;
      let iv = P === "twin" ? 0.15 : P === "spread" ? 0.3 : 0.62;
      if (l >= 4) iv *= 0.78;
      run2.fireCd = iv / rateMul;
      const extra = (l >= 2 ? 1 : 0) + (l >= 5 ? 1 : 0);
      if (P === "prail") {
        const beams = 1 + (l >= 3 ? 1 : 0) + (l >= 5 ? 1 : 0);
        const wdt = l >= 2 ? 24 : 16;
        for (let k = 0; k < beams; k++) {
          const bx = beams === 1 ? run2.px : run2.px + (k - (beams - 1) / 2) * 34;
          run2.beams.push({ x: bx, w: wdt, t: 0.22 });
          for (const e of run2.enemies) {
            if (e.hp > 0 && e.y < run2.py && Math.abs(e.x - bx) < wdt / 2 + e.r * 0.7) {
              const r = rollDmg(run2, 34 * (1 + (l >= 3 ? 0.3 : 0) + (l >= 4 ? 0.2 : 0)));
              damageEnemy(run2, e, r.d, r.crit);
            }
          }
        }
        sfx("sawtooth", 1800, 200, 0.22, 0.06);
      } else {
        const dmgBase = (P === "spread" ? 9 : 7) * (1 + (l >= 3 ? 0.25 : 0) + (l >= 5 ? 0.3 : 0)) * (P === "twin" ? 1 : 1);
        const shots = [];
        if (P === "twin") { shots.push({ dx: -6, ang: 0 }, { dx: 6, ang: 0 }); }
        else { shots.push({ dx: 0, ang: 0 }, { dx: -10, ang: -0.22 }, { dx: 10, ang: 0.22 }); if (l >= 2) shots.push({ dx: -16, ang: -0.42 }, { dx: 16, ang: 0.42 }); }
        for (let k = 0; k < (P === "twin" ? extra : Math.max(0, extra - 1)); k++) {
          const sg = k === 0 ? -1 : 1;
          shots.push({ dx: sg * 14, ang: sg * 0.1 * (k + 1) });
        }
        for (const sh of shots) {
          const r = rollDmg(run2, dmgBase * (P === "twin" && run2.ship === "viper" ? 1 : 1));
          if (P === "twin" && run2.ship === "viper" && Math.random() < 0.0) r.crit = r.crit;
          const a = -Math.PI / 2 + sh.ang;
          run2.pshots.push({ x: run2.px + sh.dx, y: run2.py - 16, vx: Math.cos(a) * 640, vy: Math.sin(a) * 640, dmg: r.d, r: P === "spread" ? 4.2 : 3.5, pierce: 0, crit: r.crit, gold: run2.pu.overdrive > 0 });
        }
        sfx("square", P === "spread" ? 320 : 620, 180, 0.05, 0.022);
      }
    }
    if (auxLv(run2, "missiles") > 0) {
      run2.misCd -= dt;
      if (run2.misCd <= 0) {
        const l = auxLv(run2, "missiles");
        run2.misCd = 1.7 / rateMul;
        const n = l >= 5 ? 5 : l >= 4 ? 4 : l >= 2 ? 3 : 2;
        for (let k = 0; k < n; k++) {
          const a = -Math.PI / 2 + (k - (n - 1) / 2) * 0.5;
          const r = rollDmg(run2, 16 * (1 + (l >= 3 ? 0.4 : 0) + (l >= 5 ? 0.4 : 0)) * run2.blastMul);
          run2.missiles.push({ x: run2.px, y: run2.py - 8, vx: Math.cos(a) * 230, vy: Math.sin(a) * 230, life: 3, dmg: r.d, trail: 0 });
        }
        sfx("sawtooth", 200, 500, 0.15, 0.03);
      }
    }
    if (auxLv(run2, "arc") > 0) {
      run2.arcCd -= dt;
      if (run2.arcCd <= 0) {
        const l = auxLv(run2, "arc");
        run2.arcCd = 1.5 / rateMul;
        const chains = l >= 5 ? 6 : l >= 3 ? 4 : l >= 2 ? 3 : 2;
        let from = { x: run2.px, y: run2.py - 10 };
        const hit = [];
        const pts = [from.x, from.y];
        let range = 230;
        for (let k = 0; k < chains; k++) {
          let best = null;
          let bd = range * range;
          for (const e of run2.enemies) {
            if (e.hp <= 0 || hit.includes(e)) continue;
            const d = dist2(from.x, from.y, e.x, e.y);
            if (d < bd) {
              bd = d;
              best = e;
            }
          }
          if (!best) break;
          hit.push(best);
          pts.push(best.x, best.y);
          const r = rollDmg(run2, 14 * (1 + (l >= 3 ? 0.35 : 0) + (l >= 5 ? 0.4 : 0)) * run2.droneMul);
          damageEnemy(run2, best, r.d, r.crit);
          from = { x: best.x, y: best.y };
          range = 170;
        }
        if (hit.length > 0) {
          run2.arcs.push({ pts, t: 0.16 });
          sfx("sawtooth", 1400, 300, 0.12, 0.035);
        }
      }
    }
    if (auxLv(run2, "rail") > 0) {
      run2.railCd -= dt;
      if (run2.railCd <= 0) {
        const l = auxLv(run2, "rail");
        run2.railCd = 2.6 / rateMul;
        const beams = l >= 5 ? 3 : l >= 4 ? 2 : 1;
        const wdt = l >= 2 ? 26 : 16;
        for (let k = 0; k < beams; k++) {
          const bx = beams === 1 ? run2.px : run2.px + (k - (beams - 1) / 2) * 46;
          run2.beams.push({ x: bx, w: wdt, t: 0.28 });
          for (const e of run2.enemies) {
            if (e.hp > 0 && e.y < run2.py && Math.abs(e.x - bx) < wdt / 2 + e.r * 0.7) {
              const r = rollDmg(run2, 55 * (1 + (l >= 3 ? 0.4 : 0) + (l >= 5 ? 0.4 : 0)));
              damageEnemy(run2, e, r.d, r.crit);
            }
          }
        }
        run2.shake = Math.min(12, run2.shake + 3);
        sfx("sawtooth", 1800, 200, 0.3, 0.07);
      }
    }
    const dl = auxLv(run2, "drones");
    const want = dl <= 0 ? 0 : dl >= 5 ? 4 : dl >= 4 ? 3 : dl >= 2 ? 2 : 1;
    while (run2.drones.length < want) run2.drones.push({ a: run2.drones.length * TAU / Math.max(1, want), cd: rnd(0, 0.5) });
    if (run2.drones.length > want) run2.drones.length = want;
    run2.drones.forEach((d, i) => {
      d.a += dt * 1.8;
      d.cd -= dt;
      if (d.cd > 0) return;
      const dx = run2.px + Math.cos(d.a + i * TAU / Math.max(1, run2.drones.length)) * 46;
      const dy = run2.py + Math.sin(d.a + i * TAU / Math.max(1, run2.drones.length)) * 46;
      let best = null;
      let bd = 330 * 330;
      for (const e of run2.enemies) {
        if (e.hp <= 0) continue;
        const q = dist2(dx, dy, e.x, e.y);
        if (q < bd) {
          bd = q;
          best = e;
        }
      }
      if (!best) {
        d.cd = 0.2;
        return;
      }
      d.cd = (dl >= 3 ? 0.38 : 0.55) / rateMul;
      const a = Math.atan2(best.y - dy, best.x - dx);
      const r = rollDmg(run2, 6 * (1 + (dl >= 5 ? 0.5 : 0)) * run2.droneMul);
      run2.pshots.push({ x: dx, y: dy, vx: Math.cos(a) * 560, vy: Math.sin(a) * 560, dmg: r.d, r: 2.6, pierce: 0, crit: r.crit });
    });
    if (auxLv(run2, "nova") > 0) {
      run2.novaCd -= dt;
      if (run2.novaCd <= 0) {
        const l = auxLv(run2, "nova");
        run2.novaCd = (l >= 4 ? 5 : 7) / rateMul;
        const R = (l >= 5 ? 230 : l >= 2 ? 170 : 130) * (run2.ship === "bastion" ? 1.15 : 1);
        run2.novas.push({ r: R, t: 0.45 });
        const dmg = 30 * (1 + (l >= 3 ? 0.5 : 0) + (l >= 5 ? 0.6 : 0)) * run2.blastMul;
        for (const e of run2.enemies) if (e.hp > 0 && dist2(run2.px, run2.py, e.x, e.y) < (R + e.r) * (R + e.r)) damageEnemy(run2, e, dmg * (1 + 0.08 * save.tech.fire), false);
        run2.eshots = run2.eshots.filter((s) => dist2(run2.px, run2.py, s.x, s.y) > R * R);
        run2.shake = Math.min(12, run2.shake + 5);
        sfx("sine", 120, 900, 0.45, 0.12);
      }
    }
  };
  const updateClear = (run2, dt) => {
    run2.t += dt;
    run2.bannerT = Math.max(0, run2.bannerT - dt);
    run2.shake = Math.max(0, run2.shake - dt * 22);
    run2.clearT += dt;
    for (const p of run2.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
    run2.parts = run2.parts.filter((p) => p.life > 0);
    for (const p of run2.pops) { p.life -= dt; p.y -= 34 * dt; }
    run2.pops = run2.pops.filter((p) => p.life > 0);
    const vac = (o, spd) => {
      const d = Math.sqrt(dist2(o.x, o.y, run2.px, run2.py)) || 1;
      if (d < 18) return true;
      o.x += (run2.px - o.x) / d * spd * dt;
      o.y += (run2.py - o.y) / d * spd * dt;
      return false;
    };
    if (run2.clearPhase === "vacuum") {
      const k = Math.min(1, run2.clearT / 0.75);
      const spd = 260 + 1400 * k * k;
      for (const sc of run2.scraps) {
        if (vac(sc, spd)) { sc.got = true; const got = sc.v; run2.scrap += got; run2.scrapEarned += got; run2.st.scrapEarned += got; burst(run2, run2.px, run2.py, "#5dffc2", 2, 60, 0.25, 2); sfx("sine", 900, 1300, 0.06, 0.03); }
      }
      run2.scraps = run2.scraps.filter((sc) => !sc.got);
      for (const p of run2.pups) {
        if (vac(p, spd)) { p.got = true; burst(run2, run2.px, run2.py, PUPS[p.kind].color, 4, 80, 0.25, 2); }
      }
      run2.pups = run2.pups.filter((p) => !p.got);
      if (run2.clearT >= 0.75) {
        // collect anything still out there
        for (const sc of run2.scraps) { run2.scrap += sc.v; run2.scrapEarned += sc.v; run2.st.scrapEarned += sc.v; }
        run2.scraps = []; run2.pups = [];
        const bonus = Math.round((2 + run2.wave) * scrapMul(run2));
        run2.scrap += bonus; run2.scrapEarned += bonus; run2.st.scrapEarned += bonus;
        run2.st.wavesCleared++;
        if (run2.waveHits === 0) run2.st.noHitWaves++;
        run2.st.highestWave = Math.max(run2.st.highestWave, run2.wave);
        run2.clearPhase = "fly";
        run2.clearT = 0;
        run2.flyV = 120;
        run2.banner = "WAVE " + run2.wave + " CLEAR";
        run2.bannerSub = (run2.waveHits === 0 ? "NO HITS!  " : "") + "+" + bonus + " scrap bonus";
        run2.bannerT = 1.2;
        sfx("sawtooth", 200, 900, 0.6, 0.07);
      }
    } else if (run2.clearPhase === "fly") {
      run2.flyV += 2600 * dt;
      run2.py -= run2.flyV * dt;
      run2.px += (run2.w / 2 - run2.px) * Math.min(1, dt * 8);
      for (let i = 0; i < 2; i++) if (run2.parts.length < 80) run2.parts.push({ x: run2.px + rnd(-4, 4), y: run2.py + 16, vx: rnd(-20, 20), vy: rnd(160, 320), life: 0.4, max: 0.4, size: rnd(2.5, 5), color: i ? "#ffb347" : "#fff1c9", kind: "dot" });
      if (run2.py < -70 || run2.clearT > 0.9) {
        run2.clearPhase = "done";
        draft = rollDraft(run2);
        rerolls = save.tech.reroll;
        run2.shopRerolls = 0;
        setMode("draft");
      }
    }
  };
  const update = (run2, dt) => {
    run2.t += dt;
    run2.graceT = Math.max(0, run2.graceT - dt);
    run2.hullFlash = Math.max(0, run2.hullFlash - dt);
    run2.shieldFlash = Math.max(0, run2.shieldFlash - dt);
    run2.vignette = Math.max(0, run2.vignette - dt);
    if (run2.intro > 0) {
      run2.intro = Math.max(0, run2.intro - dt);
      const k = 1 - run2.intro / 0.7;
      const e2 = 1 - Math.pow(1 - k, 3);
      run2.py = (run2.h + 50) + ((run2.h - 90) - (run2.h + 50)) * e2;
      run2.px += (run2.w / 2 - run2.px) * Math.min(1, dt * 6);
      if (run2.parts.length < 80) run2.parts.push({ x: run2.px + rnd(-4, 4), y: run2.py + 18, vx: rnd(-15, 15), vy: rnd(120, 220), life: 0.35, max: 0.35, size: rnd(2, 4), color: "#ffb347", kind: "dot" });
    }
    if (run2.clearPhase) { updateClear(run2, dt); return; }
    run2.bannerT = Math.max(0, run2.bannerT - dt);
    run2.inv = Math.max(0, run2.inv - dt);
    run2.shake = Math.max(0, run2.shake - dt * 22);
    const spd = 330 * run2.speed;
    let kx = 0, ky = 0;
    if (run2.keys["arrowleft"] || run2.keys["a"]) kx -= 1;
    if (run2.keys["arrowright"] || run2.keys["d"]) kx += 1;
    if (run2.keys["arrowup"] || run2.keys["w"]) ky -= 1;
    if (run2.keys["arrowdown"] || run2.keys["s"]) ky += 1;
    run2.px += kx * spd * dt;
    run2.py += ky * spd * dt;
    if (run2.mutator === "ion" && run2.graceT <= 0) {
      run2.drift = Math.sin(run2.t * 0.7) * 55;
      run2.px += run2.drift * dt;
    }
    run2.px = clamp(run2.px, 16, run2.w - 16);
    run2.py = clamp(run2.py, 60, run2.h - 30);
    run2.regenDelay -= dt;
    if (run2.regenDelay <= 0 && run2.shield < run2.maxShield) run2.shield = Math.min(run2.maxShield, run2.shield + (3 + 1.6 * run2.pas.shield) * run2.regen * dt);
    if (Math.random() < 0.8 && run2.parts.length < 80) run2.parts.push({ x: run2.px + rnd(-3, 3), y: run2.py + 14, vx: rnd(-10, 10), vy: rnd(60, 120), life: 0.3, max: 0.3, size: rnd(1.5, 3), color: "#6fd3ff", kind: "dot" });
    fireWeapons(run2, dt);
    run2.waveT += dt;
    if (run2.mutator !== "boss" && run2.spawned < run2.quota) {
      run2.spawnT -= dt;
      if (run2.spawnT <= 0) {
        spawnOne(run2);
        run2.spawned++;
        run2.spawnT = Math.max(0.28, (run2.mutator === "swarm" ? 0.45 : 0.78) - run2.wave * 0.03) * rnd(0.7, 1.3);
      }
    }
    if (run2.mutator === "asteroids") {
      run2.astT -= dt;
      if (run2.astT <= 0) {
        run2.astT = rnd(0.9, 1.8);
        const a = mkEnemy(run2, "asteroid", rnd(30, run2.w - 30), -40, rnd(-25, 25));
        run2.enemies.push(a);
      }
    }
    if (run2.mutator === "crossfire") {
      run2.sideT -= dt;
      if (run2.sideT <= 0) {
        run2.sideT = rnd(2.2, 3.6);
        const left = Math.random() < 0.5;
        const s = mkEnemy(run2, "side", left ? -20 : run2.w + 20, rnd(run2.h * 0.12, run2.h * 0.45), left ? 90 : -90);
        run2.enemies.push(s);
      }
    }
    for (const e of run2.enemies) {
      if (e.hp <= 0) continue;
      e.t += dt;
      e.flash = Math.max(0, e.flash - dt);
      switch (e.kind) {
        case "scout":
          e.y += e.vy * dt;
          if (e.flank) { e.x += e.flank * 55 * dt + Math.sin(e.t * 2 + e.ph) * 20 * dt; e.vx = e.flank; }
          else e.x += Math.sin(e.t * 2 + e.ph) * 30 * dt;
          e.fire -= dt;
          if (e.fire <= 0 && e.y > 20 && e.y < run2.py - 80) { e.fire = rnd(2.0, 3.0); eShoot(run2, e.x, e.y + 10, aim(run2, e.x, e.y), eShotSpd(run2, 200), 8); }
          break;
        case "sniper": {
          if (e.y < run2.h * 0.14) e.y += e.vy * dt;
          else e.x += Math.sin(e.t * 0.7 + e.ph) * 40 * dt;
          if (e.aim > 0) {
            e.aim -= dt;
            if (e.aim > 0.35) e.aimAng = aim(run2, e.x, e.y);
            if (e.aim <= 0) { eShoot(run2, e.x, e.y + 8, e.aimAng, eShotSpd(run2, 520), 16); e.fire = rnd(2.2, 3); sfx("sawtooth", 900, 200, 0.12, 0.04); }
          } else {
            e.fire -= dt;
            if (e.fire <= 0 && e.y > 0) e.aim = 1.0;
          }
          break;
        }
        case "sdrone":
          e.y += e.vy * dt;
          e.x += Math.sin(e.t * 3 + e.ph) * 90 * dt;
          break;
        case "pod":
          e.y += e.vy * dt;
          e.vy *= 1 - dt * 0.6;
          e.x += e.vx * dt;
          if (e.vy < 45) {
            for (let k = 0; k < 3; k++) { const sd = mkEnemy(run2, "sdrone", e.x + (k - 1) * 14, e.y, 0); sd.ph = k * 2; run2.enemies.push(sd); }
            burst(run2, e.x, e.y, "#b6ff4d", 10, 120, 0.4, 3);
            e.hp = 0;
          }
          break;
        case "turret": {
          const b = run2.boss;
          if (!b || b.hp <= 0) { e.hp = 0; break; }
          e.x = b.x + e.side * (b.btype === "dread" ? 62 : 50);
          e.y = b.y + 8;
          if (b.y < 60) break;
          e.fire -= dt;
          if (e.fire <= 0) {
            if (run2.bossPhase === 2) { e.fire = 0.5; break; }
            e.fire = run2.bossPhase === 3 ? 1.3 : 1.8;
            const a = aim(run2, e.x, e.y);
            for (let k = -1; k <= 1; k++) eShoot(run2, e.x, e.y + 10, a + k * 0.22, eShotSpd(run2, 210), 11);
          }
          break;
        }
        case "weaver":
          e.y += e.vy * dt;
          e.x += Math.cos(e.t * 2.6 + e.ph) * 150 * dt;
          e.fire -= dt;
          if (run2.wave >= 1 && e.fire <= 0 && e.y > 10 && e.y < run2.py - 120) { e.fire = rnd(2.6, 3.8); const a = aim(run2, e.x, e.y); for (let k = -1; k <= 1; k += 2) eShoot(run2, e.x, e.y + 8, a + k * 0.25, eShotSpd(run2, 190), 8); }
          break;
        case "frag":
          e.y += e.vy * dt;
          e.x += e.vx * dt;
          e.vx *= 1 - dt * 1.5;
          break;
        case "splitter":
          e.y += e.vy * dt;
          e.x += Math.sin(e.t * 1.2 + e.ph) * 40 * dt;
          break;
        case "gunship":
          if (e.y < run2.h * 0.22) e.y += e.vy * dt;
          else e.x += Math.sin(e.t * 0.8 + e.ph) * 60 * dt;
          e.fire -= dt;
          if (e.fire <= 0 && e.y > 0) {
            e.fire = rnd(1.5, 2.1) * (run2.wave >= 2 ? 1 : 1.3);
            const a = aim(run2, e.x, e.y);
            for (let k = -1; k <= 1; k++) eShoot(run2, e.x, e.y + 12, a + k * 0.26, eShotSpd(run2, 210), 10);
          }
          break;
        case "elite":
          if (e.y < run2.h * 0.18) e.y += e.vy * dt;
          else e.x += Math.sin(e.t * 0.6 + e.ph) * 80 * dt;
          e.fire -= dt;
          if (e.fire <= 0 && e.y > 0) {
            e.fire = 1.15;
            const a = aim(run2, e.x, e.y);
            for (let k = -1; k <= 1; k++) eShoot(run2, e.x, e.y + 14, a + k * 0.14, eShotSpd(run2, 240), 12);
          }
          break;
        case "asteroid":
          e.y += e.vy * dt;
          e.x += e.vx * dt;
          if (e.x < e.r || e.x > run2.w - e.r) e.vx = -e.vx;
          break;
        case "side":
          e.x += e.vx * dt;
          e.fire -= dt;
          if (e.fire <= 0) {
            e.fire = 1.1;
            eShoot(run2, e.x, e.y + 8, aim(run2, e.x, e.y), eShotSpd(run2, 210), 10);
          }
          if (e.vx > 0 && e.x > run2.w + 30 || e.vx < 0 && e.x < -30) e.hp = 0;
          break;
        case "boss":
          updateBoss(run2, e, dt);
          break;
      }
      e.x = e.kind === "side" ? e.x : clamp(e.x, e.r * 0.6, run2.w - e.r * 0.6);
      if (e.y > run2.h + 50) e.hp = 0;
      if (e.hp > 0 && e.kind !== "boss" || e.kind === "boss" && e.hp > 0) {
        const rr = e.r * 0.8 + run2.hitR;
        if (dist2(e.x, e.y, run2.px, run2.py) < rr * rr) {
          hurtPlayer(run2, e.dmg);
          if (e.kind !== "boss") {
            e.hp -= 30;
            if (e.hp <= 0) killEnemy(run2, e);
          }
        }
      }
    }
    for (const s of run2.pshots) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      for (const e of run2.enemies) {
        if (e.hp <= 0) continue;
        const rr = e.r + s.r;
        if (dist2(s.x, s.y, e.x, e.y) < rr * rr) {
          damageEnemy(run2, e, s.dmg, s.crit);
          burst(run2, s.x, s.y, "#bfefff", 2, 80, 0.2, 2);
          if (s.pierce > 0) s.pierce--;
          else {
            s.y = -999;
            break;
          }
        }
      }
    }
    run2.pshots = run2.pshots.filter((s) => s.y > -20 && s.y < run2.h + 20 && s.x > -20 && s.x < run2.w + 20);
    for (const m of run2.missiles) {
      m.life -= dt;
      let best = null;
      let bd = 1e9;
      for (const e of run2.enemies) {
        if (e.hp <= 0 || e.kind === "asteroid") continue;
        const q = dist2(m.x, m.y, e.x, e.y);
        if (q < bd) {
          bd = q;
          best = e;
        }
      }
      if (!best) for (const e of run2.enemies) {
        if (e.hp <= 0) continue;
        const q = dist2(m.x, m.y, e.x, e.y);
        if (q < bd) {
          bd = q;
          best = e;
        }
      }
      const sp = Math.hypot(m.vx, m.vy);
      if (best) {
        const want = Math.atan2(best.y - m.y, best.x - m.x);
        let cur = Math.atan2(m.vy, m.vx);
        let diff = want - cur;
        while (diff > Math.PI) diff -= TAU;
        while (diff < -Math.PI) diff += TAU;
        cur += clamp(diff, -5.5 * dt, 5.5 * dt);
        const ns = Math.min(420, sp + 200 * dt);
        m.vx = Math.cos(cur) * ns;
        m.vy = Math.sin(cur) * ns;
      }
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.trail -= dt;
      if (m.trail <= 0 && run2.parts.length < 80) {
        m.trail = 0.03;
        run2.parts.push({ x: m.x, y: m.y, vx: rnd(-10, 10), vy: rnd(-10, 10), life: 0.35, max: 0.35, size: 2.5, color: "#ffd28a", kind: "dot" });
      }
      for (const e of run2.enemies) {
        if (e.hp <= 0) continue;
        const rr = e.r + 4;
        if (dist2(m.x, m.y, e.x, e.y) < rr * rr) {
          const splash = (auxLv(run2, "missiles") >= 4 ? 62 : 46) * (run2.ship === "bastion" ? 1.2 : 1);
          damageEnemy(run2, e, m.dmg, false);
          for (const o of run2.enemies) if (o !== e && o.hp > 0 && dist2(m.x, m.y, o.x, o.y) < (splash + o.r) * (splash + o.r)) damageEnemy(run2, o, m.dmg * 0.5, false);
          burst(run2, m.x, m.y, "#ff9f43", 14, 170, 0.45, 4);
          run2.parts.push({ x: m.x, y: m.y, vx: 0, vy: 0, life: 0.3, max: 0.3, size: splash, color: "#ffcf8a", kind: "ring" });
          sfx("boom", 800, 100, 0.25, 0.08);
          m.life = 0;
          break;
        }
      }
    }
    run2.missiles = run2.missiles.filter((m) => m.life > 0);
    for (const s of run2.eshots) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      const rr = s.r + run2.hitR;
      if (dist2(s.x, s.y, run2.px, run2.py) < rr * rr) {
        hurtPlayer(run2, s.dmg);
        s.y = 9999;
      }
    }
    run2.eshots = run2.eshots.filter((s) => s.y > -30 && s.y < run2.h + 30 && s.x > -30 && s.x < run2.w + 30);
    const mag = run2.pu.magnet > 0 ? 4000 : run2.magnet * (1 + 0.45 * run2.pas.magnet) * (run2.core === "salvage" ? 1.6 : 1);
    for (const s of run2.scraps) {
      const d = Math.sqrt(dist2(s.x, s.y, run2.px, run2.py));
      if (d < mag) {
        const pull = 520 * (1 - d / mag) + 120;
        s.vx += (run2.px - s.x) / (d + 1) * pull * dt * 3;
        s.vy += (run2.py - s.y) / (d + 1) * pull * dt * 3;
      } else {
        s.vy += 30 * dt;
        s.vx *= 1 - dt;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (d < 18 + run2.hitR) {
        { const got = run2.pu.magnet > 0 ? s.v * 2 : s.v; run2.scrap += got; run2.scrapEarned += got; run2.st.scrapEarned += got; }
        s.v = -1;
        pop(run2, run2.px + rnd(-10, 10), run2.py - 26, "+" + Math.round(run2.scrap), "#7cf7c4", 0.1);
        run2.pops.pop();
        sfx("sine", 1200, 1800, 0.05, 0.025);
      }
    }
    run2.scraps = run2.scraps.filter((s) => s.v > 0 && s.y < run2.h + 30);
    updateTeles(run2, dt);
    updateHazards(run2, dt);
    // timed power-ups
    for (const k of PUP_IDS) run2.pu[k] = Math.max(0, run2.pu[k] - dt);
    if (run2.pu.aegis > 0) {
      const R = 36;
      for (const sh of run2.eshots) if (dist2(sh.x, sh.y, run2.px, run2.py) < R * R) { sh.y = 9999; burst(run2, sh.x, sh.y, "#4de3ff", 2, 60, 0.2, 2); }
    }
    if (run2.pu.emp > 0) {
      run2.empT -= dt;
      if (run2.empT <= 0) {
        run2.empT = 1.2;
        const R = 120;
        run2.eshots = run2.eshots.filter((sh) => dist2(sh.x, sh.y, run2.px, run2.py) > R * R);
        for (const e of run2.enemies) if (e.hp > 0 && dist2(e.x, e.y, run2.px, run2.py) < (R + e.r) * (R + e.r)) damageEnemy(run2, e, 10 * (1 + 0.08 * save.tech.fire), false);
        run2.novas.push({ r: R, t: 0.35 });
        sfx("sine", 200, 800, 0.2, 0.05);
      }
    }
    for (const p of run2.pups) {
      p.t += dt;
      p.y += p.vy * dt;
      p.x += Math.sin(p.t * 3) * 25 * dt;
      if (run2.pu.magnet > 0) { const d = Math.sqrt(dist2(p.x, p.y, run2.px, run2.py)) || 1; p.x += (run2.px - p.x) / d * 300 * dt; p.y += (run2.py - p.y) / d * 300 * dt; }
      if (dist2(p.x, p.y, run2.px, run2.py) < 32 * 32) {
        p.got = true;
        run2.pu[p.kind] = PUPS[p.kind].dur;
        run2.st.powerUpsCollected++;
        if (p.kind === "emp") run2.empT = 0.1;
        pop(run2, run2.px, run2.py - 40, PUPS[p.kind].name + "!", PUPS[p.kind].color, 15);
        burst(run2, p.x, p.y, PUPS[p.kind].color, 12, 150, 0.4, 3);
        sfx("triangle", 600, 1400, 0.25, 0.08);
      }
    }
    run2.pups = run2.pups.filter((p) => !p.got && p.y < run2.h + 30);
    run2.enemies = run2.enemies.filter((e) => e.hp > 0);
    for (const p of run2.parts) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 2;
      p.vy *= 1 - dt * 2;
    }
    run2.parts = run2.parts.filter((p) => p.life > 0);
    for (const p of run2.pops) {
      p.life -= dt;
      p.y -= 34 * dt;
    }
    run2.pops = run2.pops.filter((p) => p.life > 0);
    for (const b of run2.beams) b.t -= dt;
    run2.beams = run2.beams.filter((b) => b.t > 0);
    for (const a of run2.arcs) a.t -= dt;
    run2.arcs = run2.arcs.filter((a) => a.t > 0);
    for (const n of run2.novas) n.t -= dt;
    run2.novas = run2.novas.filter((n) => n.t > 0);
    if (run2.dead) return;
    const done = run2.mutator === "boss" ? run2.boss === null : run2.spawned >= run2.quota && run2.enemies.filter((e) => e.kind !== "asteroid" && e.kind !== "turret").length === 0;
    if (done && !run2.clearPhase) {
      run2.clearPhase = "vacuum";
      run2.clearT = 0;
      run2.drag = null;
      for (const sh of run2.eshots) { if (run2.parts.length < 80) run2.parts.push({ x: sh.x, y: sh.y, vx: rnd(-40, 40), vy: rnd(-40, 40), life: 0.35, max: 0.35, size: 3, color: "#ffd9a0", kind: "dot" }); }
      run2.eshots = [];
      run2.tele = []; run2.mortars = []; run2.mines = []; run2.grids = [];
      run2.enemies = run2.enemies.filter((e) => e.kind === "asteroid");
      run2.banner = "WAVE " + run2.wave + " CLEAR";
      run2.bannerSub = "Collecting salvage...";
      run2.bannerT = 1.0;
      sfx("triangle", 520, 1040, 0.35, 0.08);
    }
  };
  const render = (c, run2, w, h, tt, attract) => {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = "#080b26";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "rgba(120,60,200,0.07)";
    c.beginPath();
    c.arc(w * 0.75, h * 0.3, w * 0.55, 0, TAU);
    c.fill();
    c.fillStyle = "rgba(120,60,200,0.05)";
    c.beginPath();
    c.arc(w * 0.75, h * 0.3, w * 0.32, 0, TAU);
    c.fill();
    c.fillStyle = "rgba(30,140,200,0.06)";
    c.beginPath();
    c.arc(w * 0.2, h * 0.75, w * 0.45, 0, TAU);
    c.fill();
    if (stars.length === 0) {
      for (let i = 0; i < 55; i++) stars.push({ x: Math.random(), y: Math.random(), z: Math.random() });
    }
    for (const s of stars) {
      const sp = 18 + s.z * 90;
      s.y += sp * 0.016 / h;
      if (s.y > 1) {
        s.y -= 1;
        s.x = Math.random();
      }
      const sz = 0.6 + s.z * 1.8;
      c.fillStyle = "rgba(220,235,255," + (0.35 + s.z * 0.6).toFixed(2) + ")";
      c.fillRect(s.x * w, s.y * h, sz, sz * (1 + s.z * 1.5));
    }
    if (!run2) {
      if (attract) {
        const ids = ["viper", "bastion", "swarm"];
        ids.forEach((id, i) => drawShip(c, id, w * (0.22 + i * 0.28), h * 0.2 + Math.sin(tt * 1.3 + i) * 8, 1.4, tt, true));
      }
      return;
    }
    c.save();
    if (run2.shake > 0) c.translate(rnd(-run2.shake, run2.shake), rnd(-run2.shake, run2.shake));
    for (const s of run2.scraps) {
      c.save();
      c.translate(s.x, s.y);
      c.rotate(tt * 3 + s.v);
      c.fillStyle = "rgba(93,255,194,0.25)";
      const gr = 5 + Math.min(4, s.v * 0.6);
      c.beginPath();
      c.arc(0, 0, gr * 1.8, 0, TAU);
      c.fill();
      c.fillStyle = "#5dffc2";
      const r = 3 + Math.min(4, s.v * 0.6);
      poly(c, [0, -r * 1.4, r, 0, 0, r * 1.4, -r, 0]);
      c.fill();
      c.restore();
    }
    for (const b of run2.beams) {
      const a = b.t / 0.28;
      c.fillStyle = "rgba(120,200,255," + (0.25 * a).toFixed(2) + ")";
      c.fillRect(b.x - b.w / 2, 0, b.w, run2.py);
      c.fillStyle = "rgba(255,255,255," + (0.9 * a).toFixed(2) + ")";
      c.fillRect(b.x - b.w * 0.15, 0, b.w * 0.3, run2.py);
    }
    for (const n of run2.novas) {
      const k = 1 - n.t / 0.45;
      c.strokeStyle = "rgba(140,220,255," + (1 - k).toFixed(2) + ")";
      c.lineWidth = 6 * (1 - k) + 1;
      c.beginPath();
      c.arc(run2.px, run2.py, n.r * k, 0, TAU);
      c.stroke();
      c.strokeStyle = "rgba(220,160,255," + (0.6 * (1 - k)).toFixed(2) + ")";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(run2.px, run2.py, n.r * k * 0.8, 0, TAU);
      c.stroke();
    }
    for (const e of run2.enemies) {
      drawEnemy(c, e, tt);
      if (e.elite && e.kind !== "boss" && e.hp < e.maxHp) {
        c.fillStyle = "rgba(0,0,0,0.5)";
        c.fillRect(e.x - 16, e.y - e.r - 9, 32, 3);
        c.fillStyle = "#ffd23f";
        c.fillRect(e.x - 16, e.y - e.r - 9, 32 * (e.hp / e.maxHp), 3);
      }
    }
    for (const tl of run2.tele) {
      const len = 1200;
      const ex = tl.x + Math.cos(tl.ang) * len, ey = tl.y + Math.sin(tl.ang) * len;
      const locked = tl.t <= tl.lock;
      c.save();
      c.strokeStyle = locked ? "rgba(255,60,80,0.85)" : "rgba(255,80,100,0.4)";
      c.lineWidth = tl.lance ? (locked ? 3 : 1.5) : locked ? tl.w * 0.5 : 2;
      c.setLineDash(locked ? [] : [10, 8]);
      c.beginPath(); c.moveTo(tl.x, tl.y); c.lineTo(ex, ey); c.stroke();
      c.restore();
    }
    for (const e of run2.enemies) {
      if (e.kind === "sniper" && e.aim > 0 && e.hp > 0) {
        const locked = e.aim <= 0.35;
        c.save();
        c.strokeStyle = locked ? "rgba(255,50,60,0.9)" : "rgba(255,90,90,0.4)";
        c.lineWidth = locked ? 2.5 : 1;
        c.setLineDash(locked ? [] : [6, 8]);
        c.beginPath(); c.moveTo(e.x, e.y + 8); c.lineTo(e.x + Math.cos(e.aimAng) * 1200, e.y + 8 + Math.sin(e.aimAng) * 1200); c.stroke();
        c.restore();
      }
    }
    for (const p of run2.pups) {
      const P = PUPS[p.kind];
      c.save(); c.translate(p.x, p.y);
      c.fillStyle = P.color; c.globalAlpha = 0.25; c.beginPath(); c.arc(0, 0, 20, 0, TAU); c.fill(); c.globalAlpha = 1;
      c.rotate(p.t * 2.5);
      const sx = Math.abs(Math.cos(p.t * 3)) * 0.6 + 0.4;
      c.scale(sx, 1);
      c.fillStyle = P.color; c.strokeStyle = "#ffffff"; c.lineWidth = 1.5;
      poly(c, [0, -13, 11, -6, 11, 6, 0, 13, -11, 6, -11, -6]); c.fill(); c.stroke();
      c.restore();
      c.fillStyle = "#0b0e1f"; c.font = "bold 11px sans-serif"; c.textAlign = "center";
      c.fillText(p.kind === "magnet" ? "2X" : p.kind === "overdrive" ? "OD" : p.kind === "aegis" ? "A" : "E", p.x, p.y + 4);
      c.fillStyle = P.color; c.font = "bold 10px sans-serif";
      c.fillText(P.name, clamp(p.x, 34, run2.w - 34), p.y - 20);
    }
    for (const s of run2.pshots) {
      c.strokeStyle = s.gold ? "#ffd23f" : s.crit ? "#ffe066" : "#8ff3ff";
      c.lineWidth = s.r * (s.crit || s.gold ? 1.8 : 1.4);
      c.lineCap = "round";
      const m = Math.hypot(s.vx, s.vy) || 1;
      c.beginPath();
      c.moveTo(s.x, s.y);
      c.lineTo(s.x - s.vx / m * 12, s.y - s.vy / m * 12);
      c.stroke();
    }
    for (const m of run2.missiles) {
      c.save();
      c.translate(m.x, m.y);
      c.rotate(Math.atan2(m.vy, m.vx) + Math.PI / 2);
      c.fillStyle = "#ffd28a";
      poly(c, [0, -6, 3, 3, -3, 3]);
      c.fill();
      c.fillStyle = "#ff6b35";
      c.fillRect(-1.5, 3, 3, 4);
      c.restore();
    }
    for (const s of run2.eshots) {
      c.fillStyle = "rgba(255,70,110,0.35)";
      c.beginPath();
      c.arc(s.x, s.y, s.r * 1.9, 0, TAU);
      c.fill();
      c.fillStyle = "#ff4f7b";
      c.beginPath();
      c.arc(s.x, s.y, s.r, 0, TAU);
      c.fill();
      c.fillStyle = "#ffe3ec";
      c.beginPath();
      c.arc(s.x, s.y, s.r * 0.45, 0, TAU);
      c.fill();
    }
    for (const a of run2.arcs) {
      c.strokeStyle = "rgba(190,150,255," + (a.t / 0.16).toFixed(2) + ")";
      c.lineWidth = 2.5;
      c.beginPath();
      for (let i = 0; i < a.pts.length - 2; i += 2) {
        const x1 = a.pts[i], y1 = a.pts[i + 1], x2 = a.pts[i + 2], y2 = a.pts[i + 3];
        c.moveTo(x1, y1);
        const segs = 5;
        for (let k = 1; k < segs; k++) {
          const f = k / segs;
          c.lineTo(x1 + (x2 - x1) * f + rnd(-7, 7), y1 + (y2 - y1) * f + rnd(-7, 7));
        }
        c.lineTo(x2, y2);
      }
      c.stroke();
    }
    run2.drones.forEach((d, i) => {
      const dx = run2.px + Math.cos(d.a + i * TAU / Math.max(1, run2.drones.length)) * 46;
      const dy = run2.py + Math.sin(d.a + i * TAU / Math.max(1, run2.drones.length)) * 46;
      c.fillStyle = "#9dff6a";
      c.strokeStyle = "#eaffd6";
      c.lineWidth = 1;
      c.beginPath();
      c.arc(dx, dy, 6, 0, TAU);
      c.fill();
      c.stroke();
      c.fillStyle = "#15300c";
      c.fillRect(dx - 1.5, dy - 8, 3, 5);
    });
    for (const m of run2.mortars) {
      c.strokeStyle = "rgba(255,160,60,0.8)"; c.lineWidth = 2;
      c.beginPath(); c.arc(m.tx, m.ty, 46, 0, TAU); c.stroke();
      const k = 1 - Math.max(0, m.t) / m.T;
      c.strokeStyle = "rgba(255,200,120,0.5)";
      c.beginPath(); c.arc(m.tx, m.ty, 46 * (1 - k) + 4, 0, TAU); c.stroke();
      c.fillStyle = "#ffb347"; c.beginPath(); c.arc(m.x, m.y, 7, 0, TAU); c.fill();
    }
    for (const m of run2.mines) {
      const armed = m.arm <= 0;
      c.fillStyle = armed ? "#b6ff4d" : "rgba(182,255,77,0.35)";
      c.beginPath(); c.arc(m.x, m.y, m.r, 0, TAU); c.fill();
      c.strokeStyle = "#1d3308"; c.lineWidth = 2; c.stroke();
      if (armed) { c.strokeStyle = "rgba(182,255,77,0.5)"; c.beginPath(); c.arc(m.x, m.y, m.r + 4 + Math.sin(tt * 8 + m.x) * 1.5, 0, TAU); c.stroke(); }
    }
    for (const g of run2.grids) {
      if (g.t <= g.warn) {
        c.fillStyle = "rgba(199,155,255," + (0.15 + 0.25 * g.t / g.warn).toFixed(2) + ")";
        if (g.horiz) c.fillRect(0, g.p0 - g.w / 2, w, g.w); else c.fillRect(g.p0 - g.w / 2, 0, g.w, h);
      } else {
        c.fillStyle = "rgba(199,155,255,0.35)";
        if (g.horiz) c.fillRect(0, g.pos - g.w, w, g.w * 2); else c.fillRect(g.pos - g.w, 0, g.w * 2, h);
        c.fillStyle = "#f0e2ff";
        if (g.horiz) c.fillRect(0, g.pos - 2, w, 4); else c.fillRect(g.pos - 2, 0, 4, h);
      }
    }
    if (run2.boss && run2.boss.hp > 0 && run2.boss.btype === "dread" && run2.boss.sweeping && run2.boss.sweepT > 0) {
      const b = run2.boss;
      for (const sd of [-1, 1]) {
        const bx = b.x + sd * 34, by = b.y + 24;
        c.strokeStyle = "rgba(255,120,60,0.35)"; c.lineWidth = 30;
        c.beginPath(); c.moveTo(bx, by); c.lineTo(bx + Math.cos(b.beamAng) * 1300, by + Math.sin(b.beamAng) * 1300); c.stroke();
        c.strokeStyle = "#ffe0b0"; c.lineWidth = 6;
        c.beginPath(); c.moveTo(bx, by); c.lineTo(bx + Math.cos(b.beamAng) * 1300, by + Math.sin(b.beamAng) * 1300); c.stroke();
      }
    }
    if (!Number.isFinite(run2.px)) run2.px = run2.w / 2;
    if (!Number.isFinite(run2.py)) run2.py = run2.h * 0.78;
    if (!run2.clearPhase && !(run2.intro > 0)) {
      run2.px = clamp(run2.px, 16, run2.w - 16);
      run2.py = clamp(run2.py, 60, run2.h - 30);
    }
    if (!run2.dead && !(run2.inv > 0 && Math.floor(tt * 18) % 2 === 0)) {
      c.strokeStyle = "rgba(120,220,255,0.35)";
      c.lineWidth = 1;
      c.beginPath();
      c.arc(run2.px, run2.py, 30, 0, TAU);
      c.stroke();
      drawShip(c, run2.ship, run2.px, run2.py, 1.2, tt, true);
      if (run2.pu.aegis > 0) { c.strokeStyle = "rgba(77,227,255,0.9)"; c.lineWidth = 3; c.beginPath(); c.arc(run2.px, run2.py, 36, 0, TAU); c.stroke(); c.fillStyle = "rgba(77,227,255,0.12)"; c.beginPath(); c.arc(run2.px, run2.py, 36, 0, TAU); c.fill(); }
      if (run2.pu.overdrive > 0) { c.strokeStyle = "rgba(255,210,63,0.8)"; c.lineWidth = 2; c.beginPath(); c.arc(run2.px, run2.py, 33 + Math.sin(tt * 20) * 2, 0, TAU); c.stroke(); }
      if (run2.pu.magnet > 0) { c.strokeStyle = "rgba(93,255,194,0.7)"; c.lineWidth = 2; c.setLineDash([4, 6]); c.beginPath(); c.arc(run2.px, run2.py, 40, tt * 2, tt * 2 + TAU); c.stroke(); c.setLineDash([]); }
      if (run2.pu.emp > 0) { c.strokeStyle = "rgba(200,162,255,0.8)"; c.lineWidth = 2; c.beginPath(); c.arc(run2.px, run2.py, 28, 0, TAU); c.stroke(); }
      // diegetic status arcs: outer cyan = shield, inner = hull
      {
        const sf = clamp(run2.shield / Math.max(1, run2.maxShield), 0, 1);
        c.lineWidth = run2.shieldFlash > 0 ? 5 : 3;
        c.strokeStyle = "rgba(255,255,255,0.14)";
        c.beginPath(); c.arc(run2.px, run2.py, 38, -Math.PI * 0.85, -Math.PI * 0.15); c.stroke();
        if (sf > 0) {
          c.strokeStyle = run2.shieldFlash > 0 ? "#ffffff" : "#4dd8ff";
          c.beginPath(); c.arc(run2.px, run2.py, 38, -Math.PI * 0.85, -Math.PI * 0.85 + Math.PI * 0.7 * sf); c.stroke();
        }
        const hf = clamp(run2.hull / Math.max(1, run2.maxHull), 0, 1);
        c.lineWidth = run2.hullFlash > 0 ? 5 : 3;
        c.strokeStyle = "rgba(255,255,255,0.12)";
        c.beginPath(); c.arc(run2.px, run2.py, 31, Math.PI * 0.15, Math.PI * 0.85); c.stroke();
        c.strokeStyle = run2.hullFlash > 0 ? "#ffffff" : hf > 0.5 ? "#4dffa6" : hf > 0.25 ? "#ffc23d" : "#ff4d5e";
        c.beginPath(); c.arc(run2.px, run2.py, 31, Math.PI * 0.85 - Math.PI * 0.7 * hf, Math.PI * 0.85); c.stroke();
      }
      if (run2.clearPhase === "fly" || run2.intro > 0) {
        const fl = 26 + Math.random() * 18;
        c.fillStyle = "rgba(255,170,60,0.85)";
        c.beginPath(); c.moveTo(run2.px - 6, run2.py + 14); c.lineTo(run2.px + 6, run2.py + 14); c.lineTo(run2.px, run2.py + 14 + fl); c.closePath(); c.fill();
        c.fillStyle = "rgba(255,245,200,0.9)";
        c.beginPath(); c.moveTo(run2.px - 3, run2.py + 14); c.lineTo(run2.px + 3, run2.py + 14); c.lineTo(run2.px, run2.py + 14 + fl * 0.6); c.closePath(); c.fill();
      }
    }
    for (const p of run2.parts) {
      const k = p.life / p.max;
      c.globalAlpha = clamp(k, 0, 1);
      if (p.kind === "ring") {
        c.strokeStyle = p.color;
        c.lineWidth = 3 * k + 0.5;
        c.beginPath();
        c.arc(p.x, p.y, p.size * (1 - k) + 2, 0, TAU);
        c.stroke();
      } else {
        c.fillStyle = p.color;
        c.beginPath();
        c.arc(p.x, p.y, p.size * k + 0.3, 0, TAU);
        c.fill();
      }
    }
    c.globalAlpha = 1;
    c.textAlign = "center";
    for (const p of run2.pops) {
      c.globalAlpha = clamp(p.life / 0.5, 0, 1);
      c.font = "bold " + p.size + "px sans-serif";
      c.lineWidth = 3;
      c.strokeStyle = "rgba(0,0,0,0.6)";
      c.strokeText(p.text, p.x, p.y);
      c.fillStyle = p.color;
      c.fillText(p.text, p.x, p.y);
    }
    c.globalAlpha = 1;
    c.restore();
    if (run2.vignette > 0) {
      const va = (run2.vignette / 0.55).toFixed(2);
      c.save();
      c.globalAlpha = Number(va) * 0.55;
      c.fillStyle = "#ff1e3c";
      const t = 26;
      c.fillRect(0, 0, w, t); c.fillRect(0, h - t, w, t); c.fillRect(0, t, t, h - 2 * t); c.fillRect(w - t, t, t, h - 2 * t);
      c.globalAlpha = Number(va) * 0.22;
      const t2 = 60;
      c.fillRect(0, t, w, t2 - t); c.fillRect(0, h - t2, w, t2 - t);
      c.restore();
    }
    const pad = 8;
    c.fillStyle = "rgba(3,6,20,0.72)";
    c.fillRect(0, 0, w, 50);
    const bw = Math.min(120, w * 0.34 - 30);
    const lx = pad, bx0 = pad + 32;
    const hf = clamp(run2.hull / Math.max(1, run2.maxHull), 0, 1);
    c.font = "bold 10px sans-serif"; c.textAlign = "left";
    c.fillStyle = "#9fe8ff"; c.fillText("SHD", lx, 20);
    c.fillStyle = "rgba(255,255,255,0.16)"; c.fillRect(bx0, 8, bw, 15);
    c.fillStyle = run2.shieldFlash > 0 ? "#ffffff" : "#35c9ff";
    c.fillRect(bx0, 8, bw * clamp(run2.shield / Math.max(1, run2.maxShield), 0, 1), 15);
    c.strokeStyle = "rgba(160,230,255,0.7)"; c.lineWidth = 1; c.strokeRect(bx0 + 0.5, 8.5, bw, 14);
    c.fillStyle = "#ffffff"; c.font = "bold 11px sans-serif";
    c.fillText(Math.ceil(run2.shield) + "/" + run2.maxShield, bx0 + 4, 20);
    c.font = "bold 10px sans-serif";
    c.fillStyle = hf > 0.5 ? "#8dffbf" : hf > 0.25 ? "#ffd27a" : "#ff8a95"; c.fillText("HULL", lx, 41);
    c.fillStyle = "rgba(255,255,255,0.16)"; c.fillRect(bx0, 29, bw, 15);
    c.fillStyle = run2.hullFlash > 0 ? "#ffffff" : hf > 0.5 ? "#3fe08a" : hf > 0.25 ? "#ffb52e" : "#ff3b4f";
    c.fillRect(bx0, 29, bw * hf, 15);
    c.strokeStyle = "rgba(255,255,255,0.55)"; c.lineWidth = 1; c.strokeRect(bx0 + 0.5, 29.5, bw, 14);
    c.fillStyle = "#ffffff"; c.font = "bold 11px sans-serif";
    c.fillText(Math.ceil(run2.hull) + "/" + run2.maxHull, bx0 + 4, 41);
    c.textAlign = "center";
    c.fillStyle = "#dbe7ff";
    c.font = "bold 13px sans-serif";
    c.fillText("WAVE " + run2.wave, w * 0.5, 20);
    c.font = "11px sans-serif";
    c.fillStyle = "#9fb3d9";
    c.fillText("SCORE " + Math.floor(run2.score), w * 0.5, 35);
    c.textAlign = "right";
    c.fillStyle = "#5dffc2";
    c.font = "bold 13px sans-serif";
    c.fillText("\u25C6 " + run2.scrap, w - 78, 40);
    {
      const act = PUP_IDS.filter((k) => run2.pu[k] > 0);
      const top = run2.boss && run2.boss.hp > 0 ? 80 : 52;
      act.forEach((k, idx) => {
        const y = top + idx * 14;
        const P = PUPS[k];
        c.textAlign = "left"; c.font = "bold 9px sans-serif"; c.fillStyle = P.color;
        c.fillText(P.name, 10, y + 8);
        c.fillStyle = "rgba(255,255,255,0.15)"; c.fillRect(74, y + 2, 70, 6);
        c.fillStyle = P.color; c.fillRect(74, y + 2, 70 * clamp(run2.pu[k] / P.dur, 0, 1), 6);
        c.fillStyle = "#ffffff"; c.fillText(run2.pu[k].toFixed(1) + "s", 148, y + 8);
      });
    }
    if (run2.mutator === "ion" && run2.graceT <= 0) {
      c.textAlign = "center";
      c.fillStyle = "rgba(170,200,255,0.8)";
      c.font = "11px sans-serif";
      c.fillText(run2.drift > 0 ? "ION DRIFT  \xBB" : "\xAB  ION DRIFT", w / 2, 62);
    }
    if (run2.boss && run2.boss.hp > 0) {
      const b = run2.boss;
      const x0 = 16, y0 = 52, bwid = w - 32;
      c.fillStyle = "rgba(0,0,0,0.55)";
      c.fillRect(x0, y0, bwid, 10);
      c.fillStyle = run2.bossPhase === 3 ? "#ff5400" : run2.bossPhase === 2 ? "#ff3b5c" : "#d64bff";
      c.fillRect(x0, y0, bwid * clamp(b.hp / b.maxHp, 0, 1), 10);
      c.strokeStyle = "rgba(255,255,255,0.5)";
      c.lineWidth = 1;
      c.strokeRect(x0, y0, bwid, 10);
      c.fillStyle = "rgba(255,255,255,0.5)";
      c.fillRect(x0 + bwid * 0.33, y0, 1, 10);
      c.fillRect(x0 + bwid * 0.66, y0, 1, 10);
      c.textAlign = "center";
      c.fillStyle = "#ffd6f5";
      c.font = "bold 10px sans-serif";
      c.fillStyle = "rgba(3,6,20,0.75)"; c.fillRect(x0, y0 + 15, bwid, 17);
      c.fillStyle = BOSSES[run2.bossType] ? BOSSES[run2.bossType].color : "#ffd6f5";
      c.font = "bold 11px sans-serif";
      const phTxt = "P" + run2.bossPhase;
      c.textAlign = "left";
      c.fillText(run2.bossLabel, x0 + 6, y0 + 27);
      c.textAlign = "right";
      c.fillStyle = run2.bossPhase === 3 ? "#ff8a3d" : run2.bossPhase === 2 ? "#ff7b8f" : "#e0a8ff";
      c.fillText(phTxt + (run2.bossPhase === 3 ? " OVERLOAD" : run2.bossPhase === 2 ? " NEW WEAPON" : ""), x0 + bwid - 6, y0 + 27);
      c.textAlign = "center";
      c.fillStyle = "rgba(255,255,255,0.75)";
      c.fillRect(x0 + bwid * 0.33 - 1, y0 - 2, 2, 14);
      c.fillRect(x0 + bwid * 0.66 - 1, y0 - 2, 2, 14);
    }
    if (run2.bannerT > 0) {
      const a = clamp(run2.bannerT / 0.5, 0, 1) * clamp((2.4 - run2.bannerT) / 0.25, 0, 1);
      c.globalAlpha = a;
      const by = h * 0.36;
      c.fillStyle = "rgba(5,8,26,0.7)";
      c.fillRect(0, by - 30, w, 62);
      c.fillStyle = "#4de3ff";
      c.fillRect(0, by - 30, w, 2);
      c.fillRect(0, by + 30, w, 2);
      c.textAlign = "center";
      c.fillStyle = "#ffffff";
      c.font = "bold 20px sans-serif";
      c.fillText(run2.banner, w / 2, by - 2);
      c.fillStyle = "#bcd0f5";
      c.font = "13px sans-serif";
      c.fillText(run2.bannerSub, w / 2, by + 19);
      c.globalAlpha = 1;
    }
    if (run2.t < 6 && run2.wave === 1) {
      c.globalAlpha = clamp(6 - run2.t, 0, 1) * 0.85;
      c.textAlign = "center";
      c.fillStyle = "#cfe0ff";
      c.font = "13px sans-serif";
      c.fillText("Drag anywhere to fly \xB7 guns fire on their own", w / 2, h * 0.62);
      c.globalAlpha = 1;
    }
  };
  (() => {
    let raf = 0;
    let last = performance.now();
    let attrT = 0;
    const loop = (now) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(Math.max((now - last) / 1e3, 0), 0.05);
      last = now;
      attrT += dt;
      const cv = canvas;
      if (!cv) return;
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const w = size.w, h = size.h;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr);
        cv.height = Math.round(h * dpr);
      }
      const c = cv.getContext("2d");
      if (!c) return;
      const run2 = run;
      const m = mode;
      if (run2 && m === "play") update(run2, dt);
      const inRun = m === "play" || m === "draft" || m === "pause" || m === "over";
      render(c, inRun ? run2 : null, w, h, attrT, m === "hangar" || m === "tech");
    };
    raf = requestAnimationFrame(loop);
  })();
  const toLocal = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: (e.clientX - r.left) / Math.max(1, r.width) * size.w, y: (e.clientY - r.top) / Math.max(1, r.height) * size.h };
  };
  const pid = (e) => {
    const n = e;
    return typeof n.pointerId === "number" ? n.pointerId : 0;
  };
  const onDown = (e) => {
    ensureAudio();
    const run2 = run;
    if (!run2 || mode !== "play") return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(pid(e));
    } catch (_e) {
    }
    const p = toLocal(e);
    run2.drag = { id: pid(e), lx: p.x, ly: p.y };
  };
  const onMove = (e) => {
    const run2 = run;
    if (!run2 || !run2.drag || mode !== "play" || run2.clearPhase || run2.intro > 0) return;
    if (run2.drag.id !== pid(e)) return;
    e.preventDefault();
    const p = toLocal(e);
    run2.px += (p.x - run2.drag.lx) * 1.15;
    run2.py += (p.y - run2.drag.ly) * 1.15;
    run2.drag.lx = p.x;
    run2.drag.ly = p.y;
    run2.px = clamp(run2.px, 16, run2.w - 16);
    run2.py = clamp(run2.py, 60, run2.h - 30);
  };
  const onUp = (e) => {
    const run2 = run;
    if (!run2 || !run2.drag) return;
    if (run2.drag.id === pid(e)) run2.drag = null;
  };
  const onKey = (e) => {
    if (e.key === "Tab") return;
  };
  // ---------- DOM UI ----------
  function h(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }
  function button(label, cls, fn) {
    const b = h("button", "btn" + (cls ? " " + cls : ""), label);
    b.type = "button";
    b.addEventListener("click", fn);
    return b;
  }
  function overlay(cls) {
    const o = h("div", "overlay" + (cls ? " " + cls : ""));
    const inner = h("div", "inner");
    o.appendChild(inner);
    return { o, inner };
  }
  function shipIcon(id) {
    const cv = h("canvas", "shipicon");
    cv.width = 116; cv.height = 116;
    const c = cv.getContext("2d");
    c.scale(2, 2);
    drawShip(c, id, 29, 28, 1.25, 0, false);
    return cv;
  }
  const techLocked = (t) => {
    const list = TECH.filter((x) => x.group === t.group);
    const i = list.findIndex((x) => x.id === t.id);
    return i > 0 && save.tech[list[i - 1].id] === 0;
  };
  const buy = (id) => {
    const t = TECH.find((x) => x.id === id); if (!t) return;
    const r = save.tech[id];
    if (r >= t.max || techLocked(t)) return;
    const cost = t.costs[r];
    if (save.scrap < cost) return;
    ensureAudio(); sfx("triangle", 500, 1000, 0.15, 0.07);
    commitSave({ ...save, scrap: save.scrap - cost, tech: { ...save.tech, [id]: r + 1 } });
  };
  const pickShip = (id) => { ensureAudio(); sfx("sine", 600, 900, 0.08, 0.05); commitSave({ ...save, ship: id }); };
  const toggleMute = () => { const m = !save.muted; muted = m; commitSave({ ...save, muted: m }); };
  const doReset = () => {
    if (!confirmReset) { confirmReset = true; renderUI(); return; }
    const s = freshSave(); s.muted = save.muted; confirmReset = false; commitSave(s);
  };
  const muteLabel = () => (save.muted ? "🔇" : "🔊");

  const affordable = () => {
    let n = 0;
    for (const t of TECH) {
      const r = save.tech[t.id];
      if (r >= t.max || techLocked(t)) continue;
      if (save.scrap >= t.costs[r]) n++;
    }
    return n;
  };
  const techButton = (primary) => {
    const n = affordable();
    const b = button("Tech Ladder" + (n > 0 ? " \u00B7 " + n + " ready" : ""), n > 0 ? "ready" : primary ? "primary" : "", () => { confirmReset = false; setMode("tech"); });
    return b;
  };
  const PASSIVE_INFO = {
    hull: [PASSIVES.hull.name, "+12 max hull"],
    shield: [PASSIVES.shield.name, "+10 max shield"],
    magnet: [PASSIVES.magnet.name, "+45% pickup range"],
    crit: [PASSIVES.crit.name, "+8% crit chance"],
  };
  function passiveList(r) {
    const box = h("div", "passives");
    box.appendChild(h("div", "slotlabel", "Passive skills"));
    const items = [];
    for (const k of ["hull", "shield", "magnet", "crit"]) if (r.pas[k] > 0) items.push(PASSIVE_INFO[k][0] + " ×" + r.pas[k]);
    if (r.dmgBoost > 0) items.push("Weapon Tuning ×" + r.dmgBoost + " (+" + r.dmgBoost * 10 + "% dmg)");
    if (r.overcharge > 0) items.push("Core Overcharge ×" + r.overcharge);
    if (!items.length) { box.appendChild(h("div", "tiny", "None yet — passive cards appear in the draft.")); return box; }
    const wrap = h("div", "pills");
    for (const it of items) wrap.appendChild(h("span", "pill", it));
    box.appendChild(wrap);
    return box;
  }
  const killPct = (st) => st.enemiesSpawned > 0 ? Math.round(100 * Math.min(1, st.enemiesKilled / st.enemiesSpawned)) + "%" : "—";
  function statRows(rows) {
    const card = h("div", "card");
    for (const p of rows) { const row = h("div", "row stat"); row.appendChild(h("span", "", p[0])); row.appendChild(h("b", "", String(p[1]))); card.appendChild(row); }
    return card;
  }
  function slotStrip(r) {
    const box = h("div", "slots");
    const add = (label, value, cls) => { const c = h("div", "slot" + (cls ? " " + cls : "")); c.appendChild(h("div", "slotlabel", label)); c.appendChild(h("div", "slotval", value)); box.appendChild(c); };
    add("Primary", PRIMARIES[r.primary].name + " Lv " + r.primaryLv);
    for (let i = 0; i < r.auxSlots; i++) { const a = r.aux[i]; add("Aux " + (i + 1), a ? WEAPONS[a.id].name.replace("Homing ", "").replace("Orbital ", "").replace("EMP / ", "") + " Lv " + a.lv : "empty", a ? "" : "empty"); }
    add("Core", r.core ? CORES[r.core].name.replace(" Core", "") : "empty", r.core ? "" : "empty");
    return box;
  }
  function renderUI() {
    ui.replaceChildren();
    const inPlay = mode === "play" || mode === "pause";
    hudBtns.hidden = !inPlay;
    if (inPlay) {
      hudBtns.replaceChildren();
      const mb = button(muteLabel(), "small", toggleMute); mb.setAttribute("aria-label", "Toggle sound");
      hudBtns.appendChild(mb);
      if (mode === "play") { const pb = button("❚❚", "small", () => setMode("pause")); pb.setAttribute("aria-label", "Pause"); hudBtns.appendChild(pb); }
    }
    if (mode === "pause") {
      const { o, inner } = overlay("panel center");
      inner.appendChild(h("div", "h1", "Paused"));
      if (run) inner.appendChild(h("p", "sub", "Wave " + run.wave + " · " + run.scrap + " scrap collected · Score " + Math.floor(run.score)));
      if (run) {
        const card = h("div", "card");
        card.appendChild(h("div", "cardtitle", "Loadout"));
        const lr = h("div", "row muted"); lr.appendChild(h("span", "", "Primary: " + PRIMARIES[run.primary].name)); lr.appendChild(h("span", "", "Lv " + run.primaryLv)); card.appendChild(lr);
        run.aux.forEach((a, i) => { const row = h("div", "row muted"); row.appendChild(h("span", "", "Aux " + (i + 1) + ": " + WEAPONS[a.id].name)); row.appendChild(h("span", "", "Lv " + a.lv)); card.appendChild(row); });
        const cr = h("div", "row muted"); cr.appendChild(h("span", "", "Core: " + (run.core ? CORES[run.core].name : "empty"))); cr.appendChild(h("span", "", run.dmgBoost > 0 ? "+" + (run.dmgBoost * 10) + "% dmg" : "")); card.appendChild(cr);
        card.appendChild(passiveList(run));
        inner.appendChild(card);
        const st = run.st;
        inner.appendChild(statRows([["Enemies killed", st.enemiesKilled + " / " + st.enemiesSpawned], ["Kill rate", killPct(st)], ["Hits taken", st.hitsTaken], ["Waves cleared", st.wavesCleared]]));
      }
      inner.appendChild(button("Resume", "primary", () => setMode("play")));
      inner.appendChild(button("End run (bank scrap)", "", () => { if (run) { run.dead = true; endRun(run); } }));
      ui.appendChild(o);
    }
    if (mode === "draft" && run) {
      const { o, inner } = overlay("panel");
      const hd = h("div", "row base");
      hd.appendChild(h("div", "h1", "Wave " + run.wave + " cleared"));
      hd.appendChild(h("div", "scrapbig", "\u25C6 " + run.scrap + " scrap"));
      inner.appendChild(hd);
      inner.appendChild(slotStrip(run));
      inner.appendChild(passiveList(run));
      if (pendingAux) {
        inner.appendChild(h("p", "sub", "AUX FULL \u2014 tap a slot to replace it with " + WEAPONS[pendingAux.id].name + "."));
        const rl = h("div", "stack small-gap");
        run.aux.forEach((a, i) => {
          rl.appendChild(button("Replace Slot " + (i + 1) + ": " + WEAPONS[a.id].name + " Lv " + a.lv, "warn", () => replaceAux(i)));
        });
        rl.appendChild(button("Keep my current aux weapons", "", () => { pendingAux = null; renderUI(); }));
        inner.appendChild(rl);
      } else {
        inner.appendChild(h("p", "sub", "Pick one upgrade. Weapons stack up to level 5. Swapping a slot replaces what is there."));
        const list = h("div", "stack");
        draft.forEach((c) => {
          const b = h("button", "card pick tier-" + c.tier.toLowerCase());
          b.type = "button";
          const top = h("div", "row"); top.appendChild(h("span", "picktitle", c.title));
          const tag = c.kind === "primary" ? "Primary" : c.kind === "aux" ? "Aux" : c.kind === "core" ? "Core" : "Passive";
          top.appendChild(h("span", "tier", tag + " \u00B7 " + c.tier));
          b.appendChild(top); b.appendChild(h("div", "desc", c.desc));
          b.addEventListener("click", () => applyCard(c));
          list.appendChild(b);
        });
        inner.appendChild(list);
      }
      // scrap shop
      const shop = h("div", "card shop");
      shop.appendChild(h("div", "cardtitle", "Scrap shop \u00B7 \u25C6 " + run.scrap + " to spend (unspent scrap banks at run end)"));
      const sg = h("div", "shopgrid");
      const rc = rerollCost(run);
      const free = rerolls > 0;
      const rb = button(free ? "Reroll (free \u00D7" + rerolls + ")" : "Reroll cards \u00B7 " + rc + " \u25C6", "shopbtn", reroll);
      rb.disabled = !free && run.scrap < rc;
      sg.appendChild(rb);
      const pc = patchCost(run);
      const pb = button("Patch hull +30% \u00B7 " + pc + " \u25C6", "shopbtn", buyPatch);
      pb.disabled = run.scrap < pc || run.hull >= run.maxHull;
      sg.appendChild(pb);
      const oc = overCost(run);
      const ob = button("+10% damage \u00B7 " + oc + " \u25C6", "shopbtn", buyOver);
      ob.disabled = run.scrap < oc || run.dmgBoost >= 5;
      sg.appendChild(ob);
      const cc = capCost(run);
      const cb = button("Recharge shield +60% · " + cc + " ◆", "shopbtn", buyCap);
      cb.disabled = run.scrap < cc || run.shield >= run.maxShield;
      sg.appendChild(cb);
      const kc = chargeCost(run);
      const kb = button("Core Overcharge · +6% crit & +5% dmg · " + kc + " ◆", "shopbtn", buyCharge);
      kb.disabled = run.scrap < kc || (run.overcharge || 0) >= 3;
      sg.appendChild(kb);
      sg.appendChild(ob);
      shop.appendChild(sg);
      if (run.dmgBoost > 0) shop.appendChild(h("div", "tiny mt4", "Overclock active: +" + (run.dmgBoost * 10) + "% damage this run"));
      inner.appendChild(shop);
      ui.appendChild(o);
    }
    if (mode === "over") {
      const { o, inner } = overlay("panel center");
      inner.appendChild(h("div", "h1", "Ship lost"));
      const card = h("div", "card");
      const rs = result.st || freshStats();
      [["Reached", "Wave " + result.wave], ["Score", result.score + (result.best ? "  · new best" : "")], ["Scrap banked", "+" + result.scrap], ["Total scrap", String(save.scrap)], ["Enemies killed", rs.enemiesKilled + " / " + rs.enemiesSpawned], ["Kill rate", killPct(rs)], ["Hits taken", rs.hitsTaken + " (shield " + rs.shieldHits + " · hull " + rs.hullHits + ")"], ["Bosses downed", rs.bossesDefeated], ["Waves cleared", rs.wavesCleared + (rs.noHitWaves > 0 ? " (" + rs.noHitWaves + " no-hit)" : "")], ["Damage dealt", Math.round(rs.damageDealt)], ["Scrap earned", rs.scrapEarned], ["Scrap spent in shop", rs.scrapSpent]].forEach((p) => {
        const row = h("div", "row stat"); row.appendChild(h("span", "", p[0])); row.appendChild(h("b", "", p[1])); card.appendChild(row);
      });
      inner.appendChild(card);
      if (result.run) inner.appendChild(passiveList(result.run));
      inner.appendChild(button("Fly again", "primary", launch));
      const bank = h("div", "bank");
      bank.appendChild(h("div", "tiny", "Banked scrap"));
      bank.appendChild(h("div", "bankv", "\u25C6 " + save.scrap));
      const na = affordable();
      bank.appendChild(h("div", "tiny", na > 0 ? na + " Tech Ladder upgrade" + (na === 1 ? "" : "s") + " ready to buy" : "Earn more scrap to buy Tech Ladder upgrades"));
      inner.appendChild(bank);
      inner.appendChild(techButton(false));
      inner.appendChild(button("Hangar", "", () => setMode("hangar")));
      ui.appendChild(o);
    }
    if (mode === "hangar") {
      const { o, inner } = overlay("");
      const head = h("div", "row top");
      const ht = h("div", "");
      const hub = h("a", "hub", "← Hub"); hub.href = "/";
      ht.appendChild(hub);
      ht.appendChild(h("div", "h1 big", "Starfall Rogue"));
      ht.appendChild(h("p", "sub", "v0.3 playtest · vertical roguelite shooter"));
      head.appendChild(ht);
      const mb = button(muteLabel(), "small light", toggleMute); mb.setAttribute("aria-label", "Toggle sound");
      head.appendChild(mb);
      inner.appendChild(head);
      const stats = h("div", "stats");
      [["Banked scrap", "\u25C6 " + save.scrap], ["Best wave", String(save.bestWave)], ["Best score", String(save.bestScore)]].forEach((m, mi) => {
        const c = h("div", "card stat-card" + (mi === 0 ? " scrapcard" : "")); c.appendChild(h("div", "tiny", m[0])); c.appendChild(h("div", "statv", m[1])); stats.appendChild(c);
      });
      inner.appendChild(stats);
      inner.appendChild(h("div", "section", "Choose your ship"));
      const ships = h("div", "stack small-gap");
      ["viper", "bastion", "swarm"].forEach((id) => {
        const s = SHIPS[id];
        const sel = save.ship === id;
        const b = h("button", "card ship" + (sel ? " selected" : ""));
        b.type = "button";
        b.addEventListener("click", () => pickShip(id));
        b.appendChild(shipIcon(id));
        const info = h("div", "shipinfo");
        const t = h("div", "row"); t.appendChild(h("span", "shipname", s.name)); t.appendChild(h("span", "role", sel ? "Selected" : s.role));
        info.appendChild(t);
        info.appendChild(h("div", "desc", s.blurb));
        info.appendChild(h("div", "tiny mt4", "Hull " + s.hull + " · Shield " + s.shield + " · Speed " + Math.round(s.speed * 100) + "%"));
        b.appendChild(info);
        ships.appendChild(b);
      });
      inner.appendChild(ships);
      const acts = h("div", "stack small-gap mt");
      acts.appendChild(button("Launch", "primary", launch));
      acts.appendChild(techButton(false));
      acts.appendChild(button("Career Stats", "", () => setMode("stats")));
      const sid = save.ship;
      const slotsInfo = h("div", "tiny slotsline", "Slots: 1 Primary \u00B7 " + (sid === "swarm" ? 3 : 2) + " Aux \u00B7 1 Core. Starts with " + (sid === "bastion" ? "Tri-Spread" : "Twin Pulse") + (sid === "swarm" ? " + 2 Orbital Gun Drones" : "") + ".");
      acts.appendChild(slotsInfo);
      inner.appendChild(acts);
      inner.appendChild(h("p", "sub mt", "Drag anywhere on the screen to fly; your thumb never covers the ship. Guns fire automatically. Clear a wave to draft one of three upgrades, and spend run scrap in the Scrap shop on that screen. Every third wave is a Sector Boss. Scrap collected during a run is banked when the run ends."));
      ui.appendChild(o);
    }
    if (mode === "stats") {
      const { o, inner } = overlay("");
      const head = h("div", "row top");
      head.appendChild(h("div", "h1", "Career Stats"));
      head.appendChild(button("Hangar", "small light", () => setMode("hangar")));
      inner.appendChild(head);
      const L = { ...freshStats(), ...(save.stats || {}) };
      L.highestWave = Math.max(L.highestWave, save.bestWave);
      L.bestScore = Math.max(L.bestScore, save.bestScore);
      inner.appendChild(h("p", "sub", "Lifetime totals across every run. These are the numbers future achievements will use."));
      inner.appendChild(statRows([
        ["Runs flown", L.runs], ["Highest wave", L.highestWave], ["Best score", L.bestScore],
        ["Enemies killed", L.enemiesKilled], ["Enemies spawned", L.enemiesSpawned], ["Kill rate", killPct(L)],
        ["Bosses defeated", L.bossesDefeated], ["Waves cleared", L.wavesCleared], ["No-hit waves", L.noHitWaves],
        ["Hits taken", L.hitsTaken], ["Shield hits", L.shieldHits], ["Hull hits", L.hullHits],
        ["Damage dealt", Math.round(L.damageDealt)], ["Power-ups collected", L.powerUpsCollected],
        ["Scrap earned", L.scrapEarned], ["Scrap spent in shops", L.scrapSpent], ["Shop purchases", L.shopPurchases],
      ]));
      inner.appendChild(button("Back to Hangar", "primary", () => setMode("hangar")));
      ui.appendChild(o);
    }
    if (mode === "tech") {
      const { o, inner } = overlay("");
      const head = h("div", "row base");
      head.appendChild(h("div", "h1", "Tech Ladder"));
      head.appendChild(h("div", "scrapv", "◆ " + save.scrap + " scrap"));
      inner.appendChild(head);
      inner.appendChild(h("p", "sub", "Permanent upgrades. Each rung unlocks after you buy the rung above it in the same branch."));
      GROUPS.forEach((gname) => {
        const g = h("div", "group");
        g.appendChild(h("div", "groupname", gname.toUpperCase()));
        const list = h("div", "stack tiny-gap");
        TECH.filter((t) => t.group === gname).forEach((t) => {
          const r = save.tech[t.id];
          const locked = techLocked(t);
          const maxed = r >= t.max;
          const cost = maxed ? 0 : t.costs[r];
          const can = !locked && !maxed && save.scrap >= cost;
          const row = h("div", "card tech" + (locked ? " locked" : ""));
          const info = h("div", "shipinfo");
          info.appendChild(h("div", "techname", (locked ? "🔒 " : "") + t.name));
          info.appendChild(h("div", "desc", t.desc));
          const pips = h("div", "pips");
          for (let i = 0; i < t.max; i++) pips.appendChild(h("span", "pip" + (i < r ? " on" : "")));
          info.appendChild(pips);
          row.appendChild(info);
          const bb = button(locked ? "Locked" : maxed ? "Max" : cost + " ◆", "buy" + (can ? " can" : ""), () => buy(t.id));
          bb.disabled = !can;
          row.appendChild(bb);
          list.appendChild(row);
        });
        g.appendChild(list);
        inner.appendChild(g);
      });
      const acts = h("div", "stack small-gap");
      acts.appendChild(button("Back to Hangar", "primary", () => setMode("hangar")));
      acts.appendChild(button(confirmReset ? "Tap again to erase all progress" : "Reset progress", "danger", doReset));
      inner.appendChild(acts);
      ui.appendChild(o);
    }
  }

  // ---------- boot ----------
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  window.addEventListener("resize", measure);
  window.addEventListener("orientationchange", () => window.setTimeout(measure, 200));
  if (window.visualViewport) window.visualViewport.addEventListener("resize", measure);
  document.addEventListener("visibilitychange", () => { if (document.hidden && mode === "play") setMode("pause"); });
  measure();
  window.setTimeout(measure, 300);
  renderUI();
})();
