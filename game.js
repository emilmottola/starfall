const STAT_KEYS = ["runs", "enemiesKilled", "enemiesSpawned", "bossesDefeated", "threat2Bosses", "threat3Bosses", "minibossesDefeated", "rivalDefeats", "allyAssists", "hitsTaken", "shieldHits", "hullHits", "damageDealt", "wavesCleared", "noHitWaves", "scrapEarned", "scrapSpent", "keysEarned", "keysSpent", "coresEarned", "coresSpent", "highestWave", "bestScore", "powerUpsCollected", "shopPurchases", "asteroidsDestroyed", "auxKills", "critsLanded", "combosActivated", "heroKills"];
function freshStats() { const o = {}; for (const k of STAT_KEYS) o[k] = 0; return o; }
(() => {
'use strict';
const canvas = document.getElementById('game');
const stage = document.getElementById('stage');
const playHud = document.getElementById('playhud');
const playfield = document.getElementById('playfield');
const ui = document.getElementById('ui');
const hudBtns = document.getElementById('hudbtns');
const hudWaveEl = document.getElementById('hud-wave');
const hudTagEl = document.getElementById('hud-tag');
const hudScoreEl = document.getElementById('hud-score');
const hudScrapEl = document.getElementById('hud-scrap');
const hudKeysEl = document.getElementById('hud-keys');
const hudCoresEl = document.getElementById('hud-cores');
const hudTrackEl = document.getElementById('hud-track');
let stars = [];
let run = null;
const VERSION = 'v0.31';
let hudBtnsBottom = 0;
let expandedInfoKey = null;
let lastHudSig = "";
const WEAPON_LV_PALETTES = [
  null,
  { main: "#6ee7b7", core: "#d1fae5", outer: "rgba(110,231,183,0.22)", spark: "#a7f3d0" },   // Lv.1 Soft Mint
  { main: "#2dd4bf", core: "#ccfbf1", outer: "rgba(45,212,191,0.24)", spark: "#5eead4" },   // Lv.2 Bright Seafoam
  { main: "#22d3ee", core: "#cffafe", outer: "rgba(34,211,238,0.26)", spark: "#67e8f9" },   // Lv.3 Crisp Cyan
  { main: "#38bdf8", core: "#e0f2fe", outer: "rgba(56,189,248,0.28)", spark: "#7dd3fc" },   // Lv.4 Sky / Azure Blue
  { main: "#a78bfa", core: "#f5f3ff", outer: "rgba(109,40,217,0.32)", spark: "#c4b5fd" },   // Lv.5 Cool Electric Violet
  { main: "#c4b5fd", core: "#ffffff", outer: "rgba(124,58,237,0.34)", spark: "#ede9fe" }    // Lv.6 Apex Prism Violet-White
];
const weaponLevelPalette = (lv) => WEAPON_LV_PALETTES[clamp(Math.floor(lv || 1), 1, 6)];
const SECTOR_WAVES = 4;
const BEAM_AST_TICK = 0.1; // v0.13: Ion Laser asteroid hit tick (was 0.28s)
let selectedTechId = 'core';
let treeZoom = 1;
let prevTreeCenter = null;
let mode = 'splash';
let lastMode = '';
let inspectItem = null;
let draft = [];
let rerolls = 0;
let muted = false;
let save = null;
const TAU = Math.PI * 2;
// ---------- v0.16 Dark-Mecha HD Sprite & Parallax Registry ----------
const SPRITE_NAMES = [
  "ship_viper", "ship_bastion", "ship_swarm", "ship_phantom", "ship_vex", "ship_kestrel",
  "drone_wingman", "drone_carrier", "boss_2_pod",
  "boss_1", "boss_1_pod", "boss_2", "boss_3", "boss_4", "boss_5",
  "enemy_scout", "enemy_weaver", "enemy_gunship", "enemy_sniper", "enemy_carrier",
  "enemy_bulwark", "enemy_bomber", "enemy_miniboss", "enemy_volatile", "enemy_lancer",
  "asteroid_1", "asteroid_2", "asteroid_3",
  "bg_nebula_deep", "bg_nebula_mid", "bg_nebula_boss"
];
const SPRITES = {};
const SPRITE_BAKED = {};
// v0.17/v0.21 readability pass: friend/foe rim colors baked ONCE at load into offscreen canvases.
const BAKE_HOSTILE = new Set([
  "ship_vex", "boss_1", "boss_1_pod", "boss_2", "boss_2_pod", "boss_3", "boss_4", "boss_5",
  "drone_carrier",
  "enemy_scout", "enemy_weaver", "enemy_gunship", "enemy_sniper", "enemy_carrier",
  "enemy_bulwark", "enemy_bomber", "enemy_miniboss", "enemy_volatile", "enemy_lancer"
]);
const BAKE_FRIENDLY = new Set(["ship_viper", "ship_bastion", "ship_swarm", "ship_phantom", "ship_kestrel", "drone_wingman"]);
const BAKE_ASTEROID = new Set(["asteroid_1", "asteroid_2", "asteroid_3"]);
function bakeAdjust(cv, bright, contrast, sat, dark) {
  // Pixel-level brightness/contrast/saturation (works identically on iOS Safari & Chrome; no ctx.filter dependency)
  const g = cv.getContext("2d");
  let id;
  try { id = g.getImageData(0, 0, cv.width, cv.height); } catch (_e) { return; }
  const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    let r = d[i], gg = d[i + 1], b = d[i + 2];
    if (sat !== 1) {
      const l = 0.299 * r + 0.587 * gg + 0.114 * b;
      r = l + (r - l) * sat; gg = l + (gg - l) * sat; b = l + (b - l) * sat;
    }
    r = ((r - 128) * contrast + 128) * bright * dark;
    gg = ((gg - 128) * contrast + 128) * bright * dark;
    b = ((b - 128) * contrast + 128) * bright * dark;
    d[i] = r < 0 ? 0 : r > 255 ? 255 : r;
    d[i + 1] = gg < 0 ? 0 : gg > 255 ? 255 : gg;
    d[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b;
  }
  g.putImageData(id, 0, 0);
}
function tintSilhouette(src, color) {
  const t = document.createElement("canvas");
  t.width = src.width; t.height = src.height;
  const g = t.getContext("2d");
  g.drawImage(src, 0, 0);
  g.globalCompositeOperation = "source-in";
  g.fillStyle = color;
  g.fillRect(0, 0, t.width, t.height);
  return t;
}
function bakeSprite(name, im) {
  const hostile = BAKE_HOSTILE.has(name), friendly = BAKE_FRIENDLY.has(name), rock = BAKE_ASTEROID.has(name);
  if (!hostile && !friendly && !rock) return;
  const sw = im.naturalWidth, sh = im.naturalHeight;
  if (!sw || !sh) return;
  const body = document.createElement("canvas");
  body.width = sw; body.height = sh;
  body.getContext("2d").drawImage(im, 0, 0);
  if (rock) {
    bakeAdjust(body, 1, 1.02, 0.34, 0.78); // v0.21: brighter cool slate rock so small fragments stay crisp against nebulae
    body._pad = 0; body._srcW = sw; body._srcH = sh;
    SPRITE_BAKED[name] = body;
    return;
  }
  bakeAdjust(body, hostile ? 1.38 : 1.22, hostile ? 1.18 : 1.08, 1, 1);
  // Rim thickness ~2.4 CSS px at typical on-screen size; offsets are in source pixels.
  const dispW = hostile
    ? (name.startsWith("boss_") && name !== "boss_1_pod" && name !== "boss_2_pod" ? 138 : name === "enemy_miniboss" ? 78 : name === "boss_2_pod" ? 36 : name === "drone_carrier" ? 28 : 44)
    : (name === "drone_wingman" ? 30 : 62);
  const off = Math.max(3, Math.round(sw / dispW * 2.4));
  const pad = off + Math.ceil(sw * 0.03) + 2;
  const out = document.createElement("canvas");
  out.width = sw + pad * 2; out.height = sh + pad * 2;
  const g = out.getContext("2d");
  const rimCol = hostile ? "#ff4536" : "#38e8ff";
  // Rim from the BRIGHTENED body silhouette dilated outward only (never covers interior detail)
  const tint = tintSilhouette(body, rimCol);
  
  // Soft under-plate: slightly enlarged silhouette
  const grow = sw * 0.022;
  g.globalAlpha = hostile ? 0.34 : 0.26;
  g.drawImage(tint, pad - grow, pad - grow, sw + grow * 2, sh + grow * 2);
  // Crisp silhouette rim in 8 directions
  g.globalAlpha = hostile ? 0.72 : 0.66;
  const dg = off * 0.7071;
  const dirs = [[off, 0], [-off, 0], [0, off], [0, -off], [dg, dg], [-dg, dg], [dg, -dg], [-dg, -dg]];
  for (const [dx, dy] of dirs) g.drawImage(tint, pad + dx, pad + dy);
  if (hostile) {
    // Second, tighter hot-orange inner edge so the rim reads warm coral rather than flat red
    const inner = tintSilhouette(body, "#ff8a4a");
    g.globalAlpha = 0.5;
    const o2 = off * 0.5, d2 = o2 * 0.7071;
    for (const [dx, dy] of [[o2, 0], [-o2, 0], [0, o2], [0, -o2], [d2, d2], [-d2, d2], [d2, -d2], [-d2, -d2]]) g.drawImage(inner, pad + dx, pad + dy);
  }
  g.globalAlpha = 1;
  g.drawImage(body, pad, pad);
  if (hostile || friendly) {
    // Punch the original silhouette out of the rim layer so only the OUTSIDE edge remains
    const rg = out.getContext("2d");
    const ring = document.createElement("canvas");
    ring.width = out.width; ring.height = out.height;
    const q = ring.getContext("2d");
    q.drawImage(out, 0, 0);
    q.globalCompositeOperation = "destination-out";
    q.drawImage(body, pad, pad);
    // Rebuild: rim ring first, body on top
    rg.clearRect(0, 0, out.width, out.height);
    rg.drawImage(ring, 0, 0);
    rg.drawImage(body, pad, pad);
  }
  out._pad = pad; out._srcW = sw; out._srcH = sh;
  SPRITE_BAKED[name] = out;
}
for (const _sn of SPRITE_NAMES) {
  const _im = new Image();
  _im.decoding = "async";
  const _nm = _sn;
  _im.onload = () => { try { bakeSprite(_nm, _im); } catch (_e) { /* fall back to raw sprite */ } };
  _im.src = "./assets/" + _sn + ".webp";
  SPRITES[_sn] = _im;
}
function spr(name) {
  const bk = SPRITE_BAKED[name];
  if (bk) return bk;
  const im = SPRITES[name];
  return (im && im.complete && im.naturalWidth > 0) ? im : null;
}
// Draw a (possibly padded, rim-baked) sprite centered, keeping the body at w x h.
function drawSpr(c, im, w, h) {
  if (im._pad) {
    const dw = w * im.width / im._srcW, dh = h * im.height / im._srcH;
    c.drawImage(im, -dw * 0.5, -dh * 0.5, dw, dh);
  } else {
    c.drawImage(im, -w * 0.5, -h * 0.5, w, h);
  }
}
function drawSprHit(c, im, w, h, flash) {
  drawSpr(c, im, w, h);
  if (flash) {
    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = 0.78;
    drawSpr(c, im, w, h);
    c.restore();
  }
}
// Pre-rendered depth-of-field bokeh star dots (zero per-frame gradients, zero shadowBlur)
const STAR_SPRITES = (() => {
  const mk = (sz, cols) => {
    const cv = document.createElement("canvas");
    cv.width = sz; cv.height = sz;
    const g = cv.getContext("2d");
    const cx = sz * 0.5;
    for (const [r, col] of cols) {
      g.fillStyle = col;
      g.beginPath(); g.arc(cx, cx, r, 0, TAU); g.fill();
    }
    return cv;
  };
  return [
    mk(18, [[8.5, "rgba(130,110,255,0.08)"], [5.5, "rgba(160,150,255,0.18)"], [2.6, "rgba(215,220,255,0.55)"], [1.1, "rgba(255,255,255,0.85)"]]),
    mk(18, [[8.5, "rgba(230,90,190,0.08)"], [5.2, "rgba(255,130,210,0.16)"], [2.4, "rgba(255,210,240,0.5)"], [1.0, "rgba(255,245,255,0.82)"]]),
    mk(12, [[5.2, "rgba(95,210,255,0.14)"], [2.8, "rgba(175,235,255,0.42)"], [1.2, "#ffffff"]]),
    mk(12, [[5.0, "rgba(255,210,165,0.12)"], [2.5, "rgba(255,232,200,0.38)"], [1.1, "#fffaf0"]])
  ];
})();
let starsFar = [], starsMid = [], starsFore = [];
let bgScrollDeep = 0, bgScrollMid = 0, bossBgMix = 0;
function initParallaxStars() {
  starsFar = []; starsMid = []; starsFore = [];
  for (let i = 0; i < 28; i++) starsFar.push({ x: Math.random(), y: Math.random(), s: 7 + Math.random() * 9, sp: 8 + Math.random() * 10, k: i & 1, ph: Math.random() * TAU });
  for (let i = 0; i < 36; i++) starsMid.push({ x: Math.random(), y: Math.random(), s: 4 + Math.random() * 6, sp: 32 + Math.random() * 34, k: 2 + (i & 1), ph: Math.random() * TAU });
  for (let i = 0; i < 12; i++) starsFore.push({ x: Math.random(), y: Math.random(), len: 10 + Math.random() * 18, sp: 135 + Math.random() * 95, a: 0.14 + Math.random() * 0.22 });
}
function drawTiledBg(c, im, w, h, scrollY, alpha) {
  if (!im) return;
  const tileH = Math.max(h, Math.round(w * (im.naturalHeight / im.naturalWidth)));
  let y = ((scrollY % tileH) + tileH) % tileH;
  c.save();
  if (alpha < 0.999) c.globalAlpha = alpha;
  c.drawImage(im, 0, y - tileH, w, tileH);
  c.drawImage(im, 0, y, w, tileH);
  if (y + tileH < h) c.drawImage(im, 0, y + tileH, w, tileH);
  c.restore();
}
const SAVE_KEY = "emil_space_shooter_v01";
const DIFFS = {
  cadet: { name: "Cadet", hp: 0.72, shot: 0.78, dmg: 0.68, fire: 1.25, ast: 0.75, reward: 0.85, blurb: "Easier: enemies have less HP, slower & weaker shots, fire less often. Scrap & score 0.85x." },
  standard: { name: "Standard", hp: 1, shot: 1, dmg: 1, fire: 1, ast: 1, reward: 1, blurb: "The classic Starfall challenge." },
  ace: { name: "Ace", hp: 1.28, shot: 1.15, dmg: 1.25, fire: 0.85, ast: 1, reward: 1.25, blurb: "Harder: tougher enemies, faster & stronger shots, fire more often. Scrap & score 1.25x." }
};
const DIFF_IDS = ["cadet", "standard", "ace"];
const THREAT_MODS = [
  { id: "aegis_fleet", name: "Aegis Fleet", icon: "◈", scrapPct: 22, desc: "+18% foes & +16% shot speed per Threat Lv · Heavy hulls gain 42% recharging shields." },
  { id: "emp_disruptors", name: "EMP Disruptors", icon: "◎", scrapPct: 22, desc: "+18% foes & +16% shot speed per Threat Lv · Champions, Minibosses & Vex fire EMP shockwaves." },
  { id: "missile_barrage", name: "Missile Barrage", icon: "➤", scrapPct: 22, desc: "+18% foes & +16% shot speed per Threat Lv · Heavy foes & Bosses fire homing micro-missiles." },
  { id: "double_mutator", name: "Volatile Sectors", icon: "⚡", scrapPct: 22, desc: "+18% foes & +16% shot speed per Threat Lv · Every wave stacks 2 Sector Mutators at once." },
  { id: "relentless_vanguard", name: "Relentless Vanguard", icon: "⚔", scrapPct: 22, desc: "+18% foes & +16% shot speed per Threat Lv · 25% faster spawns with extra Dive & Flank wings." },
  { id: "overclocked_command", name: "Overclocked Command", icon: "★", scrapPct: 22, desc: "+18% foes & +16% shot speed per Threat Lv · Bosses & Vex attack faster with extra P2/P3 patterns." }
];
const THREAT_MOD_IDS = THREAT_MODS.map((m) => m.id);
const threatUnlocked = (s) => (((s && s.stats && s.stats.bossesDefeated) || 0) >= 1) || ((s && s.bestWave) || 0) >= 5;
const coresDiscovered = (s, r) => ((s && s.cores) || 0) > 0 || ((s && s.stats && s.stats.coresEarned) || 0) > 0 || ((r && (r.starCores || r.cores)) || 0) > 0;
const activeThreatMods = (s) => threatUnlocked(s) && Array.isArray(s && s.threatMods) ? s.threatMods.filter((id) => THREAT_MOD_IDS.includes(id)) : [];
const hasThreat = (run2, id) => !!(run2 && run2.threatMods && run2.threatMods.includes(id));
const hasMut = (run2, id) => !!(run2 && (run2.mutator === id || (run2.mutators && run2.mutators.includes(id))));
const totalTechRanksOf = (s) => Object.values((s && s.tech) || {}).reduce((a, b) => a + (b || 0), 0);
const bossTechFloorMul = (s) => 1 + Math.min(1.45, 0.028 * totalTechRanksOf(s));
const diffOf = () => (run && run.diff && DIFFS[run.diff]) || DIFFS[save && save.difficulty] || DIFFS.standard;
const SHIP_IDS = ["viper", "bastion", "swarm", "phantom"];
const SHIPS = {
  viper: { name: "Viper Mk.IV", role: "Interceptor", sig: "ricochet", speed: 1.22, hull: 80, shield: 18, regen: 1, hitR: 7, color: "#4de3ff", blurb: "Fast and nimble with a tight hitbox. Exclusive Signature: Ricochet Crit Matrix (escalating crit & bouncing primary shots).", tags: ["Pulse Repeater", "Ricochet Crit", "Light hull"] },
  bastion: { name: "Bastion", role: "Dreadnought", sig: "nova", speed: 0.86, hull: 150, shield: 36, regen: 0.9, hitR: 13, color: "#ffb347", blurb: "Heavy hull and shield with a Scatter Burst Cannon. Exclusive Signature: Reactive EMP Nova (per-wave automatic bullet-clear saves).", tags: ["Scatter Burst", "Reactive EMP", "Heavy hull"] },
  swarm: { name: "Swarmkeeper", role: "Carrier", sig: "drones", speed: 1, hull: 110, shield: 26, regen: 1.6, hitR: 10, color: "#9dff6a", blurb: "Carrier chassis with fast shield regen. Exclusive Signature: Wingman Drone Squadron (scales up to 5 autonomous homing drones).", tags: ["Wingman Drones", "Fast regen", "Carrier"] },
  phantom: { name: "Phantom Mk.IX", role: "Stealth Trophy", sig: "phase", speed: 1.14, hull: 95, shield: 24, regen: 1.25, hitR: 8, color: "#ff5c9e", blurb: "Unlockable stealth hull with Kinetic Piercing Railgun. Exclusive Signature: Phantom Flow (weave close to bullets in a tight halo ring for up to 30 fast-decaying stacks: +25% Fire Rate & +30% Crit).", tags: ["Piercing Rail", "Phantom Flow", "Trophy Hull"] }
};
const SHIP_UNLOCKS = {
  viper: { label: "Starter Hull", check: () => true, prog: () => ({ cur: 1, max: 1, txt: "Unlocked" }) },
  bastion: {
    label: "Complete 5 Runs & defeat 8 Bosses lifetime",
    check: (s) => ((s.stats && s.stats.runs) || 0) >= 5 && ((s.stats && s.stats.bossesDefeated) || 0) >= 8,
    prog: (s) => {
      const r = Math.min(5, (s.stats && s.stats.runs) || 0);
      const b = Math.min(8, (s.stats && s.stats.bossesDefeated) || 0);
      const pct = Math.round(((r / 5) + (b / 8)) * 50);
      return { cur: pct, max: 100, txt: "Runs " + r + "/5 · Bosses " + b + "/8" };
    }
  },
  swarm: {
    label: "Defeat 18 Bosses & defeat Vex 6× lifetime",
    check: (s) => ((s.stats && s.stats.bossesDefeated) || 0) >= 18 && ((s.stats && s.stats.rivalDefeats) || 0) >= 6,
    prog: (s) => {
      const b = Math.min(18, (s.stats && s.stats.bossesDefeated) || 0);
      const v = Math.min(6, (s.stats && s.stats.rivalDefeats) || 0);
      const pct = Math.round(((b / 18) + (v / 6)) * 50);
      return { cur: pct, max: 100, txt: "Bosses " + b + "/18 · Vex " + v + "/6" };
    }
  },
  phantom: {
    label: "Defeat 30 Bosses & defeat 5 Bosses at Threat 3+",
    check: (s) => ((s.stats && s.stats.bossesDefeated) || 0) >= 30 && ((s.stats && s.stats.threat3Bosses) || 0) >= 5,
    prog: (s) => {
      const b = Math.min(30, (s.stats && s.stats.bossesDefeated) || 0);
      const t3 = Math.min(5, (s.stats && s.stats.threat3Bosses) || 0);
      const pct = Math.round(((b / 30) + (t3 / 5)) * 50);
      return { cur: pct, max: 100, txt: "Bosses " + b + "/30 · Threat 3+ " + t3 + "/5" };
    }
  }
};
const SIGNATURES = {
  ricochet: {
    id: "ricochet",
    ship: "viper",
    name: "Ricochet Crit Matrix",
    short: "Ricochet Crit",
    desc: [
      "",
      "+6% Crit · Crits ricochet 1× at 50% damage per bounce",
      "+10% Crit · +12% Crit DMG · crit ricochet 1× · 50% damage per bounce",
      "+14% Crit · +20% Crit DMG · crit ricochet 2× · 50% damage per bounce",
      "+18% Crit · +28% Crit DMG · crit ricochet 2× · 50% damage per bounce",
      "+22% Crit · +35% Crit DMG · crit ricochet 3× · 50% damage per bounce"
    ],
    critBonus: [0, 0.06, 0.10, 0.14, 0.18, 0.22],
    critDmgBonus: [0, 0, 0.12, 0.20, 0.28, 0.35],
    bounces: [0, 1, 1, 2, 2, 3]
  },
  nova: {
    id: "nova",
    ship: "bastion",
    name: "Reactive EMP Nova",
    short: "Reactive EMP",
    desc: [
      "",
      "1 reactive EMP save/wave — fires when a shot would hit you",
      "2 EMP saves/wave · wider blast radius",
      "3 EMP saves/wave · +50% EMP blast damage",
      "4 EMP saves/wave · wider threat clear",
      "5 EMP saves/wave · huge reactive blast & heavy DMG"
    ]
  },
  drones: {
    id: "drones",
    ship: "swarm",
    name: "Wingman Drone Squadron",
    short: "Wingman Drones",
    desc: [
      "",
      "1 autonomous Wingman Drone · direct fire at the nearest target",
      "2 Wingman Drones · +20% fire rate · 2nd drone leads moving targets",
      "3 Wingman Drones · rapid-lock · 3rd drone hunts the highest-HP foe with lead shots",
      "4 Wingman Drones · +30% damage · 4th drone sweeps the lowest threat with lead shots",
      "5 Wingman Drones · heavy salvo (+55% DMG) · extra sweeper for split-target coverage"
    ]
  },
  phase: {
    id: "phase",
    ship: "phantom",
    name: "Phantom Flow",
    short: "Phantom Flow",
    desc: [
      "",
      "Close-graze bullets in tight halo (31px): +1 Flow (max 30) for up to +25% Fire Rate & +30% Crit; drains fast after 1.4s",
      "Graze Ring 33px · 1.5s grace · slightly slower Flow drain",
      "Graze Ring 34px · 1.6s grace · steadier Flow retention",
      "Graze Ring 35px · 1.7s grace · +15% Crit DMG at 20+ Flow stacks",
      "Graze Ring 36px · 1.8s grace · +25% Crit DMG at 20+ Flow stacks"
    ],
    ringR: [0, 31, 33, 34, 35, 36],
    grace: [0, 1.4, 1.5, 1.6, 1.7, 1.8],
    decay: [0, 4.4, 4.2, 4.0, 3.8, 3.6],
    critDmg20: [0, 0, 0, 0, 0.15, 0.25]
  }
};
const AUX_COMBOS = {
  "cryo+missiles":  { id: "cryo+missiles",  name: "Shatter Nova",        short: "Every 3rd Cryo triggers Frost Nova + +45% missile DMG vs chilled", desc: "Homing Missiles deal +45% damage to chilled foes, and every 3rd Cryo Lance hit unleashes a crystalline Shatter Nova ring." },
  "blades+grav":    { id: "blades+grav",    name: "Vortex Shred",        short: "Every 2nd Gravity Pod collapses in a Sawstorm Shockwave", desc: "Plasma Blades spin 30% faster (+40% DMG in wells) and every 2nd Gravity Pod collapse detonates an expanding magenta Sawstorm Shockwave." },
  "arc+cryo":       { id: "arc+cryo",       name: "Superconductor",      short: "Arc jumps +2 extra foes & +30% DMG vs chilled", desc: "Arc Lightning chains to 2 extra targets and deals +30% bonus damage against chilled enemies." },
  "grav+missiles":  { id: "grav+missiles",  name: "Cluster Singularity", short: "Missiles near Gravity Pod blast 1.5× wider", desc: "Missiles detonating near an active Gravity Pod trigger a 1.5× wider concussive shockwave." },
  "arc+blades":     { id: "arc+blades",     name: "Storm Saw",           short: "Blade hits zap a nearby foe with mini arc", desc: "Every Plasma Blade slice discharges a mini arc-lightning bolt into the nearest foe." },
  "arc+grav":       { id: "arc+grav",       name: "Tesla Singularity",   short: "Every 2nd Gravity Pod pulses crackling Tesla arcs to all trapped foes", desc: "Every 2nd Gravity Pod enters Tesla Singularity mode, firing high-voltage multi-branch lightning arcs into every trapped enemy." },
  "blades+missiles":{ id: "blades+missiles",name: "Flak Orbit",          short: "Every 3rd missile volley fires radial flak from Blades", desc: "Every 3rd Homing Missile launch fires bonus radial flak sparks outward from every orbiting Plasma Blade." },
  "cryo+grav":      { id: "cryo+grav",      name: "Cryo Singularity",    short: "Gravity Pods chill & deal frost DOT", desc: "Gravity Pods continuously chill trapped foes and deal periodic sub-zero frost damage." },
  "arc+missiles":   { id: "arc+missiles",   name: "Storm Salvo",         short: "Every 3rd missile is a Lightning-Arc Missile chaining 4 foes", desc: "Every 3rd Homing Missile launches supercharged with electric cyan lightning that chains to up to 4 nearby enemies on impact." },
  "blades+cryo":    { id: "blades+cryo",    name: "Frost Reaper",        short: "Blades apply chill & +35% DMG vs chilled", desc: "Plasma Blade slices chill enemies on hit and deal +35% damage to already chilled targets." }
};
const activeAuxCombo = (run2) => {
  if (!run2 || !run2.aux || run2.aux.length < 2) return null;
  const key = [run2.aux[0].id, run2.aux[1].id].sort().join("+");
  return AUX_COMBOS[key] || null;
};
const comboPreviewFor = (run2, auxId) => {
  if (!run2 || !run2.aux || run2.aux.length !== 1 || run2.aux[0].id === auxId) return null;
  const key = [run2.aux[0].id, auxId].sort().join("+");
  return AUX_COMBOS[key] || null;
};
const CONTRACT_METRICS = ["asteroids", "auxKills", "crits", "noHitWave", "waves", "boss", "miniboss", "vex", "bossLike", "kills", "pups"];
function freshContractDone() {
  const o = { total: 0 };
  for (const m of CONTRACT_METRICS) o[m] = 0;
  return o;
}
function totalContractsDone(s) {
  return (s && s.contractDone && typeof s.contractDone.total === "number") ? s.contractDone.total : 0;
}
function metricContractsDone(s, m) {
  return (s && s.contractDone && typeof s.contractDone[m] === "number") ? s.contractDone[m] : 0;
}
const ACHIEVEMENTS = [
  // v0.20 Re-tuned Milestones & Single-Run Feats (all prior unlocked IDs preserved in localStorage)
  { id: "first_boss",   cat: "milestone", name: "Boss Breaker",       desc: "Defeat 5 bosses lifetime",                      scrap: 120, keys: 1, prog: (s) => [s.stats.bossesDefeated || 0, 5], check: (s) => (s.stats.bossesDefeated || 0) >= 5 },
  { id: "rock_breaker", cat: "milestone", name: "Rock Breaker",       desc: "Destroy 250 asteroids lifetime",                scrap: 100, keys: 1, prog: (s) => [s.stats.asteroidsDestroyed || 0, 250], check: (s) => (s.stats.asteroidsDestroyed || 0) >= 250 },
  { id: "rival_hunter", cat: "milestone", name: "Rival Hunter",       desc: "Defeat Vex 5 times lifetime",                   scrap: 130, keys: 1, prog: (s) => [s.stats.rivalDefeats || 0, 5], check: (s) => (s.stats.rivalDefeats || 0) >= 5 },
  { id: "untouchable",  cat: "milestone", name: "Untouchable",        desc: "Clear 5 no-hit waves in a single run",          scrap: 140, keys: 1, prog: (s, r) => [r && r.st ? (r.st.noHitWaves || 0) : 0, 5], check: (s, r) => !!(r && r.st && (r.st.noHitWaves || 0) >= 5) },
  { id: "combo_pilot",  cat: "milestone", name: "Combo Master",       desc: "Reach Wave 14+ with an active Dual-Aux Combo",  scrap: 180, keys: 1, prog: (s, r) => [(r && activeAuxCombo(r)) ? (r.wave || 0) : 0, 14], check: (s, r) => !!(r && (r.wave || 0) >= 14 && activeAuxCombo(r)) },
  { id: "sector2",      cat: "milestone", name: "Sector 2 Veteran",   desc: "Survive to Wave 10",                            scrap: 140, keys: 1, prog: (s) => [s.bestWave || 0, 10], check: (s) => (s.bestWave || 0) >= 10 },
  { id: "sector3",      cat: "milestone", name: "Sector 3 Ace",       desc: "Survive to Wave 15",                            scrap: 260, keys: 2, prog: (s) => [s.bestWave || 0, 15], check: (s) => (s.bestWave || 0) >= 15 },
  { id: "sector4",      cat: "milestone", name: "Deep Space Legend",  desc: "Survive to Wave 20",                            scrap: 450, keys: 3, prog: (s) => [s.bestWave || 0, 20], check: (s) => (s.bestWave || 0) >= 20 },
  { id: "sig_apex",     cat: "milestone", name: "Signature Apex",     desc: "Max a Ship Signature to Lv.5 & reach Wave 14",  scrap: 200, keys: 1, prog: (s, r) => [(r && (r.sigLv || 1) >= 5) ? (r.wave || 0) : (r ? (r.sigLv || 1) : 0), 14], check: (s, r) => !!(r && (r.sigLv || 1) >= 5 && (r.wave || 0) >= 14) },
  { id: "full_armory",  cat: "milestone", name: "Full Armory",        desc: "Unlock all 4 ships",                            scrap: 320, keys: 2, prog: (s) => [SHIP_IDS.filter((id) => s.unlocks && s.unlocks[id]).length, 4], check: (s) => SHIP_IDS.filter((id) => s.unlocks && s.unlocks[id]).length >= 4 },
  { id: "high_roller",  cat: "milestone", name: "High Roller",        desc: "Score 120,000+ in a single run",                scrap: 280, keys: 2, prog: (s, r) => [Math.max(s.bestScore || 0, r ? Math.floor(r.score) : 0), 120000], check: (s, r) => Math.max(s.bestScore || 0, r ? r.score : 0) >= 120000 },
  { id: "flawless_boss",cat: "milestone", name: "Flawless Execution", desc: "Defeat any Boss without taking hull damage",    scrap: 220, keys: 2, prog: (s, r) => [r && r.flawlessBoss ? 1 : 0, 1], check: (s, r) => !!(r && r.flawlessBoss) },
  { id: "single_run_350",cat:"milestone", name: "One-Ship Armada",    desc: "Destroy 450 enemies in a single run",           scrap: 260, keys: 2, prog: (s, r) => [r && r.st ? (r.st.enemiesKilled || 0) : 0, 450], check: (s, r) => !!(r && r.st && (r.st.enemiesKilled || 0) >= 450) },
  // Deep Long-Term Lifetime Ladders
  { id: "vex_nemesis",  cat: "longterm",  name: "Vex's Nemesis I",    desc: "Defeat Vex 10 times lifetime",                  scrap: 180, keys: 1, prog: (s) => [s.stats.rivalDefeats || 0, 10], check: (s) => (s.stats.rivalDefeats || 0) >= 10 },
  { id: "vex_10",       cat: "longterm",  name: "Vex's Nemesis II",   desc: "Defeat Vex 25 times lifetime",                  scrap: 380, keys: 2, prog: (s) => [s.stats.rivalDefeats || 0, 25], check: (s) => (s.stats.rivalDefeats || 0) >= 25 },
  { id: "vex_25",       cat: "longterm",  name: "Vex's Nemesis III",  desc: "Defeat Vex 50 times lifetime",                  scrap: 650, keys: 3, prog: (s) => [s.stats.rivalDefeats || 0, 50], check: (s) => (s.stats.rivalDefeats || 0) >= 50 },
  { id: "vex_50",       cat: "longterm",  name: "Crimson Sovereign",  desc: "Defeat Vex 100 times lifetime",                 scrap: 1000, keys: 4, prog: (s) => [s.stats.rivalDefeats || 0, 100], check: (s) => (s.stats.rivalDefeats || 0) >= 100 },
  { id: "boss_5",       cat: "longterm",  name: "Boss Slayer I",      desc: "Defeat 10 bosses lifetime",                     scrap: 200, keys: 1, prog: (s) => [s.stats.bossesDefeated || 0, 10], check: (s) => (s.stats.bossesDefeated || 0) >= 10 },
  { id: "boss_15",      cat: "longterm",  name: "Boss Slayer II",     desc: "Defeat 25 bosses lifetime",                     scrap: 480, keys: 2, prog: (s) => [s.stats.bossesDefeated || 0, 25], check: (s) => (s.stats.bossesDefeated || 0) >= 25 },
  { id: "boss_35",      cat: "longterm",  name: "Dreadnought Bane",   desc: "Defeat 60 bosses lifetime",                     scrap: 850, keys: 4, prog: (s) => [s.stats.bossesDefeated || 0, 60], check: (s) => (s.stats.bossesDefeated || 0) >= 60 },
  { id: "ast_100",      cat: "longterm",  name: "Asteroid Crusher I", desc: "Destroy 300 asteroids lifetime",                scrap: 140, keys: 1, prog: (s) => [s.stats.asteroidsDestroyed || 0, 300], check: (s) => (s.stats.asteroidsDestroyed || 0) >= 300 },
  { id: "ast_350",      cat: "longterm",  name: "Asteroid Crusher II",desc: "Destroy 800 asteroids lifetime",                scrap: 320, keys: 2, prog: (s) => [s.stats.asteroidsDestroyed || 0, 800], check: (s) => (s.stats.asteroidsDestroyed || 0) >= 800 },
  { id: "ast_1000",     cat: "longterm",  name: "Belt Annihilator",   desc: "Destroy 2,000 asteroids lifetime",              scrap: 700, keys: 3, prog: (s) => [s.stats.asteroidsDestroyed || 0, 2000], check: (s) => (s.stats.asteroidsDestroyed || 0) >= 2000 },
  { id: "kills_500",    cat: "longterm",  name: "Ace Pilot I",        desc: "Destroy 1,000 enemies lifetime",                scrap: 180, keys: 1, prog: (s) => [s.stats.enemiesKilled || 0, 1000], check: (s) => (s.stats.enemiesKilled || 0) >= 1000 },
  { id: "kills_2000",   cat: "longterm",  name: "Ace Pilot II",       desc: "Destroy 3,500 enemies lifetime",                scrap: 450, keys: 2, prog: (s) => [s.stats.enemiesKilled || 0, 3500], check: (s) => (s.stats.enemiesKilled || 0) >= 3500 },
  { id: "kills_5000",   cat: "longterm",  name: "Starfall Reaper",    desc: "Destroy 10,000 enemies lifetime",               scrap: 900, keys: 4, prog: (s) => [s.stats.enemiesKilled || 0, 10000], check: (s) => (s.stats.enemiesKilled || 0) >= 10000 },
  { id: "hero_10",      cat: "longterm",  name: "Champion Slayer I",  desc: "Defeat 25 Champion enemies",                    scrap: 200, keys: 1, prog: (s) => [s.stats.heroKills || 0, 25], check: (s) => (s.stats.heroKills || 0) >= 25 },
  { id: "hero_35",      cat: "longterm",  name: "Champion Slayer II", desc: "Defeat 75 Champion enemies",                    scrap: 480, keys: 2, prog: (s) => [s.stats.heroKills || 0, 75], check: (s) => (s.stats.heroKills || 0) >= 75 },
  { id: "hero_100",     cat: "longterm",  name: "Champion Executioner",desc: "Defeat 200 Champion enemies",                  scrap: 850, keys: 4, prog: (s) => [s.stats.heroKills || 0, 200], check: (s) => (s.stats.heroKills || 0) >= 200 },
  // Contract Mastery Achievements (harder thresholds)
  { id: "con_total_5",  cat: "contract",  name: "Contractor I",       desc: "Complete 12 mission contracts",                 scrap: 160, keys: 1, prog: (s) => [totalContractsDone(s), 12], check: (s) => totalContractsDone(s) >= 12 },
  { id: "con_total_15", cat: "contract",  name: "Contractor II",      desc: "Complete 30 mission contracts",                 scrap: 420, keys: 2, prog: (s) => [totalContractsDone(s), 30], check: (s) => totalContractsDone(s) >= 30 },
  { id: "con_total_40", cat: "contract",  name: "Mercenary Legend",   desc: "Complete 75 mission contracts",                 scrap: 850, keys: 4, prog: (s) => [totalContractsDone(s), 75], check: (s) => totalContractsDone(s) >= 75 },
  { id: "con_ast_3",    cat: "contract",  name: "Miner's Guild I",    desc: "Complete 6 Asteroid contracts",                 scrap: 130, keys: 1, prog: (s) => [metricContractsDone(s, "asteroids"), 6], check: (s) => metricContractsDone(s, "asteroids") >= 6 },
  { id: "con_ast_8",    cat: "contract",  name: "Miner's Guild II",   desc: "Complete 15 Asteroid contracts",                scrap: 360, keys: 2, prog: (s) => [metricContractsDone(s, "asteroids"), 15], check: (s) => metricContractsDone(s, "asteroids") >= 15 },
  { id: "con_aux_3",    cat: "contract",  name: "Ordnance Master I",  desc: "Complete 6 Aux Kill contracts",                 scrap: 140, keys: 1, prog: (s) => [metricContractsDone(s, "auxKills"), 6], check: (s) => metricContractsDone(s, "auxKills") >= 6 },
  { id: "con_aux_8",    cat: "contract",  name: "Ordnance Master II", desc: "Complete 15 Aux Kill contracts",                scrap: 380, keys: 2, prog: (s) => [metricContractsDone(s, "auxKills"), 15], check: (s) => metricContractsDone(s, "auxKills") >= 15 },
  { id: "con_crit_3",   cat: "contract",  name: "Precision Ops I",    desc: "Complete 6 Critical Hit contracts",             scrap: 140, keys: 1, prog: (s) => [metricContractsDone(s, "crits"), 6], check: (s) => metricContractsDone(s, "crits") >= 6 },
  { id: "con_crit_8",   cat: "contract",  name: "Precision Ops II",   desc: "Complete 15 Critical Hit contracts",            scrap: 380, keys: 2, prog: (s) => [metricContractsDone(s, "crits"), 15], check: (s) => metricContractsDone(s, "crits") >= 15 },
  { id: "con_nohit_3",  cat: "contract",  name: "Ghost Flight",       desc: "Complete 6 No-Hit Wave contracts",              scrap: 220, keys: 2, prog: (s) => [metricContractsDone(s, "noHitWave"), 6], check: (s) => metricContractsDone(s, "noHitWave") >= 6 },
  { id: "con_wave_3",   cat: "contract",  name: "Sector Runner I",    desc: "Complete 6 Wave Clear contracts",               scrap: 130, keys: 1, prog: (s) => [metricContractsDone(s, "waves"), 6], check: (s) => metricContractsDone(s, "waves") >= 6 },
  { id: "con_wave_8",   cat: "contract",  name: "Sector Runner II",   desc: "Complete 15 Wave Clear contracts",              scrap: 360, keys: 2, prog: (s) => [metricContractsDone(s, "waves"), 15], check: (s) => metricContractsDone(s, "waves") >= 15 },
  { id: "con_boss_3",   cat: "contract",  name: "Bounty Hunter I",    desc: "Complete 5 Sector Boss contracts",              scrap: 180, keys: 1, prog: (s) => [metricContractsDone(s, "boss") + metricContractsDone(s, "bossLike"), 5], check: (s) => (metricContractsDone(s, "boss") + metricContractsDone(s, "bossLike")) >= 5 },
  { id: "con_boss_8",   cat: "contract",  name: "Bounty Hunter II",   desc: "Complete 12 Sector Boss contracts",             scrap: 480, keys: 2, prog: (s) => [metricContractsDone(s, "boss") + metricContractsDone(s, "bossLike"), 12], check: (s) => (metricContractsDone(s, "boss") + metricContractsDone(s, "bossLike")) >= 12 },
  { id: "con_kill_3",   cat: "contract",  name: "Fleet Sweeper I",    desc: "Complete 6 Enemy Kill contracts",               scrap: 130, keys: 1, prog: (s) => [metricContractsDone(s, "kills"), 6], check: (s) => metricContractsDone(s, "kills") >= 6 },
  { id: "con_kill_8",   cat: "contract",  name: "Fleet Sweeper II",   desc: "Complete 15 Enemy Kill contracts",              scrap: 360, keys: 2, prog: (s) => [metricContractsDone(s, "kills"), 15], check: (s) => metricContractsDone(s, "kills") >= 15 },
  { id: "con_pup_3",    cat: "contract",  name: "Supply Runner",      desc: "Complete 6 Power-Up contracts",                 scrap: 130, keys: 1, prog: (s) => [metricContractsDone(s, "pups"), 6], check: (s) => metricContractsDone(s, "pups") >= 6 }
];
const CONTRACT_POOL = [
  { id: "ast_18",  title: "Destroy 18 asteroids",              metric: "asteroids", target: 18, scrap: 35,  keys: 0 },
  { id: "aux_30",  title: "Score 30 Aux weapon kills",         metric: "auxKills",  target: 30, scrap: 60, keys: 1 },
  { id: "crit_45", title: "Land 45 critical hits",             metric: "crits",     target: 45, scrap: 55, keys: 0 },
  { id: "nohit_2", title: "Clear 2 waves without hull damage", metric: "noHitWave", target: 2,  scrap: 80, keys: 1 },
  { id: "wave_4",  title: "Clear 4 waves",                     metric: "waves",     target: 4,  scrap: 40,  keys: 0 },
  { id: "boss_1",  title: "Defeat a Sector Boss",              metric: "boss",      target: 1,  scrap: 90, keys: 1 },
  { id: "mini_1",  title: "Defeat a Miniboss",                 metric: "miniboss",  target: 1,  scrap: 70, keys: 1 },
  { id: "vex_1",   title: "Defeat Vex",                        metric: "vex",       target: 1,  scrap: 85, keys: 1 },
  { id: "kill_80", title: "Destroy 80 enemies",                metric: "kills",     target: 80, scrap: 55, keys: 0 },
  { id: "pup_6",   title: "Collect 6 combat power-ups",        metric: "pups",      target: 6,  scrap: 30,  keys: 0 }
];
const FEATURED_BONUSES = [
  { id: "bounty_viper",  title: "Bounty Hull: Fly Viper Mk.IV for +25% Scrap", short: "+25% Scrap on Viper" },
  { id: "key_rush",      title: "Key Rush: +1 Bonus Data Key on Boss 1",       short: "+1 Key on Boss 1" },
  { id: "salvage_surge", title: "Salvage Surge: +30% Asteroid Scrap",          short: "+30% Asteroid Scrap" },
  { id: "crit_fever",    title: "Overclocked Optics: +6% Base Crit Chance",    short: "+6% Base Crit" },
  { id: "aux_surge",     title: "Aux Overdrive: +18% Aux Weapon Damage",       short: "+18% Aux DMG" }
];
function pickNewContract(existingIds) {
  const avail = CONTRACT_POOL.filter((c) => !existingIds.includes(c.id));
  const src2 = avail.length ? avail : CONTRACT_POOL;
  const tpl = src2[Math.floor(Math.random() * src2.length)];
  return { id: tpl.id, title: tpl.title, metric: tpl.metric, target: tpl.target, progress: 0, done: false, scrap: tpl.scrap, keys: tpl.keys };
}
function dealRunContracts() {
  const out = [];
  while (out.length < 3) out.push(pickNewContract(out.map((x) => x.id)));
  return out;
}
function ensureContracts(arr) {
  const out = [];
  if (Array.isArray(arr)) {
    for (const c of arr) {
      if (!c || typeof c !== "object") continue;
      const tpl = CONTRACT_POOL.find((t) => t.id === c.id);
      if (!tpl || out.some((x) => x.id === tpl.id)) continue;
      const prog = Math.max(0, Math.min(tpl.target, Math.floor(c.progress || 0)));
      out.push({ id: tpl.id, title: tpl.title, metric: tpl.metric, target: tpl.target, progress: prog, done: !!c.done || prog >= tpl.target, scrap: tpl.scrap, keys: tpl.keys });
      if (out.length === 3) break;
    }
  }
  while (out.length < 3) out.push(pickNewContract(out.map((x) => x.id)));
  return out;
}
const WEAPONS = {
  cannon: { name: "Main Cannon", desc: ["", "Starter barrels", "Extra barrel", "+25% damage", "Faster fire rate", "Full spread, +damage"] },
  missiles: { name: "Homing Micro-Missiles", desc: ["", "Steady single seeking missile (0.92s) · smart target spread", "Faster alternating wing launches (0.66s cadence)", "Rapid cadence (0.48s) · +35% warhead DMG", "High-tempo stream (0.36s) · wider splash radius", "Hyper-stream (0.26s) · heavy warheads & huge splash"] },
  arc: { name: "Arc Lightning Coil", desc: ["", "Long-range arc locks mid-screen & chains to 2 foes", "Chains to 3 across wide formations", "+35% arc damage · wide jumps", "Chains to 4 across wide formations", "Chains to 6 · heavy high-voltage arcs"] },
  rail: { name: "Piercing Railgun", desc: ["", "One piercing beam", "Wider beam", "+damage", "Twin beams", "Triple beams, heavy"] },
  drones: { name: "Orbital Gun Drones", desc: ["", "1 circling drone", "2 drones", "Faster drone fire", "3 drones", "4 drones, +damage"] },
  nova: { name: "Reactive EMP Nova", desc: ["", "1 reactive save/wave — fires when a shot would hit you", "2 EMP saves/wave · wider blast radius", "3 EMP saves/wave · +50% EMP blast damage", "4 EMP saves/wave · wider threat clear", "5 EMP saves/wave · huge reactive blast & heavy DMG"] },
  blades: { name: "Plasma Blades", desc: ["", "2 heavy orbiting bruiser saw-blades carve close-range foes & rocks", "3 blades · wider orbit & +25% slice DMG", "4 blades · faster spin · shreds enemy armor", "5 blades · high-velocity razor ring (+35% DMG)", "6 hyper-blades · twin-tier sawstorm, heavy shred"] },
  cryo: { name: "Cryo Lance", desc: ["", "Auto-locking frost beam chills 1 foe (-35% speed/fire)", "Chills 2 foes · longer freeze (2.8s) · +25% DMG", "Shatter Nova: chilled foes take +35% bonus shatter DMG", "Chills 3 foes · deep freeze (3.2s) · burst shatter", "Absolute Zero: 4 frost lances · heavy shatter blast"] },
  grav: { name: "Gravity Pod", desc: ["", "Forward-drifting singularity pulls foes inward & slows enemy bullets ~50%", "Wider pull & slow field (+25%) · +35% collapse blast", "Stronger pull · deep bullet slow & heavy collapse", "Twin forward-drifting Gravity Pods · bigger shockwave", "Singularity Storm: twin heavy pods, huge collapse DMG"] }
};
const PASSIVES = {
  hull: { name: "Hull Repair", desc: "Repair 30 hull and add +12 max hull" },
  shield: { name: "Shield Capacitor", desc: "+10 max shield, faster regen, refill shield" },
  magnet: { name: "Magnet Core", desc: "+45% scrap magnet range" },
  crit: { name: "Crit Optics", desc: "+8% critical hit chance" },
  rescue: { name: "Distress Beacon", desc: "Emergency Kestrel-7 rescue when hull is critical or shield breaks while damaged" },
  aoe: { name: "Concussive Blast", desc: "Primary hits trigger AoE splash (+12px radius & +12% DMG to Heavy Cannon blast)" },
  chain: { name: "Chain Overload", desc: "Critical hits discharge arc lightning to nearby foes" }
};
const TECH_TIERS = [
  { tier: 1, title: "Tier 1 · Foundations", needTotal: 0, sub: "Core ship systems. Build breadth here to unlock deeper branches." },
  { tier: 2, title: "Tier 2 · Specialization Branches", needTotal: 2, sub: "Requires 2+ total ranks in Tier 1 and connected parent node." },
  { tier: 3, title: "Tier 3 · Weapon Mods & Synergy", needTotal: 5, sub: "Requires 5+ total ranks, parent node, and mission Data Keys." },
  { tier: 4, title: "Tier 4 · Apex Mastery", needTotal: 9, sub: "Requires 9+ total ranks, parent node, and Data Keys." }
];
const CORE_PASSIVES = [
  null,
  { name: "Nano-Plating", short: "+10% Hull · Wave Shield Pulse", desc: "+10% Max Hull & +15 Shield Pulse at the start of every wave." },
  { name: "Targeting Matrix", short: "+8% Crit · +10% Fire Rate", desc: "Adds +8% Crit Chance & +10% Fire Rate on top of Nano-Plating." },
  { name: "Overcharge Capacitor", short: "+15% Primary DMG · +25% Regen", desc: "Adds +15% Primary Damage & +25% Shield Regen on top of prior tiers." },
  { name: "Starfall Singularity", short: "+18% All DMG · Micro-Aegis · +1 Reroll", desc: "Adds +18% All Damage, a 2-hit Micro-Aegis Ward each wave, and +1 Draft Reroll." }
];
const TECH = [
  // Central Core milestone chain
  { id: "core", tier: 4, group: "Core", name: "Starfall Core Awakening", max: 4, costs: [1500, 2600, 4200, 6500], keyCosts: [10, 14, 20, 28], req: {}, desc: "Awaken the Starfall Core to unlock permanent starting passives active from Wave 1." },
  // Weapons branch (up)
  { id: "fire", tier: 1, group: "Weapons", name: "Firepower I", max: 1, costs: [55], keyCosts: [0], req: {}, desc: "+8% damage to all weapons" },
  { id: "rate", tier: 2, group: "Weapons", name: "Fire Rate I", max: 1, costs: [130], keyCosts: [0], req: { fire: 1 }, desc: "+6% fire rate to all weapons" },
  { id: "crit", tier: 2, group: "Weapons", name: "Crit Edge I", max: 1, costs: [140], keyCosts: [0], req: { fire: 1 }, desc: "+4% critical hit chance" },
  { id: "fire2", tier: 2, group: "Weapons", name: "Firepower II", max: 1, costs: [160], keyCosts: [0], req: { fire: 1 }, desc: "+8% damage to all weapons" },
  { id: "rate2", tier: 3, group: "Weapons", name: "Fire Rate II", max: 1, costs: [560], keyCosts: [1], req: { rate: 1 }, desc: "+6% fire rate to all weapons" },
  { id: "crit2", tier: 3, group: "Weapons", name: "Crit Edge II", max: 1, costs: [580], keyCosts: [1], req: { crit: 1 }, desc: "+4% critical hit chance" },
  { id: "railarc", tier: 3, group: "Weapons", name: "Railgun Arc Shockwave", max: 2, costs: [600, 1050], keyCosts: [1, 2], req: { rate: 1 }, desc: "Piercing Rail beams widen & discharge chain lightning on pierce (per rank)" },
  { id: "aoe", tier: 3, group: "Weapons", name: "Plasma Detonation", max: 2, costs: [560, 980], keyCosts: [1, 2], req: { fire2: 1 }, desc: "Primary & rail hits trigger explosive AoE splash radius (per rank)" },
  { id: "aoe2", tier: 4, group: "Weapons", name: "Plasma Detonation II", max: 1, costs: [1400], keyCosts: [2], req: { aoe: 2 }, desc: "Primary & rail hits trigger a wider explosive AoE splash" },
  { id: "fire3", tier: 3, group: "Weapons", name: "Firepower III", max: 2, costs: [620, 1080], keyCosts: [0, 1], req: { fire2: 1 }, desc: "+8% damage to all weapons per rank" },
  { id: "choke", tier: 3, group: "Weapons", name: "Spread Choke & Shrapnel", max: 2, costs: [600, 1050], keyCosts: [1, 2], req: { fire2: 1 }, desc: "Scatter Burst fires tighter high-impact bursts & splits shrapnel on hit (per rank)" },
  { id: "start", tier: 4, group: "Weapons", name: "Starting Weapon Lv", max: 2, costs: [1600, 2800], keyCosts: [2, 3], req: { aoe: 1 }, desc: "Primary weapon starts +1 level higher per rank" },
  // Defense branch (left)
  { id: "hull", tier: 1, group: "Defense", name: "Hull I", max: 1, costs: [60], keyCosts: [0], req: {}, desc: "+12 max hull" },
  { id: "shieldcap", tier: 2, group: "Defense", name: "Shield Cap I", max: 1, costs: [130], keyCosts: [0], req: { hull: 1 }, desc: "+8 max shield" },
  { id: "hull2", tier: 2, group: "Defense", name: "Hull II", max: 1, costs: [160], keyCosts: [0], req: { hull: 1 }, desc: "+12 max hull" },
  { id: "regen", tier: 2, group: "Defense", name: "Shield Regen I", max: 1, costs: [130], keyCosts: [0], req: { hull: 1 }, desc: "+15% shield regen rate" },
  { id: "rescue", tier: 2, group: "Defense", name: "Rescue Tech", max: 1, costs: [190], keyCosts: [1], req: { hull: 1 }, desc: "Start every run with the Distress Beacon (emergency Kestrel-7 rescue)" },
  { id: "shieldcap2", tier: 3, group: "Defense", name: "Shield Cap II", max: 1, costs: [540], keyCosts: [1], req: { shieldcap: 1 }, desc: "+8 max shield" },
  { id: "hull3", tier: 3, group: "Defense", name: "Hull III", max: 1, costs: [620], keyCosts: [1], req: { hull2: 1 }, desc: "+12 max hull" },
  { id: "regen2", tier: 3, group: "Defense", name: "Shield Regen II", max: 1, costs: [540], keyCosts: [1], req: { regen: 1 }, desc: "+15% shield regen rate" },
  // Systems branch (right)
  { id: "magnet", tier: 1, group: "Systems", name: "Magnet I", max: 1, costs: [50], keyCosts: [0], req: {}, desc: "+20% scrap & key pickup range" },
  { id: "homing", tier: 2, group: "Systems", name: "Homing Overclock I", max: 1, costs: [150], keyCosts: [1], req: { magnet: 1 }, desc: "Homing Optics pickups last +3s (timed buff, never permanent)" },
  { id: "magnet2", tier: 2, group: "Systems", name: "Magnet II", max: 1, costs: [125], keyCosts: [0], req: { magnet: 1 }, desc: "+20% scrap & key pickup range" },
  { id: "reroll", tier: 2, group: "Systems", name: "Draft Reroll I", max: 1, costs: [150], keyCosts: [0], req: { magnet: 1 }, desc: "+1 free draft reroll per wave" },
  { id: "homing2", tier: 3, group: "Systems", name: "Homing Overclock II", max: 1, costs: [600], keyCosts: [1], req: { homing: 1 }, desc: "Homing Optics last +3s and drop 6% more often" },
  { id: "dronesyn", tier: 3, group: "Systems", name: "Aux & Drone Synergy", max: 2, costs: [520, 910], keyCosts: [1, 1], req: { magnet2: 1 }, desc: "Faster missile lock, +25% drone speed/fire & wider EMP Nova (per rank)" },
  { id: "reroll2", tier: 3, group: "Systems", name: "Draft Reroll II", max: 1, costs: [640], keyCosts: [1], req: { reroll: 1 }, desc: "+1 free draft reroll per wave" },
  // Economy branch (down)
  { id: "scrap", tier: 1, group: "Economy", name: "Scrap Yield I", max: 1, costs: [65], keyCosts: [0], req: {}, desc: "+10% scrap from all sources" },
  { id: "scrap2", tier: 2, group: "Economy", name: "Scrap Yield II", max: 1, costs: [165], keyCosts: [0], req: { scrap: 1 }, desc: "+10% scrap from all sources" },
  { id: "keyfind", tier: 2, group: "Economy", name: "Data Key Finder", max: 1, costs: [150], keyCosts: [0], req: { scrap: 1 }, desc: "Elites & minibosses have a 15% chance to drop a bonus Data Key" },
  { id: "scrap3", tier: 3, group: "Economy", name: "Scrap Yield III", max: 1, costs: [580], keyCosts: [1], req: { scrap2: 1 }, desc: "+10% scrap from all sources" },
  { id: "salvage", tier: 4, group: "Economy", name: "Boss & Rival Salvage", max: 2, costs: [1100, 1950], keyCosts: [1, 2], req: { scrap2: 1 }, desc: "+25 bonus scrap per boss/miniboss & chance for extra Data Key (per rank)" },
  // v0.15 Accomplishment-Gated Weapon Mastery & Behavioral Nodes
  { id: "prim_cap4", tier: 3, group: "Mastery", name: "Overclocked Barrels · Primary Lv.4", max: 1, costs: [220], keyCosts: [1], req: { fire3: 1 },
    gate: { label: "Beat Boss 1 (or Wave 5) & complete 3 Contracts", check: (s) => ((s.stats.bossesDefeated || 0) >= 1 || (s.bestWave || 0) >= 5) && totalContractsDone(s) >= 3, prog: (s) => (((s.stats.bossesDefeated || 0) >= 1 || (s.bestWave || 0) >= 5) ? "Boss1 ✓" : "Boss1 ○") + " · Contracts " + Math.min(3, totalContractsDone(s)) + "/3" },
    desc: "Unlocks Primary Weapon Lv.4 upgrades in Draft (default cap is Lv.3)" },
  { id: "prim_cap5", tier: 4, group: "Mastery", name: "Apex Munitions · Primary Lv.5", max: 1, costs: [650], keyCosts: [2], req: { prim_cap4: 1 },
    gate: { label: "Reach Wave 12 or complete 8 Contracts", check: (s) => (s.bestWave || 0) >= 12 || totalContractsDone(s) >= 8, prog: (s) => "Best Wave " + Math.min(12, s.bestWave || 0) + "/12 · Contracts " + Math.min(8, totalContractsDone(s)) + "/8" },
    desc: "Unlocks Primary Weapon Lv.5 Apex upgrades in Draft" },
  { id: "aux_cap45", tier: 3, group: "Mastery", name: "Dual-Aux Overdrive · Aux Lv.4–5", max: 1, costs: [380], keyCosts: [2], req: { dronesyn: 1 },
    gate: { label: "Activate 2 Dual-Aux Combos or complete 5 Contracts", check: (s) => (s.stats.combosActivated || 0) >= 2 || totalContractsDone(s) >= 5, prog: (s) => "Combos " + Math.min(2, s.stats.combosActivated || 0) + "/2 · Contracts " + Math.min(5, totalContractsDone(s)) + "/5" },
    desc: "Unlocks Aux Weapon Lv.4–5 upgrades in Draft (default cap is Lv.3)" },
  { id: "free_reroll", tier: 2, group: "Systems", name: "Tactical Reroll Chip", max: 2, costs: [180, 460], keyCosts: [1, 1], req: { magnet: 1 },
    desc: "+1 free Draft reroll per sector per rank (resets every sector)" },
  { id: "contract_tele", tier: 2, group: "Economy", name: "Contract Telemetry", max: 2, costs: [190, 480], keyCosts: [1, 1], req: { scrap: 1 },
    desc: "+35% Scrap per rank from completed Contracts; Rank 2 grants +1 bonus Data Key every 3rd contract" },
  { id: "hero_bounty", tier: 3, group: "Economy", name: "Hero Hunter Protocol", max: 2, costs: [360, 780], keyCosts: [1, 2], req: { scrap2: 1 },
    desc: "Hero/Champion enemies drop +50% bonus Scrap per rank & have a 25%/45% chance to drop a +10 Hull micro-repair" },
  // v0.22 Tier-4 Apex Branch (Star Core ✦ sinks)
  { id: "apex_overdrive", tier: 4, group: "Apex", name: "Apex Weapon Core", max: 2, costs: [1400, 2400], keyCosts: [2, 3], coreCosts: [2, 4], req: { fire3: 1 },
    desc: "+12% Primary & Aux weapon damage per rank & faster signature combo cadence" },
  { id: "apex_aegis", tier: 4, group: "Apex", name: "Quantum Hull Matrix", max: 2, costs: [1300, 2200], keyCosts: [2, 3], coreCosts: [2, 4], req: { hull3: 1 },
    desc: "+18% Max Hull & Shield per rank + stronger shield regen" },
  { id: "apex_salvo", tier: 4, group: "Apex", name: "Command Link", max: 2, costs: [1350, 2300], keyCosts: [2, 3], coreCosts: [2, 4], req: { dronesyn: 1 },
    desc: "+1 Orbital Wingman Drone cap (Rank 1+) & +18% Drone/Aux fire rate per rank" },
  { id: "apex_salvage", tier: 4, group: "Apex", name: "Starforge Extractor", max: 2, costs: [1200, 2100], keyCosts: [2, 3], coreCosts: [2, 4], req: { scrap3: 1 },
    desc: "+20% Scrap from all sources & +15% Star Core drop bonus on Threat runs per rank" }
];
const TECH_BY_ID = Object.fromEntries(TECH.map((t) => [t.id, t]));
const tsum = (...ids) => ids.reduce((a, id) => a + (save.tech[id] || 0), 0);
const TREE_ROOT = { id: "root", x: 500, y: 500, icon: "★", short: "STARFALL" };
const TREE_W = 1000, TREE_H = 1000;
const TREE_POS = {
  fire:       { x: 500, y: 395, icon: "⚔", short: "Firepower I", col: "#ff7b54" },
  rate:       { x: 375, y: 300, icon: "⚡", short: "Fire Rate I", col: "#ff7b54" },
  crit:       { x: 500, y: 290, icon: "✸", short: "Crit Edge I", col: "#ff7b54" },
  fire2:      { x: 625, y: 300, icon: "⚔", short: "Firepower II", col: "#ff7b54" },
  rate2:      { x: 255, y: 205, icon: "⚡", short: "Fire Rate II", col: "#ff7b54" },
  railarc:    { x: 365, y: 195, icon: "✴", short: "Rail Arc", col: "#ff7b54" },
  crit2:      { x: 500, y: 185, icon: "✸", short: "Crit Edge II", col: "#ff7b54" },
  aoe:        { x: 620, y: 195, icon: "✹", short: "Plasma AoE", col: "#ff7b54" },
  fire3:      { x: 735, y: 205, icon: "⚔", short: "Firepower III", col: "#ff7b54" },
  choke:      { x: 740, y: 300, icon: "✦", short: "Shrapnel", col: "#ff7b54" },
  aoe2:       { x: 600, y: 95, icon: "✹", short: "Plasma AoE II", col: "#ff7b54" },
  start:      { x: 705, y: 95, icon: "★", short: "Start Lv", col: "#ff7b54" },
  hull:       { x: 395, y: 500, icon: "⬡", short: "Hull I", col: "#52c8ff" },
  shieldcap:  { x: 290, y: 405, icon: "◈", short: "Shield Cap I", col: "#52c8ff" },
  hull2:      { x: 280, y: 505, icon: "⬡", short: "Hull II", col: "#52c8ff" },
  regen:      { x: 290, y: 605, icon: "✧", short: "Shield Reg I", col: "#52c8ff" },
  rescue:     { x: 395, y: 625, icon: "✚", short: "Rescue Tech", col: "#52c8ff" },
  shieldcap2: { x: 175, y: 345, icon: "◈", short: "Shield Cap II", col: "#52c8ff" },
  hull3:      { x: 165, y: 505, icon: "⬡", short: "Hull III", col: "#52c8ff" },
  regen2:     { x: 175, y: 665, icon: "✧", short: "Shield Reg II", col: "#52c8ff" },
  core:       { x: 500, y: 500, icon: "✦", short: "CORE", col: "#7fe8ff" },
  magnet:     { x: 605, y: 500, icon: "◉", short: "Magnet I", col: "#a882ff" },
  homing:     { x: 710, y: 405, icon: "◎", short: "Homing OC I", col: "#a882ff" },
  magnet2:    { x: 720, y: 505, icon: "◉", short: "Magnet II", col: "#a882ff" },
  reroll:     { x: 770, y: 625, icon: "↻", short: "Reroll I", col: "#a882ff" },
  homing2:    { x: 855, y: 310, icon: "◎", short: "Homing OC II", col: "#a882ff" },
  dronesyn:   { x: 835, y: 505, icon: "✣", short: "Drone Syn", col: "#a882ff" },
  reroll2:    { x: 845, y: 735, icon: "↻", short: "Reroll II", col: "#a882ff" },
  scrap:      { x: 500, y: 605, icon: "◆", short: "Scrap I", col: "#ffd24c" },
  scrap2:     { x: 440, y: 715, icon: "◆", short: "Scrap II", col: "#ffd24c" },
  keyfind:    { x: 625, y: 685, icon: "⚿", short: "Key Finder", col: "#ffd24c" },
  scrap3:     { x: 330, y: 815, icon: "◆", short: "Scrap III", col: "#ffd24c" },
  salvage:    { x: 500, y: 825, icon: "⚷", short: "Salvage", col: "#ffd24c" },
  prim_cap4:  { x: 880, y: 210, icon: "▲", short: "Primary Lv4", col: "#ffd24c" },
  prim_cap5:  { x: 925, y: 40, icon: "★", short: "Primary Lv5", col: "#ffd24c" },
  aux_cap45:  { x: 950, y: 505, icon: "❖", short: "Aux Lv4-5", col: "#5dffc2" },
  free_reroll:{ x: 745, y: 805, icon: "↺", short: "Sector Reroll", col: "#a882ff" },
  contract_tele:{ x: 620, y: 890, icon: "▤", short: "Contracts+", col: "#ffd24c" },
  hero_bounty:    { x: 420, y: 920, icon: "♛", short: "Hero Bounty", col: "#ffd24c" },
  apex_overdrive: { x: 815, y: 100,  icon: "✦", short: "Apex Core",   col: "#e879f9" },
  apex_aegis:     { x: 60, y: 505, icon: "✦", short: "Quantum Hull",col: "#e879f9" },
  apex_salvo:     { x: 950, y: 665, icon: "✦", short: "Command Link",col: "#e879f9" },
  apex_salvage:   { x: 250, y: 920, icon: "✦", short: "Starforge",   col: "#e879f9" }
};
const MINIBOSSES = {
  mfrigate: { name: "Siege Frigate", sub: "Twin cannon broadsides", color: "#ff9b42" },
  mcruiser: { name: "Aegis Cruiser", sub: "Regenerating shield arc", color: "#6ecbff" },
  mcarrier: { name: "Carrier Corvette", sub: "Swarm drone hangar", color: "#a4ff6e" },
  mdredger: { name: "Rift Dredger", sub: "Drifting hazard zone projector", color: "#f59e0b" },
  msolar: { name: "Solar Lance Cruiser", sub: "Full-lane plasma emitter", color: "#ff9b38" },
  mprism: { name: "Prism Relay Carrier", sub: "Point-to-point laser emitter", color: "#ff4d9e" }
};
const MINIBOSS_IDS = ["mfrigate", "mcruiser", "mcarrier", "mdredger"];
const TEAMUP_MINI_IDS = ["mfrigate", "mcruiser", "mcarrier", "mdredger", "msolar", "mprism"];
const PRIMARIES = {
  twin: {
    name: "Pulse Repeater",
    desc: "Fast twin pulse bolts with a built-in crit edge",
    ranks: [
      "",
      "2 fast parallel pulse bolts · +12% crit bonus",
      "+1 Center Barrel (3-shot) · +15% DMG · Brighter bolts",
      "+18% Fire Rate · Crit shots pierce +1 target",
      "+2 Wing Barrels (5-shot fan) · +15% DMG · Twin-core bolts",
      "Hyper-Pulse: +15% Fire Rate · +20% DMG · violet overdrive bolts"
    ]
  },
  spread: {
    name: "Scatter Burst",
    desc: "Wide close-range flak burst with heavy impact",
    ranks: [
      "",
      "3-pellet heavy flak fan · strong close-range burst",
      "+2 Pellets (5-shot) · -13% tighter spread · +12% DMG",
      "Shrapnel Burst · -24% tighter spread · +15% DMG",
      "+2 Pellets (7-shot) · -34% tighter spread · +18% Fire Rate",
      "Inferno Flak: -43% tight cone · +20% DMG · Splash & Pierce +1"
    ]
  },
  prail: {
    name: "Piercing Rail",
    desc: "Heavy column rail lance that shreds armor & asteroids",
    ranks: [
      "",
      "Heavy piercing column lance · +2 extra asteroid hits",
      "Wider Beam (+10px) · +20% DMG · +1 extra asteroid crack",
      "Twin Parallel Rails (2 beams) · +15% DMG · 2-Jump Arc Spark",
      "Faster Charge (+20% Fire Rate) · +20% DMG · Plasma Splash",
      "Triple Siege Rails (3 beams) · +25% DMG · 4-Jump Arc Surge"
    ]
  },
  beam: {
    name: "Ion Laser",
    desc: "Continuous instant-hit vertical laser — zero travel time",
    ranks: [
      "",
      "Continuous instant-hit straight beam · zero travel time",
      "Wider Beam (+4px) · Thermal Burn DoT on hit",
      "Twin Parallel Laser Emitters · +18% continuous DPS",
      "Focused Melt: pierces 1 target · shreds enemy armor",
      "Prism Overdrive: triple-core superbeam · periodic plasma pulse"
    ]
  },
  cannon: {
    name: "Heavy Cannon",
    desc: "Colossal plasma shells · 1-hit shatters any asteroid · stacks with Concussive Blast",
    ranks: [
      "",
      "Colossal plasma shell (0.84s) · 1-hit asteroid shatter + 46px AoE blast",
      "+34% Impact DMG · Wider 55px Blast · Stacks with Concussive Blast",
      "Siege Loader (+18% Fire Rate) · +34% DMG · 64px Concussive shockwave",
      "Superheavy Core (+42% DMG) · 73px Blast · Pierces 1 foe",
      "Nova Siege: +18% Fire Rate · +50% DMG · 82px Plasma Nova"
    ]
  },
  spray: {
    name: "Flux Spray",
    desc: "Close-range brawler spray · tiny weak flux droplets that slow, fade & expire at mid-close range",
    ranks: [
      "",
      "4-droplet wide randomized spray · weak close homing · droplets slow & fade by ~32% screen height",
      "+1 Droplet (5) · +16% DMG · slightly tighter stream",
      "+1 Droplet (6) · +10% Fire Rate · stronger close tracking",
      "+1 Droplet (7) · +18% DMG · tighter stream · +range",
      "Flux Storm: +1 Droplet (8) · +10% Fire Rate · +20% DMG · stickiest tracking"
    ]
  }
};
const PRIMARY_IDS = ["twin", "spread", "prail", "beam", "cannon", "spray"];
// v0.27 Flux Spray tuning (shared by firing, projectile update and loadout card)
const spraySpec = (l) => ({
  pellets: l >= 6 ? 9 : l >= 5 ? 8 : l >= 4 ? 7 : l >= 3 ? 6 : l >= 2 ? 5 : 4,
  iv: 0.092 * (l >= 3 ? 0.90 : 1) * (l >= 5 ? 0.90 : 1) * (l >= 6 ? 0.92 : 1),
  dmg: 2.35 * (1 + (l >= 2 ? 0.16 : 0) + (l >= 4 ? 0.18 : 0) + (l >= 5 ? 0.20 : 0) + (l >= 6 ? 0.16 : 0)),
  half: l >= 5 ? 0.46 : l >= 4 ? 0.49 : l >= 3 ? 0.52 : l >= 2 ? 0.56 : 0.60,
  life: (() => {
    // v0.29.2: shorten Flux Spray reach to 80% of the v0.29.1 integrated travel distance.
    const life0 = 0.80 + Math.min(5, l - 1) * 0.04 + (l >= 6 ? 0.03 : 0);
    const drag = 1.25;
    const spd = 720 + Math.min(5, l) * 8;
    const d0 = (spd / drag) * (1 - Math.exp(-drag * life0));
    return -Math.log(1 - (0.8 * d0 * drag) / spd) / drag;
  })(),
  drag: 1.25,
  spd: 720 + Math.min(5, l) * 8,
  homeR: 120 + Math.min(5, l) * 6,
  turn: 0.45 + Math.min(5, l) * 0.05,
  floor: 0.30
});
const AUX_IDS = ["missiles", "arc", "blades", "cryo", "grav"];
const CORES = {
  glass: { name: "Glass Cannon Core", desc: "+40% all damage, -25% max hull" },
  aegis: { name: "Aegis Reactor", desc: "+35% max shield and +25% shield regen, -15% fire rate" },
  salvage: { name: "Salvage Core", desc: "+50% scrap and +60% magnet range, -15% max hull" },
  overclock: { name: "Overclock Core", desc: "+30% fire rate and move speed, -30% max shield" }
};
const CORE_IDS = ["glass", "aegis", "salvage", "overclock"];
const PUPS = {
  overdrive: { name: "OVERDRIVE", dur: 7.5, color: "#38bdf8", desc: "+65% fire rate" },
  aegis: { name: "AEGIS WARD", dur: 5.5, color: "#38bdf8", desc: "Absorbs 2 hits (5.5s)" },
  magnet: { name: "SCRAP MAGNET", dur: 7, color: "#38bdf8", desc: "Pulls scrap & keys (2x scrap)" },
  emp: { name: "EMP CHARGE", dur: 30, color: "#38bdf8", desc: "Armed 30s: auto-blasts & clears bullets if hit" },
  homing: { name: "HOMING", dur: 8, color: "#c084fc", desc: "Curves shots · Laser Beam Lock · Rail Auto-Angle · Spray Swarm Lock" },
  overclock: { name: "WEAPON SURGE", dur: 11, color: "#c084fc", desc: "+1 Primary Weapon Level (Apex Lv.6 at max)" },
  kestrel: { name: "KESTREL-7", dur: 0, color: "#4de3ff", desc: "Summons Kestrel-7 escort wingman with point-defense & barrier" }
};
const COMBAT_BUFF_IDS = ["overdrive", "aegis", "homing", "overclock"];
const PUP_IDS = ["overdrive", "aegis", "magnet", "emp", "overclock"];
const BOSSES = {
  dread: { name: "IRONCLAD DREADNOUGHT", sub: "Aegis Core", mul: 3.8, color: "#ff8c42" },
  hive: { name: "HIVE SOVEREIGN", sub: "Swarm Mother", mul: 4.9, color: "#b6ff4d" },
  prism: { name: "PRISM SENTINEL", sub: "Vortex Lancer", mul: 5.8, color: "#7fd4ff" },
  tempest: { name: "TEMPEST CARRIER", sub: "Valkyrie Prime", mul: 6.4, color: "#ff5c8a" },
  leviathan: { name: "GRAVITY LEVIATHAN", sub: "Singularity Maw", mul: 7.2, color: "#c27dff" }
};
const ROMAN = ["", "", "Mk.II", "Mk.III", "Mk.IV", "Mk.V", "Mk.VI", "Mk.VII", "Mk.VIII"];
function bossInfo(n) {
  const idx = Math.round(n / SECTOR_WAVES) - 1;
  const type = ["dread", "hive", "prism", "tempest", "leviathan"][((idx % 5) + 5) % 5];
  const mk = Math.floor(idx / 5) + 1;
  return { type, mk, label: mk > 1 ? " " + (ROMAN[mk] || "Mk." + mk) : "" };
}
const MUTS = [
  { id: "asteroids", name: "Asteroid Field", desc: "Drifting rocks break into fragments" },
  { id: "swarm", name: "Swarm Surge", desc: "More scouts, coming faster" },
  { id: "elite", name: "Elite Patrol", desc: "Armored elites join the fight" },
  { id: "bounty", name: "Bounty Sector", desc: "+40% scrap this wave" },
  { id: "crossfire", name: "Crossfire Ambush", desc: "Flankers sweep in from the sides" },
  { id: "ion", name: "Ion Drift", desc: "Shifting 360° ion currents curve projectiles in any direction" },
  { id: "solar_flare", name: "Solar Flare Lanes", desc: "Solar Lance Cruiser projects scorching plasma corridors" },
  { id: "minefield", name: "Minefield Drift", desc: "Drifting proximity mines detonate into shrapnel rings" },
  { id: "laser_grid", name: "Orbital Laser Grid", desc: "Prism Relay Carrier sweeps telegraphed perimeter beams" },
  { id: "nebula", name: "Nebula Veil", desc: "Ionized clouds slow, swirl & occasionally absorb shots (+25% Scrap)" },
  { id: "grav_wells", name: "Drift Wells", desc: "Transient repulsor wells fade in, drift off-screen, and return" },
  { id: "meteor_shower", name: "Meteor Shower", desc: "Fast diagonal micro-meteor streams cross the lane" }
];
const WAVE_THEMES = [
  { id: "asteroid_gauntlet", name: "ASTEROID GAUNTLET", desc: "Dense cracked asteroid storm · flankers weaving between rocks" },
  { id: "interceptor_blitz", name: "INTERCEPTOR BLITZ", desc: "High-tempo V-formations of fast darts & diving lancers" },
  { id: "artillery_line",    name: "ARTILLERY LINE",    desc: "Heavy backline mortars, prisms & Shieldbearers" },
  { id: "swarm_hive",        name: "SWARM SURGE",       desc: "Rapid pulsing clusters of swarmers & flankers" },
  { id: "hero_vanguard",     name: "CHAMPION VANGUARD", desc: "2–3 Hero Commanders leading matched escort squadrons · high Scrap bounty" },
  { id: "crossfire_corridor",name: "CROSSFIRE CORRIDOR",desc: "Twin flankers & Siege Bombers laying plasma mines" }
];
const TECH_VERSION = 6;
// v0.5 tech table (for one-time migration + refunds)
const TECH_V05 = {
  fire: { max: 5, costs: [35, 75, 130, 210, 320], keyCosts: [0, 0, 0, 0, 1] },
  hull: { max: 5, costs: [35, 75, 130, 210, 320], keyCosts: [0, 0, 0, 0, 1] },
  magnet: { max: 4, costs: [25, 60, 110, 180], keyCosts: [0, 0, 0, 0] },
  scrap: { max: 5, costs: [45, 95, 160, 250, 370], keyCosts: [0, 0, 0, 0, 1] },
  rate: { max: 4, costs: [50, 105, 180, 280], keyCosts: [0, 0, 1, 1] },
  homing: { max: 3, costs: [65, 140, 240], keyCosts: [1, 1, 2] },
  regen: { max: 4, costs: [45, 95, 165, 260], keyCosts: [0, 0, 1, 1] },
  reroll: { max: 3, costs: [70, 160, 300], keyCosts: [0, 1, 1] },
  aoe: { max: 3, costs: [110, 210, 340], keyCosts: [1, 2, 2] },
  choke: { max: 2, costs: [120, 240], keyCosts: [1, 2] },
  railarc: { max: 2, costs: [120, 240], keyCosts: [1, 2] },
  dronesyn: { max: 3, costs: [95, 185, 300], keyCosts: [1, 1, 2] },
  start: { max: 2, costs: [220, 480], keyCosts: [2, 3] },
  salvage: { max: 3, costs: [110, 220, 360], keyCosts: [1, 2, 3] }
};
// old node -> ordered list of new nodes that absorb its ranks (each entry = one rank slot)
const TECH_MIGRATE = {
  fire: ["fire", "fire2", "fire3", "fire3"],
  hull: ["hull", "hull2", "hull3"],
  magnet: ["magnet", "magnet2"],
  scrap: ["scrap", "scrap2", "scrap3"],
  rate: ["rate", "rate2"],
  homing: ["homing", "homing2"],
  regen: ["regen", "regen2"],
  reroll: ["reroll", "reroll2"],
  aoe: ["aoe", "aoe", "aoe2"],
  choke: ["choke", "choke"],
  railarc: ["railarc", "railarc"],
  dronesyn: ["dronesyn", "dronesyn"],
  start: ["start", "start"],
  salvage: ["salvage", "salvage"]
};
function freshTech() { const o = {}; for (const t of TECH) o[t.id] = 0; return o; }
function freshUnlocks() { return { viper: true, bastion: false, swarm: false, phantom: false }; }
function freshSave() {
  return { scrap: 0, keys: 0, cores: 0, threatMods: [], tech: freshTech(), techVersion: TECH_VERSION, ship: "viper", bestWave: 0, bestScore: 0, muted: false, musicMuted: false, stats: freshStats(), refundNotice: null, difficulty: "standard", unlocks: freshUnlocks(), achievements: {}, contracts: ensureContracts([]), contractDone: freshContractDone(), featuredBonus: 0 };
}
function migrateTech(o, s) {
  const old = o.tech || {};
  const nt = freshTech();
  let paidS = 0, paidK = 0;
  for (const [id, def] of Object.entries(TECH_V05)) {
    const v = old[id];
    if (typeof v !== "number" || !isFinite(v)) continue;
    const r = Math.max(0, Math.min(def.max, Math.floor(v)));
    for (let i = 0; i < r; i++) { paidS += def.costs[i] || 0; paidK += def.keyCosts[i] || 0; }
    const slots = TECH_MIGRATE[id] || [];
    for (let i = 0; i < r && i < slots.length; i++) nt[slots[i]] = (nt[slots[i]] || 0) + 1;
  }
  let valS = 0, valK = 0;
  for (const t of TECH) {
    nt[t.id] = Math.min(t.max, nt[t.id] || 0);
    for (let i = 0; i < nt[t.id]; i++) { valS += t.costs[i] || 0; valK += (t.keyCosts && t.keyCosts[i]) || 0; }
  }
  s.tech = nt;
  const rs = Math.max(0, paidS - valS), rk = Math.max(0, paidK - valK);
  s.scrap += rs; s.keys += rk;
  s.refundNotice = (rs > 0 || rk > 0) ? { scrap: rs, keys: rk } : null;
  s.techVersion = TECH_VERSION;
}
function loadSave() {
  const s = freshSave();
  let migrated = false;
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return s;
    const o = JSON.parse(raw);
    if (typeof o.scrap === "number") s.scrap = Math.max(0, Math.floor(o.scrap));
    if (typeof o.keys === "number") s.keys = Math.max(0, Math.floor(o.keys));
    if (typeof o.cores === "number") s.cores = Math.max(0, Math.floor(o.cores));
    if (Array.isArray(o.threatMods)) s.threatMods = o.threatMods.filter((id) => THREAT_MOD_IDS.includes(id));
    if (typeof o.bestWave === "number") s.bestWave = o.bestWave;
    if (typeof o.bestScore === "number") s.bestScore = o.bestScore;
    if (SHIP_IDS.includes(o.ship)) s.ship = o.ship;
    if (typeof o.muted === "boolean") s.muted = o.muted;
    if (typeof o.musicMuted === "boolean") s.musicMuted = o.musicMuted;
    if (DIFF_IDS.includes(o.difficulty)) s.difficulty = o.difficulty;
    if (o.stats && typeof o.stats === "object") { for (const k of STAT_KEYS) { const v = o.stats[k]; if (typeof v === "number" && isFinite(v)) s.stats[k] = Math.max(0, v); } }
    if (o.unlocks && typeof o.unlocks === "object") { for (const id of SHIP_IDS) if (o.unlocks[id]) s.unlocks[id] = true; }
    if (o.achievements && typeof o.achievements === "object") { for (const a of ACHIEVEMENTS) if (o.achievements[a.id]) s.achievements[a.id] = true; }
    if (o.contractDone && typeof o.contractDone === "object") {
      s.contractDone = freshContractDone();
      for (const k of ["total", ...CONTRACT_METRICS]) { const v = o.contractDone[k]; if (typeof v === "number" && isFinite(v)) s.contractDone[k] = Math.max(0, Math.floor(v)); }
    }
    s.contracts = ensureContracts(o.contracts);
    if (typeof o.featuredBonus === "number" && isFinite(o.featuredBonus)) s.featuredBonus = ((Math.floor(o.featuredBonus) % FEATURED_BONUSES.length) + FEATURED_BONUSES.length) % FEATURED_BONUSES.length;
    for (const id of SHIP_IDS) if (SHIP_UNLOCKS[id].check(s)) s.unlocks[id] = true;
    if (!s.unlocks[s.ship]) s.ship = "viper";
    if (o.refundNotice && typeof o.refundNotice === "object") s.refundNotice = { scrap: Math.max(0, o.refundNotice.scrap || 0), keys: Math.max(0, o.refundNotice.keys || 0) };
    if (o.techVersion === TECH_VERSION) {
      if (o.tech) {
        for (const t of TECH) {
          const v = o.tech[t.id];
          if (typeof v === "number") s.tech[t.id] = Math.max(0, Math.min(t.max, Math.floor(v)));
        }
      }
    } else if (o.tech && typeof o.tech === "object") {
      migrateTech(o, s);
      migrated = true;
    } else {
      migrated = true;
    }
  } catch (_e) {
  }
  if (migrated) storeSave(s);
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
  const coreLv = save.tech.core || 0;
  const apexAegisMul = 1 + 0.18 * (save.tech.apex_aegis || 0);
  const maxHull = Math.round((s.hull + 12 * tsum("hull", "hull2", "hull3")) * (coreLv >= 1 ? 1.1 : 1) * apexAegisMul);
  const baseShieldInit = Math.round((s.shield + 8 * tsum("shieldcap", "shieldcap2")) * apexAegisMul);
  const runThreatMods = activeThreatMods(save);
  const sig = s.sig || "ricochet";
  const sigLv = 1;
  const lv = { cannon: 1 + save.tech.start, missiles: 0, arc: 0, rail: 0, drones: sig === "drones" ? 1 : 0, nova: sig === "nova" ? 1 : 0 };
  const fb = FEATURED_BONUSES[(save.featuredBonus || 0) % FEATURED_BONUSES.length];
  const primary = ship === "bastion" ? "spread" : ship === "phantom" ? "prail" : "twin";
  const aux = [];
  const auxSlots = 2;
  const baseCrit = (ship === "viper" ? 0.14 : ship === "phantom" ? 0.11 : 0.08) + 0.04 * tsum("crit", "crit2") + (coreLv >= 2 ? 0.08 : 0) + (fb && fb.id === "crit_fever" ? 0.06 : 0);
  const sigCrit = sig === "ricochet" ? SIGNATURES.ricochet.critBonus[sigLv] : 0;
  const sigCritMul = sig === "ricochet" ? SIGNATURES.ricochet.critDmgBonus[sigLv] : 0;
  return {
    ship,
    sig,
    sigLv,
    w,
    h,
    t: 0,
    px: w / 2,
    py: h * 0.8,
    hull: maxHull,
    maxHull,
    shield: baseShieldInit,
    maxShield: baseShieldInit,
    regenDelay: 0,
    inv: 0,
    speed: s.speed,
    hitR: s.hitR,
    coreLv,
    baseCrit,
    crit: baseCrit + sigCrit,
    critMul: 2 + sigCritMul,
    blastMul: ship === "bastion" ? 1.3 : 1,
    droneMul: ship === "swarm" ? 1.25 : 1,
    magnet: 95 * (1 + 0.2 * tsum("magnet", "magnet2")),
    regen: s.regen * (1 + 0.15 * tsum("regen", "regen2") + 0.12 * (save.tech.apex_aegis || 0)) * (coreLv >= 3 ? 1.25 : 1),
    lv,
    primary,
    primaryLv: 1 + save.tech.start,
    aux,
    auxSlots,
    core: null,
    baseHull: maxHull,
    baseShield: baseShieldInit,
    threatMods: runThreatMods,
    threatLv: runThreatMods.length,
    mutators: [],
    empRings: [],
    cellBolts: [],
    empSlowT: 0,
    baseSpeed: s.speed,
    dmgBoost: 0,
    shopRerolls: 0,
    shopBuys: { patch: 0, over: 0 },
    pups: [],
    bioCells: [],
    pu: { overdrive: 0, aegis: 0, magnet: 0, emp: 0, homing: 0, overclock: 0 },
    puMax: { homing: 8 },
    activeBuff: null,
    aegisCharges: 0,
    pupDropCd: 0,
    rescueWave: -9, rescueCount: 0, allyCd: 0,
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
    emissiles: [],
    wells: [],
    rotBeams: [],
    solarFlares: [],
    orbitalLasers: [],
    noGoZones: [],
    deathBursts: [],
    flareCd: 1.5,
    mineDriftCd: 1.8,
    laserGridCd: 1.5,
    overdrive: false,
    sectorVictory: false,
    victoryChosen: false,
    odTime: 0,
    odKills: 0,
    odBonus: 0,
    odThreat: 1,
    odSpawnT: 0.6,
    odMiniCd: 26,
    odVexCd: 55,
    heroesSpawned: 0,
    vexDecoys: [],
    kestrelBarrier: 0,
    pdLines: [],
    pas: { hull: 0, shield: 0, magnet: 0, crit: 0, homing: 0, aoe: 0, ricochet: 0, chain: 0, rescue: (save.tech.rescue || 0) > 0 ? 1 : 0 },
    fireCd: 0,
    misCd: 1.2,
    arcCd: 1.5,
    railCd: 2,
    novaCharges: 0,
    bladeAng: 0,
    droneAng: 0,
    droneSalvoCount: 0,
    gravPodCount: 0,
    cryoHitCount: 0,
    tacFire: 0,
    tacCritMul: 0,
    tacAuxRate: 0,
    tacAuxDmg: 0,
    tacScrap: 0,
    tacOverclockWaves: 0,
    tacKestrelNext: false,
    tacMagnetWave: 0,
    cryoCd: 1.4,
    cryoBeams: [],
    gravCd: 2.2,
    gravPods: [],
    ionBeams: [],
    beamTick: 0,
    beamPulseT: 0,
    beamCritT: 0,
    ricochetBeams: [],
    phaseCd: 0,
    phaseCloakT: 0,
    flowStacks: 0,
    flowGrace: 0,
    flowFlash: 0,
    bladeSfxCd: 0,
    featuredId: fb ? fb.id : "",
    contractScrap: 0,
    contractKeys: 0,
    lastComboId: "",
    earnedAchievements: [],
    completedContracts: [],
    unlockedShips: [],
    sectorRerolls: (save.tech && save.tech.free_reroll) || 0,
    waveTheme: null,
    lastTheme: -1,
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
    missileQueue: [],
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
    dataKeys: 0,
    keyDrops: [],
    starCores: 0,
    coreDrops: [],
    mini: null,
    miniSpawned: false,
    vexCount: 0,
    ally: null,
    allySpawned: false,
    radio: null,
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
  if (typeof unlockMusic === "function") unlockMusic();
  try {
    if (!actx) {
      const w = window;
      const C = w.AudioContext || w.webkitAudioContext;
      if (C) actx = new C();
    }
    if (actx && actx.state === "suspended" && !document.hidden && !musicSuspended) void actx.resume();
  } catch (_e) {
    actx = null;
  }
}
let _noiseBuf = null;
function getNoiseBuf() {
  if (!actx) return null;
  if (!_noiseBuf || _noiseBuf.sampleRate !== actx.sampleRate) {
    const len = Math.floor(actx.sampleRate * 1.2);
    const buf = actx.createBuffer(1, len, actx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    _noiseBuf = buf;
  }
  return _noiseBuf;
}
function tone(kind, f0, f1, dur, vol) {
  if (!actx) return;
  try {
    const t = actx.currentTime;
    const d = Math.max(0.03, dur);
    const v = Math.min(0.42, Math.max(0.002, vol));
    const jit = 1 + (Math.random() * 0.1 - 0.05);
    if (kind === "boom") {
      // Layered dark-neon sub-bass drop + resonant crunch noise
      const subG = actx.createGain();
      subG.gain.setValueAtTime(v * 0.95, t);
      subG.gain.exponentialRampToValueAtTime(1e-4, t + d);
      subG.connect(actx.destination);
      const sub = actx.createOscillator();
      sub.type = "triangle";
      sub.frequency.setValueAtTime(Math.min(165, Math.max(70, f0 * 0.22)) * jit, t);
      sub.frequency.exponentialRampToValueAtTime(Math.max(24, f1 * 0.55), t + d);
      sub.connect(subG);
      sub.start(t); sub.stop(t + d + 0.01);

      const nb = getNoiseBuf();
      if (nb) {
        const ng = actx.createGain();
        ng.gain.setValueAtTime(v * 0.85, t);
        ng.gain.exponentialRampToValueAtTime(1e-4, t + d * 0.92);
        ng.connect(actx.destination);
        const src = actx.createBufferSource();
        src.buffer = nb;
        const flt = actx.createBiquadFilter();
        flt.type = "lowpass";
        flt.Q.setValueAtTime(2.6, t);
        flt.frequency.setValueAtTime(Math.max(260, f0 * 1.35), t);
        flt.frequency.exponentialRampToValueAtTime(Math.max(60, f1 * 1.2), t + d * 0.9);
        src.connect(flt); flt.connect(ng);
        src.start(t, Math.random() * 0.15, d);
      }
    } else if (kind === "hit") {
      // Crisp metallic impact snap
      const nb = getNoiseBuf();
      if (nb) {
        const ng = actx.createGain();
        ng.gain.setValueAtTime(v * 1.15, t);
        ng.gain.exponentialRampToValueAtTime(1e-4, t + d);
        ng.connect(actx.destination);
        const src = actx.createBufferSource();
        src.buffer = nb;
        const flt = actx.createBiquadFilter();
        flt.type = "bandpass";
        flt.Q.setValueAtTime(3.2, t);
        flt.frequency.setValueAtTime(f0 * jit, t);
        flt.frequency.exponentialRampToValueAtTime(Math.max(180, f1), t + d);
        src.connect(flt); flt.connect(ng);
        src.start(t, Math.random() * 0.2, d);
      }
    } else if (kind === "rail") {
      // Hypervelocity railgun crack + sub-bass punch
      const nb = getNoiseBuf();
      if (nb) {
        const ng = actx.createGain();
        ng.gain.setValueAtTime(v * 1.1, t);
        ng.gain.exponentialRampToValueAtTime(1e-4, t + d * 0.65);
        ng.connect(actx.destination);
        const src = actx.createBufferSource();
        src.buffer = nb;
        const flt = actx.createBiquadFilter();
        flt.type = "bandpass";
        flt.Q.setValueAtTime(2.2, t);
        flt.frequency.setValueAtTime(3200, t);
        flt.frequency.exponentialRampToValueAtTime(420, t + d * 0.65);
        src.connect(flt); flt.connect(ng);
        src.start(t, Math.random() * 0.2, d * 0.7);
      }
      const g = actx.createGain();
      g.gain.setValueAtTime(v * 0.95, t);
      g.gain.exponentialRampToValueAtTime(1e-4, t + d);
      g.connect(actx.destination);
      const o = actx.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(f0 * jit, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(48, f1), t + d);
      const lp = actx.createBiquadFilter();
      lp.type = "lowpass"; lp.Q.setValueAtTime(5.5, t);
      lp.frequency.setValueAtTime(2800, t);
      lp.frequency.exponentialRampToValueAtTime(180, t + d);
      o.connect(lp); lp.connect(g);
      o.start(t); o.stop(t + d + 0.01);
    } else if (kind === "crystal") {
      // Crystalline mineral shatter (dual inharmonic metallic pings + sparkle)
      const ratios = [1, 1.47];
      for (let i = 0; i < ratios.length; i++) {
        const g = actx.createGain();
        g.gain.setValueAtTime(v * (i === 0 ? 0.75 : 0.45), t);
        g.gain.exponentialRampToValueAtTime(1e-4, t + d * (i === 0 ? 1 : 0.75));
        g.connect(actx.destination);
        const o = actx.createOscillator();
        o.type = "triangle";
        o.frequency.setValueAtTime(f0 * ratios[i] * jit, t);
        o.frequency.exponentialRampToValueAtTime(Math.max(220, f1 * ratios[i]), t + d);
        o.connect(g); o.start(t); o.stop(t + d + 0.01);
      }
    } else if (kind === "deflect") {
      // Bulwark frontal energy shield deflect
      const g = actx.createGain();
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(1e-4, t + d);
      g.connect(actx.destination);
      const o = actx.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(f0 * jit, t);
      o.frequency.exponentialRampToValueAtTime(f1 * jit, t + d);
      const bp = actx.createBiquadFilter();
      bp.type = "bandpass"; bp.Q.setValueAtTime(7.5, t);
      bp.frequency.setValueAtTime(1900, t);
      o.connect(bp); bp.connect(g);
      o.start(t); o.stop(t + d + 0.01);
    } else if (kind === "boss_roar") {
      // Deep dark-synth boss warning horn / phase-shift bass roar
      const g = actx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(v * 1.1, t + 0.05);
      g.gain.exponentialRampToValueAtTime(1e-4, t + d);
      g.connect(actx.destination);
      const lp = actx.createBiquadFilter();
      lp.type = "lowpass"; lp.Q.setValueAtTime(6.0, t);
      lp.frequency.setValueAtTime(920, t);
      lp.frequency.exponentialRampToValueAtTime(140, t + d);
      lp.connect(g);
      for (const det of [-9, 9]) {
        const o = actx.createOscillator();
        o.type = "sawtooth";
        o.detune.setValueAtTime(det, t);
        o.frequency.setValueAtTime(Math.max(45, f0), t);
        o.frequency.exponentialRampToValueAtTime(Math.max(32, f1), t + d);
        o.connect(lp); o.start(t); o.stop(t + d + 0.01);
      }
    } else if (kind === "square") {
      // Sleek dark-neon resonant plasma pew (replaces raw square beep)
      const g = actx.createGain();
      g.gain.setValueAtTime(v * 1.25, t);
      g.gain.exponentialRampToValueAtTime(1e-4, t + d);
      g.connect(actx.destination);
      const lp = actx.createBiquadFilter();
      lp.type = "lowpass"; lp.Q.setValueAtTime(5.2, t);
      lp.frequency.setValueAtTime(Math.min(4800, f0 * 4.2), t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(160, f1 * 1.3), t + d);
      lp.connect(g);
      const o = actx.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(f0 * jit, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(55, f1 * jit), t + d);
      o.connect(lp); o.start(t); o.stop(t + d + 0.01);
    } else if (kind === "sawtooth") {
      // Resonant dark-synth sweep (lasers, slashes, charge-ups)
      const g = actx.createGain();
      g.gain.setValueAtTime(v * 1.05, t);
      g.gain.exponentialRampToValueAtTime(1e-4, t + d);
      g.connect(actx.destination);
      const lp = actx.createBiquadFilter();
      lp.type = "lowpass"; lp.Q.setValueAtTime(4.2, t);
      lp.frequency.setValueAtTime(Math.min(4200, Math.max(f0, f1) * 2.6), t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(160, Math.min(f0, f1) * 1.2), t + d);
      lp.connect(g);
      const o = actx.createOscillator();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(f0 * jit, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + d);
      o.connect(lp); o.start(t); o.stop(t + d + 0.01);
    } else if (kind === "triangle") {
      // Sleek dark-neon harmonic synth chime (pickups, achievements, level-ups)
      const lp = actx.createBiquadFilter();
      lp.type = "lowpass"; lp.Q.setValueAtTime(2.0, t);
      lp.frequency.setValueAtTime(Math.min(5400, Math.max(f0, f1) * 3.0), t);
      const g = actx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(v * 1.05, t + Math.min(0.012, d * 0.2));
      g.gain.exponentialRampToValueAtTime(1e-4, t + d);
      lp.connect(g); g.connect(actx.destination);
      const o1 = actx.createOscillator();
      o1.type = "triangle";
      o1.frequency.setValueAtTime(f0, t);
      o1.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + d);
      const o2 = actx.createOscillator();
      o2.type = "sine";
      o2.frequency.setValueAtTime(f0 * 1.498, t);
      o2.frequency.exponentialRampToValueAtTime(Math.max(60, f1 * 1.498), t + d);
      const g2 = actx.createGain(); g2.gain.setValueAtTime(0.35, t);
      o1.connect(lp); o2.connect(g2); g2.connect(lp);
      o1.start(t); o1.stop(t + d + 0.01);
      o2.start(t); o2.stop(t + d + 0.01);
    } else {
      // Filtered dark-neon synth pulse (replaces bare sine beep)
      const g = actx.createGain();
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(1e-4, t + d);
      g.connect(actx.destination);
      const lp = actx.createBiquadFilter();
      lp.type = "lowpass"; lp.Q.setValueAtTime(3.0, t);
      lp.frequency.setValueAtTime(Math.min(4000, Math.max(f0, f1) * 2.2), t);
      lp.connect(g);
      const o = actx.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(f0 * jit, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + d);
      o.connect(lp); o.start(t); o.stop(t + d + 0.01);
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
function drawShip(c, id, x, y, sc, tt, thrust, bank) {
  c.save();
  c.translate(x, y);
  if (bank) c.rotate(bank);
  c.scale(sc, sc);
  const _im = spr("ship_" + id);
  if (thrust) {
    const fl = 11 + Math.sin(tt * 42) * 4 + Math.random() * 3;
    const tCol = id === "viper" ? "#38e8ff" : id === "bastion" ? "#ff9f43" : id === "swarm" ? "#6eff7a" : "#ff4dc4";
    const tInner = id === "viper" ? "#dffbff" : id === "bastion" ? "#fff2c6" : id === "swarm" ? "#e9ffdf" : "#ffd6f5";
    const offX = id === "bastion" || id === "swarm" ? 6.5 : 4.2;
    const baseY = _im ? 17 : 12;
    for (const sx of [-offX, offX]) {
      c.fillStyle = tCol;
      poly(c, [sx - 3.6, baseY, sx, baseY + fl, sx + 3.6, baseY]);
      c.fill();
      c.fillStyle = tInner;
      poly(c, [sx - 1.7, baseY, sx, baseY + fl * 0.58, sx + 1.7, baseY]);
      c.fill();
    }
  }
  if (_im) {
    const sz = id === "bastion" ? 56 : id === "swarm" ? 54 : 52;
    drawSpr(c, _im, sz, sz);
    c.restore();
    return;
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
  } else if (id === "phantom") {
    c.fillStyle = col;
    poly(c, [0, -22, 5, -9, 12, -13, 18, 6, 11, 12, 5, 7, 0, 12, -5, 7, -11, 12, -18, 6, -12, -13, -5, -9]);
    c.fill();
    c.stroke();
    c.fillStyle = "#2b0c22";
    poly(c, [0, -15, 4, -4, 0, 2, -4, -4]);
    c.fill();
    c.fillStyle = "#ffd6ea";
    c.fillRect(-14, -4, 2.5, 7);
    c.fillRect(11.5, -4, 2.5, 7);
    c.fillStyle = "#7fe8ff";
    c.fillRect(-1.5, -18, 3, 4);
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
  if (e.hardpoint && !e.active && !e.wreck) return; // v0.18: undeployed Boss 1 wingtip pods are invisible
  c.save();
  c.translate(e.x, e.y);
  c.lineWidth = 1.4;
  const flash = e.flash > 0;
  const stroke = flash ? "#ffffff" : (e.hero ? "#ffd24c" : "rgba(255,255,255,0.75)");
  c.strokeStyle = stroke;
  if (e.hero && !e.wreck) {
    const pulse = 0.72 + 0.28 * Math.sin(tt * 8 + (e.ph || 0));
    c.strokeStyle = "rgba(255,210,76," + (0.72 * pulse).toFixed(2) + ")";
    c.lineWidth = 2.4;
    c.beginPath();
    c.arc(0, 0, e.r + 5, 0, TAU);
    c.stroke();
    c.strokeStyle = "rgba(255,59,107," + (0.6 * pulse).toFixed(2) + ")";
    c.lineWidth = 1.4;
    c.beginPath();
    c.arc(0, 0, e.r + 8.5, 0, TAU);
    c.stroke();
    const cy = -e.r - 11 + Math.sin(tt * 6) * 1.5;
    c.fillStyle = "#ffd24c";
    c.strokeStyle = "#ff3b6b";
    c.lineWidth = 1.1;
    poly(c, [-7, cy + 5, -5, cy - 2, -2, cy + 2, 0, cy - 5, 2, cy + 2, 5, cy - 2, 7, cy + 5]);
    c.fill(); c.stroke();
    c.strokeStyle = stroke;
    c.lineWidth = 1.8;
  }
  // v0.16 HD Dark-Mecha Sprite Fast-Path (auto-falls back to procedural if unloaded)
  const _hdEnemyMap = {
    scout: "enemy_scout", side: "enemy_scout", lancer: "enemy_lancer", volatile: "enemy_volatile",
    weaver: "enemy_weaver", stalker: "enemy_weaver", prism: "enemy_weaver",
    gunship: "enemy_gunship", mortar: "enemy_gunship", cruiser: "enemy_gunship",
    sniper: "enemy_sniper",
    carrier: "enemy_carrier", mcarrier: "enemy_carrier", mprism: "enemy_carrier", minelayer: "enemy_carrier",
    bulwark: "enemy_bulwark",
    bomber: "enemy_bomber", bombardier: "enemy_bomber",
    mfrigate: "enemy_miniboss", mcruiser: "enemy_miniboss", msolar: "enemy_miniboss", mdredger: "enemy_miniboss", elite: "enemy_miniboss",
    sdrone: "drone_carrier",
    pod: "boss_2_pod"
  };
  if (e.kind === "asteroid") {
    const _ai = ((Math.abs(Math.floor((e.ph || 0) * 997)) % 3) + 1);
    const _aim = spr("asteroid_" + _ai);
    if (_aim) {
      c.save();
      c.rotate(e.t * 0.55 + (e.ph || 0));
      const isSmallAst = (e.astStage || 1) === 1;
      const isMedAst = (e.astStage || 1) === 2;
      const sz = e.r * (isSmallAst ? 2.52 : 2.38);
      if (isSmallAst || isMedAst) {
        c.strokeStyle = isSmallAst ? "rgba(195,215,240,0.46)" : "rgba(195,215,240,0.28)";
        c.lineWidth = isSmallAst ? 1.5 : 1.2;
        c.beginPath(); c.arc(0, 0, e.r * (isSmallAst ? 1.06 : 1.02), 0, TAU); c.stroke();
      }
      drawSprHit(c, _aim, sz, sz, flash);
      if (e.maxHits > 1 && e.hits < e.maxHits) {
        const dmgFrac = 1 - e.hits / e.maxHits;
        c.strokeStyle = "rgba(255,215,140," + (0.45 + 0.45 * dmgFrac).toFixed(2) + ")";
        c.lineWidth = 1.6;
        c.beginPath();
        c.moveTo(-e.r * 0.45, -e.r * 0.25); c.lineTo(0, e.r * 0.08); c.lineTo(e.r * 0.42, -e.r * 0.18);
        if (dmgFrac > 0.45) { c.moveTo(0, e.r * 0.08); c.lineTo(-e.r * 0.15, e.r * 0.55); }
        c.stroke();
      }
      c.restore();
      c.restore();
      return;
    }
  } else if (e.kind === "turret") {
    const _pim = spr("boss_1_pod");
    if (_pim) {
      if (e.wreck) {
        c.globalAlpha = 0.34;
        drawSpr(c, _pim, 40, 40);
        c.globalAlpha = 1;
        if (Math.floor(tt * 6 + (e.side || 0)) % 2 === 0) {
          c.fillStyle = "rgba(255,140,60,0.85)";
          c.beginPath(); c.arc(1, -2, 3, 0, TAU); c.fill();
        }
      } else if (e.hardpoint && !e.active) {
        // v0.18: wingtip pods stay fully retracted/invisible until they deploy
      } else {
        drawSprHit(c, _pim, 46, 46, flash);
        c.fillStyle = e.role === "mortar" ? "rgba(255,168,55,0.88)" : "rgba(255,75,115,0.88)";
        c.beginPath(); c.arc(0, -1, 3.8 + Math.sin(tt * 8) * 0.7, 0, TAU); c.fill();
      }
      c.restore();
      return;
    }
  } else if (e.kind === "vex") {
    const _vim = spr("ship_vex");
    if (_vim) {
      if (e.vexDefeat) {
        c.rotate(e.spinAng || 0);
        if (e.defeatT > 1.6) c.globalAlpha = clamp((2.0 - e.defeatT) / 0.4, 0.15, 1);
      }
      drawSprHit(c, _vim, 68, 68, flash);
      if (e.pShield > 0) {
        c.strokeStyle = "#ff8fe0"; c.lineWidth = 3;
        c.beginPath(); c.arc(0, 0, 35, 0, TAU); c.stroke();
        c.strokeStyle = "rgba(255,143,224,0.55)"; c.lineWidth = 1.5;
        c.beginPath(); c.arc(0, 0, 40 + Math.sin(e.t * 9) * 1.5, 0, TAU); c.stroke();
      } else if (e.vphase === 2) {
        c.strokeStyle = "rgba(255,77,46,0.72)"; c.lineWidth = 2;
        c.beginPath(); c.arc(0, 0, 33, 0, TAU); c.stroke();
      }
      c.restore();
      return;
    }
  } else if (e.kind === "boss") {
    const _bKey = e.btype === "hive" ? "boss_2" : e.btype === "prism" ? "boss_3" : e.btype === "leviathan" ? "boss_4" : e.btype === "tempest" ? "boss_5" : "boss_1";
    const _bim = spr(_bKey);
    if (_bim) {
      const ph = e.hp / e.maxHp;
      if (e.btype === "hive") {
        drawSprHit(c, _bim, 144, 144, flash);
        const segMax = e.shieldMaxSegs || 3;
        const segs = e.carapaceExposed > 0 ? 0 : (e.shieldSegs !== undefined ? e.shieldSegs : (e.carapace ? segMax : 0));
        if (segs > 0) {
          const baseAng = e.shieldAng || (tt * 0.85);
          const pulse = 0.72 + 0.28 * Math.sin(tt * 7);
          const arcSpan = (TAU / segMax) * 0.76;
          const R = 63;
          // Faint guide ring showing full shield circumference
          c.strokeStyle = "rgba(93,255,194,0.22)";
          c.lineWidth = 2;
          c.beginPath(); c.arc(0, 0, R, 0, TAU); c.stroke();
          for (let k = 0; k < segMax; k++) {
            const a0 = baseAng + k * (TAU / segMax) - arcSpan * 0.5;
            const a1 = a0 + arcSpan;
            if (k < segs) {
              c.strokeStyle = "rgba(93,255,194," + (0.34 * pulse).toFixed(2) + ")";
              c.lineWidth = 10;
              c.beginPath(); c.arc(0, 0, R, a0, a1); c.stroke();
              c.strokeStyle = k === segs - 1 ? "#ffd24c" : "#5dffc2";
              c.lineWidth = 4.2;
              c.beginPath(); c.arc(0, 0, R, a0, a1); c.stroke();
              // Glowing segment endcaps
              c.fillStyle = "#ffffff";
              c.beginPath(); c.arc(Math.cos(a0) * R, Math.sin(a0) * R, 3.2, 0, TAU); c.fill();
              c.beginPath(); c.arc(Math.cos(a1) * R, Math.sin(a1) * R, 3.2, 0, TAU); c.fill();
            } else {
              // Shattered slot indicator
              c.strokeStyle = "rgba(255,120,100,0.25)";
              c.lineWidth = 2;
              c.setLineDash([4, 5]);
              c.beginPath(); c.arc(0, 0, R, a0, a1); c.stroke();
              c.setLineDash([]);
            }
          }
          // Crisp on-boss shield counter pill
          c.fillStyle = "rgba(4,14,18,0.82)";
          c.fillRect(-38, 66, 76, 15);
          c.strokeStyle = "#5dffc2"; c.lineWidth = 1;
          c.strokeRect(-38, 66, 76, 15);
          c.fillStyle = "#9effd8"; c.font = "bold 9.5px sans-serif"; c.textAlign = "center";
          c.fillText("SHIELD " + segs + "/" + segMax, 0, 77);
        } else if (e.carapaceExposed > 0) {
          c.strokeStyle = "rgba(255,210,76,0.9)"; c.lineWidth = 2.6;
          c.setLineDash([7, 5]); c.beginPath(); c.arc(0, 0, 60, 0, TAU); c.stroke(); c.setLineDash([]);
          c.fillStyle = "rgba(28,16,4,0.85)";
          c.fillRect(-40, 66, 80, 15);
          c.fillStyle = "#ffd24c"; c.font = "bold 9.5px sans-serif"; c.textAlign = "center";
          c.fillText("EXPOSED " + e.carapaceExposed.toFixed(1) + "s", 0, 77);
        }
      } else if (e.btype === "prism") {
        if (e.state === "blink") c.globalAlpha = 0.35 + 0.3 * Math.sin(e.t * 40);
        c.rotate(e.t * 0.45);
        drawSprHit(c, _bim, 136, 136, flash);
        const glow = 0.65 + 0.35 * Math.sin(tt * 10);
        c.fillStyle = "rgba(215,175,255," + (0.45 * glow).toFixed(2) + ")";
        c.beginPath(); c.arc(0, 0, 14, 0, TAU); c.fill();
        c.fillStyle = "#ffffff";
        c.beginPath(); c.arc(0, 0, 5, 0, TAU); c.fill();
        c.globalAlpha = 1;
      } else if (e.btype === "leviathan") {
        c.rotate(Math.sin(e.t * 1.4) * 0.08);
        c.strokeStyle = "rgba(194,125,255,0.42)"; c.lineWidth = 2.6;
        c.beginPath(); c.arc(0, 0, 56 + Math.sin(e.t * 4) * 4, 0, TAU); c.stroke();
        drawSprHit(c, _bim, 144, 144, flash);
      } else if (e.btype === "tempest") {
        drawSprHit(c, _bim, 146, 146, flash);
        if (e.bayGlow > 0) {
          c.fillStyle = "rgba(255,190,90," + (0.75 * Math.min(1, e.bayGlow)).toFixed(2) + ")";
          c.fillRect(-40, -6, 14, 18); c.fillRect(26, -6, 14, 18);
        }
        const glow = 0.6 + 0.4 * Math.sin(tt * 9);
        c.fillStyle = "rgba(255,95,155," + (0.45 * glow).toFixed(2) + ")";
        c.beginPath(); c.arc(0, 4, 10, 0, TAU); c.fill();
      } else {
        // Boss 1: Ironclad Dreadnought + external wingtip pylon struts to ±74 pods + pulsing reactor core
        const thr = 12 + Math.sin(tt * 28) * 4;
        c.fillStyle = "#ff6b35";
        poly(c, [-22, -46, -15, -46 - thr, -8, -46]); c.fill();
        poly(c, [8, -46, 15, -46 - thr, 22, -46]); c.fill();
        c.fillStyle = "#ffe89e";
        poly(c, [-19, -46, -15, -46 - thr * 0.55, -11, -46]); c.fill();
        poly(c, [11, -46, 15, -46 - thr * 0.55, 19, -46]); c.fill();
        c.fillStyle = "#2b3242"; c.strokeStyle = "#7e8da8"; c.lineWidth = 1.4;
        poly(c, [-44, -4, -74, 2, -74, 12, -44, 10]); c.fill(); c.stroke();
        poly(c, [44, -4, 74, 2, 74, 12, 44, 10]); c.fill(); c.stroke();
        drawSprHit(c, _bim, 134, 134, flash);
        const glow = 0.65 + 0.35 * Math.sin(tt * 9);
        const coreCol = ph > 0.33 ? "rgba(255,140,66," : "rgba(255,55,95,";
        c.fillStyle = coreCol + (glow * 0.42).toFixed(2) + ")";
        c.beginPath(); c.arc(0, 4, 13, 0, TAU); c.fill();
        c.fillStyle = "#fff5d6";
        c.beginPath(); c.arc(0, 4, 3.8, 0, TAU); c.fill();
      }
      if (e.phaseArmorT > 0) {
        const k = clamp(e.phaseArmorT / 1.1, 0, 1);
        c.strokeStyle = "rgba(255,240,180," + (0.45 + 0.55 * k).toFixed(2) + ")";
        c.lineWidth = 4.5;
        c.beginPath(); c.arc(0, 0, (e.r || 44) + 18 + (1 - k) * 14, 0, TAU); c.stroke();
      }
      c.restore();
      return;
    }
  } else if (_hdEnemyMap[e.kind]) {
    const _eim = spr(_hdEnemyMap[e.kind]);
    if (_eim) {
      if (e.kind === "weaver") c.rotate(Math.sin(e.t * 3 + (e.ph || 0)) * 0.32);
      else if (e.kind === "side") c.rotate(e.vx > 0 ? -Math.PI / 2 : Math.PI / 2);
      const _isMini = e.kind === "mfrigate" || e.kind === "mcruiser" || e.kind === "msolar" || e.kind === "mdredger" || e.kind === "elite";
      const sz = Math.max(
        _isMini ? 68 :
        e.kind === "bulwark" || e.kind === "bomber" || e.kind === "bombardier" || e.kind === "carrier" || e.kind === "mcarrier" || e.kind === "mprism" || e.kind === "gunship" ? 48 : 34,
        e.r * 2.55
      ) * (_isMini ? 1.15 : 1.27); // v0.17: bigger, more readable enemies (visual only; hitboxes unchanged)
      // v0.17: hot crimson-orange hostile thruster flares at the rear (top; enemies face down)
      {
        const fl = sz * 0.2 + Math.sin(tt * 34 + (e.ph || 0) * 3) * sz * 0.05;
        const ry = -sz * 0.4;
        const ox = sz * 0.11, fw = sz * 0.065;
        const outer = e.hero ? "#ffb02e" : "#ff4a2a";
        const inner = e.hero ? "#fff3b0" : "#ffd2a0";
        for (const sx of [-ox, ox]) {
          c.fillStyle = "rgba(20,4,8,0.55)";
          poly(c, [sx - fw * 1.7, ry + 1, sx, ry - fl * 1.18, sx + fw * 1.7, ry + 1]); c.fill();
          c.fillStyle = outer;
          poly(c, [sx - fw, ry, sx, ry - fl, sx + fw, ry]); c.fill();
          c.fillStyle = inner;
          poly(c, [sx - fw * 0.45, ry, sx, ry - fl * 0.55, sx + fw * 0.45, ry]); c.fill();
        }
      }
      drawSprHit(c, _eim, sz, sz, flash);
      if (e.kind === "gunship" && e.shieldHp > 0) {
        c.strokeStyle = "rgba(140,210,255," + (0.4 + 0.5 * Math.min(1, e.shieldHp / 40)).toFixed(2) + ")";
        c.lineWidth = 3;
        c.beginPath(); c.arc(0, 4, e.r + 6, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
      }
      if (e.kind === "bulwark" && (e.frontShield || 0) > 0) {
        const sf = clamp(e.frontShield / (e.maxFrontShield || 1), 0.25, 1);
        c.strokeStyle = "rgba(77,227,255," + (0.38 + 0.45 * sf).toFixed(2) + ")";
        c.lineWidth = 5.5;
        c.beginPath(); c.arc(0, 4, e.r + 6, Math.PI * 0.14, Math.PI * 0.86); c.stroke();
        c.strokeStyle = "#d9fbff"; c.lineWidth = 2;
        c.beginPath(); c.arc(0, 4, e.r + 6, Math.PI * 0.18, Math.PI * 0.82); c.stroke();
      }
      if (e.kind === "sniper" || e.kind === "stalker") {
        // v0.26: Distinct Sniper silhouette — elongated glowing rail barrel + rotating target reticle
        c.fillStyle = "#ff4d4d";
        c.fillRect(-2.2, e.r * 0.35, 4.4, e.r * 1.15);
        c.fillStyle = "#ffd166";
        c.fillRect(-1.1, e.r * 0.5, 2.2, e.r * 0.95);
        c.save();
        c.rotate(tt * 2.2);
        c.strokeStyle = "rgba(255,90,90,0.72)";
        c.lineWidth = 1.5;
        c.setLineDash([5, 5]);
        c.beginPath(); c.arc(0, 0, e.r + 6, 0, TAU); c.stroke();
        c.setLineDash([]);
        c.restore();
      } else if (e.kind === "lancer") {
        // v0.26: Distinct Dasher/Lancer silhouette — neon-magenta wingtip chevrons + forward lance glow
        const tele = (e.dashTele || 0) > 0;
        c.strokeStyle = tele ? "#ffffff" : "#f43f5e";
        c.lineWidth = tele ? 2.6 : 1.8;
        c.beginPath();
        c.moveTo(-e.r * 0.95, -e.r * 0.2); c.lineTo(-e.r * 1.15, -e.r * 1.15);
        c.moveTo(e.r * 0.95, -e.r * 0.2); c.lineTo(e.r * 1.15, -e.r * 1.15);
        c.stroke();
        c.fillStyle = tele ? "#ff7ad9" : "rgba(232,121,249,0.75)";
        poly(c, [0, e.r * 1.45, 4.5, e.r * 0.55, -4.5, e.r * 0.55]);
        c.fill();
      }
      if (_isMini || e.kind === "mcarrier" || e.kind === "mprism") {
        const eCol = e.kind === "msolar" ? "#ffb84d" : e.kind === "mprism" ? "#ff4d9e" : e.kind === "mdredger" ? "#f59e0b" : "#ff6b3d";
        const ePulse = 0.45 + 0.35 * Math.sin(tt * 7);
        c.strokeStyle = eCol; c.globalAlpha = ePulse; c.lineWidth = 2.4;
        c.setLineDash([10, 6]);
        c.beginPath(); c.arc(0, 0, e.r + 10 + Math.sin(tt * 5) * 2.5, 0, TAU); c.stroke();
        c.setLineDash([]);
        c.globalAlpha = 1;
        if (e.kind === "mdredger") {
          c.strokeStyle = "#c084fc"; c.lineWidth = 2;
          c.beginPath(); c.arc(0, 2, 9 + Math.sin(tt * 6) * 1.5, 0, TAU); c.stroke();
          c.fillStyle = "#f59e0b"; c.beginPath(); c.arc(0, 2, 5, 0, TAU); c.fill();
          c.fillStyle = "#fef3c7"; c.beginPath(); c.arc(0, 2, 2.2, 0, TAU); c.fill();
        } else if (e.kind === "msolar" || e.kind === "mprism") {
          c.fillStyle = eCol; c.beginPath(); c.arc(0, 2, 5.5, 0, TAU); c.fill();
          c.fillStyle = "#ffffff"; c.beginPath(); c.arc(0, 2, 2.5, 0, TAU); c.fill();
        }
      }
      c.restore();
      return;
    }
  }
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
      c.rotate(e.t * 3.2 + e.ph);
      c.fillStyle = flash ? "#ffffff" : "#b6ff4d";
      poly(c, [0, -14, 12, -4, 8, 12, -8, 12, -12, -4]); c.fill(); c.stroke();
      c.fillStyle = "#ffe066"; c.beginPath(); c.arc(0, 0, 3.5, 0, TAU); c.fill();
      break;
    }
    case "pod": {
      c.fillStyle = flash ? "#ffffff" : "#6fae2a";
      c.beginPath(); c.ellipse(0, 0, 11, 14, 0, 0, TAU); c.fill(); c.stroke();
      c.strokeStyle = "#d8ff9a"; c.beginPath(); c.moveTo(-8, 0); c.lineTo(8, 0); c.moveTo(0, -12); c.lineTo(0, 12); c.stroke();
      break;
    }
    case "turret": {
      if (e.wreck) {
        c.fillStyle = "#3b3a40";
        poly(c, [-11, -7, 9, -9, 12, 4, 4, 10, -8, 9, -13, 2]); c.fill();
        c.strokeStyle = "#6a6570"; c.stroke();
        c.strokeStyle = "#1d1b20"; c.lineWidth = 2;
        c.beginPath(); c.moveTo(-6, -4); c.lineTo(2, 1); c.lineTo(-2, 6); c.stroke();
        if (Math.floor(tt * 6 + e.side) % 2 === 0) { c.fillStyle = "rgba(255,140,60,0.8)"; c.beginPath(); c.arc(1, -2, 2.5, 0, TAU); c.fill(); }
        break;
      }
      if (e.hardpoint && !e.active) {
        break; // v0.18: retracted pods draw nothing (procedural fallback)
      }
      c.fillStyle = flash ? "#ffffff" : e.role === "mortar" ? "#e09f5a" : "#c0c6d4";
      poly(c, [-13, -10, 13, -10, 15, 6, 6, 13, -6, 13, -15, 6]); c.fill(); c.stroke();
      if (e.role === "sweep") {
        c.fillStyle = "#3a3f4d"; c.fillRect(-7, 6, 5, 15); c.fillRect(2, 6, 5, 15);
        c.fillStyle = "#ff5d73"; c.fillRect(-6, 18, 3, 3); c.fillRect(3, 18, 3, 3);
      } else if (e.role === "mortar") {
        c.fillStyle = "#3a3f4d"; c.beginPath(); c.arc(-5, 12, 4.5, 0, TAU); c.fill(); c.beginPath(); c.arc(5, 12, 4.5, 0, TAU); c.fill();
        c.fillStyle = "#ffaa22"; c.beginPath(); c.arc(-5, 12, 2, 0, TAU); c.fill(); c.beginPath(); c.arc(5, 12, 2, 0, TAU); c.fill();
      } else {
        c.fillStyle = "#3a3f4d"; c.fillRect(-3, 6, 6, 14);
      }
      c.fillStyle = e.role === "mortar" ? "#ff9f43" : "#ff5d73"; c.beginPath(); c.arc(0, -2, 4.5 + Math.sin(tt * 8) * 0.8, 0, TAU); c.fill();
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
      c.save();
      c.rotate(e.t * 0.55 + e.ph);
      c.fillStyle = flash ? "#f0ece4" : (e.astStage === 3 ? "#7d7164" : e.astStage === 2 ? "#6b6157" : "#5a524a");
      const r = e.r;
      poly(c, [0, -r, r * 0.8, -r * 0.6, r, r * 0.2, r * 0.5, r * 0.9, -r * 0.4, r, -r * 0.95, r * 0.3, -r * 0.7, -r * 0.7]);
      c.fill(); c.strokeStyle = "#cfc2af"; c.lineWidth = 1.6; c.stroke();
      c.fillStyle = "rgba(30,24,18,0.34)";
      c.beginPath(); c.arc(-r * 0.28, -r * 0.22, r * 0.22, 0, TAU); c.fill();
      c.beginPath(); c.arc(r * 0.26, r * 0.24, r * 0.15, 0, TAU); c.fill();
      const ratio = (e.hits || 1) / Math.max(1, e.maxHits || 1);
      if (ratio < 0.78) {
        c.strokeStyle = "#221b14"; c.lineWidth = 1.8;
        c.beginPath();
        c.moveTo(-r * 0.58, -r * 0.38); c.lineTo(-r * 0.12, -r * 0.08); c.lineTo(r * 0.36, r * 0.24);
        c.stroke();
      }
      if (ratio < 0.52) {
        c.strokeStyle = "#221b14"; c.lineWidth = 1.7;
        c.beginPath();
        c.moveTo(r * 0.48, -r * 0.46); c.lineTo(r * 0.02, -r * 0.02); c.lineTo(-r * 0.38, r * 0.48);
        c.moveTo(-r * 0.12, -r * 0.08); c.lineTo(-r * 0.52, r * 0.18);
        c.stroke();
        c.strokeStyle = "rgba(255,155,66,0.55)"; c.lineWidth = 1.1;
        c.beginPath(); c.moveTo(-r * 0.12, -r * 0.08); c.lineTo(r * 0.02, -r * 0.02); c.lineTo(r * 0.36, r * 0.24); c.stroke();
      }
      if (ratio < 0.28) {
        c.strokeStyle = "#ff9a3c"; c.lineWidth = 2.0;
        c.beginPath();
        c.moveTo(-r * 0.55, -r * 0.35); c.lineTo(0, 0); c.lineTo(r * 0.52, r * 0.3);
        c.moveTo(r * 0.42, -r * 0.48); c.lineTo(0, 0); c.lineTo(-r * 0.44, r * 0.46);
        c.moveTo(0, -r * 0.6); c.lineTo(0, 0);
        c.stroke();
      }
      c.restore();
      break;
    }
    case "lancer": {
      c.fillStyle = flash ? "#ffffff" : (e.dashing ? "#ff5c38" : "#ff3d5a");
      poly(c, [0, 18, 9, -2, 13, -12, 4, -8, 0, -16, -4, -8, -13, -12, -9, -2]);
      c.fill(); c.strokeStyle = "#ffd6a0"; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = e.dashTele > 0 ? "#fff3a6" : "#ff9b42";
      c.beginPath(); c.arc(0, 2, 3.6, 0, TAU); c.fill();
      break;
    }
    case "prism": {
      c.save();
      c.rotate(e.rot || e.t * 0.9);
      c.fillStyle = flash ? "#ffffff" : "#40c9ff";
      poly(c, [0, -17, 17, 0, 0, 17, -17, 0]);
      c.fill(); c.strokeStyle = "#d9f6ff"; c.lineWidth = 1.6; c.stroke();
      c.fillStyle = "#9b6bff";
      poly(c, [0, -9, 9, 0, 0, 9, -9, 0]);
      c.fill();
      c.restore();
      if (e.pulseT > 0) {
        c.strokeStyle = "rgba(127,232,255,0.85)";
        c.lineWidth = 2;
        c.beginPath(); c.arc(0, 0, e.r + 6 + (0.6 - e.pulseT) * 14, 0, TAU); c.stroke();
      }
      break;
    }
    case "mortar": {
      c.fillStyle = flash ? "#ffffff" : "#d97a26";
      poly(c, [-16, -12, -7, -18, 7, -18, 16, -12, 19, 4, 11, 15, -11, 15, -19, 4]);
      c.fill(); c.strokeStyle = "#ffe0a8"; c.lineWidth = 1.7; c.stroke();
      c.fillStyle = "#331a08"; c.beginPath(); c.arc(0, 0, 8.5, 0, TAU); c.fill();
      c.fillStyle = "#ffae33"; c.beginPath(); c.arc(0, 0, 4.8, 0, TAU); c.fill();
      break;
    }
    case "stalker": {
      c.fillStyle = flash ? "#ffffff" : "#b84dff";
      poly(c, [0, 15, 15, -6, 6, -14, 0, -6, -6, -14, -15, -6]);
      c.fill(); c.strokeStyle = "#f2c9ff"; c.lineWidth = 1.5; c.stroke();
      c.fillStyle = e.aim > 0 ? "#ff4d94" : "#7fe8ff";
      c.beginPath(); c.arc(0, 1, 3.5, 0, TAU); c.fill();
      break;
    }
    case "bulwark": {
      const s = e.r / 20;
      c.fillStyle = flash ? "#fff" : (e.hero ? "#ffd24c" : "#3b6ea8");
      c.strokeStyle = e.hero ? "#ff3b6b" : "#7fe8ff";
      c.lineWidth = e.hero ? 2.2 : 1.7;
      poly(c, [0, 17 * s, 16 * s, 6 * s, 19 * s, -10 * s, 8 * s, -16 * s, -8 * s, -16 * s, -19 * s, -10 * s, -16 * s, 6 * s]);
      c.fill(); c.stroke();
      c.fillStyle = flash ? "#fff" : "#152b4a";
      poly(c, [0, 9 * s, 9 * s, -4 * s, -9 * s, -4 * s]);
      c.fill();
      c.fillStyle = "#7fe8ff";
      c.beginPath(); c.arc(0, 1 * s, 4 * s, 0, TAU); c.fill();
      if ((e.frontShield || 0) > 0) {
        const sf = clamp(e.frontShield / (e.maxFrontShield || 1), 0.25, 1);
        c.strokeStyle = "rgba(77,227,255," + (0.35 + 0.45 * sf).toFixed(2) + ")";
        c.lineWidth = 5.5;
        c.beginPath(); c.arc(0, 4 * s, e.r + 6, Math.PI * 0.14, Math.PI * 0.86); c.stroke();
        c.strokeStyle = "#d9fbff";
        c.lineWidth = 2;
        c.beginPath(); c.arc(0, 4 * s, e.r + 6, Math.PI * 0.18, Math.PI * 0.82); c.stroke();
      }
      break;
    }
    case "bomber": {
      const s = e.r / 20;
      c.fillStyle = flash ? "#fff" : (e.hero ? "#ffb84c" : "#b83b3b");
      c.strokeStyle = e.hero ? "#ffd24c" : "#ff9f43";
      c.lineWidth = e.hero ? 2.2 : 1.7;
      poly(c, [0, 15 * s, 10 * s, 8 * s, 22 * s, 2 * s, 18 * s, -12 * s, 8 * s, -14 * s, 5 * s, -7 * s, -5 * s, -7 * s, -8 * s, -14 * s, -18 * s, -12 * s, -22 * s, 2 * s, -10 * s, 8 * s]);
      c.fill(); c.stroke();
      c.fillStyle = "#ffaa22";
      c.fillRect(-13 * s, -15 * s, 5 * s, 6 * s);
      c.fillRect(8 * s, -15 * s, 5 * s, 6 * s);
      c.fillStyle = "#fff1c9";
      c.beginPath(); c.arc(0, 3 * s, 4.2 * s, 0, TAU); c.fill();
      break;
    }
    case "minelayer": {
      c.fillStyle = flash ? "#ffffff" : "#e88a1a";
      poly(c, [-18, -10, -8, -16, 8, -16, 18, -10, 18, 8, 8, 15, -8, 15, -18, 8]);
      c.fill(); c.strokeStyle = "#ffe299"; c.lineWidth = 1.6; c.stroke();
      c.fillStyle = "#2b1904"; c.fillRect(-10, -6, 20, 12);
      c.fillStyle = "#ffd23f"; c.beginPath(); c.arc(0, 0, 4.5, 0, TAU); c.fill();
      break;
    }
    case "bombardier": {
      c.fillStyle = flash ? "#ffffff" : "#8e3be0";
      poly(c, [0, -18, 12, -8, 18, 10, 6, 16, -6, 16, -18, 10, -12, -8]);
      c.fill(); c.strokeStyle = "#e6b8ff"; c.lineWidth = 1.6; c.stroke();
      c.fillStyle = "#ff3b5c"; c.fillRect(-16, -4, 6, 14); c.fillRect(10, -4, 6, 14);
      c.fillStyle = "#ffd24c"; c.fillRect(-15, 8, 4, 4); c.fillRect(11, 8, 4, 4);
      break;
    }
    case "mfrigate": {
      c.fillStyle = flash ? "#ffffff" : "#ff8c3a";
      poly(c, [-30, -14, -14, -22, 14, -22, 30, -14, 24, 14, 10, 20, -10, 20, -24, 14]);
      c.fill(); c.stroke();
      c.fillStyle = "#3a1b08"; c.fillRect(-22, 8, 8, 15); c.fillRect(14, 8, 8, 15);
      c.fillStyle = "#ffd6a0"; c.fillRect(-10, -14, 20, 6);
      c.fillStyle = "#ff3b5c"; c.beginPath(); c.arc(0, 2, 6, 0, TAU); c.fill();
      break;
    }
    case "cruiser":
    case "mcruiser": {
      c.fillStyle = flash ? "#ffffff" : "#3a8ee6";
      poly(c, [0, -24, 28, -8, 22, 18, -22, 18, -28, -8]);
      c.fill(); c.stroke();
      c.fillStyle = "#b8ecff"; poly(c, [0, -14, 12, 2, 0, 12, -12, 2]); c.fill();
      if (e.shieldHp > 0) { c.strokeStyle = "rgba(110,210,255,0.85)"; c.lineWidth = 3.5; c.beginPath(); c.arc(0, 4, 34, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke(); }
      break;
    }
    case "mcarrier": {
      c.fillStyle = flash ? "#ffffff" : "#62b838";
      poly(c, [-28, -18, 28, -18, 32, 6, 18, 20, -18, 20, -32, 6]);
      c.fill(); c.stroke();
      c.fillStyle = "#1c3810"; c.fillRect(-18, -6, 12, 18); c.fillRect(6, -6, 12, 18);
      c.fillStyle = "#d9ff99"; c.fillRect(-6, -14, 12, 5);
      break;
    }
    case "vex": {
      if (e.vexDefeat) {
        c.rotate(e.spinAng || 0);
        if (e.defeatT > 1.6) c.globalAlpha = clamp((2.0 - e.defeatT) / 0.4, 0.15, 1);
      }
      c.fillStyle = flash ? "#ffffff" : "#1c121a";
      poly(c, [0, 28, 24, -10, 10, -22, 0, -10, -10, -22, -24, -10]);
      c.fill(); c.strokeStyle = "#ff2e4d"; c.lineWidth = 2.2; c.stroke();
      c.fillStyle = flash ? "#ffffff" : "#d91638";
      poly(c, [0, 20, 14, -4, 0, -12, -14, -4]); c.fill();
      c.fillStyle = "#ff99aa"; c.beginPath(); c.ellipse(0, 4, 4.5, 8, 0, 0, TAU); c.fill();
      c.fillStyle = "#ff3b5c"; c.fillRect(-12, -24, 5, 6); c.fillRect(7, -24, 5, 6);
      if (e.pShield > 0) {
        c.strokeStyle = "#ff8fe0"; c.lineWidth = 3;
        c.beginPath(); c.arc(0, 0, 34, 0, TAU); c.stroke();
        c.strokeStyle = "rgba(255,143,224,0.55)"; c.lineWidth = 1.5;
        c.beginPath(); c.arc(0, 0, 39 + Math.sin(e.t * 9) * 1.5, 0, TAU); c.stroke();
      } else if (e.vphase === 2) {
        c.strokeStyle = "rgba(255,77,46,0.7)"; c.lineWidth = 2;
        c.beginPath(); c.arc(0, 0, 32, 0, TAU); c.stroke();
      }
      break;
    }
    case "boss": {
      const ph = e.hp / e.maxHp;
      if (e.btype === "hive") {
        c.rotate(Math.sin(e.t * 2) * 0.08);
        c.fillStyle = flash ? "#ffffff" : ph > 0.33 ? "#6fae2a" : "#c6e04a";
        c.beginPath();
        for (let k = 0; k < 6; k++) { const a = k * TAU / 6 + Math.PI / 6; const rr = 46 + (k % 2) * 6; if (k === 0) c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.8); else c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.8); }
        c.closePath(); c.fill(); c.strokeStyle = e.carapaceExposed > 0 ? "#ffd24c" : "#e6ffb0"; c.lineWidth = e.carapaceExposed > 0 ? 3 : 2; c.stroke();
        if (e.carapace && !(e.carapaceExposed > 0)) {
          c.strokeStyle = "rgba(93,255,194,0.82)";
          c.lineWidth = 3.5;
          c.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = k * TAU / 6 + Math.PI / 6 + e.t * 0.4;
            const rr = 58;
            if (k === 0) c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.84);
            else c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.84);
          }
          c.closePath(); c.stroke();
        } else if (e.carapaceExposed > 0) {
          c.strokeStyle = "rgba(255,210,76,0.75)";
          c.lineWidth = 2;
          c.setLineDash([6, 5]);
          c.beginPath(); c.arc(0, 0, 56, 0, TAU); c.stroke();
          c.setLineDash([]);
        }
        c.fillStyle = "#2c4a10";
        for (const hx of [[-22, -8], [22, -8], [-14, 16], [14, 16], [0, -20]]) { c.beginPath(); c.arc(hx[0], hx[1], 7, 0, TAU); c.fill(); }
        c.fillStyle = "#ffe066"; c.beginPath(); c.ellipse(0, 2, 10, 7, 0, 0, TAU); c.fill();
        c.fillStyle = "#1a1a1a"; c.beginPath(); c.arc(-3, 2, 2.5, 0, TAU); c.arc(4, 2, 2.5, 0, TAU); c.fill();
        c.strokeStyle = "#d8ff9a"; c.lineWidth = 2;
        c.beginPath(); c.moveTo(-40, 10); c.quadraticCurveTo(-60, 30 + Math.sin(e.t * 5) * 6, -50, 46); c.moveTo(40, 10); c.quadraticCurveTo(60, 30 + Math.cos(e.t * 5) * 6, 50, 46); c.stroke();
      } else if (e.btype === "leviathan") {
        c.rotate(Math.sin(e.t * 1.4) * 0.12);
        c.strokeStyle = "rgba(194,125,255,0.45)"; c.lineWidth = 3;
        c.beginPath(); c.arc(0, 0, 52 + Math.sin(e.t * 4) * 4, 0, TAU); c.stroke();
        c.fillStyle = flash ? "#ffffff" : ph > 0.33 ? "#5a2499" : "#9c2eff";
        poly(c, [0, -44, 44, -18, 36, 26, 0, 46, -36, 26, -44, -18]);
        c.fill(); c.strokeStyle = "#e4b8ff"; c.lineWidth = 2; c.stroke();
        c.fillStyle = "#16062b"; c.beginPath(); c.arc(0, 0, 16, 0, TAU); c.fill();
        c.strokeStyle = "#d99cff"; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 11 + Math.sin(e.t * 7) * 2, e.t * 3, e.t * 3 + Math.PI * 1.4); c.stroke();
      } else if (e.btype === "tempest") {
        c.fillStyle = flash ? "#ffffff" : ph > 0.33 ? "#b82458" : "#ff3668";
        poly(c, [0, -34, 58, -14, 46, 18, 16, 28, 0, 18, -16, 28, -46, 18, -58, -14]);
        c.fill(); c.strokeStyle = "#ffc2d4"; c.lineWidth = 2; c.stroke();
        c.fillStyle = "#2b0917"; c.fillRect(-38, -8, 16, 20); c.fillRect(22, -8, 16, 20);
        c.fillStyle = "#ffd24c"; poly(c, [0, -18, 10, 0, 0, 12, -10, 0]); c.fill();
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
        // Boss 1: Redesigned Ironclad Dreadnought — armored twin-mandible prow + external wingtip pylons
        const thr = 10 + Math.sin(tt * 28) * 3.5;
        c.fillStyle = "#ff6b35";
        poly(c, [-22, -30, -15, -30 - thr, -8, -30]); c.fill();
        poly(c, [8, -30, 15, -30 - thr, 22, -30]); c.fill();
        c.fillStyle = "#ffe89e";
        poly(c, [-19, -30, -15, -30 - thr * 0.55, -11, -30]); c.fill();
        poly(c, [11, -30, 15, -30 - thr * 0.55, 19, -30]); c.fill();
        // External armored wing pylons out to ±74 wingtip weapon pods (non-overlapping hull!)
        c.fillStyle = flash ? "#ffffff" : "#3a4254";
        c.strokeStyle = "#9aa7bf"; c.lineWidth = 1.6;
        poly(c, [-34, -6, -74, 2, -74, 14, -34, 12]); c.fill(); c.stroke();
        poly(c, [34, -6, 74, 2, 74, 14, 34, 12]); c.fill(); c.stroke();
        // Central heavy armored hull + twin forward mandibles
        const hullCol = flash ? "#ffffff" : ph > 0.66 ? "#4c566a" : ph > 0.33 ? "#7b4330" : "#a82d1a";
        c.fillStyle = hullCol;
        poly(c, [0, 26, 12, 38, 26, 30, 38, 12, 40, -12, 26, -30, -26, -30, -40, -12, -38, 12, -26, 30, -12, 38]);
        c.fill(); c.strokeStyle = "#dce6f5"; c.lineWidth = 2; c.stroke();
        // Layered upper armor carapace + crimson hazard trim
        c.fillStyle = flash ? "#ffffff" : "#272e3d";
        poly(c, [0, 18, 22, 10, 26, -16, 14, -24, -14, -24, -26, -16, -22, 10]);
        c.fill(); c.strokeStyle = "#ff5c4d"; c.lineWidth = 1.4; c.stroke();
        // Mandible inner fangs
        c.fillStyle = "#181d27";
        poly(c, [-10, 24, -14, 34, -6, 28]); c.fill();
        poly(c, [10, 24, 14, 34, 6, 28]); c.fill();
        // Pulsing central reactor core
        const glow = 0.65 + 0.35 * Math.sin(tt * 9);
        const coreCol = ph > 0.33 ? "rgba(255,140,66," : "rgba(255,60,90,";
        c.fillStyle = coreCol + (glow * 0.35).toFixed(2) + ")";
        c.beginPath(); c.arc(0, 0, 13, 0, TAU); c.fill();
        c.fillStyle = coreCol + glow.toFixed(2) + ")";
        c.beginPath(); c.arc(0, 0, 8, 0, TAU); c.fill();
        c.fillStyle = "#fff5d6";
        c.beginPath(); c.arc(0, 0, 3.8, 0, TAU); c.fill();
      }
      break;
    }
  }
  c.restore();
}
function drawAlly(c, a, tt) {
  c.save();
  c.translate(a.x, a.y);
  // v0.24: Crisp 52px Point-Defense Absorption Field around Kestrel-7 (zero shadowBlur/gradients)
  if (!a.leaving) {
    const pulse = 0.5 + 0.5 * Math.sin(tt * 6.5);
    const fl = clamp((a.pdFlash || 0) / 0.18, 0, 1);
    c.fillStyle = "rgba(77,227,255," + (0.11 + pulse * 0.05 + fl * 0.14).toFixed(2) + ")";
    c.beginPath(); c.arc(0, 0, 52, 0, TAU); c.fill();
    c.strokeStyle = fl > 0.25 ? "rgba(224,252,255,0.96)" : "rgba(110,235,255," + (0.76 + pulse * 0.2).toFixed(2) + ")";
    c.lineWidth = 2.4 + fl * 1.6;
    c.beginPath(); c.arc(0, 0, 52, 0, TAU); c.stroke();
    c.strokeStyle = "rgba(205,248,255," + (0.55 + pulse * 0.25).toFixed(2) + ")";
    c.lineWidth = 1.6;
    for (let k = 0; k < 3; k++) {
      const sa = tt * 1.4 + k * (TAU / 3);
      c.beginPath(); c.arc(0, 0, 45, sa, sa + 1.15); c.stroke();
    }
  }
  const f = 11 + Math.sin(tt * 38) * 4;
  const _im = spr("ship_kestrel");
  const by = _im ? 19 : 12;
  c.fillStyle = "rgba(77,227,255,0.85)";
  c.beginPath(); c.moveTo(-4.5, by); c.lineTo(4.5, by); c.lineTo(0, by + f); c.closePath(); c.fill();
  c.fillStyle = "#e6fcff";
  c.beginPath(); c.moveTo(-2, by); c.lineTo(2, by); c.lineTo(0, by + f * 0.55); c.closePath(); c.fill();
  if (_im) {
    drawSpr(c, _im, 56, 56);
    c.restore();
    return;
  }
  c.fillStyle = "#d9f8ff"; c.strokeStyle = "#4de3ff"; c.lineWidth = 1.8;
  poly(c, [0, -17, 15, 8, 6, 6, 4, 12, -4, 12, -6, 6, -15, 8]);
  c.fill(); c.stroke();
  c.fillStyle = "#22a8ff"; c.beginPath(); c.ellipse(0, -3, 3.2, 5.5, 0, 0, TAU); c.fill();
  c.restore();
}
  let result = { wave: 0, score: 0, scrap: 0, keys: 0, best: false };
  let confirmReset = false;
  let statsBack = "hangar";
  let achFilter = "all";
  let hangarTab = "hangar";
  let telFilter = "All";
  let telSort = "pct_desc";
  let telCopyMsg = "";
  let telResetArm = false;
  let telResetTimer = null;
  const TELEMETRY_KEY = "starfall_telemetry_v1";
  const freshTelemetry = () => ({ version: 1, runsByShip: {}, items: {} });
  const loadTelemetry = () => {
    try {
      const raw = localStorage.getItem(TELEMETRY_KEY);
      if (!raw) return freshTelemetry();
      const o = JSON.parse(raw);
      if (!o || typeof o !== "object") return freshTelemetry();
      return {
        version: 1,
        runsByShip: (o.runsByShip && typeof o.runsByShip === "object") ? { ...o.runsByShip } : {},
        items: (o.items && typeof o.items === "object") ? { ...o.items } : {}
      };
    } catch (_e) {
      return freshTelemetry();
    }
  };
  const storeTelemetry = (t) => {
    try { localStorage.setItem(TELEMETRY_KEY, JSON.stringify(t)); } catch (_e) {}
  };
  const telMetaForCard = (card) => {
    if (!card || !card.kind || !card.id) return null;
    if (card.kind === "primary") return { key: "primary:" + card.id, name: (PRIMARIES[card.id] && PRIMARIES[card.id].name) || card.id, category: "Primary" };
    if (card.kind === "aux") return { key: "aux:" + card.id, name: (WEAPONS[card.id] && WEAPONS[card.id].name) || card.id, category: "Aux" };
    if (card.kind === "sig") return { key: "sig:" + card.id, name: (SIGNATURES[card.id] && SIGNATURES[card.id].name) || card.id, category: "Signature" };
    if (card.kind === "core") return { key: "core:" + card.id, name: (CORES[card.id] && CORES[card.id].name) || card.id, category: "Core" };
    if (card.kind === "passive") return { key: "passive:" + card.id, name: (PASSIVES[card.id] && PASSIVES[card.id].name) || card.id, category: "Passive" };
    if (card.kind === "tactical") return { key: "tactical:" + card.id, name: card.title || card.id, category: "Tactical" };
    return null;
  };
  const recordTelemetryRun = (shipId) => {
    if (!shipId) return;
    const t = loadTelemetry();
    t.runsByShip[shipId] = (t.runsByShip[shipId] || 0) + 1;
    storeTelemetry(t);
  };
  const recordTelemetryOffered = (cards) => {
    if (!Array.isArray(cards) || !cards.length) return;
    const t = loadTelemetry();
    for (const c of cards) {
      const m = telMetaForCard(c);
      if (!m) continue;
      if (!t.items[m.key]) t.items[m.key] = { name: m.name, category: m.category, offered: 0, picked: 0 };
      t.items[m.key].name = m.name;
      t.items[m.key].category = m.category;
      t.items[m.key].offered = (t.items[m.key].offered || 0) + 1;
    }
    storeTelemetry(t);
  };
  const recordTelemetryPicked = (card) => {
    const m = telMetaForCard(card);
    if (!m) return;
    const t = loadTelemetry();
    if (!t.items[m.key]) t.items[m.key] = { name: m.name, category: m.category, offered: 0, picked: 0 };
    t.items[m.key].name = m.name;
    t.items[m.key].category = m.category;
    t.items[m.key].picked = (t.items[m.key].picked || 0) + 1;
    storeTelemetry(t);
  };
  let ambientIdx = Math.floor(Math.random() * 5);
  let size = { w: 400, h: 760 };
  const setMode = (m) => {
    if (m !== mode) {
      inspectItem = null;
      expandedInfoKey = null;
      if (m === "hangar" || m === "draft") ambientIdx = (ambientIdx + 1) % 5;
      if (m !== "hangar") { telResetArm = false; telCopyMsg = ""; }
    }
    mode = m;
    if ((m === "pause" || m === "draft") && run && !run.dead && !run.dying) saveRunCheckpoint();
    syncRunChrome();
    renderUI();
  };
  // v0.21.1: homelab chrome auto-hide while a run is active (play / pause / draft).
  // Splash, Hangar, Tech, Stats, Achievements and Game Over keep the hub top bar visible.
  const runChromeActive = (m) => m === "play" || m === "pause" || m === "draft";
  const syncRunChrome = () => {
    const want = runChromeActive(mode);
    if (document.body.classList.contains("run-active") === want) return;
    document.body.classList.toggle("run-active", want);
    document.documentElement.classList.toggle("run-active", want);
    measure(true);
    window.requestAnimationFrame(() => measure(true));
  };
  const commitSave = (s) => {
    save = s;
    storeSave(s);
    renderUI();
  };
  const sfx = (kind, f0, f1, dur, vol) => {
    if (!muted) tone(kind, f0, f1, dur, vol);
  };
  // ---------- Soundtrack Music Controller (v0.19: 5 Ambient tracks + single-active-track lock; v0.19.1: + wave3) ----------
  const MUSIC_URLS = {
    menu: "./audio/menu.mp3",
    ambient1: "./audio/ambient_1.mp3",
    ambient2: "./audio/ambient_2.mp3",
    ambient3: "./audio/ambient_3.mp3",
    ambient4: "./audio/ambient_4.mp3",
    ambient5: "./audio/ambient_5.mp3",
    wave1: "./audio/wave1.mp3",
    wave2: "./audio/wave2.mp3",
    wave3: "./audio/wave3.mp3",
    wave4: "./audio/wave4.mp3",
    wave5: "./audio/wave5.mp3",
    wave6: "./audio/wave6.mp3",
    wave7: "./audio/wave7.mp3",
    vex: "./audio/vex.mp3",
    boss: "./audio/boss.mp3"
  };
  const WAVE_TRACKS = ["wave1", "wave2", "wave3", "wave4", "wave5", "wave6"];
  const MUSIC_VOL = { menu: 0.28, ambient1: 0.26, ambient2: 0.26, ambient3: 0.26, ambient4: 0.26, ambient5: 0.26, wave1: 0.36, wave2: 0.36, wave3: 0.25, wave4: 0.34, wave5: 0.34, wave6: 0.34, wave7: 0.42, vex: 0.42, boss: 0.42 };
  const musicTracks = {};
  let musicUnlocked = false;
  let musicSuspended = false;
  let activeTrackKey = null;
  let musicTransitionToken = 0;
  let musicFadeProg = 1;
  let toasts = [];
  const queueToast = (title, sub, color) => {
    toasts.push({ title, sub: sub || "", color: color || "#ffd24c", t: 3.1, maxT: 3.1 });
    if (toasts.length > 6) toasts.shift();
  };
  const syncProgression = (run2, silent) => {
    if (!save) return;
    let changed = false;
    const mergedStats = { ...freshStats(), ...(save.stats || {}) };
    if (run2 && run2.st) {
      for (const k of STAT_KEYS) {
        if (k !== "runs" && k !== "highestWave" && k !== "bestScore") mergedStats[k] += run2.st[k] || 0;
      }
    }
    const probe = {
      ...save,
      bestWave: Math.max(save.bestWave || 0, run2 ? Math.max(0, run2.wave - (run2.clearPhase ? 0 : 1)) : 0),
      bestScore: Math.max(save.bestScore || 0, run2 ? Math.floor(run2.score) : 0),
      stats: mergedStats
    };
    if (!save.unlocks) save.unlocks = freshUnlocks();
    for (const id of SHIP_IDS) {
      if (!save.unlocks[id] && SHIP_UNLOCKS[id].check(probe)) {
        save.unlocks[id] = true;
        changed = true;
        if (run2) {
          if (!run2.unlockedShips) run2.unlockedShips = [];
          if (!run2.unlockedShips.includes(SHIPS[id].name)) run2.unlockedShips.push(SHIPS[id].name);
        }
        if (!silent) {
          queueToast("SHIP UNLOCKED: " + SHIPS[id].name, SHIPS[id].role + " ready in Hangar!", SHIPS[id].color);
          sfx("triangle", 440, 1100, 0.35, 0.08);
        }
      }
    }
    probe.unlocks = save.unlocks;
    probe.contractDone = save.contractDone || freshContractDone();
    if (!save.achievements) save.achievements = {};
    for (const a of ACHIEVEMENTS) {
      if (!save.achievements[a.id] && a.check(probe, run2)) {
        save.achievements[a.id] = true;
        save.scrap += a.scrap;
        save.keys = (save.keys || 0) + a.keys;
        changed = true;
        if (run2) {
          if (!run2.earnedAchievements) run2.earnedAchievements = [];
          if (!run2.earnedAchievements.some((x) => x.id === a.id)) {
            run2.earnedAchievements.push({ id: a.id, name: a.name, desc: a.desc, scrap: a.scrap, keys: a.keys });
          }
        }
        if (!silent) {
          queueToast("ACHIEVEMENT: " + a.name, "+" + a.scrap + " ◆  +" + a.keys + " ⚷", "#ffd24c");
          sfx("triangle", 520, 1280, 0.28, 0.07);
        }
      }
    }
    if (changed) storeSave(save);
  };
  const recordContract = (metric, amt) => {
    if (!save || !amt) return;
    if (!Array.isArray(save.contracts) || save.contracts.length < 3) save.contracts = ensureContracts(save.contracts);
    let changed = false;
    for (let i = 0; i < save.contracts.length; i++) {
      const c = save.contracts[i];
      if (!c || c.done || c.metric !== metric) continue;
      c.progress = Math.min(c.target, (c.progress || 0) + amt);
      changed = true;
      if (c.progress >= c.target) {
        c.done = true;
        if (!save.contractDone) save.contractDone = freshContractDone();
        save.contractDone.total = (save.contractDone.total || 0) + 1;
        save.contractDone[c.metric] = (save.contractDone[c.metric] || 0) + 1;
        const teleLv = (save.tech && save.tech.contract_tele) || 0;
        const rewScrap = Math.round(c.scrap * (1 + 0.35 * teleLv));
        const bonusKey = (teleLv >= 2 && save.contractDone.total % 3 === 0) ? 1 : 0;
        const rewKeys = c.keys + bonusKey;
        save.scrap += rewScrap;
        save.keys = (save.keys || 0) + rewKeys;
        if (run) {
          run.contractScrap = (run.contractScrap || 0) + rewScrap;
          run.contractKeys = (run.contractKeys || 0) + rewKeys;
          if (!run.completedContracts) run.completedContracts = [];
          run.completedContracts.push({ title: c.title, scrap: rewScrap, keys: rewKeys });
        }
        const doneCount = save.contracts.filter((x) => x && x.done).length;
        queueToast("CONTRACT " + doneCount + "/3: " + c.title, "+" + rewScrap + " ◆  +" + rewKeys + " ⚷" + (bonusKey ? " (Telemetry +1 ⚷)" : ""), "#5dffc2");
        sfx("triangle", 480, 960, 0.24, 0.07);
        syncProgression(run, false);
      }
    }
    if (changed) storeSave(save);
  };
  const getMusicEl = (key) => {
    if (!MUSIC_URLS[key]) return null;
    if (!musicTracks[key]) {
      const a = new Audio(MUSIC_URLS[key]);
      a.loop = true;
      a.preload = "metadata";
      a.volume = 0;
      musicTracks[key] = a;
    }
    return musicTracks[key];
  };
  const stopAllMusicExcept = (keepKey) => {
    for (const k of Object.keys(musicTracks)) {
      if (k === keepKey) continue;
      const el = musicTracks[k];
      if (!el) continue;
      try { el.volume = 0; } catch (_e) {}
      try { if (!el.paused) el.pause(); } catch (_e) {}
    }
  };
  const desiredMusic = () => {
    if (!save || save.musicMuted || document.hidden || musicSuspended) return null;
    if ((mode === "play" || mode === "pause") && run && !run.dead) {
      if (run.enemies && run.enemies.some(vexAlive)) return "vex";
      if (run.boss) {
        const secIdx = Math.max(0, Math.round((run.wave || SECTOR_WAVES) / SECTOR_WAVES) - 1);
        return (secIdx % 2 === 1) ? "wave7" : "boss";
      }
      if ((run.wave || 1) <= 2 && !run.mini) {
        // v0.31: no ambient tracks in combat — early waves use the action stage tracks.
        return (run.wave || 1) <= 1 ? "wave1" : "wave2";
      }
      const wIdx = Math.max(0, (run.wave || 1) - 3);
      return WAVE_TRACKS[wIdx % WAVE_TRACKS.length]; // v0.24: rotate across all 7 stage tracks
    }
    return "ambient" + ((ambientIdx % 5) + 1);
  };
  const currentTrackLabel = () => {
    if (save && save.musicMuted) return "♪ muted";
    const k = activeTrackKey || (typeof desiredMusic === "function" ? desiredMusic() : null) || "menu";
    return "♪ " + k;
  };
  let lastTrackLabel = "";
  const updateTrackPills = (force) => {
    const lbl = currentTrackLabel();
    const isMuted = !!(save && save.musicMuted);
    if (!force && lbl === lastTrackLabel) return;
    lastTrackLabel = lbl;
    if (hudTrackEl) {
      hudTrackEl.textContent = lbl;
      hudTrackEl.hidden = false;
      hudTrackEl.classList.toggle("muted", isMuted);
    }
    const pills = document.querySelectorAll("[data-track-pill]");
    for (let i = 0; i < pills.length; i++) {
      pills[i].textContent = lbl;
      pills[i].classList.toggle("muted", isMuted);
    }
  };
  const syncMusicNow = () => {
    const want = musicUnlocked ? desiredMusic() : null;
    if (!want) {
      activeTrackKey = null;
      musicTransitionToken++;
      stopAllMusicExcept(null);
      updateTrackPills(false);
      return;
    }
    const switched = want !== activeTrackKey;
    activeTrackKey = want;
    updateTrackPills(false);
    stopAllMusicExcept(want);
    const el = getMusicEl(want);
    if (!el) return;
    if (switched) {
      musicFadeProg = 0;
      try { el.volume = 0.02; } catch (_e) {}
    }
    if (el.paused) {
      const tok = ++musicTransitionToken;
      const pr = el.play();
      if (pr && typeof pr.then === "function") {
        pr.then(() => {
          if (tok !== musicTransitionToken || activeTrackKey !== want || !save || save.musicMuted || document.hidden || musicSuspended) {
            try { el.volume = 0; el.pause(); } catch (_e) {}
          } else {
            stopAllMusicExcept(want);
          }
        }).catch(() => {});
      }
    }
  };
  const suspendAudioAndMusic = () => {
    musicSuspended = true;
    activeTrackKey = null;
    musicTransitionToken++;
    stopAllMusicExcept(null);
    if (actx && actx.state === "running") {
      try { void actx.suspend(); } catch (_e) {}
    }
  };
  const resumeAudioAndMusic = () => {
    if (document.hidden) return;
    musicSuspended = false;
    if (actx && actx.state === "suspended" && !muted) {
      try { void actx.resume(); } catch (_e) {}
    }
    syncMusicNow();
  };
  const unlockMusic = () => {
    if (document.hidden || musicSuspended) return;
    musicUnlocked = true;
    syncMusicNow();
  };
  const stepMusic = (dt) => {
    if (!musicUnlocked || document.hidden || musicSuspended || !save || save.musicMuted) {
      if (activeTrackKey !== null) {
        activeTrackKey = null;
        musicTransitionToken++;
        updateTrackPills(false);
      }
      stopAllMusicExcept(null);
      return;
    }
    const want = desiredMusic();
    if (want !== activeTrackKey) {
      syncMusicNow();
    } else {
      stopAllMusicExcept(activeTrackKey);
      const el = activeTrackKey ? musicTracks[activeTrackKey] : null;
      if (el && el.paused) syncMusicNow();
    }
    if (activeTrackKey && musicTracks[activeTrackKey]) {
      const el = musicTracks[activeTrackKey];
      const goal = MUSIC_VOL[activeTrackKey] || 0.36;
      musicFadeProg = Math.min(1, musicFadeProg + dt / 0.55);
      const targetVol = Math.max(0.02, goal * musicFadeProg);
      try {
        if (Math.abs(el.volume - targetVol) > 0.005) el.volume = targetVol;
      } catch (_e) {}
    }
  };

  (() => {
    const s = loadSave();
    save = s;
    muted = s.muted;
  })();
  let resetLoopClock = () => {};
  let forceRenderNow = () => {};
  const clearDrag = () => { if (run) run.drag = null; };
  const measure = (force) => {
    const vv = window.visualViewport;
    const play = document.getElementById('game-play');
    const inFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
    const rawW = (!inFs && play && play.clientWidth > 10) ? play.clientWidth : (vv && vv.width > 10 ? vv.width : window.innerWidth);
    const rawH = (!inFs && play && play.clientHeight > 10) ? play.clientHeight : (vv && vv.height > 10 ? vv.height : window.innerHeight);
    const stageW = Math.max(240, Math.round(Math.min(rawW || window.innerWidth || 390, 480)));
    const desktopCap = (!inFs && (rawW || window.innerWidth || 0) > 540 && (rawH || window.innerHeight || 0) > 920) ? 860 : (rawH || window.innerHeight || 720);
    const stageH = Math.max(320, Math.round(Math.min(rawH || window.innerHeight || 720, desktopCap)));
    stage.style.width = stageW + 'px';
    stage.style.height = stageH + 'px';
    const hudH = (playHud && !playHud.hidden) ? Math.round(playHud.getBoundingClientRect().height || 42) : 0;
    const pfRect = playfield ? playfield.getBoundingClientRect() : null;
    const nw = stageW;
    const nh = Math.max(260, Math.round((pfRect && pfRect.height > 40) ? pfRect.height : (stageH - hudH)));
    const changed = !(size.w === nw && size.h === nh);
    if (changed || force) {
      size = { w: nw, h: nh };
      onResize(!!force);
    }
  };
  const updateHudBtnsBottom = () => {
    hudBtnsBottom = 0;
  };
  const onResize = (forceRefresh) => {
    const run2 = run;
    if (run2) {
      const oldH = Math.max(1, run2.h || size.h);
      const fy = run2.py / oldH;
      run2.w = size.w; run2.h = size.h; run2.py = fy * size.h;
      run2.px = clamp(run2.px, 16, size.w - 16);
      run2.py = clamp(run2.py, 24, size.h - 42);
    }
    if (forceRefresh && canvas) {
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const tw = Math.max(1, Math.round(size.w * dpr));
      const th = Math.max(1, Math.round(size.h * dpr));
      // Force Android Chromium / DuckDuckGo WebView to re-allocate & re-composite the 2D surface after fullscreen exit
      canvas.width = 1;
      canvas.width = tw;
      canvas.height = th;
      resetLoopClock();
      forceRenderNow();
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
  const primaryCap = () => ((save.tech && save.tech.prim_cap5) ? 5 : (save.tech && save.tech.prim_cap4) ? 4 : 3);
  const auxCap = () => ((save.tech && save.tech.aux_cap45) ? 5 : 3);
  const rollDraft = (run2) => {
    const pool = [];
    const pCap = primaryCap();
    const aCap = auxCap();
    const tierFor = (l) => (l >= 4 ? "Epic" : l >= 2 ? "Rare" : "Common");
    PRIMARY_IDS.forEach((id) => {
      if (id === run2.primary) {
        if (run2.primaryLv < pCap) {
          const nextLv = run2.primaryLv + 1;
          pool.push({ kind: "primary", id, w: 2.6, tier: tierFor(run2.primaryLv), title: PRIMARIES[id].name + " Lv " + nextLv, desc: PRIMARIES[id].ranks[nextLv] || "Upgrade your Primary Mount" });
        }
      } else {
        pool.push({ kind: "primary", id, w: 1.0, tier: "Rare", title: PRIMARIES[id].name, desc: "SWAP PRIMARY (keeps Lv " + run2.primaryLv + "): " + PRIMARIES[id].ranks[Math.min(5, run2.primaryLv)] });
      }
    });
    if (run2.sig && (run2.sigLv || 1) < 5) {
      const sl = run2.sigLv || 1;
      const S = SIGNATURES[run2.sig];
      if (S) pool.push({ kind: "sig", id: run2.sig, w: 2.0, tier: tierFor(sl), title: "★ " + S.name + " Lv " + (sl + 1), desc: S.desc[sl + 1] });
    }
    AUX_IDS.forEach((id) => {
      const l = auxLv(run2, id);
      if (l >= aCap) return;
      if (l > 0) { pool.push({ kind: "aux", id, w: 1.05, tier: tierFor(l), title: WEAPONS[id].name + " Lv " + (l + 1), desc: WEAPONS[id].desc[l + 1] }); return; }
      const full = run2.aux.length >= run2.auxSlots;
      pool.push({ kind: "aux", id, w: full ? 0.35 : 0.72, tier: "Rare", title: WEAPONS[id].name, desc: (full ? "AUX FULL: tap to choose a slot to replace. " : "Rare aux weapon. ") + WEAPONS[id].desc[1], full });
    });
    CORE_IDS.forEach((id) => {
      if (id === run2.core) return;
      pool.push({ kind: "core", id, w: 0.55, tier: "Epic", title: CORES[id].name, desc: CORES[id].desc + (run2.core ? ". CORE: replaces " + CORES[run2.core].name : ". Fits your Core Module slot") });
    });
    Object.keys(PASSIVES).forEach((id) => {
      if (id === "homing") return;
      const l = run2.pas[id];
      if (id === "rescue" && l >= 1) return;
      if (l >= 5 && id !== "hull") return;
      pool.push({ kind: "passive", id, w: 1.55, tier: l >= 3 ? "Rare" : "Common", title: PASSIVES[id].name, desc: PASSIVES[id].desc });
    });
    // v0.26: Pure Tactical Repairs & 1-Wave Clutch Buffs (zero permanent bonuses, zero multi-wave durations)
    const hullFrac = run2.hull / Math.max(1, run2.maxHull);
    const repairAmt = Math.round(run2.maxHull * 0.60);
    pool.push({ kind: "tactical", id: "field_repair", w: hullFrac < 0.60 ? 3.8 : hullFrac < 0.88 ? 2.2 : 1.15, tier: "Rare", title: "Hull Field Repair", desc: "Restore +" + repairAmt + " Hull (60% max) immediately." });
    pool.push({ kind: "tactical", id: "shield_overcharge", w: run2.shield < run2.maxShield * 0.75 ? 2.2 : 1.45, tier: "Rare", title: "Aegis Recharge", desc: "Restore 100% Shield + 2-hit Absorption Barrier for next wave." });
    pool.push({ kind: "tactical", id: "tac_tune", w: 1.65, tier: "Rare", title: "Overclock Surge (1 Wave)", desc: "+35% Fire Rate & +20% Weapon DMG for the next wave only." });
    const cacheScrap = Math.min(95, 55 + run2.wave * 4);
    pool.push({ kind: "tactical", id: "salvage_cache", w: 1.5, tier: "Rare", title: "Salvage Drone Cache", desc: "Instant +" + cacheScrap + " Scrap + full-screen Scrap Magnet for the next wave only." });
    pool.push({ kind: "tactical", id: "aux_coolant", w: 1.55, tier: "Rare", title: "Kestrel-7 Beacon", desc: "Summon Kestrel-7 escort with point-defense barrier for the next wave." });

    const isWeaponKind = (k) => k === "primary" || k === "aux" || k === "sig";
    const picks = [];
    let corePicked = 0, primaryPicked = 0, weaponPicked = 0, auxPicked = 0;
    while (picks.length < 3 && pool.length > 0) {
      let cands = pool.filter((c2) => {
        if (corePicked >= 1 && c2.kind === "core") return false;
        if (primaryPicked >= 1 && c2.kind === "primary") return false;
        if (auxPicked >= 1 && c2.kind === "aux") return false;
        if (weaponPicked >= 2 && isWeaponKind(c2.kind)) return false;
        return true;
      });
      if (cands.length === 0) cands = pool;
      let totalW = 0;
      for (const c2 of cands) totalW += (c2.w || 1);
      let roll = Math.random() * totalW;
      let c = cands[cands.length - 1];
      for (const c2 of cands) {
        roll -= (c2.w || 1);
        if (roll <= 0) { c = c2; break; }
      }
      if (c.kind === "core") corePicked++;
      if (c.kind === "primary") primaryPicked++;
      if (c.kind === "aux") auxPicked++;
      if (isWeaponKind(c.kind)) weaponPicked++;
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
    run2.mortars = []; run2.mines = []; run2.grids = []; run2.emissiles = []; run2.wells = []; run2.rotBeams = []; run2.vexDecoys = []; run2.pdLines = []; run2.empRings = []; run2.cellBolts = []; run2.solarFlares = []; run2.orbitalLasers = []; run2.noGoZones = []; run2.deathBursts = []; run2.flareCd = 1.5; run2.mineDriftCd = 1.8; run2.laserGridCd = 1.5; run2.heroesSpawned = 0;
    run2.cryoBeams = []; run2.gravPods = []; run2.ionBeams = []; run2.ricochetBeams = []; run2.beamTick = 0; run2.beamPulseT = 0; run2.beamCritT = 0;
    clearMissileQueue(run2); // v0.19.2
    run2.novaCharges = auxLv(run2, "nova");
    if (run2.tacMagnetWave > 0) run2.tacMagnetWave--;
    if (run2.tacOverclockWaves > 0) run2.tacOverclockWaves--;
    clearActiveBuffs(run2, true);
    run2.pupDropCd = 3.2;
    run2.mini = null; run2.miniSpawned = false; run2.allySpawned = false; run2.kestrelUsedWave = false;
    run2.ionBaseAng = Math.random() * TAU; run2.driftX = 0; run2.driftY = 0; run2.driftAng = run2.ionBaseAng;
    run2.envNebula = []; run2.envWells = []; run2.envWellCd = 0; run2.envMeteors = []; run2.envMeteorCd = 1.6;
    run2.px = run2.w / 2;
    run2.py = run2.h + 50;
    run2.intro = 0.7;
    run2.drag = null;
    run2.graceT = 2.2;
    run2.eshots = [];
    if ((run2.coreLv || 0) >= 1 && run2.maxShield > 0) {
      run2.shield = Math.min(run2.maxShield, run2.shield + 15);
    }
    if ((run2.coreLv || 0) >= 4) {
      run2.pu.aegis = Math.max(run2.pu.aegis || 0, 12);
      run2.aegisCharges = Math.max(run2.aegisCharges || 0, 2);
      run2.activeBuff = "aegis";
    }
    const bossWave = n % SECTOR_WAVES === 0;
    run2.tele = [];
    if (bossWave) {
      // Neither Kestrel-7 nor Vex join boss fights: warp out anyone still around
      if (run2.ally && !run2.ally.rescue) {
        burst(run2, run2.ally.x, run2.ally.y, "#4de3ff", 12, 160, 0.4, 3);
        run2.parts.push({ x: run2.ally.x, y: run2.ally.y, vx: 0, vy: 0, life: 0.4, max: 0.4, size: 40, color: "#4de3ff", kind: "ring" });
        run2.ally = null;
        radioMsg(run2, "KESTREL-7", "Boss signature — pulling out. You're on your own, pilot.", "#4de3ff", 3.2);
      }
      for (const vx of run2.enemies) if (vx.kind === "vex" && vx.hp > 0) { vx.hp = 0; burst(run2, vx.x, vx.y, "#ff2e4d", 12, 160, 0.4, 3); }
      if (run2.mini && run2.mini.kind === "vex") run2.mini = null;
      run2.mutator = "boss";
      const info = bossInfo(n);
      const sectorIdx = Math.max(1, Math.round(n / SECTOR_WAVES));
      const prev = 620 + 420 * (sectorIdx - 1) + 75 * n;
      const sectorMul = sectorIdx === 1 ? 1.45 : sectorIdx === 2 ? 1.75 : 1.95 + (sectorIdx - 3) * 0.25;
      const mkMul = Math.pow(1.55, info.mk - 1) * (1 + 0.15 * (info.mk - 1));
      const baseHp = prev * BOSSES[info.type].mul * mkMul * sectorMul * diffOf().hp;
      const techFloor = bossTechFloorMul(save);
      const hp = Math.round(baseHp * techFloor);
      const armor = Math.min(0.45, 0.1 * (info.mk - 1));
      run2.st.enemiesSpawned++;
      const b = { kind: "boss", btype: info.type, armor, mk: info.mk, x: run2.w / 2, y: -90, vx: 60, vy: 60, hp, maxHp: hp, r: info.type === "dread" ? 40 : 46, t: 0, ph: 0, fire: 1.4, fire2: 2.6, fire3: 3.4, fire4: 2.2, flash: 0, elite: true, score: 1500 * sectorIdx, scrap: 40 + 10 * info.mk, dmg: 28 + 5 * (info.mk - 1), state: "in", st: 1.8, tx: run2.w / 2, ty: 130, spin: 0, burstLeft: 0, seq: 0, phaseGate: 0, phaseArmorT: 0 };
      if (info.type === "hive") { b.carapace = false; b.carapaceCells = 0; b.carapaceExposed = 0; b.carapaceNeed = 3; b.shieldSegs = 0; b.shieldMaxSegs = 3; b.shieldAng = 0; }
      run2.enemies.push(b);
      run2.boss = b;
      run2.bossType = info.type;
      run2.bossMk = info.mk;
      run2.bossLabel = BOSSES[info.type].name + info.label;
      run2.bossPhase = 1;
      run2.teleCd = 2.6;
      run2.quota = 0;
      if (info.type === "dread") {
        b.mineCd = 3.2;
        for (const sd of [-1, 1]) {
          const th = Math.round(hp * 0.42);
          run2.enemies.push({ kind: "turret", hardpoint: true, active: false, role: sd < 0 ? "sweep" : "mortar", side: sd, x: b.x + sd * 74, y: b.y + 10, vx: 0, vy: 0, hp: th, maxHp: th, r: 16, t: 0, ph: 0, fire: 2.4 + (sd > 0 ? 0.6 : 0), flash: 0, elite: false, score: 400, scrap: 6, dmg: 18 });
        }
      }
      run2.banner = "WAVE " + n + "  \u00B7  " + run2.bossLabel;
      run2.bannerSub = BOSSES[info.type].sub + (info.type === "dread" ? " · Break wing pods when deployed" : info.type === "hive" ? " · Break Swarm Pods to shatter shield" : info.type === "prism" ? " · Thread rotating prism wheels" : info.type === "leviathan" ? " · Dodge gravity wells & gates" : " · Dodge storm sweeps & lightning");
        } else {
      if ((n - 1) % SECTOR_WAVES === 0) {
        run2.sectorRerolls = (save.tech && save.tech.free_reroll) || 0;
      }
      let mi = Math.floor(Math.random() * MUTS.length);
      if (n === 1) mi = 1 + Math.floor(Math.random() * 3); // v0.19: Wave 1 starts with combat/bounty mutator, not Asteroid Field
      if (mi === run2.lastMut) mi = (mi + 1) % MUTS.length;
      run2.lastMut = mi;
      run2.mutIdx = mi;
      run2.mutator = MUTS[mi].id;
      run2.mutators = [MUTS[mi].id];
      if (hasThreat(run2, "double_mutator")) {
        let mi2 = (mi + 1 + Math.floor(Math.random() * (MUTS.length - 1))) % MUTS.length;
        if (n === 1 && MUTS[mi2].id === "asteroids") mi2 = (mi2 + 1) % MUTS.length;
        if (mi2 !== mi) run2.mutators.push(MUTS[mi2].id);
      }
      let ti = (n - 1) % WAVE_THEMES.length;
      if (n === 1) ti = 1;
      else if (n === 2) ti = 2; // v0.19: don't force Asteroid Gauntlet on Wave 2
      else if (n === 6 && run2.lastTheme !== 0) ti = 0;
      else {
        ti = Math.floor(Math.random() * WAVE_THEMES.length);
        if (ti === run2.lastTheme) ti = (ti + 1) % WAVE_THEMES.length;
      }
      run2.lastTheme = ti;
      const theme = WAVE_THEMES[ti];
      run2.waveTheme = theme.id;
      const baseQ = (run2.mutator === "swarm" || theme.id === "swarm_hive") ? 36 + n * 6 : theme.id === "hero_vanguard" ? 18 + n * 4 : 24 + n * 5;
      run2.quota = Math.round(baseQ * (1 + 0.18 * (run2.threatLv || 0)));
      if (hasMut(run2, "nebula")) {
        for (let k = 0; k < 6; k++) {
          run2.envNebula.push({ x: rnd(20, run2.w - 20), y: rnd(30, run2.h * 0.56), r: rnd(56, 94), vx: rnd(-14, 14), vy: rnd(8, 18), hue: k % 2 });
        }
      }
      if (hasMut(run2, "grav_wells")) {
        const wc = run2.wave >= 5 || (run2.threatLv || 0) >= 2 ? 2 : 1;
        for (let k = 0; k < wc; k++) {
          run2.envWells.push(makeTransientWell(run2, k));
        }
      }
      if (run2.tacKestrelNext && !run2.kestrelUsedWave) {
        run2.tacKestrelNext = false;
        run2.kestrelUsedWave = true;
        run2.ally = { x: run2.w * 0.2, y: run2.h + 40, t: 0, dur: 11, fire: 0.35, pulsed: false, leaving: false, rescue: false };
        run2.kestrelBarrier = Math.max(run2.kestrelBarrier || 0, 2);
        radioMsg(run2, "KESTREL-7", "Reinforcements on station — point-defense barrier online!", "#4de3ff", 3.4);
      }
      if (hasMut(run2, "solar_flare")) {
        const sm = mkEnemy(run2, "msolar", run2.w * 0.5, -48, 0);
        run2.enemies.push(sm);
        if (!run2.mini) run2.mini = sm;
        run2.miniSpawned = true;
        pop(run2, run2.w / 2, 54, "MINIBOSS", "#ff9b38", 13);
        radioMsg(run2, "TACTICAL", "Destroy the Solar Lance Cruiser to shut down the flare lanes!", "#ff9b38", 3.6);
      } else if (hasMut(run2, "laser_grid")) {
        const pm = mkEnemy(run2, "mprism", run2.w * 0.5, -48, 0);
        run2.enemies.push(pm);
        if (!run2.mini) run2.mini = pm;
        run2.miniSpawned = true;
        pop(run2, run2.w / 2, 54, "MINIBOSS", "#ff4d9e", 13);
        radioMsg(run2, "TACTICAL", "Destroy the Prism Relay Carrier to take the laser grid offline!", "#ff4d9e", 3.6);
      }
      run2.flankT = 5;
      run2.astT = theme.id === "asteroid_gauntlet" ? 0.85 : 1.6;
      run2.sideT = theme.id === "crossfire_corridor" ? 1.4 : 2;
      const mutNames = (run2.mutators && run2.mutators.length ? run2.mutators : [run2.mutator]).map((id) => (MUTS.find((m) => m.id === id) || MUTS[mi]).name);
      run2.banner = "WAVE " + n + "  \xB7  " + theme.name;
      run2.bannerSub = mutNames.join(" + ") + (run2.threatLv > 0 ? " · THREAT " + run2.threatLv : "") + (n === 1 && (run2.coreLv || 0) > 0 && CORE_PASSIVES[run2.coreLv] ? " · ✦ " + CORE_PASSIVES[run2.coreLv].name : "");
    }
    run2.bannerT = 2.4;
    if (run === run2) saveRunCheckpoint("play");
  };
  // ---------- Mid-run Save & Exit / Continue (v0.13) ----------
  const RUN_SAVE_KEY = "starfall_run_v1";
  const RUN_NUM_FIELDS = ["wave", "score", "scrap", "scrapEarned", "dataKeys", "starCores", "threatLv", "primaryLv", "sigLv", "hull", "maxHull", "shield", "maxShield",
    "baseHull", "baseShield", "baseSpeed", "baseCrit", "dmgBoost", "overcharge", "shopRerolls", "mutIdx", "lastMut", "quota",
    "vexCount", "allyCd", "rescueWave", "rescueCount", "magnet", "regen", "speed", "blastMul", "tacFire", "tacCritMul", "tacAuxRate", "tacAuxDmg", "tacScrap", "tacOverclockWaves", "tacKestrelNext", "tacMagnetWave", "droneMul", "crit", "critMul", "coreLv", "auxSlots"];
  const saveRunCheckpoint = (forceMode) => {
    try {
      if (!run || run.dead || run.dying) return;
      if (!(mode === "play" || mode === "pause" || mode === "draft")) return;
      const r = run;
      const inDraft = forceMode === "play" ? false : (mode === "draft" || !!r.clearPhase);
      const o = { v: 1, version: VERSION, savedAt: Date.now(), mode: inDraft ? "draft" : "play", ship: r.ship, sig: r.sig, primary: r.primary,
        core: r.core, diff: r.diff || "standard", aux: (r.aux || []).map((a) => ({ id: a.id, lv: a.lv })),
        pas: { ...r.pas }, lv: { ...r.lv }, shopBuys: { ...(r.shopBuys || {}) }, st: { ...r.st }, mutator: r.mutator, mutators: [...(r.mutators || [])], threatMods: [...(r.threatMods || [])] };
      for (const k of RUN_NUM_FIELDS) o[k] = typeof r[k] === "number" && isFinite(r[k]) ? r[k] : 0;
      if (inDraft) { o.draft = (draft || []).map((c) => ({ ...c })); o.rerolls = rerolls; }
      window.localStorage.setItem(RUN_SAVE_KEY, JSON.stringify(o));
    } catch (_e) {
    }
  };
  const clearSavedRun = () => {
    try { window.localStorage.removeItem(RUN_SAVE_KEY); } catch (_e) {
    }
  };
  const loadSavedRun = () => {
    try {
      const raw = window.localStorage.getItem(RUN_SAVE_KEY);
      if (!raw) return null;
      const o = JSON.parse(raw);
      if (!o || typeof o !== "object" || o.v !== 1) return null;
      if (!SHIPS[o.ship]) return null;
      if (!(typeof o.wave === "number" && isFinite(o.wave) && o.wave >= 1)) return null;
      if (!PRIMARIES[o.primary]) return null;
      o.wave = Math.floor(o.wave);
      return o;
    } catch (_e) {
      return null;
    }
  };
  const savedRunLabel = (o) => "Continue · Wave " + o.wave + " · " + SHIPS[o.ship].name + (o.mode === "draft" ? " · Upgrade Shop" : "");
  const continueRun = () => {
    const o = loadSavedRun();
    if (!o) { clearSavedRun(); renderUI(); return; }
    ensureAudio();
    const run2 = newRun(o.ship, save, size.w, size.h);
    const num = (k, lo, hi) => (typeof o[k] === "number" && isFinite(o[k]) ? clamp(o[k], lo, hi) : run2[k]);
    run2.diff = DIFF_IDS.includes(o.diff) ? o.diff : "standard";
    run2.sig = typeof o.sig === "string" && SIGNATURES[o.sig] ? o.sig : run2.sig;
    run2.primary = o.primary;
    run2.core = o.core && CORES[o.core] ? o.core : null;
    run2.aux = Array.isArray(o.aux) ? o.aux.filter((a) => a && AUX_IDS.includes(a.id)).slice(0, 2).map((a) => ({ id: a.id, lv: clamp(Math.floor(a.lv || 1), 1, 5) })) : [];
    if (o.pas && typeof o.pas === "object") for (const k of Object.keys(run2.pas)) if (typeof o.pas[k] === "number") run2.pas[k] = Math.max(0, o.pas[k]);
    if (o.lv && typeof o.lv === "object") for (const k of Object.keys(run2.lv)) if (typeof o.lv[k] === "number") run2.lv[k] = Math.max(0, o.lv[k]);
    if (o.shopBuys && typeof o.shopBuys === "object") run2.shopBuys = { patch: 0, over: 0, ...o.shopBuys };
    if (o.st && typeof o.st === "object") for (const k of STAT_KEYS) if (typeof o.st[k] === "number" && isFinite(o.st[k])) run2.st[k] = Math.max(0, o.st[k]);
    for (const k of ["primaryLv", "sigLv"]) run2[k] = clamp(Math.floor(num(k, 1, 5)), 1, 5);
    for (const k of ["baseHull", "baseShield", "baseSpeed", "baseCrit", "dmgBoost", "overcharge", "shopRerolls", "vexCount", "allyCd", "rescueWave", "rescueCount", "scrap", "scrapEarned", "dataKeys", "starCores", "threatLv", "score"]) run2[k] = num(k, -99, 1e9);
      run2.threatMods = Array.isArray(o.threatMods) ? o.threatMods.filter((id) => THREAT_MOD_IDS.includes(id)) : [];
      run2.threatLv = run2.threatMods.length;
      run2.mutators = Array.isArray(o.mutators) ? o.mutators.filter((id) => MUTS.some((m) => m.id === id)) : [];
    run2.dmgBoost = clamp(run2.dmgBoost, 0, 5);
    run2.overcharge = clamp(run2.overcharge, 0, 3);
    run = run2;
    pendingAux = null;
    const wantDraft = o.mode === "draft";
    if (wantDraft) {
      run2.wave = o.wave;
      run2.mutator = typeof o.mutator === "string" ? o.mutator : "";
      run2.mutIdx = num("mutIdx", -1, 99); run2.lastMut = num("lastMut", -1, 99);
      run2.quota = num("quota", 0, 1e6);
      run2.clearPhase = "done";
      run2.enemies = []; run2.eshots = [];
      run2.px = run2.w / 2; run2.py = -80;
    } else {
      startWave(run2, o.wave);
      // keep the same sector mutator the player was fighting in
      if (run2.mutator !== "boss" && typeof o.mutator === "string" && MUTS.some((m) => m.id === o.mutator)) {
        run2.mutator = o.mutator;
        run2.mutIdx = num("mutIdx", -1, 99);
        run2.quota = run2.mutator === "swarm" ? 36 + o.wave * 6 : 24 + o.wave * 5;
        run2.banner = "WAVE " + o.wave + "  ·  " + (MUTS.find((m) => m.id === o.mutator) || MUTS[0]).name.toUpperCase();
        // v0.27: startWave rolled a fresh mutator, so rebuild Drift Wells to match the restored mutator
        run2.envWells = [];
        if (hasMut(run2, "grav_wells")) {
          const wc = run2.wave >= 5 || (run2.threatLv || 0) >= 2 ? 2 : 1;
          for (let k = 0; k < wc; k++) {
            run2.envWells.push(makeTransientWell(run2, k));
          }
        }
      }
      run2.lastMut = num("lastMut", -1, 99);
    }
    recompute(run2);
    run2.hull = clamp(num("hull", 1, 1e6), 1, run2.maxHull);
    run2.shield = clamp(num("shield", 0, 1e6), 0, run2.maxShield);
    run2.novaCharges = auxLv(run2, "nova");
    sfx("triangle", 220, 660, 0.3, 0.08);
    if (wantDraft) {
      draft = Array.isArray(o.draft) && o.draft.length ? o.draft.filter((c) => c && typeof c === "object" && typeof c.kind === "string") : rollDraft(run2);
      rerolls = typeof o.rerolls === "number" ? Math.max(0, Math.floor(o.rerolls)) : tsum("reroll", "reroll2");
      setMode("draft");
    } else {
      setMode("play");
    }
  };
  const saveAndExit = () => {
    if (!run) return;
    saveRunCheckpoint();
    run = null;
    draft = [];
    pendingAux = null;
    sfx("sine", 600, 900, 0.08, 0.05);
    setMode("hangar");
  };
  const launch = () => {
    ensureAudio();
    clearSavedRun();
    const shipId = (save.unlocks && save.unlocks[save.ship]) ? save.ship : "viper";
    if (shipId !== save.ship) save.ship = shipId;
    save.contracts = dealRunContracts();
    storeSave(save);
    const run2 = newRun(shipId, save, size.w, size.h);
    run2.diff = DIFF_IDS.includes(save.difficulty) ? save.difficulty : "standard";
    run = run2;
    recordTelemetryRun(shipId);
    startWave(run2, 1);
    sfx("triangle", 220, 660, 0.3, 0.08);
    setMode("play");
  };
  const HISTORY_KEY = "starfall_history_v1";
  const loadHistory = () => {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  };
  const appendHistory = (entry) => {
    try {
      const list = loadHistory();
      list.unshift(entry);
      if (list.length > 30) list.length = 30;
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
    } catch {}
  };
  const fmtMMSS = (sec) => {
    const s2 = Math.max(0, Math.floor(sec || 0));
    const m = Math.floor(s2 / 60);
    const r = s2 % 60;
    return String(m).padStart(2, "0") + ":" + String(r).padStart(2, "0");
  };
  let historyBack = "hangar";
  const startOverdrive = (run2) => {
    if (!run2) return;
    ensureAudio();
    run2.overdrive = true;
    run2.sectorVictory = true;
    run2.victoryChosen = true;
    run2.odTime = 0;
    run2.odKills = 0;
    run2.odBonus = 0;
    run2.odThreat = 1;
    run2.odSpawnT = 0.7;
    run2.odMiniCd = 26;
    run2.odVexCd = 55;
    run2.clearPhase = "";
    run2.mutator = "overdrive";
    run2.mutators = ["overdrive"];
    run2.boss = null;
    run2.mini = null;
    run2.enemies = [];
    run2.eshots = [];
    run2.pshots = [];
    run2.tele = []; run2.mortars = []; run2.mines = []; run2.grids = []; run2.emissiles = []; run2.wells = []; run2.rotBeams = []; run2.vexDecoys = []; run2.empRings = []; run2.cellBolts = []; run2.solarFlares = []; run2.orbitalLasers = []; run2.noGoZones = []; run2.deathBursts = [];
    run2.shield = run2.maxShield;
    run2.hull = Math.min(run2.maxHull, run2.hull + Math.round(run2.maxHull * 0.25));
    run2.px = run2.w / 2;
    run2.py = run2.h - 90;
    run2.intro = 0.65;
    run2.graceT = 1.2;
    run2.banner = "ENDLESS OVERDRIVE";
    run2.bannerSub = "Survive the escalating swarm · Score stacks onto your Victory!";
    run2.bannerT = 2.6;
    sfx("sawtooth", 240, 880, 0.45, 0.09);
    setMode("play");
  };
  const endRun = (run2) => {
    const s = save;
    const outcome = run2.overdrive ? "overdrive" : (run2.sectorVictory ? "victory" : "defeat");
    const best = run2.score > s.bestScore;
    const ns = { ...s, scrap: s.scrap + run2.scrap, keys: (s.keys || 0) + run2.dataKeys, cores: (s.cores || 0) + (run2.starCores || 0), bestScore: Math.max(s.bestScore, run2.score), bestWave: Math.max(s.bestWave, run2.sectorVictory ? Math.max(20, run2.wave) : run2.wave - (run2.clearPhase ? 0 : 1)) };
    const L = { ...freshStats(), ...(s.stats || {}) };
    const R = run2.st;
    for (const k of STAT_KEYS) if (k !== "runs" && k !== "highestWave" && k !== "bestScore") L[k] += R[k] || 0;
    L.runs += 1;
    L.highestWave = Math.max(L.highestWave, R.highestWave, ns.bestWave);
    L.bestScore = Math.max(L.bestScore, Math.floor(run2.score), s.bestScore);
    ns.stats = L;
    ns.featuredBonus = ((s.featuredBonus || 0) + 1) % FEATURED_BONUSES.length;
    clearSavedRun();
    save = ns;
    syncProgression(run2, false);
    storeSave(save);
    appendHistory({
      ts: Date.now(),
      version: VERSION,
      ship: run2.ship,
      diff: run2.diff || "standard",
      threatLv: run2.threatLv || 0,
      outcome,
      wave: run2.wave,
      score: Math.floor(run2.score),
      odTime: Math.round(run2.odTime || 0),
      odKills: run2.odKills || 0,
      odBonus: Math.floor(run2.odBonus || 0),
      odThreat: Math.round((run2.odThreat || 1) * 100) / 100,
      primary: { id: run2.primary, lv: run2.primaryLv },
      aux: (run2.aux || []).map((a) => ({ id: a.id, lv: a.lv })),
      core: run2.core || null,
      sigLv: run2.sigLv || 1,
      kills: R.enemiesKilled || 0,
      bosses: R.bossesDefeated || 0,
      minibosses: R.minibossesDefeated || 0,
      vex: R.rivalDefeats || 0,
      damageDealt: Math.round(R.damageDealt || 0),
      scrapEarned: run2.scrap || 0,
      duration: Math.round(run2.t || 0)
    });
    renderUI();
    result = ({ outcome, odTime: Math.round(run2.odTime || 0), odKills: run2.odKills || 0, odBonus: Math.floor(run2.odBonus || 0), odThreat: Math.round((run2.odThreat || 1) * 100) / 100, diff: run2.diff || "standard", threatLv: run2.threatLv || 0, wave: run2.wave, score: Math.floor(run2.score), scrap: run2.scrap, keys: run2.dataKeys, cores: run2.starCores || 0, contractScrap: run2.contractScrap || 0, contractKeys: run2.contractKeys || 0, earnedAchievements: [...(run2.earnedAchievements || [])], completedContracts: [...(run2.completedContracts || [])], runContracts: (save.contracts || []).map((c) => ({ ...c })), unlockedShips: [...(run2.unlockedShips || [])], best, st: { ...R }, run: run2 });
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
    recordTelemetryPicked(card);
    if (card.kind === "primary") {
      if (card.id === run2.primary) run2.primaryLv = Math.min(primaryCap(), run2.primaryLv + 1);
      else run2.primary = card.id;
    } else if (card.kind === "sig") {
      run2.sigLv = Math.min(5, (run2.sigLv || 1) + 1);
      if (run2.sig === "nova") run2.novaCharges = run2.sigLv;
      recompute(run2);
    } else if (card.kind === "aux") {
      const a = run2.aux.find((x) => x.id === card.id);
      if (a) a.lv = Math.min(auxCap(), a.lv + 1); else run2.aux.push({ id: card.id, lv: 1 });
    } else if (card.kind === "core") {
      run2.core = card.id; recompute(run2);
    } else if (card.kind === "tactical") {
      if (card.id === "field_repair") {
        run2.hull = Math.min(run2.maxHull, run2.hull + Math.round(run2.maxHull * 0.60));
      } else if (card.id === "tac_tune") {
        run2.tacOverclockWaves = 2; // decremented at startWave -> active for next 1 wave only
      } else if (card.id === "shield_overcharge") {
        run2.shield = run2.maxShield;
        run2.kestrelBarrier = Math.min(3, Math.max(run2.kestrelBarrier || 0, 2));
      } else if (card.id === "salvage_cache") {
        const bonus = Math.min(95, 55 + run2.wave * 4);
        run2.scrap += bonus;
        run2.scrapEarned = (run2.scrapEarned || 0) + bonus;
        run2.tacMagnetWave = 2; // decremented at startWave -> active for next 1 wave only
      } else if (card.id === "aux_coolant") {
        run2.tacKestrelNext = true;
      }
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
      recompute(run2);
    } else if (card.id === "rescue" || card.id === "homing" || card.id === "aoe" || card.id === "ricochet" || card.id === "chain") {
      run2.pas[card.id] = (run2.pas[card.id] || 0) + 1;
    }
    const cbNow = activeAuxCombo(run2);
    if (cbNow && cbNow.id !== run2.lastComboId) {
      run2.lastComboId = cbNow.id;
      run2.st.combosActivated = (run2.st.combosActivated || 0) + 1;
      queueToast("DUAL-AUX COMBO: " + cbNow.name, cbNow.short, "#ffd24c");
    }
    syncProgression(run2, false);
    finishDraft(run2);
  };
  const replaceAux = (slot) => {
    const run2 = run;
    if (!run2 || !pendingAux) return;
    recordTelemetryPicked(pendingAux);
    if (slot >= 0 && slot < run2.aux.length) run2.aux[slot] = { id: pendingAux.id, lv: 1 };
    const cbNow = activeAuxCombo(run2);
    if (cbNow && cbNow.id !== run2.lastComboId) {
      run2.lastComboId = cbNow.id;
      run2.st.combosActivated = (run2.st.combosActivated || 0) + 1;
      queueToast("DUAL-AUX COMBO: " + cbNow.name, cbNow.short, "#ffd24c");
    }
    syncProgression(run2, false);
    finishDraft(run2);
  };
  const reroll = () => {
    const run2 = run;
    if (!run2) return;
    if (rerolls > 0) rerolls--;
    else if ((run2.sectorRerolls || 0) > 0) run2.sectorRerolls--;
    else {
      const c = rerollCost(run2);
      if (run2.scrap < c) return;
      run2.scrap -= c; run2.shopRerolls++; spendStat(run2, c);
    }
    pendingAux = null;
    draft = rollDraft(run2);
    recordTelemetryOffered(draft);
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
    recompute(run2);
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
  const SCRAP_DROP_MUL = 0.1; // v0.8 was 0.5
  const scrapMul = (run2) => diffOf().reward * (1 + 0.1 * tsum("scrap", "scrap2", "scrap3") + 0.2 * (save.tech.apex_salvage || 0) + 0.15 * (run2.tacScrap || 0)) * (1 + 0.2 * (run2.threatLv || 0)) * (hasMut(run2, "bounty") ? 1.4 : 1) * (run2.core === "salvage" ? 1.5 : 1);
  const sigLvOf = (run2, id) => (run2 && run2.sig === id ? (run2.sigLv || 0) : 0);
  const auxLv = (run2, id) => { if (id === "nova" || id === "drones") return sigLvOf(run2, id); const a = run2.aux.find((x) => x.id === id); return a ? a.lv : 0; };
  const clearActiveBuffs = (run2, clearPickups) => {
    for (const k of COMBAT_BUFF_IDS) run2.pu[k] = 0;
    run2.pu.magnet = 0;
    run2.activeBuff = null;
    run2.aegisCharges = 0;
    if (clearPickups) { run2.pups = []; run2.bioCells = []; }
  };
  const activateCombatBuff = (run2, kind) => {
    const prev = COMBAT_BUFF_IDS.find((k) => run2.pu[k] > 0 && k !== kind) || null;
    for (const k of COMBAT_BUFF_IDS) run2.pu[k] = 0;
    run2.aegisCharges = 0;
    if (kind === "homing") {
      const dur = PUPS.homing.dur + 3 * tsum("homing", "homing2");
      run2.pu.homing = dur;
      run2.puMax.homing = dur;
    } else {
      run2.pu[kind] = PUPS[kind].dur;
      if (kind === "aegis") run2.aegisCharges = 2;
    }
    run2.activeBuff = kind;
    return prev;
  };
  const effPrimaryLv = (run2) => run2.primaryLv + (run2.pu.overclock > 0 ? 1 : 0);
  const spawnBioCell = (run2, x, y) => {
    if (!run2.boss || run2.boss.btype !== "hive" || run2.boss.hp <= 0 || (run2.bossPhase || 1) < 2) return;
    if (run2.bioCells.length >= 4) return;
    run2.bioCells.push({ x, y, vy: 54, t: 0 });
  };
  const rateMulOf = (run2) => (1 + 0.06 * tsum("rate", "rate2")) * (1 + 0.06 * (run2.tacFire || 0)) * ((run2.tacOverclockWaves || 0) > 0 ? 1.35 : 1) * ((run2.coreLv || 0) >= 2 ? 1.1 : 1) * (run2.core === "overclock" ? 1.3 : 1) * (run2.core === "aegis" ? 0.85 : 1) * (run2.pu.overdrive > 0 ? 1.65 : 1) * (run2.sig === "phase" && (run2.flowStacks || 0) > 0 ? (1 + (0.25 / 30) * Math.min(30, run2.flowStacks)) : 1);
  const recompute = (run2) => {
    const hullFrac = run2.hull / Math.max(1, run2.maxHull);
    let mh = run2.baseHull;
    if (run2.core === "glass") mh *= 0.75;
    if (run2.core === "salvage") mh *= 0.85;
    run2.maxHull = Math.max(10, Math.round(mh));
    run2.hull = Math.min(run2.maxHull, Math.max(1, Math.round(run2.maxHull * hullFrac)));
    let ms = run2.baseShield;
    if (run2.core === "aegis") ms *= 1.35;
    if (run2.core === "overclock") ms *= 0.7;
    run2.maxShield = Math.round(ms);
    run2.shield = Math.min(run2.shield, run2.maxShield);
    run2.speed = run2.baseSpeed * (run2.core === "overclock" ? 1.3 : 1);
    run2.regen = SHIPS[run2.ship].regen * (1 + 0.15 * tsum("regen", "regen2")) * ((run2.coreLv || 0) >= 3 ? 1.25 : 1) * (run2.core === "aegis" ? 1.25 : 1);
    const sigCrit = run2.sig === "ricochet" ? SIGNATURES.ricochet.critBonus[run2.sigLv || 1] : 0;
    const sigCritMul = run2.sig === "ricochet" ? SIGNATURES.ricochet.critDmgBonus[run2.sigLv || 1] : 0;
    run2.crit = Math.min(0.85, (run2.baseCrit || 0.08) + 0.08 * (run2.pas.crit || 0) + 0.06 * (run2.overcharge || 0) + sigCrit);
    run2.critMul = 2 + sigCritMul + 0.10 * (run2.tacCritMul || 0);
  };
  const rerollCost = (run2) => 12 + 6 * run2.shopRerolls + 2 * run2.wave;
  const patchCost = (run2) => 20 + 6 * run2.wave + 8 * run2.shopBuys.patch;
  const overCost = (run2) => 26 + 7 * run2.wave + 14 * run2.shopBuys.over;
  const capCost = (run2) => 18 + 5 * run2.wave + 6 * (run2.shopBuys.cap || 0);
  const chargeCost = (run2) => 40 + 10 * run2.wave + 20 * (run2.shopBuys.charge || 0);
  const dropScrap = (run2, x, y, amount) => {
    let left = Math.round(amount * scrapMul(run2) * SCRAP_DROP_MUL); // v0.9: tighter run income
    if (left <= 0) { if (Math.random() < amount * scrapMul(run2) * SCRAP_DROP_MUL) left = 1; else return; }
    while (left > 0) {
      const v = Math.min(left, left > 6 ? 5 : left);
      left -= v;
      run2.scraps.push({ x: x + rnd(-8, 8), y: y + rnd(-8, 8), vx: rnd(-50, 50), vy: rnd(-60, 10), v });
    }
  };
  const dropKey = (run2, x, y, n) => {
    for (let i = 0; i < (n || 1); i++) run2.keyDrops.push({ x: x + rnd(-12, 12), y: y + rnd(-8, 8), vx: rnd(-40, 40), vy: rnd(-50, 10), t: 0 });
  };
  const dropCore = (run2, x, y, n) => {
    if (!threatUnlocked(save) || (run2.threatLv || 0) < 1) return;
    for (let i = 0; i < (n || 1); i++) run2.coreDrops.push({ x: x + rnd(-14, 14), y: y + rnd(-10, 10), vx: rnd(-45, 45), vy: rnd(-55, 8), t: 0 });
  };
  const radioMsg = (run2, sender, text, color, dur) => {
    run2.radio = { sender, text, color: color || "#4de3ff", t: dur || 3.4, max: dur || 3.4 };
  };
  const vexAlive = (e) => e.kind === "vex" && (e.hp > 0 || e.vexDefeat);
  // v0.13: Vex arrival blast — detonates everything hostile on screen except the player (and Kestrel-7).
  const vexArrivalBlast = (run2, vx) => {
    const cx = vx.x, cy = Math.max(40, vx.y + 120);
    for (const o of run2.enemies) {
      if (o === vx || o.hp <= 0 || o.kind === "boss" || o.kind === "vex") continue;
      o.hp = 0;
      if (o.kind === "asteroid") o.astStage = 1;
      burst(run2, o.x, o.y, o.kind === "asteroid" ? "#ffb36b" : "#7fe8ff", 8, 150, 0.4, 3);
      run2.parts.push({ x: o.x, y: o.y, vx: 0, vy: 0, life: 0.3, max: 0.3, size: o.r * 2.4, color: "#ffd9a0", kind: "ring" });
    }
    for (const sh of run2.eshots) burst(run2, sh.x, sh.y, "#ff8a5c", 2, 70, 0.25, 2.2);
    for (const em of run2.emissiles) burst(run2, em.x, em.y, "#ff8a5c", 5, 110, 0.3, 2.6);
    for (const mn of run2.mines) burst(run2, mn.x, mn.y, "#ff8a5c", 5, 110, 0.3, 2.6);
    run2.eshots = []; run2.mines = []; run2.mortars = []; run2.emissiles = []; run2.tele = [];
    run2.grids = []; run2.wells = []; run2.rotBeams = []; run2.vexDecoys = []; run2.solarFlares = []; run2.orbitalLasers = []; run2.noGoZones = []; run2.deathBursts = [];
    run2.vexShock = { x: cx, y: cy, t: 0, max: 0.7 };
    run2.shake = Math.max(run2.shake, 7);
    run2.inv = Math.max(run2.inv || 0, 0.8);
    sfx("boom", 900, 40, 0.8, 0.3);
    sfx("sawtooth", 120, 40, 0.6, 0.12);
  };
  const beginVexDefeat = (run2, e) => {
    e.vexDefeat = true;
    e.hp = 0;
    e.defeatT = 0;
    e.pShield = 0;
    e.defX0 = e.x; e.defY0 = e.y;
    e.spinAng = 0;
    e.defDir = e.x < run2.w / 2 ? -1 : 1;
    e.miniPopT = 0.7;
    run2.mini = e;
    run2.st.rivalDefeats++;
    // v0.31: Vex kills exit killEnemy early via beginVexDefeat, so credit the "Defeat Vex" contract here.
    recordContract("vex", 1);
    syncProgression(run2, false);
    const vKeys = (e.vl || 1) >= 4 ? 2 : 1;
    dropKey(run2, e.x, e.y, vKeys);
    dropScrap(run2, e.x, e.y, 22 + Math.round((e.vl || 1) * 5));
    if (run2.pups.length < 1 && Math.random() < 0.65) {
      const canK = !run2.ally && run2.mutator !== "boss";
      const pk = (canK && !run2.kestrelUsedWave && Math.random() < 0.07) ? "kestrel" : PUP_IDS[Math.floor(Math.random() * PUP_IDS.length)];
      run2.pups.push({ x: e.x, y: e.y, vy: 50, kind: pk, t: 0 });
      run2.pupDropCd = 9.5;
    }
    pop(run2, e.x, e.y - 30, "VEX DOWN +" + vKeys + " ⚷", "#ff6b85", 14);
    radioMsg(run2, "VEX", "Tch — next time you won\u2019t be so lucky.", "#ff4d6d", 3.6);
    burst(run2, e.x, e.y, "#ffb347", 30, 260, 0.8, 5);
    burst(run2, e.x, e.y, "#ff2e4d", 18, 200, 0.7, 4);
    run2.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.45, max: 0.45, size: 120, color: "#fff1c9", kind: "ring" });
    run2.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.6, max: 0.6, size: 190, color: "#ff6b3d", kind: "ring" });
    run2.shake = Math.max(run2.shake, 8);
    run2.eshots = []; run2.emissiles = []; run2.tele = []; run2.vexDecoys = []; run2.mines = [];
    sfx("boom", 800, 50, 0.9, 0.32);
  };
  const updateVexDefeat = (run2, e, dt) => {
    e.defeatT += dt;
    const t = e.defeatT;
    if (t < 0.45) {
      e.x = e.defX0 + rnd(-2, 2); e.y = e.defY0 + rnd(-2, 2);
      e.flash = 0.05;
      return;
    }
    const u = t - 0.45;
    e.spinAng += (7 + u * 9) * dt;
    const R = 10 + 70 * u * u + 40 * u;
    e.x = e.defX0 + e.defDir * (R * 0.9 + 60 * u) + Math.cos(e.spinAng) * R * 0.35;
    e.y = e.defY0 - 30 * u + Math.sin(e.spinAng) * R * 0.35 - 40 * u * u;
    if (run2.parts.length < 80 && Math.random() < 0.9) run2.parts.push({ x: e.x + rnd(-6, 6), y: e.y + rnd(-6, 6), vx: rnd(-20, 20), vy: rnd(-30, 10), life: 0.6, max: 0.6, size: rnd(3, 6), color: Math.random() < 0.45 ? "#4a4450" : Math.random() < 0.5 ? "#ff8a3d" : "#ff3b3b", kind: "dot" });
    e.miniPopT -= dt;
    if (e.miniPopT <= 0) {
      e.miniPopT = rnd(0.25, 0.4);
      burst(run2, e.x + rnd(-10, 10), e.y + rnd(-10, 10), "#ffb347", 6, 120, 0.3, 3);
      sfx("boom", 600, 120, 0.18, 0.06);
    }
    if (t >= 2.0 || e.x < -70 || e.x > run2.w + 70 || e.y < -70 || e.y > run2.h + 70) {
      burst(run2, clamp(e.x, 0, run2.w), clamp(e.y, 0, run2.h), "#ff6b3d", 10, 160, 0.4, 3);
      e.vexDefeat = false;
      e.hp = 0;
      if (run2.mini === e) run2.mini = null;
    }
  };
  const killEnemy = (run2, e) => {
    if (e.kind === "vex") {
      if (!e.vexDefeat) beginVexDefeat(run2, e);
      return;
    }
    const isMini = !e.sectorHeavy && (e.kind === "mfrigate" || e.kind === "mcruiser" || e.kind === "mcarrier" || e.kind === "mdredger" || e.kind === "msolar" || e.kind === "mprism");
    const isVex = e.kind === "vex";
    const big = e.kind === "boss" || isMini || isVex || e.kind === "elite" || e.kind === "gunship" || e.kind === "splitter";
    const col = e.kind === "asteroid" ? "#b9ad9c" : e.kind === "boss" ? "#ff7bd5" : "#ffb347";
    burst(run2, e.x, e.y, col, big ? 26 : 12, big ? 220 : 150, big ? 0.8 : 0.5, big ? 5 : 3.5);
    run2.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.35, max: 0.35, size: e.r * (big ? 3 : 2.2), color: "#fff1c9", kind: "ring" });
    run2.shake = Math.max(run2.shake, e.kind === "boss" ? 9 : (e.kind === "turret" && e.hardpoint) ? 7 : big ? 2 : 0.8);
    const killPts = e.score * diffOf().reward;
    run2.score += killPts;
    if (run2.overdrive && e.kind !== "asteroid" && e.kind !== "turret") {
      run2.odKills = (run2.odKills || 0) + 1;
      const odPts = Math.round(killPts * (0.5 + 0.25 * (run2.odThreat || 1)));
      run2.odBonus = (run2.odBonus || 0) + odPts;
      run2.score += odPts;
    }
    if (e.kind === "asteroid" && !e._brokenByEnemy) {
      run2.st.asteroidsDestroyed = (run2.st.asteroidsDestroyed || 0) + 1;
      recordContract("asteroids", 1);
    }
    if (e.kind !== "asteroid" && e.kind !== "turret") {
      run2.st.enemiesKilled++;
      recordContract("kills", 1);
      if (e.lastHitByAux) { run2.st.auxKills = (run2.st.auxKills || 0) + 1; recordContract("auxKills", 1); }
    }
    if (e.kind === "volatile") {
      const bCnt = Math.min(10, 6 + Math.floor(run2.wave / 4) + ((run2.threatLv || 0) >= 2 ? 2 : 0));
      run2.deathBursts.push({ x: e.x, y: e.y, t: 0, dur: 0.28, count: bCnt, spd: eShotSpd(run2, 185), ang0: rnd(0, TAU) });
      /* quiet */
      sfx("sawtooth", 520, 180, 0.22, 0.06);
    }
    if (e.kind === "boss") {
      run2.st.bossesDefeated++;
      if ((run2.threatLv || 0) >= 2) run2.st.threat2Bosses = (run2.st.threat2Bosses || 0) + 1;
      if ((run2.threatLv || 0) >= 3) run2.st.threat3Bosses = (run2.st.threat3Bosses || 0) + 1;
      if (run2.waveHits === 0) run2.flawlessBoss = true;
      recordContract("boss", 1);
      if (run2.featuredId === "key_rush" && run2.wave === SECTOR_WAVES) {
        dropKey(run2, e.x + 18, e.y, 1);
        pop(run2, e.x, e.y - 30, "+1 ⚷", "#ffd24c", 13);
      }
      if (threatUnlocked(save) && (run2.threatLv || 0) >= 1) {
        const tl = run2.threatLv;
        const baseCores = tl >= 5 ? 3 : tl >= 3 ? 2 : 1;
        const bonusCore = (save.tech.apex_salvage || 0) > 0 && Math.random() < 0.15 * save.tech.apex_salvage * tl ? 1 : 0;
        dropCore(run2, e.x - 16, e.y, baseCores + bonusCore);
        pop(run2, e.x, e.y - 42, "+" + (baseCores + bonusCore) + " ✦", "#e879f9", 14);
      }
      syncProgression(run2, false);
    }
    if (isMini) {
      run2.st.minibossesDefeated++;
      recordContract("miniboss", 1);
      if (run2.mini === e) run2.mini = null;
      dropKey(run2, e.x, e.y, 1);
      if (save.tech.salvage > 0 && Math.random() < 0.25 * save.tech.salvage) dropKey(run2, e.x, e.y, 1);
      if (threatUnlocked(save) && (run2.threatLv || 0) >= 1) {
        const salvMul = 1 + 0.15 * (save.tech.apex_salvage || 0);
        if (Math.random() < Math.min(0.85, 0.10 * run2.threatLv * salvMul)) {
          dropCore(run2, e.x + 14, e.y, 1);
          pop(run2, e.x, e.y - 46, "+1 ✦ STAR CORE", "#e879f9", 14);
        }
      }
      if (e.kind === "msolar") {
        if (!run2.enemies.some((o) => o !== e && o.hp > 0 && o.kind === "msolar")) run2.solarFlares = [];
        dropScrap(run2, e.x, e.y, 18);
        sfx("triangle", 520, 140, 0.35, 0.09);
      } else if (e.kind === "mprism") {
        if (!run2.enemies.some((o) => o !== e && o.hp > 0 && o.kind === "mprism")) run2.orbitalLasers = [];
        dropScrap(run2, e.x, e.y, 18);
        sfx("triangle", 640, 160, 0.35, 0.09);
      } else if (e.kind === "mdredger") {
        if (!run2.enemies.some((o) => o !== e && o.hp > 0 && o.kind === "mdredger")) run2.noGoZones = [];
        dropScrap(run2, e.x, e.y, 18);
        sfx("triangle", 460, 130, 0.35, 0.09);
      }
      pop(run2, e.x, e.y - 26, "+1 ⚷", "#ffd24c", 13);
    }
    if (isVex) {
      run2.st.rivalDefeats++;
      recordContract("vex", 1);
      syncProgression(run2, false);
      if (run2.mini === e) run2.mini = null;
      const vKeys = (e.vl || 1) >= 4 ? 2 : 1;
      dropKey(run2, e.x, e.y, vKeys);
      if (threatUnlocked(save) && (run2.threatLv || 0) >= 1) {
        const salvMul = 1 + 0.15 * (save.tech.apex_salvage || 0);
        const coreChance = Math.min(1, (0.35 + 0.12 * run2.threatLv) * salvMul);
        if (Math.random() < coreChance) {
          dropCore(run2, e.x - 16, e.y, 1);
          pop(run2, e.x, e.y - 52, "+1 ✦ STAR CORE", "#e879f9", 14);
        }
      }
      dropScrap(run2, e.x, e.y, 22 + Math.round((e.vl || 1) * 5));
      if (run2.pups.length < 2) {
        const pk = PUP_IDS[Math.floor(Math.random() * PUP_IDS.length)];
        run2.pups.push({ x: e.x, y: e.y, vy: 50, kind: pk, t: 0 });
        run2.pupDropCd = 5.5;
      }
      pop(run2, e.x, e.y - 30, "VEX DOWN +" + vKeys + " ⚷", "#ff6b85", 14);
      radioMsg(run2, "VEX", "Tch — next time you won\u2019t be so lucky.", "#ff4d6d", 3.6);
    }
    if (e.kind === "pod" && run2.boss && run2.boss.btype === "hive" && (run2.bossPhase || 1) >= 2) {
      spawnBioCell(run2, e.x, e.y);
    }
    if (e.kind !== "asteroid" || Math.random() < 0.5) {
      let scAmt = e.scrap;
      if (e.hero) {
        run2.st.heroKills = (run2.st.heroKills || 0) + 1;
        const hb = (save.tech && save.tech.hero_bounty) || 0;
        if (hb > 0) {
          scAmt = Math.ceil(scAmt * (1 + 0.5 * hb));
          if (Math.random() < (hb >= 2 ? 0.45 : 0.25)) {
            const heal = Math.min(10, Math.max(0, run2.maxHull - run2.hull));
            run2.hull = Math.min(run2.maxHull, run2.hull + 10);
            if (heal > 0) pop(run2, e.x, e.y - 22, "+10 HULL", "#f0fdf4", 11);
          }
        }
        /* quiet */
      }
      if (run2.featuredId === "bounty_viper" && run2.ship === "viper") scAmt = Math.ceil(scAmt * 1.25);
      if (run2.featuredId === "salvage_surge" && e.kind === "asteroid") scAmt = Math.ceil(scAmt * 1.30);
      if (hasMut(run2, "nebula")) scAmt = Math.ceil(scAmt * 1.25);
      dropScrap(run2, e.x, e.y, scAmt);
    }
    // v0.26: Kestrel-7 summon beacon is rare (7%) and hard-capped to max 1x per wave
    if (e.kind !== "asteroid" && e.kind !== "boss" && e.kind !== "turret" && e.kind !== "pod" && !isVex && run2.pupDropCd <= 0 && run2.pups.length < 1) {
      const elite = e.kind === "elite" || e.kind === "sdrone" || isMini;
      const dropChance = isMini ? 0.30 : elite ? 0.13 : 0.022;
      if (Math.random() < dropChance) {
        const canKestrel = !run2.ally && !run2.kestrelUsedWave && run2.mutator !== "boss" && run2.wave >= 2 && !run2.pups.some((p) => p.kind === "kestrel");
        const homingBias = 0.18 + 0.08 * (save.tech.homing2 || 0);
        const k = (canKestrel && Math.random() < 0.07) ? "kestrel" : (Math.random() < homingBias ? "homing" : PUP_IDS[Math.floor(Math.random() * PUP_IDS.length)]);
        run2.pups.push({ x: e.x, y: e.y, vy: 55, kind: k, t: 0 });
        run2.pupDropCd = 9.5;
      }
    }
    if ((save.tech.keyfind || 0) > 0 && (isMini || e.kind === "elite") && Math.random() < 0.15) { dropKey(run2, e.x, e.y, 1); }
    if (e.kind === "splitter") {
      for (let k = 0; k < 2; k++) run2.enemies.push(mkEnemy(run2, "frag", e.x + (k === 0 ? -10 : 10), e.y, k === 0 ? -60 : 60));
    }
    if (e.kind === "asteroid" && (e.astStage || 1) > 1) {
      sfx("crystal", 1550, 680, 0.16, 0.08);
      const nextStage = e.astStage - 1;
      const count = 2;
      const nextHits = Math.max(2, Math.round((nextStage === 2 ? 5 : 2) * diffOf().ast)); // v0.13: medium 7->5, small 3->2
      const baseSpread = rnd(0.45, 0.95);
      for (let k = 0; k < count; k++) {
        const side = k === 0 ? -1 : 1;
        const ang = side * baseSpread + rnd(-0.35, 0.35);
        const spd = rnd(75, 145);
        const vx = clamp(Math.sin(ang) * spd, -135, 135);
        const vy = clamp(Math.cos(ang) * spd * 0.85 + rnd(35, 75), 55, 155);
        const f = mkEnemy(run2, "asteroid", e.x + Math.sin(ang) * 12, e.y + rnd(-4, 6), vx);
        f.astStage = nextStage;
        f.r = nextStage === 2 ? rnd(17, 21) : rnd(10, 13);
        f.hits = f.maxHits = f.hp = f.maxHp = nextHits;
        f.vy = vy;
        run2.enemies.push(f);
      }
    }
    if (e.kind === "turret" && run2.boss) {
      if (e.hardpoint) {
        e.wreck = false;
        e.hp = 0;
        const sweep = e.role === "sweep";
        /* quiet */
        burst(run2, e.x, e.y, "#ffb347", 24, 240, 0.65, 4.5);
        run2.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.38, max: 0.38, size: 42, color: "#ffd24c", kind: "ring" });
        dropScrap(run2, e.x, e.y, 8);
        if (sweep) {
          const b = run2.boss;
          b.sweeping = false; b.sweepT = 0;
          run2.tele = run2.tele.filter((t) => !t.sweep);
        } else {
          run2.mortars = run2.mortars.filter((m) => !m.fromPod);
        }
        radioMsg(run2, "TACTICAL", sweep ? "Sweep Emitter destroyed — sweep beams offline." : "Mortar Pod destroyed — mortar volleys offline.", "#ffd23f", 3);
        sfx("boom", 700, 60, 0.5, 0.2);
      }
    }
    if (e.kind === "boss") {
      run2.boss = null;
      run2.tele = [];
      for (const o of run2.enemies) if (o.kind === "turret") { o.hp = 0; o.wreck = false; }
      if (e.btype === "tempest") {
        for (const o of run2.enemies) {
          if (o.squad && o.hp > 0) { o.hp = 0; burst(run2, o.x, o.y, "#ff8fb0", 8, 130, 0.35, 3); }
        }
        run2.eshots = run2.eshots.filter((sh) => !sh.squadShot);
      }
      const keyCount = 1 + (e.mk >= 2 ? 1 : 0) + (save.tech.salvage > 0 && Math.random() < 0.3 * save.tech.salvage ? 1 : 0);
      dropKey(run2, e.x, e.y, keyCount);
      pop(run2, e.x, e.y - 20, "+" + keyCount + " ⚷", "#ffd24c", 14);
      const bonus = 25 * save.tech.salvage;
      if (bonus > 0) {
        dropScrap(run2, e.x, e.y, bonus / scrapMul(run2));
        pop(run2, e.x, e.y - 38, "+◆" + bonus, "#ffd23f", 14);
      }
      run2.eshots = [];
      run2.bioCells = [];
      run2.mines = [];
      sfx("boom", 900, 60, 1.1, 0.35);
    } else {
      sfx("boom", big ? 700 : 1100, 80, big ? 0.45 : 0.22, big ? 0.18 : 0.08);
    }
  };
  const isMinibossKind = (e) => !e.sectorHeavy && (e.kind === "mfrigate" || e.kind === "mcruiser" || e.kind === "mcarrier" || e.kind === "mdredger" || e.kind === "msolar" || e.kind === "mprism");
  // v0.29.3: minibosses, Vex, and bosses stay invulnerable until fully onscreen, then latch entered.
  const isEntryInvuln = (e) => {
    if (!e || e.entered) return false;
    if (e.kind === "boss") {
      if (e.state === "in") return true;
      e.entered = true;
      return false;
    }
    if (!isMinibossKind(e) && e.kind !== "vex") return false;
    const thresh = (e.r || 28) + 14;
    if (e.y >= thresh) {
      e.entered = true;
      return false;
    }
    return true;
  };
  const isTargetable = (e) => {
    if (!e || e.hp <= 0 || e.wreck) return false;
    if (e.warpIn > 0) return false;
    if (isEntryInvuln(e)) return false;
    if (e.hardpoint && !e.active) return false;
    return true;
  };
  // v0.27 Repulsor Drift Wells: push shots outward + swirl them tangentially (was a weak inward pull)
  const WELL_R = 128, WELL_RADIAL = 1150, WELL_SWIRL = 680;
  const applyNebulaShot = (run2, s, step, enemy) => {
    if (!run2.envNebula || !run2.envNebula.length) return step;
    let inside = null;
    let core = null;
    for (const nb of run2.envNebula) {
      const d = Math.hypot(s.x - nb.x, s.y - nb.y);
      if (d < nb.r * 0.92) inside = nb;
      if (d < nb.r * 0.48) core = nb;
    }
    s.nebFlicker = !!core;
    if (!inside) return step;
    const swirl = Math.sin((inside.x + inside.y) * 0.02 + (run2.t || 0) * 2.4) * (inside.hue ? 1 : -1);
    const spd = Math.hypot(s.vx, s.vy) || 1;
    const ang = Math.atan2(s.vy, s.vx) + swirl * 0.55 * step;
    s.vx = Math.cos(ang) * spd;
    s.vy = Math.sin(ang) * spd;
    if (core && !s.nebChecked) {
      s.nebChecked = true;
      if (Math.random() < 0.12) {
        if (run2.parts.length < 80) run2.parts.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.28, max: 0.28, size: 16, color: core.hue ? "#c084fc" : "#67e8f9", kind: "ring" });
        s.y = enemy ? 9999 : -999;
        return step;
      }
    }
    return step * 0.78;
  };
  const wellLifeFactor = (gw) => {
    const age = gw.age || 0;
    const maxLife = gw.maxLife || 8;
    const fin = clamp(age / 0.9, 0, 1);
    const fout = clamp((maxLife - age) / 1.0, 0, 1);
    return fin * fout;
  };
  const makeTransientWell = (run2, k) => {
    const side = Math.floor(Math.random() * 4);
    let x, y, vx, vy;
    if (side === 0) { x = -40; y = rnd(120, run2.h * 0.55); vx = rnd(38, 62); vy = rnd(-18, 22); }
    else if (side === 1) { x = run2.w + 40; y = rnd(120, run2.h * 0.55); vx = -rnd(38, 62); vy = rnd(-18, 22); }
    else if (side === 2) { x = rnd(60, run2.w - 60); y = -36; vx = rnd(-36, 36); vy = rnd(28, 48); }
    else { x = rnd(70, run2.w - 70); y = rnd(140, run2.h * 0.48); vx = rnd(-48, 48) || 32; vy = rnd(-26, 30) || 18; }
    return { x, y, vx, vy, r: 128, ang: rnd(0, TAU), dir: k % 2 === 0 ? 1 : -1, age: 0, maxLife: rnd(6.5, 10.5) };
  };
  const repulseShot = (gw, s, step) => {
    const life = wellLifeFactor(gw);
    if (life <= 0.01) return;
    const dx = s.x - gw.x, dy = s.y - gw.y, d2 = dx * dx + dy * dy;
    const R = gw.r || WELL_R;
    if (d2 < 16 || d2 > R * R) return;
    const d = Math.sqrt(d2);
    const fall = 0.35 + 0.65 * (1 - d / R);
    const nx = dx / d, ny = dy / d;
    const dir = gw.dir || 1;
    s.vx += (nx * WELL_RADIAL - ny * dir * WELL_SWIRL) * fall * step * life;
    s.vy += (ny * WELL_RADIAL + nx * dir * WELL_SWIRL) * fall * step * life;
  };
  const wellNudge = (run2, x, y, dt, mul) => {
    let ax = 0, ay = 0;
    for (const gw of run2.envWells) {
      const life = wellLifeFactor(gw);
      if (life <= 0.01) continue;
      const dx = x - gw.x, dy = y - gw.y, d2 = dx * dx + dy * dy;
      const R = (gw.r || WELL_R) * 1.1;
      if (d2 < 16 || d2 > R * R) continue;
      const d = Math.sqrt(d2);
      const fall = 1 - d / R;
      const nx = dx / d, ny = dy / d;
      const dir = gw.dir || 1;
      ax += (nx * 62 - ny * dir * 40) * fall * life;
      ay += (ny * 62 + nx * dir * 40) * fall * life;
    }
    return [ax * mul * dt, ay * mul * dt];
  };

  const pickHomingTarget = (run2, x, y, maxRange2, exclude, astRange2) => {
    let best = null, bd = Math.sqrt(maxRange2), hasNonAst = false;
    for (const e of run2.enemies) {
      if (!isTargetable(e) || e === exclude) continue;
      if (e.kind !== "asteroid") {
        hasNonAst = true;
        const d = Math.max(0, Math.hypot(e.x - x, e.y - y) - e.r);
        if (d < bd) { bd = d; best = e; }
      }
    }
    if (best || hasNonAst) return best;
    bd = Math.sqrt(astRange2 || maxRange2);
    for (const e of run2.enemies) {
      if (!isTargetable(e) || e === exclude || e.kind !== "asteroid") continue;
      const d = Math.max(0, Math.hypot(e.x - x, e.y - y) - e.r);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  };
  const waveHpScale = (n) => {
    const w = Math.max(1, n);
    if (w <= 3) return 0.78 + (w - 1) * 0.16;
    const k = w - 3;
    return 1.10 + 0.24 * k + 0.022 * k * k;
  };
  const waveFireMul = (n) => {
    const w = Math.max(1, n);
    const base = w <= 3 ? 1.22 - (w - 1) * 0.08 : w <= 8 ? 1.0 - (w - 4) * 0.02 : Math.max(0.68, 0.92 - (w - 8) * 0.022);
    const tLv = (run && run.threatLv) || 0;
    return Math.max(0.48, base * Math.max(0.64, 1 - 0.08 * tLv));
  };
  const VEX_PSHIELD_T = 2.6;
  const vexPhaseShield = (run2, e) => {
    e.phaseDone = true;
    e.pShieldMax = Math.max(1, Math.round(e.maxHp * ((e.enc || 1) >= 3 ? 0.2 : (e.enc || 1) >= 2 ? 0.24 : 0.28)));
    e.pShield = e.pShieldMax;
    e.pShieldT = VEX_PSHIELD_T;
    /* quiet */
    burst(run2, e.x, e.y, "#ff6bd6", 16, 170, 0.45, 3.5);
    radioMsg(run2, "VEX", "Cute. Let's see you get through this.", "#ff4d6d", 3.2);
    sfx("sawtooth", 300, 1100, 0.35, 0.08);
  };
  const vexPhase2 = (run2, e, broken) => {
    e.pShield = 0; e.pShieldT = 0; e.vphase = 2;
    pop(run2, e.x, e.y - 34, broken ? "SHIELD BROKEN · OVERDRIVE" : "SHIELD DOWN · OVERDRIVE", "#ff4d6d", 14);
    burst(run2, e.x, e.y, "#ff2e4d", 18, 200, 0.5, 4);
    run2.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.4, max: 0.4, size: e.r * 3, color: "#ff9ad5", kind: "ring" });
    const cOff = rnd(0, TAU);
    for (let k = 0; k < 8; k++) eShoot(run2, e.x, e.y, cOff + (k * TAU) / 8, eShotSpd(run2, 215), 12);
    radioMsg(run2, "VEX", "Now I'm angry. Overdrive!", "#ff4d6d", 3.0);
    sfx("boom", 600, 90, 0.4, 0.12);
  };
  const damageEnemy = (run2, e, dmg, crit, ap, astHits, fromAux) => {
    if (!isTargetable(e) || (e.hardpoint && !e.active)) return false;
    if (fromAux) e.lastHitByAux = true;
    else if (fromAux === false) e.lastHitByAux = false;
    if (crit && e.kind !== "asteroid") {
      run2.st.critsLanded = (run2.st.critsLanded || 0) + 1;
      recordContract("crits", 1);
    }
    if (e.kind === "asteroid") {
      const dec = astHits > 0 ? astHits : ap ? 3 : 1;
      e.hits = Math.max(0, (e.hits || 1) - dec);
      e.hp = e.hits;
      e.flash = 0.08;
      run2.st.damageDealt += dec * 10;
      /* quiet */
      if (e.hits <= 0) killEnemy(run2, e);
      return;
    }
    if (e.kind === "vex" && ((e.enc || 1) >= 2 || e.vphase === 2)) {
      e.hitAcc = (e.hitAcc || 0) + 1;
      if (e.hitAcc >= 5 && (e.blinkCd || 0) <= 0) {
        e.hitAcc = 0; e.blinkCd = 2.6;
        burst(run2, e.x, e.y, "#ff2e4d", 10, 140, 0.3, 3);
        e.x = clamp(e.x + (e.x < run2.w / 2 ? 85 : -85), 36, run2.w - 36);
        /* quiet */
      }
    }
    if (e.armor > 0) dmg = Math.max(1, dmg * (1 - e.armor));
    if (e.kind === "vex" && e.pShield > 0) {
      // v0.9 Phase Shield: absorbs a burst, then shatters into Phase 2 Overdrive
      const a = Math.min(e.pShield, dmg);
      e.pShield -= a; e.flash = 0.08;
      run2.st.damageDealt += a;
      if (e.pShield <= 0) vexPhase2(run2, e, true);
      return;
    }
    if (e.kind === "boss") {
      if (e.phaseArmorT > 0) dmg = Math.max(1, dmg * 0.10);
      if (e.btype === "hive") {
        const segs = e.carapaceExposed > 0 ? 0 : (e.shieldSegs !== undefined ? e.shieldSegs : (e.carapace ? 3 : 0));
        if (segs >= 3) dmg = Math.max(1, dmg * 0.35);
        else if (segs === 2) dmg = Math.max(1, dmg * 0.55);
        else if (segs === 1) dmg = Math.max(1, dmg * 0.75);
        else if (e.carapaceExposed > 0) dmg *= 1.30;
      }
    }
    run2.st.damageDealt += Math.min(dmg, e.hp + (e.shieldHp || 0));
    if (e.kind === "bulwark" && (e.frontShield || 0) > 0 && !fromAux) {
      const eff = ap ? dmg : dmg * 0.55;
      const a = Math.min(e.frontShield, eff);
      e.frontShield -= a; e.flash = 0.07;
      if (Math.random() < 0.65) sfx("deflect", 1650, 920, 0.09, 0.05);
      run2.st.damageDealt += a;
      if (e.frontShield <= 0) {
        /* quiet */
        burst(run2, e.x, e.y + e.r * 0.7, "#7fe8ff", 12, 150, 0.35, 3);
      }
      return true;
    }
    if (e.shielded) e.sRegen = 0;
    if (e.shieldHp > 0) {
      const a = Math.min(e.shieldHp, dmg);
      e.shieldHp -= a; dmg -= a; e.flash = 0.08;
      if (e.shieldHp <= 0) { burst(run2, e.x, e.y + e.r * 0.6, "#9fd8ff", 10, 140, 0.4, 3); }
      if (dmg <= 0) return;
    }
    const prevHp = e.hp;
    e.hp -= dmg;
    e.flash = 0.08;
    // v0.22 Boss Phase-Gate Transition Armor (prevents skipping Phase 2 / Phase 3)
    if (e.kind === "boss" && e.maxHp > 0) {
      const g1 = Math.ceil(e.maxHp * 0.66);
      const g2 = Math.ceil(e.maxHp * 0.33);
      if ((e.phaseGate || 0) < 1 && prevHp > g1 && e.hp <= g1) {
        e.hp = g1;
        e.phaseGate = 1;
        e.phaseArmorT = 1.1;
        run2.eshots = run2.eshots.filter((sh) => dist2(sh.x, sh.y, run2.px, run2.py) > 140 * 140);
        run2.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.55, max: 0.55, size: 120, color: "#ffd24c", kind: "ring" });
      } else if ((e.phaseGate || 0) < 2 && prevHp > g2 && e.hp <= g2) {
        e.hp = g2;
        e.phaseGate = 2;
        e.phaseArmorT = 1.1;
        run2.eshots = run2.eshots.filter((sh) => dist2(sh.x, sh.y, run2.px, run2.py) > 140 * 140);
        run2.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.55, max: 0.55, size: 135, color: "#ff7b54", kind: "ring" });
      }
    }
    if (e.kind === "vex" && !e.phaseDone && e.hp <= e.maxHp * 0.5) {
      e.hp = Math.max(1, Math.ceil(e.maxHp * 0.5));
      vexPhaseShield(run2, e);
    }
    if (e.hardpoint && run2.boss && run2.boss.hp > 0) {
      const bl = run2.boss;
      const bleed = dmg * 0.18 * (1 - (bl.armor || 0));
      bl.hp -= bleed; bl.flash = 0.06;
      run2.st.damageDealt += Math.max(0, Math.min(bleed, bl.hp + bleed));
      if (bl.hp <= 0) killEnemy(run2, bl);
    }
    if (crit) pop(run2, e.x + rnd(-6, 6), e.y - e.r, "CRIT " + Math.round(dmg), "#ffe066", 13);
    if (e.hp <= 0) killEnemy(run2, e);
    else if (Math.random() < 0.5) sfx("hit", 2400, 900, 0.05, 0.025);
  };
  const rollDmg = (run2, base) => {
    const flowStacks = run2.sig === "phase" ? Math.min(30, run2.flowStacks || 0) : 0;
    const effCrit = Math.min(0.95, run2.crit + flowStacks * 0.01);
    const crit = Math.random() < effCrit;
    const flowCritDmg = (flowStacks >= 20 && SIGNATURES.phase.critDmg20) ? (SIGNATURES.phase.critDmg20[clamp(run2.sigLv || 1, 1, 5)] || 0) : 0;
    const d = base * (1 + 0.08 * tsum("fire", "fire2", "fire3") + 0.12 * (save.tech.apex_overdrive || 0)) * (1 + 0.1 * run2.dmgBoost) * ((run2.tacOverclockWaves || 0) > 0 ? 1.20 : 1) * (run2.core === "glass" ? 1.4 : 1) * (crit ? (run2.critMul + flowCritDmg) : 1) * (1 + 0.05 * (run2.overcharge || 0));
    return { d, crit };
  };
  const buildPower = (run2) => {
    let p = Math.max(0, run2.primaryLv - 1) * 0.6;
    p += Math.max(0, (run2.sigLv || 1) - 1) * 0.35;
    for (const a of run2.aux) p += a.lv * 0.35;
    for (const k of Object.keys(run2.pas)) p += (run2.pas[k] || 0) * 0.2;
    p += (run2.dmgBoost || 0) * 0.3 + (run2.overcharge || 0) * 0.2;
    return p;
  };
  function mkEnemy(run2, kind, x, y, vx, opts = null) {
    const n = run2.wave;
    const hpS = waveHpScale(n);
    const base = { kind, x, y, vx, vy: 70, hp: 10, maxHp: 10, r: 12, t: 0, ph: Math.random() * TAU, fire: rnd(1, 2.5), flash: 0, elite: false, score: 50, scrap: 1, dmg: 16 };
    switch (kind) {
      case "scout": {
        const fm = 1 + Math.min(0.65, Math.max(0, n - 1) * 0.05) + (run2.threatLv || 0) * 0.06;
        base.hp = Math.round(18 * hpS * fm);
        base.vy = rnd(118, 158) + n * 3.5;
        base.r = 11;
        base.score = 45;
        break;
      }
      case "weaver": {
        const fm = 1 + Math.min(0.65, Math.max(0, n - 1) * 0.05) + (run2.threatLv || 0) * 0.06;
        base.hp = Math.round(28 * hpS * fm);
        base.vy = 76 + n * 2.5;
        base.r = 13;
        base.score = 75;
        base.scrap = 2;
        break;
      }
      case "volatile":
        base.hp = Math.round(48 * hpS);
        base.vy = 54;
        base.r = 17;
        base.score = 155;
        base.scrap = 4;
        base.dmg = 22;
        base.fire = rnd(1.8, 2.5);
        break;
      case "gunship":
        base.hp = 60 * hpS;
        base.vy = 40;
        base.r = 20;
        base.score = 150;
        base.scrap = 3;
        base.dmg = 22;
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
        base.hp = 44 * hpS;
        base.vy = 78;
        base.r = 16;
        base.score = 135;
        base.scrap = 4;
        base.elite = true;
        base.dmg = 15;
        base.fire = rnd(1.0, 1.6);
        break;
      case "pod":
        base.hp = 78 * hpS;
        base.vy = 50;
        base.r = 18;
        base.score = 125;
        base.scrap = 4;
        base.dmg = 16;
        break;
      case "cruiser":
        base.hp = 115 * hpS;
        base.vy = 36;
        base.r = 22;
        base.score = 260;
        base.scrap = 6;
        base.dmg = 24;
        base.fire = rnd(1.5, 2.2);
        base.shielded = true;
        base.maxShieldHp = Math.round(base.hp * 0.45);
        base.shieldHp = base.maxShieldHp;
        base.armor = 0.1;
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
        base.dmg = 26;
        break;
      case "asteroid":
        base.astStage = 3;
        base.hits = base.maxHits = Math.max(6, Math.round((12 + Math.min(6, Math.floor(n / 2))) * 0.78)); // v0.13 ~22% fewer hits
        base.hp = base.maxHp = base.hits;
        base.vy = rnd(48, 82);
        base.r = rnd(25, 31);
        base.score = 45;
        base.scrap = 2;
        base.dmg = 26;
        break;
      case "bulwark":
        base.hp = 68 * hpS; base.vy = 40; base.r = 20; base.score = 185; base.scrap = 4; base.dmg = 20; base.fire = rnd(1.7, 2.5);
        base.frontShield = base.maxFrontShield = Math.round(58 * hpS);
        break;
      case "bomber":
        base.hp = 64 * hpS; base.vy = 44; base.r = 20; base.score = 190; base.scrap = 4; base.dmg = 20; base.fire = rnd(1.5, 2.2); base.mineCd = rnd(1.6, 2.4);
        break;
      case "minelayer":
        base.hp = 52 * hpS; base.vy = 48; base.r = 17; base.score = 140; base.scrap = 3; base.dmg = 16; base.fire = rnd(1.0, 1.8);
        break;
      case "bombardier":
        base.hp = 58 * hpS; base.vy = 42; base.r = 18; base.score = 165; base.scrap = 4; base.dmg = 18; base.fire = rnd(1.4, 2.2);
        break;
      case "lancer":
        base.hp = 34 * hpS; base.vy = 85; base.r = 14; base.score = 115; base.scrap = 3; base.dmg = 22; base.dashTele = 0; base.dashing = false; base.dashDone = false;
        break;
      case "prism":
        base.hp = 54 * hpS; base.vy = 46; base.r = 16; base.score = 145; base.scrap = 3; base.dmg = 16; base.fire = rnd(1.5, 2.3); base.rot = rnd(0, TAU); base.pulseT = 0;
        break;
      case "mortar":
        base.hp = 72 * hpS; base.vy = 38; base.r = 19; base.score = 180; base.scrap = 4; base.dmg = 20; base.fire = rnd(1.8, 2.6); base.armor = 0.12;
        break;
      case "stalker":
        base.hp = 40 * hpS; base.vy = 56; base.r = 14; base.score = 160; base.scrap = 4; base.dmg = 18; base.aim = 0; base.aimAng = Math.PI / 2; base.fire = rnd(1.4, 2.1);
        break;
      case "mfrigate":
        base.hp = 340 * 1.40 * hpS; base.vy = 45; base.r = 28; base.score = 600; base.scrap = 14; base.elite = true; base.dmg = 26; base.fire = 1.3; base.fire2 = 2.8; base.armor = 0.1; base.warpIn = 0.9; base.label = "SIEGE FRIGATE";
        break;
      case "mcruiser":
        base.hp = 300 * 1.40 * hpS; base.vy = 42; base.r = 28; base.score = 650; base.scrap = 14; base.elite = true; base.dmg = 24; base.fire = 1.4; base.shielded = true; base.maxShieldHp = Math.round(base.hp * 0.5); base.shieldHp = base.maxShieldHp; base.sRegen = 0; base.warpIn = 0.9; base.label = "AEGIS CRUISER";
        break;
      case "mcarrier":
        base.hp = 320 * 1.40 * hpS; base.vy = 40; base.r = 28; base.score = 650; base.scrap = 14; base.elite = true; base.dmg = 24; base.fire = 1.5; base.fire2 = 3.6; base.warpIn = 0.9; base.label = "CARRIER CORVETTE";
        break;
      case "mdredger":
        base.hp = 315 * 1.40 * hpS; base.vy = 40; base.r = 28; base.score = 680; base.scrap = 15; base.elite = true; base.dmg = 24; base.fire = 1.65; base.fire2 = 1.8; base.armor = 0.08; base.warpIn = 0.9; base.label = "RIFT DREDGER";
        break;
      case "msolar":
        base.hp = 260 * 1.40 * hpS; base.vy = 44; base.r = 28; base.score = 680; base.scrap = 16; base.elite = true; base.dmg = 24; base.fire = 1.55; base.armor = 0.08; base.warpIn = 0.85; base.label = "SOLAR LANCE CRUISER";
        break;
      case "mprism":
        base.hp = 250 * 1.40 * hpS; base.vy = 44; base.r = 28; base.score = 680; base.scrap = 16; base.elite = true; base.dmg = 24; base.fire = 1.6; base.shielded = true; base.maxShieldHp = Math.round(base.hp * 0.35); base.shieldHp = base.maxShieldHp; base.sRegen = 0; base.warpIn = 0.85; base.label = "PRISM RELAY CARRIER";
        break;
      case "vex": {
        // v0.6+: Vex scales mainly with THIS run (wave + current build power);
        // career experience is a capped bonus that fades in as the run goes deeper.
        const bp = buildPower(run2);
        const career = Math.min(3, (save.stats.rivalDefeats || 0) * 0.35 + (save.stats.runs || 0) * 0.05);
        const careerIn = career * clamp((run2.wave - 2) / 10, 0, 1);
        // v0.13: Vex power is keyed to the encounter number (1st/2nd/3rd duel), not raw wave,
        // so spacing duels further apart doesn't silently make later duels harder.
        const encN = Math.max(1, run2.vexCount || 1);
        const vl = Math.round((1.3 + 0.8 * (encN - 1) + 0.14 * bp + 0.4 * careerIn) * 100) / 100;
        const enc = encN;
        base.careerBonus = careerIn;
        base.enc = enc; base.blinkCd = 0; base.hitAcc = 0; base.fire2 = 2.6; base.fire3 = 3.8; base.warpIn = 0.9;
        base.hp = Math.round((340 + vl * 145) * (encN <= 1 ? 1.32 : encN === 2 ? 3.2 : 5.8 + 0.85 * (encN - 3)) * bossTechFloorMul(save));
        base.vphase = 1; base.pShield = 0; base.pShieldMax = 0; base.pShieldT = 0; base.phaseDone = false; base.vy = 105; base.r = 24; base.score = 850 + vl * 210; base.scrap = 18 + vl * 4; base.elite = true; base.dmg = 28; base.fire = 0.85; base.st = 1.35; base.state = "fight"; base.tx = run2.w / 2; base.vl = vl; base.label = "RIVAL · VEX" + (vl > 1 ? " Lv." + vl : "");
        break;
      }
      case "side":
        base.hp = Math.round(24 * hpS * (1 + Math.min(2.2, Math.max(0, n - 1) * 0.13) + (run2.threatLv || 0) * 0.12));
        base.vy = 0;
        base.r = 12;
        base.score = 60;
        base.scrap = 2;
        break;
      default:
        break;
    }
    base.maxHp = base.hp;
    const D = diffOf();
    if (kind === "asteroid") {
      if (D.ast !== 1) {
        base.hits = Math.max(2, Math.round(base.hits * D.ast));
        base.maxHits = base.hp = base.maxHp = base.hits;
      }
    } else if (D.hp !== 1) {
      base.hp = Math.max(1, Math.round(base.hp * D.hp));
      base.maxHp = base.hp;
      if (base.shieldHp > 0) { base.shieldHp = Math.round(base.shieldHp * D.hp); if (base.maxShieldHp) base.maxShieldHp = base.shieldHp; }
    }
    if (n >= 9 && (kind === "gunship" || kind === "elite" || kind === "bombardier" || kind === "bulwark" || kind === "bomber" || kind === "mfrigate" || kind === "mcruiser" || kind === "mcarrier")) {
      base.armor = Math.min(0.28, (n - 8) * 0.025);
    }
    const heroEligible = !(opts && opts.noHero) && !["asteroid", "boss", "turret", "vex", "mfrigate", "mcruiser", "mcarrier", "mdredger", "msolar", "mprism", "frag", "pod", "sdrone"].includes(kind);
    const isHeroWave = run2.waveTheme === "hero_vanguard";
    const maxWaveHeroes = isHeroWave ? (n >= 8 ? 3 : 2) : (n >= 6 ? 2 : 1);
    const activeHeroes = run2.enemies.filter((x) => x.hp > 0 && x.hero).length;
    const canRollHero = heroEligible && (run2.heroesSpawned || 0) < maxWaveHeroes && activeHeroes < (isHeroWave ? 1 : 2);
    const heroChance = isHeroWave ? 0.34 : (n >= 2 ? Math.min(0.16, 0.05 + n * 0.010) : 0);
    if (canRollHero && ((opts && opts.forceHero) || Math.random() < heroChance)) {
      base.hero = true;
      run2.heroesSpawned = (run2.heroesSpawned || 0) + 1;
      base.hp = Math.round(base.hp * 2.10);
      base.maxHp = base.hp;
      if (base.frontShield > 0) { base.frontShield = Math.round(base.frontShield * 1.6); base.maxFrontShield = base.frontShield; }
      base.r = Math.round(base.r * 1.24);
      base.score = Math.round(base.score * 2.4);
      base.scrap = Math.max(base.scrap + 3, Math.round(base.scrap * 2.8));
      if (base.fire > 0) base.fire *= 0.76;
    }
    if (hasThreat(run2, "aegis_fleet") && ["gunship", "bulwark", "cruiser", "bomber", "elite", "mfrigate", "mcruiser", "mcarrier", "mdredger"].includes(kind)) {
      base.shielded = true;
      const aegisAdd = Math.max(26, Math.round(base.maxHp * 0.42));
      base.maxShieldHp = Math.max(base.maxShieldHp || 0, aegisAdd);
      base.shieldHp = base.maxShieldHp;
      base.sRegen = 0;
      base.aegisRegen = true;
    }
    if (hasThreat(run2, "emp_disruptors") && (base.hero || kind === "mfrigate" || kind === "mcruiser" || kind === "mcarrier" || kind === "mdredger" || kind === "vex")) {
      base.empCd = rnd(3.2, 4.8);
    }
    if (kind !== "asteroid" && kind !== "turret") run2.st.enemiesSpawned++;
    return base;
  }
  const activeRegularEnemies = (run2) => run2.enemies.filter((e) => e.hp > 0 && e.kind !== "asteroid" && e.kind !== "boss" && e.kind !== "turret").length;
  const maxActiveEnemies = (run2) => {
    const n = run2.wave;
    const base = n <= 3 ? 5 : n <= 7 ? 6 : n <= 11 ? 7 : 8;
    return base + (hasMut(run2, "swarm") ? 1 : 0) + (hasThreat(run2, "relentless_vanguard") ? 2 : 0) + Math.ceil((run2.threatLv || 0) * 0.8);
  };
  const spawnHeroEscorts = (run2, leader) => {
    if (!leader || !leader.hero) return;
    const offX = Math.max(36, Math.round(leader.r * 2.1));
    const offY = 22;
    for (const sd of [-1, 1]) {
      const w = mkEnemy(run2, leader.kind, clamp(leader.x + sd * offX, 20, run2.w - 20), leader.y + offY, 0, { noHero: true });
      w.escortOf = leader;
      w.escortOx = sd * offX;
      w.escortOy = offY;
      w.vy = leader.vy;
      run2.enemies.push(w);
    }
  };
  const SECTOR_ROSTERS = {
    1: [
      { kind: "scout", w: 0.28 },
      { kind: "lancer", w: 0.24 },
      { kind: "side", w: 0.18 },
      { kind: "gunship", w: 0.18 },
      { kind: "volatile", w: 0.12 }
    ],
    2: [
      { kind: "lancer", w: 0.18 },
      { kind: "volatile", w: 0.16 },
      { kind: "splitter", w: 0.16 },
      { kind: "bulwark", w: 0.16 },
      { kind: "bomber", w: 0.14 },
      { kind: "mortar", w: 0.10 },
      { kind: "gunship", w: 0.10 }
    ],
    3: [
      { kind: "lancer", w: 0.18 },
      { kind: "volatile", w: 0.18 },
      { kind: "side", w: 0.16 },
      { kind: "bulwark", w: 0.16 },
      { kind: "bomber", w: 0.14 },
      { kind: "prism", w: 0.12 },
      { kind: "mfrigate", w: 0.06 }
    ],
    4: [
      { kind: "lancer", w: 0.22 },
      { kind: "volatile", w: 0.18 },
      { kind: "stalker", w: 0.18 },
      { kind: "sniper", w: 0.16 },
      { kind: "elite", w: 0.14 },
      { kind: "cruiser", w: 0.12 }
    ],
    5: [
      { kind: "elite", w: 0.18 },
      { kind: "volatile", w: 0.16 },
      { kind: "lancer", w: 0.16 },
      { kind: "prism", w: 0.16 },
      { kind: "mortar", w: 0.14 },
      { kind: "cruiser", w: 0.12 },
      { kind: "mfrigate", w: 0.08 }
    ]
  };
  const pickFromRoster = (run2, sector) => {
    const roster = SECTOR_ROSTERS[sector] || SECTOR_ROSTERS[5];
    const hasHeavyFrigate = run2.enemies.some((x) => x.hp > 0 && x.kind === "mfrigate" && x.sectorHeavy);
    const filtered = roster.filter((r) => !(r.kind === "mfrigate" && hasHeavyFrigate));
    const total = filtered.reduce((s, r) => s + r.w, 0);
    let roll = Math.random() * total;
    for (const r of filtered) { roll -= r.w; if (roll <= 0) return r.kind; }
    return filtered[0].kind;
  };
  const spawnOne = (run2) => {
    const n = run2.wave;
    const sector = Math.min(5, Math.floor((n - 1) / SECTOR_WAVES) + 1);
    const roster = SECTOR_ROSTERS[sector] || SECTOR_ROSTERS[5];
    const room = maxActiveEnemies(run2) - activeRegularEnemies(run2);
    if (room <= 0) return false;
    let kind = pickFromRoster(run2, sector);
    const th = run2.waveTheme;
    if (th === "interceptor_blitz") {
      const rI = Math.random();
      kind = rI < 0.36 ? "lancer" : rI < 0.64 ? "scout" : rI < 0.82 ? "stalker" : "volatile";
    } else if (th === "artillery_line") {
      const rA = Math.random();
      kind = rA < 0.24 ? "bulwark" : rA < 0.46 ? "mortar" : rA < 0.64 ? "prism" : rA < 0.78 ? "volatile" : rA < 0.90 ? "lancer" : "scout";
    } else if (th === "swarm_hive") {
      const rS = Math.random();
      kind = rS < 0.34 ? "scout" : rS < 0.56 ? "volatile" : rS < 0.78 ? "splitter" : rS < 0.90 ? "side" : "gunship";
    } else if (th === "crossfire_corridor") {
      const rC = Math.random();
      kind = rC < 0.30 ? "side" : rC < 0.54 ? "bomber" : rC < 0.76 ? "gunship" : rC < 0.90 ? "lancer" : "volatile";
    } else if (th === "asteroid_gauntlet") {
      const rG = Math.random();
      kind = rG < 0.28 ? "side" : rG < 0.52 ? "stalker" : rG < 0.76 ? "lancer" : rG < 0.90 ? "volatile" : "gunship";
    } else if (th === "hero_vanguard") {
      const rH = Math.random();
      kind = rH < 0.24 ? "gunship" : rH < 0.46 ? "bulwark" : rH < 0.66 ? "bomber" : rH < 0.84 ? "lancer" : "volatile";
    }
    if (hasMut(run2, "swarm") && roster.some((r) => r.kind === "scout") && Math.random() < 0.36) kind = Math.random() < 0.55 ? "scout" : "lancer";
    const formRoll = Math.random();
    const rv = hasThreat(run2, "relentless_vanguard");
    if (kind === "side" || (formRoll < (rv ? 0.22 : 0.14) && (kind === "scout" || kind === "gunship"))) {
      // Sweeping Side Flanker: enters from left/right mid-upper edge, arcs across while firing, banks out
      const left = Math.random() < 0.5;
      const e = mkEnemy(run2, kind === "gunship" ? "gunship" : "side", left ? -22 : run2.w + 22, rnd(run2.h * 0.20, run2.h * 0.52), left ? 112 : -112);
      e.moveStyle = "side_sweep";
      e.sweepDir = left ? 1 : -1;
      e.sweepBaseY = e.y;
      run2.enemies.push(e);
      if (e.hero) spawnHeroEscorts(run2, e);
    } else if ((kind === "lancer" || kind === "scout" || kind === "weaver") && room >= 3 && formRoll < (rv ? 0.40 : 0.32)) {
      // Deep Lane Spearhead V-Formation (3 or 5 ships diving straight down through the arena)
      const count = (room >= 5 && n >= 2 && Math.random() < 0.48) ? 5 : 3;
      const cx = rnd(82, run2.w - 82);
      const vSpd = (kind === "lancer" ? 132 : 108) + Math.min(42, n * 3.2);
      const offsets = count === 5 ? [[0, 0], [-32, -26], [32, -26], [-64, -52], [64, -52]] : [[0, 0], [-34, -28], [34, -28]];
      for (const [ox, oy] of offsets) {
        const e = mkEnemy(run2, kind, clamp(cx + ox, 24, run2.w - 24), -32 + oy, 0, { noHero: true });
        e.moveStyle = "v_flythrough";
        e.vy = vSpd;
        e.vOriginX = e.x;
        run2.enemies.push(e);
      }
    } else if ((kind === "lancer" || kind === "scout") && room >= 3 && formRoll < (rv ? 0.62 : 0.52)) {
      // Crossing Diagonal Ribbon: staggered 3-ship line slashing deep down to ~72% screen height
      const fromLeft = Math.random() < 0.5;
      const count = room >= 4 && Math.random() < 0.45 ? 4 : 3;
      const sx = fromLeft ? rnd(24, run2.w * 0.24) : rnd(run2.w * 0.76, run2.w - 24);
      for (let k = 0; k < count; k++) {
        const e = mkEnemy(run2, kind, clamp(sx + (fromLeft ? -k * 18 : k * 18), 18, run2.w - 18), -28 - k * 36, 0, { noHero: true });
        e.moveStyle = "diag_ribbon";
        e.swoopDir = fromLeft ? 1 : -1;
        e.swoopPeakY = rnd(run2.h * 0.62, run2.h * 0.76);
        e.vy = 148 + Math.min(36, n * 2.5);
        run2.enemies.push(e);
      }
    } else if ((kind === "lancer" || kind === "volatile") && room >= 2 && formRoll < (rv ? 0.80 : 0.70)) {
      // Twin Lane Pincer: synchronized pair diving deep down both outer lanes & curving inward
      for (const sd of [-1, 1]) {
        const sx = sd < 0 ? rnd(34, run2.w * 0.24) : rnd(run2.w * 0.76, run2.w - 34);
        const e = mkEnemy(run2, kind, sx, -30, 0, { noHero: true });
        e.moveStyle = "lane_pincer";
        e.pincerSide = sd;
        e.pincerDepth = rnd(run2.h * 0.58, run2.h * 0.72);
        e.vy = kind === "lancer" ? 142 : 92;
        run2.enemies.push(e);
      }
    } else if ((kind === "scout" || kind === "weaver" || kind === "stalker" || kind === "lancer") && formRoll < (rv ? 0.92 : 0.84)) {
      // Deep Dive Swooper: enters upper side, arcs deep toward player band (0.58-0.74h), banks out
      const fromLeft = Math.random() < 0.5;
      const sx = fromLeft ? rnd(28, run2.w * 0.34) : rnd(run2.w * 0.66, run2.w - 28);
      const e = mkEnemy(run2, kind, sx, -30, 0);
      e.moveStyle = "dive_swoop";
      e.swoopDir = fromLeft ? 1 : -1;
      e.swoopPeakY = rnd(run2.h * 0.56, run2.h * 0.74);
      e.swoopStartX = sx;
      e.vy = 148;
      run2.enemies.push(e);
      if (e.hero) spawnHeroEscorts(run2, e);
    } else if (kind === "mfrigate") {
      const e = mkEnemy(run2, "mfrigate", rnd(50, run2.w - 50), -42, 0);
      e.sectorHeavy = true;
      e.warpIn = 0;
      e.hp = Math.round(e.hp * 0.52 / 1.40); // sector heavy frigate is not a miniboss
      e.maxHp = e.hp;
      e.score = 280;
      e.scrap = 6;
      e.label = "";
      e.moveStyle = "advancing_siege";
      e.siegeFloor = rnd(run2.h * 0.34, run2.h * 0.46);
      run2.enemies.push(e);
    } else {
      const e = mkEnemy(run2, kind, rnd(30, run2.w - 30), -30, 0);
      if (["gunship", "bulwark", "cruiser", "bomber", "elite", "prism"].includes(kind) && Math.random() < 0.62) {
        e.moveStyle = "advancing_siege";
        e.siegeFloor = rnd(run2.h * 0.36, run2.h * 0.50);
      }
      if (hasMut(run2, "swarm")) e.vy *= 1.15;
      run2.enemies.push(e);
      if (e.hero) spawnHeroEscorts(run2, e);
    }
    if (n >= 3 && (n % 2 === 1) && run2.mutator !== "asteroids" && run2.waveTheme !== "asteroid_gauntlet" && run2.spawned % 18 === 10 && Math.random() < 0.55 && run2.enemies.filter((x) => x.kind === "asteroid" && x.hp > 0).length < 1) {
      run2.enemies.push(mkEnemy(run2, "asteroid", rnd(40, run2.w - 40), -45, rnd(-25, 25)));
    }
    return true;
  };
  const eShotSpd = (run2, base) => base * (1.02 + Math.min(0.76, (run2.wave - 1) * 0.048)) * diffOf().shot * (1 + 0.16 * (run2.threatLv || 0));
  const eShoot = (run2, x, y, ang, spd, dmg, extra) => {
    if (run2.eshots.length > 220) return;
    const dMul = run2.wave <= 3 ? 1.32 : 1.45 + Math.min(0.45, (run2.wave - 4) * 0.032);
    const sh = { x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 4.5, dmg: Math.round(dmg * dMul) };
    if (extra) Object.assign(sh, extra);
    run2.eshots.push(sh);
  };
  const aim = (run2, x, y) => Math.atan2(run2.py - y, run2.px - x);
  // Distress Beacon: emergency Kestrel-7 flyby (works in boss fights too)
  const maybeRescue = (run2, shieldBroke) => {
    if ((run2.pas.rescue || 0) <= 0 || run2.dead || run2.hull <= 0 || run2.clearPhase) return;
    if (run2.wave - (run2.rescueWave === undefined ? -9 : run2.rescueWave) < 2) return;
    const frac = run2.hull / Math.max(1, run2.maxHull);
    if (!(frac <= 0.35 || (shieldBroke && frac < 0.65))) return;
    if (run2.kestrelUsedWave) return;
    run2.kestrelUsedWave = true;
    run2.rescueWave = run2.wave;
    run2.rescueCount = (run2.rescueCount || 0) + 1;
    run2.st.allyAssists++;
    if (run2.ally && !run2.ally.rescue) run2.ally = null;
    run2.ally = { x: run2.px, y: run2.h + 40, t: 0, dur: 5.5, fire: 0.3, pulsed: true, leaving: false, rescue: true };
    run2.kestrelBarrier = Math.max(run2.kestrelBarrier, 2);
    const R = 150;
    let cleared = 0;
    for (const sh of run2.eshots) if (dist2(sh.x, sh.y, run2.px, run2.py) < R * R) { sh.y = 9999; cleared++; }
    for (const em of run2.emissiles) if (dist2(em.x, em.y, run2.px, run2.py) < R * R) { em.dead = true; cleared++; }
    run2.eshots = run2.eshots.filter((sh) => sh.y < 9000);
    run2.parts.push({ x: run2.px, y: run2.py, vx: 0, vy: 0, life: 0.5, max: 0.5, size: R, color: "#4de3ff", kind: "ring" });
    burst(run2, run2.px, run2.py, "#4de3ff", 18, 220, 0.45, 3);
    pop(run2, run2.px, run2.py - 52, "DISTRESS BEACON!", "#4de3ff", 15);
    radioMsg(run2, "KESTREL-7", "Beacon received — emergency rescue inbound! Hang on!", "#4de3ff", 3.2);
    sfx("triangle", 500, 1500, 0.4, 0.09);
  };
  const DEATH_DUR = 2.6;
  const deathPush = (run2, p) => { if (run2.parts.length < 120) run2.parts.push(p); };
  const deathBurst = (run2, stage) => {
    const x = run2.px, y = run2.py;
    const big = stage === 0 || stage === 4;
    const n = big ? 34 : 18;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = rnd(40, big ? 300 : 200);
      deathPush(run2, { x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(0.5, big ? 1.2 : 0.8), max: 1.2, size: rnd(2, big ? 7 : 5), color: ["#fff1c9", "#ffb347", "#ff6a3d", "#ff4d6d"][i % 4], kind: Math.random() < 0.35 ? "spark" : "dot" });
    }
    deathPush(run2, { x, y, vx: 0, vy: 0, life: 0.55, max: 0.55, size: big ? 120 : 70, color: "#ffe2a8", kind: "ring" });
    deathPush(run2, { x, y, vx: 0, vy: 0, life: 0.4, max: 0.4, size: big ? 70 : 40, color: "#ffffff", kind: "ring" });
    run2.shake = Math.max(run2.shake, big ? 10 : 7);
    sfx("boom", big ? 900 : 600, 50, big ? 0.9 : 0.45, big ? 0.3 : 0.18);
    if (stage === 0 || stage === 2 || stage === 4) {
      for (let k = 0; k < (stage === 4 ? 5 : 3); k++) {
        if (run2.debris.length >= 14) break;
        const a = Math.random() * TAU, s = rnd(70, 210);
        run2.debris.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, rot: Math.random() * TAU, vr: rnd(-7, 7), size: rnd(5, 11), life: rnd(1.4, 2.2) });
      }
    }
  };
  const updateDeath = (run2, rdt) => {
    run2.deathT += rdt;
    const t = run2.deathT;
    const marks = [0.3, 0.62, 0.95, 1.3];
    while (run2.deathStage < marks.length && t >= marks[run2.deathStage]) { run2.deathStage++; deathBurst(run2, run2.deathStage); }
    for (const d of run2.debris) {
      d.life -= rdt;
      d.x += d.vx * rdt; d.y += d.vy * rdt;
      d.vx *= 1 - rdt * 0.9; d.vy *= 1 - rdt * 0.9;
      d.rot += d.vr * rdt;
      if (Math.random() < 0.5) deathPush(run2, { x: d.x, y: d.y, vx: rnd(-15, 15), vy: rnd(-15, 15), life: 0.35, max: 0.35, size: rnd(1.5, 3), color: Math.random() < 0.5 ? "#ff9a3c" : "#8a8f9e", kind: "dot" });
    }
    run2.debris = run2.debris.filter((d) => d.life > 0);
    if (t >= DEATH_DUR && !run2.deathDone) {
      run2.deathDone = true;
      run2.dying = false;
      endRun(run2);
    }
  };
  const tryReactiveEmp = (run2) => {
    if (auxLv(run2, "nova") <= 0 || (run2.novaCharges || 0) <= 0 || run2.dying || run2.dead || run2.clearPhase || run2.inv > 0) return false;
    const l = auxLv(run2, "nova");
    run2.novaCharges = Math.max(0, (run2.novaCharges || 0) - 1);
    const R = (l >= 5 ? 215 : l >= 4 ? 185 : l >= 2 ? 165 : 145) * (run2.ship === "bastion" ? 1.15 : 1) * (1 + 0.15 * (save.tech.dronesyn || 0));
    run2.novas.push({ r: R, t: 0.45 });
    run2.inv = Math.max(run2.inv, 0.45);
    const R2 = R * R;
    run2.eshots = run2.eshots.filter((s) => dist2(run2.px, run2.py, s.x, s.y) > R2);
    for (const em of run2.emissiles) { if (dist2(run2.px, run2.py, em.x, em.y) <= R2) { em.hp = 0; em.dead = true; burst(run2, em.x, em.y, "#4de3ff", 4, 110, 0.25, 2.5); } }
    for (const mn of run2.mines) { if (dist2(run2.px, run2.py, mn.x, mn.y) <= R2) { mn.life = 0; burst(run2, mn.x, mn.y, "#4de3ff", 4, 100, 0.25, 2.5); } }
    const dmg = 30 * (1 + (l >= 3 ? 0.5 : 0) + (l >= 5 ? 0.6 : 0)) * run2.blastMul;
    for (const e of run2.enemies) if (isTargetable(e) && dist2(run2.px, run2.py, e.x, e.y) < (R + e.r) * (R + e.r)) damageEnemy(run2, e, dmg * (1 + 0.08 * tsum("fire", "fire2", "fire3")), false);
    pop(run2, run2.px, run2.py - 42, run2.novaCharges > 0 ? "EMP SAVE! (" + run2.novaCharges + " LEFT)" : "EMP SAVE! (SPENT)", "#4de3ff", 14);
    run2.shake = Math.max(run2.shake, 2.2);
    sfx("sine", 140, 960, 0.42, 0.13);
    return true;
  };
  const hurtPlayer = (run2, dmg) => {
    if (run2.inv > 0 || run2.dead) return;
    if (tryReactiveEmp(run2)) return;
    if (run2.pu.emp > 0) {
      run2.pu.emp = 0;
      const R = 175;
      const R2 = R * R;
      run2.novas.push({ r: R, t: 0.45 });
      run2.inv = Math.max(run2.inv, 0.55);
      run2.eshots = run2.eshots.filter((sh) => dist2(run2.px, run2.py, sh.x, sh.y) > R2);
      for (const em of run2.emissiles) { if (dist2(run2.px, run2.py, em.x, em.y) <= R2) { em.hp = 0; em.dead = true; burst(run2, em.x, em.y, "#38bdf8", 4, 110, 0.25, 2.5); } }
      for (const mn of run2.mines) { if (dist2(run2.px, run2.py, mn.x, mn.y) <= R2) { mn.life = 0; burst(run2, mn.x, mn.y, "#38bdf8", 4, 100, 0.25, 2.5); } }
      const empDmg = 32 * run2.blastMul * (1 + 0.08 * tsum("fire", "fire2", "fire3"));
      for (const e of run2.enemies) if (isTargetable(e) && dist2(run2.px, run2.py, e.x, e.y) < (R + e.r) * (R + e.r)) damageEnemy(run2, e, empDmg, false);
      pop(run2, run2.px, run2.py - 42, "EMP DISCHARGE!", "#38bdf8", 14);
      run2.shake = Math.max(run2.shake, 2.4);
      sfx("sine", 140, 980, 0.42, 0.13);
      return;
    }
    dmg = Math.max(1, Math.round(dmg * diffOf().dmg));
    if (run2.pu.aegis > 0 && run2.aegisCharges > 0) {
      run2.aegisCharges--;
      run2.inv = 0.45;
      run2.parts.push({ x: run2.px, y: run2.py, vx: 0, vy: 0, life: 0.32, max: 0.32, size: 48, color: "#4de3ff", kind: "ring" });
      pop(run2, run2.px, run2.py - 38, run2.aegisCharges > 0 ? "AEGIS WARD (" + run2.aegisCharges + " LEFT)" : "AEGIS BROKEN", "#4de3ff", 12);
      sfx("sine", 1300, 750, 0.16, 0.08);
      if (run2.aegisCharges <= 0) { run2.pu.aegis = 0; if (run2.activeBuff === "aegis") run2.activeBuff = null; }
      return;
    }
    if (run2.kestrelBarrier > 0) {
      run2.kestrelBarrier--;
      run2.inv = 0.55;
      run2.parts.push({ x: run2.px, y: run2.py, vx: 0, vy: 0, life: 0.35, max: 0.35, size: 52, color: "#4de3ff", kind: "ring" });
      /* quiet */
      sfx("sine", 1400, 900, 0.16, 0.08);
      return;
    }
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
    maybeRescue(run2, hadShield && run2.shield <= 0);
    run2.inv = 0.72;
    run2.regenDelay = 5.8;
    run2.shake = Math.max(run2.shake, d > 0 ? 7 : 3.5);
    burst(run2, run2.px, run2.py, "#ff4d6d", 14, 160, 0.4, 3);
    sfx("boom", 500, 90, 0.35, 0.2);
    if (run2.hull <= 0) {
      run2.hull = 0;
      run2.dead = true;
      run2.dying = true;
      run2.deathT = 0;
      run2.deathStage = 0;
      clearMissileQueue(run2); // v0.19.2
      run2.debris = [];
      run2.drag = null;
      run2.ionBeams = [];
      burst(run2, run2.px, run2.py, "#ffb347", 50, 280, 1.2, 6);
      run2.parts.push({ x: run2.px, y: run2.py, vx: 0, vy: 0, life: 0.6, max: 0.6, size: 90, color: "#ffffff", kind: "ring" });
      run2.shake = Math.max(run2.shake, 10);
      sfx("boom", 1200, 40, 1.3, 0.4);
      deathBurst(run2, 0);
      // Game Over is shown after the ~2.6s death animation (see updateDeath).
    }
  };
  const beamLine = (run2, tl, dmg, r) => {
    for (let d = 0; d < 1200; d += 34) {
      const bx = tl.x + Math.cos(tl.ang) * d, by = tl.y + Math.sin(tl.ang) * d;
      if (bx < -20 || bx > run2.w + 20 || by > run2.h + 20 || by < -20) break;
      run2.eshots.push({ x: bx, y: by, vx: Math.cos(tl.ang) * 230 * diffOf().shot, vy: Math.sin(tl.ang) * 230 * diffOf().shot, r: 6, dmg: dmg });
    }
    run2.shake = Math.max(run2.shake, 3);
    sfx("sawtooth", 600, 80, 0.4, 0.14);
  };
  const updateTeles = (run2, dt) => {
    for (const tl of run2.tele) {
      if (tl.follow && tl.follow.hp > 0) { tl.x = tl.follow.x + (tl.ox || 0); tl.y = tl.follow.y + (tl.oy || 0); }
      tl.t -= dt;
      if (tl.track && tl.t > tl.lock) tl.ang = aim(run2, tl.x, tl.y);
      if (tl.t <= 0 && !tl.fired) {
        tl.fired = true;
        if (tl.sweep || tl.railWarn) {
          // sweep beam / v0.31 deck-rail warning: visual only, the salvo is fired by the carrier
        } else if (tl.lance) {
          // fast piercing lance: a burst of quick bolts along the sightline
          for (let k = 0; k < 3; k++) run2.eshots.push({ x: tl.x, y: tl.y, vx: Math.cos(tl.ang) * (620 + k * 40) * diffOf().shot, vy: Math.sin(tl.ang) * (620 + k * 40) * diffOf().shot, r: 6, dmg: 20 });
          sfx("sawtooth", 1400, 200, 0.3, 0.1);
        } else beamLine(run2, tl, 22, 7);
      }
    }
    run2.tele = run2.tele.filter((tl) => tl.sweep ? true : tl.t > -0.12);
  };
  const PHASE_CALL = {
    dread: ["", "PHASE 2 \u2014 SWEEP EMITTER DEPLOYED", "PHASE 3 \u2014 SIEGE OVERLOAD"],
    hive: ["", "PHASE 2 \u2014 STRAFE DASH & SPORE WALL", "PHASE 3 \u2014 SWARM OVERLOAD"],
    prism: ["", "PHASE 2 \u2014 ROTATING PRISM WHEEL", "PHASE 3 \u2014 CRYSTAL OVERLOAD"],
    leviathan: ["", "PHASE 2 \u2014 PLASMA CURTAIN GATES", "PHASE 3 \u2014 SINGULARITY OVERLOAD"],
    tempest: ["", "PHASE 2 \u2014 PINCER SQUADRONS, WING-BLADES & MISSILES", "PHASE 3 \u2014 VALKYRIE OVERLOAD"]
  };
  const PHASE_SUB = {
    dread: ["", "Left pod unlocked — destroy it to stop the sweep beam", "Alternating sweep, mortars & broadsides"],
    hive: ["", "Shoot gaps in spore walls; weave between aimed needles", "Bio-helix bursts + dashes + swarm pods"],
    prism: ["", "Stay inside the wide rotating safe corridors", "4-arm prism wheel & twin cross-lances"],
    leviathan: ["", "Thread the wide curtain gates; shoot void mines", "Offset gravity wells & alternating curtains"],
    tempest: ["Squadrons launch from the glowing bays \u2014 thin them out, dodge the deck rails", "Shoot down tracking missiles; slip through the deck-rail gap", "Squadrons, deck rails, blade corridors & missiles"]
  };
  const mortar = (run2, x, y, tx, ty, t, fromPod) => { run2.mortars.push({ x, y, sx: x, sy: y, tx, ty, t, T: t, fromPod: !!fromPod }); };
  const spawnEMissile = (run2, x, y, ang, spd, dmg) => {
    if (run2.emissiles.length >= 16) return;
    spd *= diffOf().shot;
    run2.emissiles.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, spd, dmg: dmg || 18, hp: 14, r: 7, life: 3.4, trail: 0 });
  };
  const detonateMine = (run2, m) => {
    if (m.detonated) return; m.detonated = true;
    burst(run2, m.x, m.y, m.amber ? "#ffaa22" : "#b6ff4d", 10, 150, 0.35, 3);
    run2.parts.push({ x: m.x, y: m.y, vx: 0, vy: 0, life: 0.25, max: 0.25, size: 36, color: m.amber ? "#ffaa22" : "#b6ff4d", kind: "ring" });
    for (let k = 0; k < 8; k++) eShoot(run2, m.x, m.y, k * TAU / 8 + 0.2, eShotSpd(run2, 165), 11);
    sfx("boom", 380, 90, 0.22, 0.08);
  };
  const updateHazards = (run2, dt) => {
    for (const m of run2.mortars) {
      m.t -= dt;
      const k = 1 - Math.max(0, m.t) / m.T;
      m.x = m.sx + (m.tx - m.sx) * k; m.y = m.sy + (m.ty - m.sy) * k;
      if (m.t <= 0 && !m.done) {
        m.done = true;
        burst(run2, m.tx, m.ty, "#ffb347", 14, 180, 0.45, 4);
        run2.parts.push({ x: m.tx, y: m.ty, vx: 0, vy: 0, life: 0.3, max: 0.3, size: 46, color: "#ffb347", kind: "ring" });
        const pellets = m.cluster ? 5 : 6;
        const baseAng = Math.random() * TAU;
        for (let q = 0; q < pellets; q++) eShoot(run2, m.tx, m.ty, baseAng + q * TAU / pellets, eShotSpd(run2, m.cluster ? 165 : 155), m.cluster ? 10 : 11);
        if (dist2(m.tx, m.ty, run2.px, run2.py) < (m.cluster ? 38 * 38 : 46 * 46)) hurtPlayer(run2, m.cluster ? 15 : 22);
        sfx("boom", 400, 80, 0.3, 0.12);
      }
    }
    run2.mortars = run2.mortars.filter((m) => !m.done);
    for (const m of run2.mines) {
      m.life -= dt;
      m.arm = Math.max(0, (m.arm || 0) - dt);
      if (m.vx) m.x = clamp(m.x + m.vx * dt, 16, run2.w - 16);
      if (m.vy) m.y += m.vy * dt;
      if (m.y > run2.h + 26) { m.life = 0; continue; }
      if (m.arm <= 0) {
        const d2 = dist2(m.x, m.y, run2.px, run2.py);
        if (d2 < (m.r + run2.hitR + 6) * (m.r + run2.hitR + 6)) { hurtPlayer(run2, 18); m.life = 0; detonateMine(run2, m); }
        else if (m.prox) {
          const pr = m.proxR || 86;
          if (!m.fusing && d2 < pr * pr) { m.fusing = true; m.fuse = 0.65; sfx("sine", 780, 1220, 0.14, 0.04); }
          if (m.fusing) { m.fuse -= dt; if (m.fuse <= 0) { m.life = 0; detonateMine(run2, m); } }
          else if (m.life <= 0) { detonateMine(run2, m); }
        } else if (m.shrapnel && (d2 < 52 * 52 || m.life <= 0)) { m.life = 0; detonateMine(run2, m); }
      }
    }
    run2.mines = run2.mines.filter((m) => m.life > 0 && !m.detonated && (m.hp === undefined || m.hp > 0));
    // v0.30 Snappier miniboss hazard loops (works on mutator waves, Team-Ups, and Overdrive)
    const solarEmitter = run2.enemies.find((e) => e.hp > 0 && e.kind === "msolar" && !isEntryInvuln(e));
    if (solarEmitter && !run2.clearPhase && run2.mutator !== "boss") {
      run2.flareCd = (run2.flareCd === undefined ? 1.4 : run2.flareCd) - dt;
      if (run2.flareCd <= 0 && run2.solarFlares.length < 3) {
        run2.flareCd = Math.max(1.75, 2.85 - Math.min(0.85, run2.wave * 0.05) - (run2.threatLv || 0) * 0.12);
        const cnt = run2.wave >= 6 || (run2.threatLv || 0) >= 2 ? 2 : 1;
        for (let k = 0; k < cnt; k++) {
          const fx = k === 0 ? clamp(run2.px + rnd(-65, 65), 48, run2.w - 48) : rnd(48, run2.w - 48);
          run2.solarFlares.push({ x: fx, w: 62, t: 0, warn: 0.85, dur: 0.90, emitter: solarEmitter });
        }
        sfx("sine", 320, 680, 0.24, 0.04);
      }
    }
    for (const fl of run2.solarFlares) {
      fl.t += dt;
      if (fl.t > fl.warn && fl.t <= fl.warn + fl.dur) {
        if (Math.abs(run2.px - fl.x) < fl.w * 0.45 + run2.hitR) hurtPlayer(run2, 16);
      }
    }
    run2.solarFlares = run2.solarFlares.filter((fl) => fl.t < fl.warn + fl.dur);
    if (hasMut(run2, "nebula") && run2.envNebula) {
      for (const nb of run2.envNebula) {
        nb.x += nb.vx * dt; nb.y += nb.vy * dt;
        if (nb.x < -nb.r) nb.x = run2.w + nb.r;
        if (nb.x > run2.w + nb.r) nb.x = -nb.r;
        if (nb.y > run2.h * 0.65 + nb.r) nb.y = -nb.r * 0.6;
      }
    }
    if (hasMut(run2, "grav_wells") && run2.envWells) {
      const before = run2.envWells.length;
      for (const gw of run2.envWells) {
        gw.age = (gw.age || 0) + dt;
        if (gw.maxLife === undefined) gw.maxLife = rnd(6.5, 10.5);
        gw.x += gw.vx * dt; gw.y += gw.vy * dt; gw.ang += gw.dir * 1.8 * dt;
        const R = gw.r || 128;
        gw.gone = gw.age >= gw.maxLife || gw.x < -R - 20 || gw.x > run2.w + R + 20 || gw.y < -R - 20 || gw.y > run2.h + R + 20;
      }
      run2.envWells = run2.envWells.filter((gw) => !gw.gone);
      if (before > 0 && run2.envWells.length === 0) run2.envWellCd = rnd(1.5, 2.5);
      run2.envWellCd = (run2.envWellCd === undefined ? 0 : run2.envWellCd) - dt;
      if (run2.envWells.length < 2 && run2.envWellCd <= 0 && !run2.clearPhase) {
        run2.envWells.push(makeTransientWell(run2, run2.envWells.length));
        run2.envWellCd = run2.envWells.length >= 2 ? rnd(3.2, 5.0) : rnd(2.4, 3.8);
      }
    }
    if (hasMut(run2, "meteor_shower") && !run2.clearPhase && run2.mutator !== "boss") {
      run2.envMeteorCd = (run2.envMeteorCd === undefined ? 1.6 : run2.envMeteorCd) - dt;
      if (run2.envMeteorCd <= 0 && (run2.envMeteors || []).length < 8) {
        run2.envMeteorCd = Math.max(1.5, 2.7 - Math.min(0.8, run2.wave * 0.05));
        const fromLeft = Math.random() < 0.5;
        const sx = fromLeft ? -14 : run2.w + 14;
        const sy = rnd(30, run2.h * 0.34);
        const ang = fromLeft ? rnd(0.45, 0.92) : Math.PI - rnd(0.45, 0.92);
        const spd = rnd(260, 340);
        for (let k = 0; k < 3; k++) {
          run2.envMeteors.push({ x: sx, y: sy + k * 14, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 9, hp: 18 + run2.wave * 2, warn: 0.68 + k * 0.16, t: 0, sx, sy: sy + k * 14, ang });
        }
      }
    }
    if (run2.envMeteors && run2.envMeteors.length) {
      for (const mt of run2.envMeteors) {
        mt.t += dt;
        if (mt.t > mt.warn) {
          mt.x += mt.vx * dt; mt.y += mt.vy * dt;
          if (!run2.dying && dist2(mt.x, mt.y, run2.px, run2.py) < (mt.r + run2.hitR) * (mt.r + run2.hitR)) {
            hurtPlayer(run2, 14);
            mt.hp = 0;
            burst(run2, mt.x, mt.y, "#ffb347", 8, 150, 0.28, 3);
          }
          for (const ps of run2.pshots) {
            if (mt.hp > 0 && dist2(ps.x, ps.y, mt.x, mt.y) < (mt.r + ps.r + 2) * (mt.r + ps.r + 2)) {
              mt.hp -= ps.dmg;
              if (ps.primary !== "cannon" && ps.pierce <= 0) ps.y = -999;
              if (mt.hp <= 0) {
                dropScrap(run2, mt.x, mt.y, 4);
                run2.score += 35 * diffOf().reward;
                burst(run2, mt.x, mt.y, "#ffd24c", 9, 160, 0.3, 3.2);
              }
            }
          }
        }
      }
      run2.envMeteors = run2.envMeteors.filter((mt) => mt.hp > 0 && mt.x > -40 && mt.x < run2.w + 40 && mt.y < run2.h + 40);
    }
    if (hasMut(run2, "minefield") && !run2.clearPhase && run2.mutator !== "boss") {
      run2.mineDriftCd = (run2.mineDriftCd === undefined ? 1.8 : run2.mineDriftCd) - dt;
      if (run2.mineDriftCd <= 0 && run2.mines.length < 14) {
        run2.mineDriftCd = Math.max(1.15, 2.05 - Math.min(0.65, run2.wave * 0.04));
        run2.mines.push({ x: rnd(32, run2.w - 32), y: -16, vx: rnd(-18, 18), vy: rnd(56, 86), r: 12, hp: 16 + run2.wave * 2, life: 13, arm: 0.35, shrapnel: true, prox: true, proxR: 88, amber: true });
      }
    }
    const prismEmitter = run2.enemies.find((e) => e.hp > 0 && e.kind === "mprism" && !isEntryInvuln(e));
    if (prismEmitter && !run2.clearPhase && run2.mutator !== "boss") {
      run2.laserGridCd = (run2.laserGridCd === undefined ? 1.4 : run2.laserGridCd) - dt;
      if (run2.laserGridCd <= 0 && run2.orbitalLasers.length < 3) {
        run2.laserGridCd = Math.max(1.5, 2.5 - Math.min(0.75, run2.wave * 0.05) - (run2.threatLv || 0) * 0.12);
        const diag = Math.random() < 0.45;
        if (diag) {
          const fromL = Math.random() < 0.5;
          const y1 = rnd(run2.h * 0.22, run2.h * 0.58);
          const y2 = rnd(run2.h * 0.42, run2.h * 0.84);
          run2.orbitalLasers.push({ x1: fromL ? 0 : run2.w, y1, x2: fromL ? run2.w : 0, y2, t: 0, warn: 0.82, dur: 0.42, w: 10, emitter: prismEmitter });
        } else {
          const gy = clamp(run2.py + rnd(-75, 45), run2.h * 0.32, run2.h * 0.84);
          run2.orbitalLasers.push({ x1: 0, y1: gy, x2: run2.w, y2: gy, t: 0, warn: 0.82, dur: 0.42, w: 10, emitter: prismEmitter });
        }
        sfx("sine", 980, 1480, 0.16, 0.035);
      }
    }
    if (run2.noGoZones && run2.noGoZones.length) {
      for (const z of run2.noGoZones) {
        z.t += dt;
        if (z.t > z.warn) {
          z.x += z.vx * dt;
          z.y += z.vy * dt;
          if (z.x < z.r * 0.65 && z.vx < 0) z.vx = -z.vx;
          if (z.x > run2.w - z.r * 0.65 && z.vx > 0) z.vx = -z.vx;
          if (z.y < run2.h * 0.26 && z.vy < 0) z.vy = -z.vy;
          if (z.y > run2.h * 0.88 && z.vy > 0) z.vy = -z.vy;
          if (z.t <= z.warn + z.dur && !run2.dying && !run2.clearPhase && !(run2.intro > 0)) {
            const hr = z.r - 4 + run2.hitR;
            if (dist2(run2.px, run2.py, z.x, z.y) < hr * hr) hurtPlayer(run2, 14);
          }
        }
      }
      run2.noGoZones = run2.noGoZones.filter((z) => z.t < z.warn + z.dur + 0.35);
    }
    for (const ol of run2.orbitalLasers) {
      ol.t += dt;
      if (ol.t > ol.warn && ol.t <= ol.warn + ol.dur) {
        const ldx = ol.x2 - ol.x1, ldy = ol.y2 - ol.y1;
        const l2 = ldx * ldx + ldy * ldy || 1;
        const proj = clamp(((run2.px - ol.x1) * ldx + (run2.py - ol.y1) * ldy) / l2, 0, 1);
        const cx = ol.x1 + proj * ldx, cy = ol.y1 + proj * ldy;
        if (dist2(run2.px, run2.py, cx, cy) < (ol.w * 0.5 + run2.hitR) * (ol.w * 0.5 + run2.hitR)) hurtPlayer(run2, 16);
      }
    }
    run2.orbitalLasers = run2.orbitalLasers.filter((ol) => ol.t < ol.warn + ol.dur);
    // v0.23 Volatile enemy death-bursts (telegraphed 0.28s crimson flash -> dodgeable radial bullet ring)
    for (const db of run2.deathBursts) {
      db.t += dt;
      if (db.t >= db.dur && !db.done) {
        db.done = true;
        for (let k = 0; k < db.count; k++) {
          const a = db.ang0 + (k * TAU) / db.count;
          eShoot(run2, db.x, db.y, a, db.spd, 11);
        }
        burst(run2, db.x, db.y, "#ff5d3d", 14, 175, 0.4, 3.2);
        sfx("boom", 320, 95, 0.2, 0.06);
      }
    }
    run2.deathBursts = run2.deathBursts.filter((db) => !db.done);
    // Exploding tracking enemy missiles (shootable!)
    for (const em of run2.emissiles) {
      em.life -= dt; em.trail -= dt;
      const cur = Math.atan2(em.vy, em.vx);
      const want = Math.atan2(run2.py - em.y, run2.px - em.x);
      let diff = want - cur;
      while (diff > Math.PI) diff -= TAU; while (diff < -Math.PI) diff += TAU;
      const na = cur + clamp(diff, -1.7 * dt, 1.7 * dt);
      em.vx = Math.cos(na) * em.spd; em.vy = Math.sin(na) * em.spd;
      em.x += em.vx * dt; em.y += em.vy * dt;
      if (em.trail <= 0 && run2.parts.length < 80) { em.trail = 0.06; run2.parts.push({ x: em.x, y: em.y, vx: 0, vy: 0, life: 0.25, max: 0.25, size: 3, color: "#ff7b9c", kind: "dot" }); }
      const d2 = dist2(em.x, em.y, run2.px, run2.py);
      if (d2 < 34 * 34 || em.life <= 0) {
        em.dead = true;
        burst(run2, em.x, em.y, "#ff5c7a", 12, 170, 0.4, 3.5);
        run2.parts.push({ x: em.x, y: em.y, vx: 0, vy: 0, life: 0.28, max: 0.28, size: 44, color: "#ff5c7a", kind: "ring" });
        if (d2 < 46 * 46) hurtPlayer(run2, em.dmg);
        sfx("boom", 460, 90, 0.25, 0.09);
      }
    }
    run2.emissiles = run2.emissiles.filter((em) => !em.dead && em.hp > 0 && em.x > -40 && em.x < run2.w + 40 && em.y > -40 && em.y < run2.h + 40);
    // Gravity wells (pull player, curve enemy shots in eshots loop, and collapse with telegraphed burst)
    for (const gw of run2.wells) {
      gw.t += dt; gw.life -= dt;
      if (!gw.r) gw.r = gw.rad || 175;
      const dx = gw.x - run2.px, dy = gw.y - run2.py;
      const d = Math.hypot(dx, dy) || 1;
      const warnWindow = gw.collapseWarn || 1.3;
      if (gw.life <= warnWindow && !gw.warned) {
        gw.warned = true;
        /* quiet */
        sfx("sine", 180, 620, 0.35, 0.06);
      }
      if (d < gw.rad && !run2.clearPhase && !(run2.intro > 0)) {
        const pullMul = gw.life <= warnWindow ? 1.28 : 1;
        const pull = (1 - d / gw.rad) * gw.str * pullMul;
        run2.px += (dx / d) * pull * dt;
        run2.py += (dy / d) * pull * dt;
      }
      if (gw.life <= 0) {
        const cnt = gw.burstCnt || 10;
        const spd = eShotSpd(run2, 165);
        const off = rnd(0, TAU / cnt);
        for (let k = 0; k < cnt; k++) {
          eShoot(run2, gw.x, gw.y, off + k * (TAU / cnt), spd, 12, { gravCurved: true });
        }
        if (d < 50 && !run2.clearPhase && !(run2.intro > 0)) hurtPlayer(run2, 18);
        burst(run2, gw.x, gw.y, "#d8b4fe", 18, 190, 0.5, 3.6);
        run2.parts.push({ x: gw.x, y: gw.y, vx: 0, vy: 0, life: 0.45, max: 0.45, size: gw.rad * 0.65, color: "#e879f9", kind: "ring" });
        run2.shake = Math.max(run2.shake, 3.5);
        sfx("sawtooth", 220, 75, 0.32, 0.10);
      }
    }
    run2.wells = run2.wells.filter((gw) => gw.life > 0);
    // v0.22 Threat: EMP Disruptor telegraphed shockwaves
    for (const er of run2.empRings) {
      er.t += dt;
      if (er.owner && er.owner.hp > 0) { er.x = er.owner.x; er.y = er.owner.y; }
      if (!er.fired && er.t >= er.warn) {
        er.fired = true;
        const d2 = dist2(er.x, er.y, run2.px, run2.py);
        if (d2 < er.r * er.r && !run2.clearPhase && !(run2.intro > 0)) {
          const drain = Math.min(run2.shield, 22);
          run2.shield = Math.max(0, run2.shield - drain);
          run2.regenDelay = Math.max(run2.regenDelay, 2.2);
          run2.shieldFlash = 0.25;
          run2.empSlowT = 1.4;
          pop(run2, run2.px, run2.py - 32, "EMP DISRUPTED!", "#c084fc", 13);
          sfx("sawtooth", 420, 140, 0.25, 0.08);
        }
        run2.parts.push({ x: er.x, y: er.y, vx: 0, vy: 0, life: 0.38, max: 0.38, size: er.r, color: "#c084fc", kind: "ring" });
        burst(run2, er.x, er.y, "#c084fc", 10, 140, 0.35, 2.8);
      }
    }
    run2.empRings = run2.empRings.filter((er) => !er.fired);
    // v0.22 Boss 2 Cell Overload Bolts (player -> rotating shield segment shatter)
    for (const cb of run2.cellBolts) {
      cb.t += dt;
      const b = run2.boss;
      if (!b || b.hp <= 0 || b.btype !== "hive") { cb.done = true; continue; }
      const dx = b.x - cb.x, dy = b.y - cb.y;
      const d = Math.hypot(dx, dy) || 1;
      const spd = 760;
      cb.x += (dx / d) * spd * dt;
      cb.y += (dy / d) * spd * dt;
      if (run2.parts.length < 85 && Math.random() < 0.7) {
        run2.parts.push({ x: cb.x, y: cb.y, vx: rnd(-35, 35), vy: rnd(-35, 35), life: 0.22, max: 0.22, size: 3.2, color: "#5dffc2", kind: "dot" });
      }
      if (d < 66 || cb.t > 1.2) {
        cb.done = true;
        const maxS = b.shieldMaxSegs || 3;
        if (b.carapaceExposed > 0) {
          const bonus = Math.round(b.maxHp * 0.04);
          b.hp = Math.max(1, b.hp - bonus);
          b.flash = 0.16;
          run2.st.damageDealt += bonus;
          pop(run2, b.x, b.y + 52, "OVERLOAD -" + bonus, "#ffd24c", 14);
        } else {
          b.shieldSegs = Math.max(0, (b.shieldSegs !== undefined ? b.shieldSegs : maxS) - 1);
          b.carapaceCells = maxS - b.shieldSegs;
          const segDmg = Math.round(b.maxHp * 0.035);
          b.hp = Math.max(1, b.hp - segDmg);
          b.flash = 0.18;
          run2.st.damageDealt += segDmg;
          burst(run2, cb.x, cb.y, "#5dffc2", 16, 180, 0.45, 3.6);
          run2.parts.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 0.4, max: 0.4, size: 88, color: "#5dffc2", kind: "ring" });
          run2.shake = Math.max(run2.shake, 3.5);
          if (b.shieldSegs <= 0) {
            b.carapace = false;
            b.carapaceCells = 0;
            b.carapaceExposed = 7.5;
            const bonusDmg = Math.round(b.maxHp * 0.06);
            b.hp = Math.max(1, b.hp - bonusDmg);
            run2.st.damageDealt += bonusDmg;
            run2.eshots = run2.eshots.filter((sh) => dist2(sh.x, sh.y, run2.px, run2.py) > 220 * 220);
            run2.parts.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 0.55, max: 0.55, size: 125, color: "#ffd24c", kind: "ring" });
            burst(run2, b.x, b.y, "#ffd24c", 24, 230, 0.65, 4.2);
            pop(run2, b.x, b.y + 54, "SHIELD BROKEN! -" + (segDmg + bonusDmg), "#ffd24c", 15);
            pop(run2, run2.px, run2.py - 42, "CORE EXPOSED!", "#5dffc2", 14);
            run2.shake = Math.max(run2.shake, 6);
            sfx("sawtooth", 300, 1250, 0.45, 0.14);
          } else {
            pop(run2, b.x, b.y + 54, "SHIELD " + b.shieldSegs + "/" + maxS + "!", "#5dffc2", 14);
            sfx("triangle", 820, 1520, 0.24, 0.10);
          }
        }
      }
    }
    run2.cellBolts = run2.cellBolts.filter((cb) => !cb.done);
    // Fair Rotating Prism Beams (guaranteed wide safe corridors!)
    for (const rb of run2.rotBeams) {
      rb.t += dt;
      if (rb.follow && rb.follow.hp > 0) { rb.x = rb.follow.x; rb.y = rb.follow.y; }
      if (rb.t > rb.warn) {
        if (rb.revAt && !rb.reved && rb.t >= rb.warn + rb.revAt) {
          rb.reved = true;
          rb.rotSpd = -rb.rotSpd * 1.08;
          /* quiet */
          sfx("sine", 1400, 700, 0.2, 0.04);
        }
        rb.ang += rb.rotSpd * dt;
        for (let k = 0; k < rb.arms; k++) {
          const a = rb.ang + k * TAU / rb.arms;
          const vx = Math.cos(a), vy = Math.sin(a);
          const rx = run2.px - rb.x, ry = run2.py - rb.y;
          const along = rx * vx + ry * vy;
          const perp = Math.abs(rx * vy - ry * vx);
          if (along > 24 && perp < rb.w / 2 + run2.hitR) hurtPlayer(run2, 18);
        }
      }
      if (rb.t >= rb.warn + rb.dur) rb.dead = true;
    }
    run2.rotBeams = run2.rotBeams.filter((rb) => !rb.dead);
    // Vex Holo-Decoys
    for (const dc of run2.vexDecoys) {
      dc.life -= dt; dc.fire -= dt / diffOf().fire;
      dc.x += dc.vx * dt; dc.y += Math.sin(dc.life * 4) * 18 * dt;
      dc.x = clamp(dc.x, 30, run2.w - 30);
      if (dc.fire <= 0) { dc.fire = 0.85; eShoot(run2, dc.x, dc.y + 10, aim(run2, dc.x, dc.y), eShotSpd(run2, 245), 11); }
    }
    run2.vexDecoys = run2.vexDecoys.filter((dc) => dc.life > 0);
    for (const pl of run2.pdLines) pl.t -= dt;
    run2.pdLines = run2.pdLines.filter((pl) => pl.t > 0);
  };
  // v0.31 Tempest Carrier squadrons: concerted formations launched from the hangar bays.
  const SQUAD_FORMS = {
    v: [[0, 34], [-36, 12], [36, 12], [-72, -10], [72, -10]],
    pincer: [[-104, 26], [-70, 4], [70, 4], [104, 26]],
    line: [[-78, 8], [-26, 8], [26, 8], [78, 8]]
  };
  const squadAliveCount = (run2) => run2.enemies.filter((o) => o.squad && o.hp > 0).length;
  const launchCarrierSquadron = (run2, b, phase) => {
    const cap = phase === 3 ? 8 : phase === 2 ? 8 : 5;
    b.sqSeq = (b.sqSeq || 0) + 1;
    const names = phase === 1 ? ["v", "line", "v"] : ["pincer", "v", "line"];
    const form = names[b.sqSeq % names.length];
    const slots = SQUAD_FORMS[form];
    if (squadAliveCount(run2) + slots.length > cap) return false;
    b.squadId = (b.squadId || 0) + 1;
    const anchorX = form === "pincer" ? run2.w * 0.5 : clamp(b.x, 110, run2.w - 110);
    slots.forEach((sl, i) => {
      const side = sl[0] < 0 ? -1 : sl[0] > 0 ? 1 : (i % 2 ? 1 : -1);
      const sc = mkEnemy(run2, "sdrone", b.x + side * 40, b.y + 16, 0);
      sc.squad = true; sc.squadBoss = b; sc.squadId = b.squadId; sc.form = form;
      sc.slotOx = sl[0]; sc.slotOy = sl[1]; sc.side = side;
      sc.anchorX = anchorX; sc.squadAge = 0; sc.warpIn = 0.85; sc.sqFire = 1.6 + i * 0.05;
      sc.hp = Math.round(sc.hp * 0.85); sc.maxHp = sc.hp;
      run2.enemies.push(sc);
      burst(run2, sc.x, sc.y, "#ff8fb0", 4, 80, 0.25, 2.4);
    });
    b.bayGlow = 0.9;
    pop(run2, b.x, b.y + 58, form === "v" ? "SQUADRON LAUNCH" : form === "pincer" ? "PINCER WINGS" : "ESCORT LINE", "#ff8fb0", 12);
    sfx("sawtooth", 240, 620, 0.22, 0.05);
    return true;
  };
  const fireSquadronVolley = (run2, b, phase) => {
    const live = run2.enemies.filter((o) => o.squad && o.hp > 0 && !(o.warpIn > 0) && !o.squadExit && o.y > 20 && o.y < run2.h * 0.7);
    if (!live.length) return;
    b.sqVolley = (b.sqVolley || 0) + 1;
    const pat = b.sqVolley % 3;
    const spd = eShotSpd(run2, 196);
    // Shared aim snapshot keeps the fan coherent; the +/-0.2 rad gap around the aim line stays open.
    for (const o of live) {
      if (pat === 0) {
        const a = aim(run2, o.x, o.y);
        for (const k of [-1, 1]) eShoot(run2, o.x, o.y + 10, a + k * 0.24, spd, 10, { squadShot: true });
      } else if (pat === 1) {
        // Alternating chevrons: left craft sweep right-down, right craft sweep left-down, crossing below with lanes between.
        const dir = o.side || 1;
        eShoot(run2, o.x, o.y + 10, Math.PI / 2 - dir * 0.34, spd * 0.92, 10, { squadShot: true });
        if (phase >= 2) eShoot(run2, o.x, o.y + 10, Math.PI / 2 - dir * 0.12, spd * 0.92, 10, { squadShot: true });
      } else {
        // Curtain: straight-down shots from each craft, gaps sit between formation slots.
        eShoot(run2, o.x, o.y + 10, Math.PI / 2, spd * 0.86, 10, { squadShot: true });
        if (phase === 3) eShoot(run2, o.x, o.y + 10, Math.PI / 2 + (o.side || 1) * 0.2, spd * 0.8, 10, { squadShot: true });
      }
    }
    if (run2.parts.length < 90) for (const o of live) run2.parts.push({ x: o.x, y: o.y + 10, vx: 0, vy: 0, life: 0.18, max: 0.18, size: 16, color: "#ffb3c8", kind: "ring" });
  };
  const updateSquadronCraft = (run2, e, edt) => {
    const b = e.squadBoss;
    e.squadAge = (e.squadAge || 0) + edt;
    if (!b || b.hp <= 0 || run2.boss !== b) {
      e.squadExit = true;
    }
    if (e.squadExit || e.squadAge > 11.5) {
      e.squadExit = true;
      e.y += 190 * edt;
      e.x += (e.side || 1) * 40 * edt;
      if (e.y > run2.h + 40) e.hp = 0;
      return;
    }
    const ax = clamp((e.anchorX || run2.w * 0.5) + Math.sin(e.squadAge * 0.7 + e.squadId) * 26, 100, run2.w - 100);
    const tx = clamp(ax + e.slotOx, 20, run2.w - 20);
    const ty = clamp(b.y + 78 + e.slotOy + Math.sin(e.squadAge * 1.6) * 6, 60, run2.h * 0.46);
    const k = Math.min(1, edt * (e.warpIn > 0 ? 3.2 : 4.4));
    e.x += (tx - e.x) * k;
    e.y += (ty - e.y) * k;
  };
  const updateBoss = (run2, b, dt) => {
    if (b.phaseArmorT > 0) b.phaseArmorT = Math.max(0, b.phaseArmorT - dt);
    const frac = b.hp / b.maxHp;
    const phase = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
    const oc = hasThreat(run2, "overclocked_command");
    const mkb = (1 + 0.14 * (run2.bossMk - 1)) * (oc ? 1.08 : 1);
    const mkCad = Math.pow(0.88, run2.bossMk - 1) * 0.94 * (oc ? 0.86 : 1);
    if (b.btype === "hive") b.shieldAng = (b.shieldAng || 0) + dt * (0.95 + phase * 0.22);
    // Threat: Missile Barrage — Sector Bosses weave homing micro-missiles periodically
    if (hasThreat(run2, "missile_barrage") && b.state !== "in") {
      b.threatMisCd = (b.threatMisCd === undefined ? 3.2 : b.threatMisCd) - dt / diffOf().fire;
      if (b.threatMisCd <= 0) {
        b.threatMisCd = (phase === 3 ? 3.2 : 4.2) * mkCad;
        const cnt = phase === 3 ? 2 : 1;
        for (let k = 0; k < cnt; k++) {
          const sd = cnt === 1 ? (Math.random() < 0.5 ? -1 : 1) : (k === 0 ? -1 : 1);
          spawnEMissile(run2, b.x + sd * 36, b.y + 18, Math.PI / 2 + sd * 0.4, 175 * mkb, 14);
        }
      }
    }
    if (phase !== run2.bossPhase) {
      run2.bossPhase = phase;
      run2.banner = PHASE_CALL[b.btype][phase - 1];
      run2.bannerSub = PHASE_SUB[b.btype][phase - 1];
      run2.bannerT = 2.2;
      run2.tele = []; run2.rotBeams = [];
      b.railPending = null;
      b.fire = 1.1; b.fire2 = 1.6; b.fire3 = 2.0; b.fire4 = 2.2; b.sweepT = 0; b.sweeping = false; b.burstLeft = 0; b.seq = 0;
      run2.teleCd = 1.3;
      if (b.btype === "dread" && phase >= 2) {
        const sp = run2.enemies.find((o) => o.kind === "turret" && o.role === "sweep" && !o.wreck);
        if (sp && !sp.active) {
          sp.active = true;
          /* quiet */
          burst(run2, sp.x, sp.y, "#ff5d73", 10, 120, 0.35, 3);
          run2.parts.push({ x: sp.x, y: sp.y, vx: 0, vy: 0, life: 0.42, max: 0.42, size: 40, color: "#ff5d73", kind: "ring" }); // v0.18 deploy ring
        }
      }
      if (b.btype === "hive" && phase >= 2) {
        b.carapace = true;
        b.carapaceCells = 0;
        b.carapaceExposed = 0;
        b.shieldMaxSegs = phase === 3 ? 4 : 3;
        b.shieldSegs = b.shieldMaxSegs;
        pop(run2, b.x, b.y + 52, (phase === 2 ? "SHIELD MATRIX ONLINE " : "SHIELD OVERCHARGED ") + b.shieldSegs + "/" + b.shieldMaxSegs + "!", "#5dffc2", 14);
        if (phase === 2) radioMsg(run2, "TACTICAL", "Hive Sovereign raised its rotating shield — collect Power Cells to shatter it!", "#5dffc2", 4.0);
        spawnBioCell(run2, clamp(b.x + rnd(-55, 55), 40, run2.w - 40), b.y + 38);
      }
      sfx("boss_roar", 130, 52, 0.55, 0.18);
    }
    if (b.y < 125 && b.state === "in") { b.y += 65 * dt; if (b.y >= 125) b.state = "fight"; return; }
    const hpFrac = b.hp / Math.max(1, b.maxHp);
    const desp = hpFrac <= 0.18;
    if (desp && !b.despAnnounced) {
      b.despAnnounced = true;
      pop(run2, b.x, b.y + 56, "⚡ FINAL OVERLOAD!", "#ff5d73", 15);
      sfx("boss_roar", 170, 72, 0.4, 0.14);
    }
    const spd = eShotSpd(run2, 178 + Math.min(40, run2.wave * 2.5)) * mkb;
    const useP1 = phase === 1 || phase === 3;
    const useP2 = phase === 2 || phase === 3;
    const fast = (desp ? 0.58 : phase === 3 ? 0.72 : 1) * mkCad;
        const clampLowerArc = (ang, pad = 0.08 * Math.PI) => {
      let a = ((ang % TAU) + TAU) % TAU;
      if (a > Math.PI) a = a > 1.5 * Math.PI ? pad : Math.PI - pad;
      return clamp(a, pad, Math.PI - pad);
    };
    // v0.23 Relentless Low-HP Boss Bullet Hell layer (Phase 3 + <18% HP desperation surge)
    if (phase === 3 && b.state !== "blink" && !b.sweeping && !(b.btype === "prism" && run2.rotBeams.length > 0)) {
      b.bhCd = (b.bhCd === undefined ? 0.85 : b.bhCd) - dt / diffOf().fire;
      if (b.bhCd <= 0) {
        b.bhCd = (desp ? 0.52 : 0.78) * mkCad * (b.btype === "prism" ? 1.25 : 1);
        b.bhSeq = (b.bhSeq || 0) + 1;
        b.bhAng = (b.bhAng || 0) + (desp ? 0.36 : 0.44);
        if (b.btype === "prism") {
          // v0.25 Prism Sentinel: restrict low-HP bullet hell to lower 180° hemisphere below boss
          const arms = desp ? 8 : 6;
          const gapAng = clampLowerArc(aim(run2, b.x, b.y) + (b.bhSeq % 2 === 0 ? 0.38 : -0.38));
          const sweepOff = Math.sin(b.bhAng) * 0.14;
          for (let k = 0; k < arms; k++) {
            const a = clampLowerArc(0.10 * Math.PI + (k / Math.max(1, arms - 1)) * 0.80 * Math.PI + sweepOff);
            if (Math.abs(a - gapAng) < 0.24) continue;
            eShoot(run2, b.x, b.y + 10, a, spd * (desp ? 0.86 : 0.80), 11);
          }
        } else if (b.bhSeq % 3 === 0) {
          // Staggered radial curtain with a readable safe gap toward player flank
          const arms = desp ? 12 : 10;
          const gapAng = aim(run2, b.x, b.y) + (b.bhSeq % 2 === 0 ? 0.42 : -0.42);
          for (let k = 0; k < arms; k++) {
            const a = b.bhAng + (k * TAU) / arms;
            let diff = Math.abs(((a - gapAng + Math.PI * 3) % TAU) - Math.PI);
            if (diff < 0.28) continue;
            eShoot(run2, b.x, b.y + 10, a, spd * (desp ? 0.88 : 0.82), 11);
          }
        } else {
          // Alternating twin-spiral curtain + aimed desperation darts
          const arms = desp ? 6 : 4;
          for (let k = 0; k < arms; k++) {
            eShoot(run2, b.x, b.y + 8, b.bhAng + (k * TAU) / arms, spd * 0.85, 11);
          }
          if (desp && b.bhSeq % 2 === 0) {
            const pa = aim(run2, b.x, b.y);
            for (let k = -1; k <= 1; k++) eShoot(run2, b.x, b.y + 12, pa + k * 0.16, spd * 1.02, 11);
          }
        }
      }
    }
    b.spin += dt * (0.55 + phase * 0.2);
    if (b.btype === "dread") {
      // Boss 1: Ironclad Dreadnought — Figure-8 siege patrol + periodic forward siege press
      b.siegeCd = (b.siegeCd === undefined ? 8.5 : b.siegeCd) - dt;
      if (!b.sweeping && !b.siegePress && b.siegeCd <= 0) {
        b.siegePress = true; b.siegeT = 0; b.siegeCd = phase === 3 ? 9.5 : 11.5;
        /* quiet */
      }
      const figSpd = (phase === 3 ? 0.78 : 0.62) * (b.sweeping ? 0.22 : 1);
      b.figT = (b.figT || 0) + dt * figSpd;
      const targetX = clamp(run2.w * 0.5 + Math.sin(b.figT) * (run2.w * 0.5 - 106), 104, run2.w - 104);
      let targetY = 122 + Math.sin(b.figT * 2) * 28;
      if (b.siegePress) {
        b.siegeT += dt;
        const k = Math.sin(Math.min(1, b.siegeT / 4.2) * Math.PI);
        targetY = 122 + k * (run2.h * 0.20);
        if (b.siegeT >= 4.2) b.siegePress = false;
      }
      b.x += (targetX - b.x) * Math.min(1, dt * 3.2);
      b.y += (targetY - b.y) * Math.min(1, dt * 2.6);

      // Right Wing Pod (Mortar Launcher) unlocks 2.0s AFTER Dreadnought settles into combat
      b.fightT = (b.fightT || 0) + dt;
      const mortarPod = run2.enemies.find((o) => o.kind === "turret" && o.role === "mortar" && !o.wreck && o.hp > 0);
      if (mortarPod && !mortarPod.active && b.fightT >= 2.0) {
        mortarPod.active = true;
        mortarPod.mortarCd = 1.5;
        /* quiet */
        burst(run2, mortarPod.x, mortarPod.y, "#ff9f43", 10, 120, 0.35, 3);
        run2.parts.push({ x: mortarPod.x, y: mortarPod.y, vx: 0, vy: 0, life: 0.42, max: 0.42, size: 40, color: "#ff9f43", kind: "ring" }); // v0.18 deploy ring
      }

      // Main Hull Mine Deployment (regular hull ability across all phases)
      b.mineCd = (b.mineCd === undefined ? 3.2 : b.mineCd) - dt / diffOf().fire;
      if (b.mineCd <= 0 && !b.sweeping && run2.mines.length < 16) {
        b.mineCd = (phase === 3 ? 3.4 : 4.2) * mkCad;
        const mx = clamp(b.x + rnd(-34, 34), 28, run2.w - 28);
        run2.mines.push({ x: mx, y: b.y + 28, vy: 38, r: 9, hp: 14, life: 7.4, arm: 0.75, shrapnel: true, amber: true });
        /* quiet */
        sfx("sine", 320, 180, 0.12, 0.04);
      }

      const sweepPod = run2.enemies.find((o) => o.kind === "turret" && o.role === "sweep" && o.hp > 0);
      const sweepOff = !sweepPod;
      if (sweepOff && b.sweeping) { b.sweeping = false; run2.tele = run2.tele.filter((t) => !t.sweep); }

      // Phase 1 & 3 (only when NOT mid-sweep): Twin-lane broadsides + wide 3-shot aimed burst
      if (useP1 && !b.sweeping) {
        b.fire -= dt / diffOf().fire;
        if (b.fire <= 0) {
          b.alt = (b.alt || 0) + 1;
          if (b.alt % 2 === 1) {
            // Two spaced parallel broadside columns with wide navigable lanes
            for (const ox of [-44, -22, 22, 44]) eShoot(run2, b.x + ox, b.y + 24, Math.PI / 2, spd * 0.88, 11);
            b.fire = 1.55 * fast;
          } else {
            // Aimed burst + flanking plasma spread in Phase 2/3 (or Overclocked Command)
            const a = aim(run2, b.x, b.y + 24);
            const spreadN = (phase >= 2 || oc) ? 2 : 1;
            for (let k = -spreadN; k <= spreadN; k++) eShoot(run2, b.x, b.y + 26, a + k * 0.21, spd * 0.98, 12);
            if (phase >= 2 || oc) {
              for (const sd of [-1, 1]) eShoot(run2, b.x + sd * 54, b.y + 16, Math.PI / 2 + sd * 0.34, spd * 0.86, 11);
            }
            b.fire = 1.48 * fast;
          }
        }
      }

      // Phase 2 & 3: Single clean Sweep Beam from Left Wing Pod + spaced Mortars
      if (useP2) {
        run2.teleCd -= dt / diffOf().fire;
        if (!sweepOff && sweepPod && sweepPod.active && !b.sweeping && run2.teleCd <= 0) {
          b.sweeping = true; b.sweepT = 0;
          const fromLeft = Math.random() < 0.5;
          b.sw0 = fromLeft ? Math.PI / 2 - 0.72 : Math.PI / 2 + 0.72;
          b.sw1 = fromLeft ? Math.PI / 2 + 0.72 : Math.PI / 2 - 0.72;
          run2.tele.push({ x: b.x - 74, y: b.y + 20, ox: -74, oy: 20, follow: b, ang: b.sw0, w: 28, t: 1.15, lock: 0, track: false, sweep: true });
          run2.teleCd = 99;
          sfx("sine", 700, 1400, 0.55, 0.05);
        }
        if (b.sweeping && b.sweepT >= 0) {
          const tl = run2.tele.filter((t) => t.sweep);
          if (tl.length && tl[0].fired) {
            b.sweepT += dt;
            const k = Math.min(1, b.sweepT / 1.8);
            const ang = b.sw0 + (b.sw1 - b.sw0) * k;
            b.beamAng = ang; b.sweepAng = ang;
            const bx = b.x - 74, by = b.y + 20;
            const vx = Math.cos(ang), vy = Math.sin(ang);
            const rx = run2.px - bx, ry = run2.py - by;
            const along = rx * vx + ry * vy, perp = Math.abs(rx * vy - ry * vx);
            if (along > 0 && perp < 14 + run2.hitR) hurtPlayer(run2, 18);
            if (k >= 1) {
              b.sweeping = false; b.sweepT = -1;
              run2.teleCd = (phase === 3 ? 3.4 : 4.0) * mkCad;
              b.fire = Math.max(b.fire, 1.1);
              run2.tele = run2.tele.filter((t) => !t.sweep);
            }
          }
        }
        // Mortars are now fired by Boss 1's Right Breakable Wing Pod (role === "mortar")
      }

    } else if (b.btype === "hive") {
      // Boss 2: Hive Sovereign — Bio-Carapace + Disruptor Cells, Bio-helix bursts, Swarm Pods & Strafe Dashes
      if (b.carapaceExposed > 0) {
        b.carapaceExposed = Math.max(0, b.carapaceExposed - dt);
        if (b.carapaceExposed <= 0) {
          b.carapace = true;
          b.carapaceCells = 0;
          b.shieldSegs = b.shieldMaxSegs || 3;
          /* quiet */
        }
      }
      b.st -= dt;
      if (b.state === "fight") {
        b.arcT = (b.arcT || 0) + dt * (phase === 3 ? 0.92 : 0.72);
        const ax = run2.w * 0.5 + Math.sin(b.arcT) * (run2.w * 0.5 - 78);
        const ay = 148 + Math.cos(b.arcT * 2) * 44;
        b.x += (ax - b.x) * Math.min(1, dt * 3.8);
        b.y += (ay - b.y) * Math.min(1, dt * 3.2);
        if (useP2 && b.st <= 0) {
          b.state = "dash";
          b.tx = b.x < run2.w / 2 ? run2.w - 72 : 72;
          b.ty = rnd(125, Math.min(235, run2.h * 0.30));
          b.st = 0; b.mineDrop = 0;
          /* quiet */
        }
      } else if (b.state === "dash") {
        const dx = b.tx - b.x, dy = (b.ty || 165) - b.y, prevX = b.x;
        b.x += Math.sign(dx) * Math.min(Math.abs(dx), 520 * dt);
        b.y += dy * Math.min(1, dt * 3.5);
        b.mineDrop = (b.mineDrop || 0) + Math.abs(b.x - prevX);
        if (b.mineDrop > 54 && run2.mines.length < 28) {
          b.mineDrop = 0;
          const row = Math.floor(b.x / 64) % 2;
          const my = run2.h * (row ? 0.50 : 0.66) + rnd(-8, 8);
          run2.mines.push({ x: b.x, y: my, r: 9, hp: 12, life: 6.0, arm: 0.75 });
        }
        if (Math.abs(dx) < 4) {
          b.state = "fight"; b.st = (phase === 3 ? 3.2 : 3.8) * mkCad;
          const a = aim(run2, b.x, b.y);
          for (let k = -2; k <= 2; k++) eShoot(run2, b.x, b.y + 20, a + k * 0.21, spd * 1.05, 11);
        }
      }
      // Pulsed 4-stream bio-helix burst (5 pulses then 1.45s breather — zero bullet hose!)
      if (useP1 && b.state !== "dash") {
        b.fire -= dt / diffOf().fire;
        if (b.fire <= 0) {
          if ((b.burstLeft || 0) <= 0) b.burstLeft = 5;
          const baseA = b.spin * 1.5;
          for (let k = 0; k < 4; k++) eShoot(run2, b.x, b.y + 8, baseA + k * (TAU / 4), spd * 0.80, 11);
          b.burstLeft--;
          b.fire = b.burstLeft > 0 ? 0.22 * mkCad : (phase === 3 ? 1.45 : 1.75) * mkCad;
        }
      }
      {
        b.fire2 -= dt / diffOf().fire;
        if (b.fire2 <= 0 && run2.enemies.length < 10) {
          b.fire2 = (phase === 3 ? 4.2 : 4.8) * mkCad;
          const pods = phase === 3 ? 2 : 1;
          for (let k = 0; k < pods; k++) {
            const pe = mkEnemy(run2, "pod", b.x + (k - (pods - 1) / 2) * 44, b.y + 30, rnd(-36, 36));
            if (b.mk > 1) { pe.hp = Math.round(pe.hp * (1 + (b.mk - 1) * 0.28)); pe.maxHp = pe.hp; }
            run2.enemies.push(pe);
          }
          /* quiet */
        }
      }
      if (useP2 && b.state !== "dash") {
        b.fire3 -= dt / diffOf().fire;
        if (b.fire3 <= 0) {
          b.fire3 = (phase === 3 ? 2.1 : 2.5) * mkCad;
          const a = aim(run2, b.x, b.y);
          for (let k = -2; k <= 2; k++) run2.eshots.push({ x: b.x, y: b.y + 20, vx: Math.cos(a + k * 0.20) * spd * 1.25, vy: Math.sin(a + k * 0.20) * spd * 1.25, r: 3.5, dmg: 13, needle: true });
          sfx("sawtooth", 1600, 500, 0.14, 0.05);
        }
      }

    } else if (b.btype === "prism") {
      // Boss 3: Prism Sentinel — Geometric Teleports, Precision Lances & Fair Rotating Prism Wheels
      b.st -= dt;
      if (b.state === "fight" && b.st <= 0 && run2.rotBeams.length === 0) {
        b.state = "blink"; b.st = 0.65;
        const anchors = [[run2.w * 0.22, 128], [run2.w * 0.5, 148], [run2.w * 0.78, 128], [run2.w * 0.28, 222], [run2.w * 0.72, 222], [run2.w * 0.5, 240]];
        const far = anchors.filter((a) => Math.hypot(a[0] - b.x, a[1] - b.y) > 95);
        const an = (far.length ? far : anchors)[Math.floor(Math.random() * (far.length || anchors.length))];
        b.tx = an[0]; b.ty = an[1];
        burst(run2, b.x, b.y, "#7fd4ff", 12, 150, 0.4, 3);
        sfx("sine", 1600, 400, 0.3, 0.05);
      } else if (b.state === "blink") {
        if (b.st <= 0) {
          b.x = b.tx; b.y = b.ty; b.state = "fight"; b.st = (phase === 3 ? 2.1 : 2.6) * mkCad;
          burst(run2, b.x, b.y, "#7fd4ff", 12, 150, 0.4, 3);
          // v0.25: lower-180° arrival fan (no upward/corner-trap shots)
          const n = phase === 3 ? 8 : 7;
          for (let k = 0; k < n; k++) {
            const ang = clampLowerArc(0.08 * Math.PI + (k / Math.max(1, n - 1)) * 0.84 * Math.PI);
            eShoot(run2, b.x, b.y + 8, ang, spd * 0.92, 11);
          }
          const aa = clampLowerArc(aim(run2, b.x, b.y));
          for (let k = -1; k <= 1; k++) eShoot(run2, b.x, b.y + 8, clampLowerArc(aa + k * 0.18), spd * 1.02, 11);
        }
      } else if (b.state === "fight") {
        b.x = clamp(b.x + Math.cos(b.t * 1.35) * 44 * dt, 78, run2.w - 78);
        b.y = clamp(b.y + Math.sin(b.t * 2.7) * 28 * dt, 108, 255);
      }
      if (b.state !== "blink") {
        const beamsHot = run2.rotBeams.length > 0;
        b.fire4 = (b.fire4 === undefined ? 1.8 : b.fire4) - dt / diffOf().fire;
        if (b.fire4 <= 0) {
          b.fire4 = (phase === 3 ? 1.65 : phase === 2 ? 2.05 : 2.35) * mkCad * (beamsHot ? 1.65 : 1);
          const a = clampLowerArc(aim(run2, b.x, b.y));
          for (const sd of [-1, 1]) {
            const ox = sd * 34;
            if (beamsHot) {
              eShoot(run2, b.x + ox, b.y + 8, clampLowerArc(a + sd * 0.12), spd * 0.84, 11);
            } else {
              for (let k = -1; k <= 1; k++) eShoot(run2, b.x + ox, b.y + 8, clampLowerArc(a + sd * 0.14 + k * 0.18), spd * 0.88, 11);
            }
          }
        }
        if (useP1 && !beamsHot) {
          run2.teleCd -= dt / diffOf().fire;
          if (run2.teleCd <= 0) {
            const a = clampLowerArc(aim(run2, b.x, b.y));
            if (phase === 3) {
              run2.tele.push({ x: b.x, y: b.y, follow: b, ang: clampLowerArc(a - 0.22), w: 14, t: 0.95, lock: 0.32, track: false, lance: true });
              run2.tele.push({ x: b.x, y: b.y, follow: b, ang: clampLowerArc(a + 0.22), w: 14, t: 0.95, lock: 0.32, track: false, lance: true });
            } else {
              run2.tele.push({ x: b.x, y: b.y, follow: b, ang: a, w: 16, t: 1.0, lock: 0.35, track: true, lance: true });
            }
            run2.teleCd = (phase === 3 ? 2.0 : 2.35) * mkCad;
            sfx("sine", 1200, 1800, 0.3, 0.03);
          }
        }
        if (useP2) {
          b.fire2 -= dt / diffOf().fire;
          if (b.fire2 <= 0 && !beamsHot) {
            b.x = run2.w * 0.5; b.y = 148;
            const warnT = phase === 3 ? 0.92 : 1.1;
            const durT = phase === 3 ? rnd(3.6, 4.3) : rnd(3.2, 3.8);
            b.fire2 = (phase === 3 ? rnd(4.2, 5.0) : rnd(4.9, 5.7)) * mkCad;
            const dir = Math.random() < 0.5 ? 1 : -1;
            const baseRot = phase === 3 ? 0.54 : 0.47;
            const rotSpd = dir * baseRot * rnd(0.75, 1.25);
            const revAt = phase === 3 && Math.random() < 0.65 ? rnd(1.4, 2.2) : 0;
            run2.rotBeams.push({ x: b.x, y: b.y, follow: b, arms: phase === 3 ? 4 : 3, ang: rnd(0, TAU), rotSpd, revAt, reved: false, t: 0, warn: warnT, dur: durT, w: 11, len: Math.max(run2.w, run2.h) + 180 });
            /* quiet */
            sfx("sine", 900, 1600, 0.5, 0.05);
          }
          b.fire3 -= dt / diffOf().fire;
          if (b.fire3 <= 0 && !run2.rotBeams.some((rb) => rb.t <= rb.warn)) {
            b.fire3 = (phase === 3 ? 1.85 : 2.25) * mkCad * (beamsHot ? 1.55 : 1);
            b.shardPhase = (b.shardPhase || 0) + 0.85;
            const centerA = Math.PI * 0.5 + Math.sin(b.shardPhase) * 0.28 * Math.PI;
            const sc = beamsHot ? 4 : (phase === 3 ? 7 : 6);
            for (let k = 0; k < sc; k++) {
              const ang = clampLowerArc(centerA + (k - (sc - 1) / 2) * 0.22);
              eShoot(run2, b.x, b.y + 8, ang, spd * 0.78, 11);
            }
          }
        }
      }

    } else if (b.btype === "leviathan") {
      // Boss 5 (Final): Gravity Leviathan — Heavy Figure-8 Orbital Drift around Singularity Pull-Wells
      b.orbT = (b.orbT || 0) + dt * (phase === 3 ? 0.68 : 0.54);
      const gx = run2.w * 0.5 + Math.sin(b.orbT) * (run2.w * 0.5 - 92);
      const gy = 154 + Math.sin(b.orbT * 2) * 44;
      b.x += (gx - b.x) * Math.min(1, dt * 2.8);
      b.y += (gy - b.y) * Math.min(1, dt * 2.8);
      if (phase === 1) {
        b.fire5 = (b.fire5 === undefined ? 1.95 : b.fire5) - dt / diffOf().fire;
        if (b.fire5 <= 0) {
          b.fire5 = 2.35 * fast;
          const aa = aim(run2, b.x, b.y);
          for (const sd of [-1, 1]) {
            for (let k = -1; k <= 1; k++) eShoot(run2, b.x + sd * 42, b.y + 14, aa + sd * 0.12 + k * 0.19, spd * 0.82, 11);
          }
        }
        b.fire -= dt / diffOf().fire;
        if (b.fire <= 0) {
          b.fire = 1.52 * fast;
          const arcStart = b.spin;
          for (let k = 0; k < 7; k++) eShoot(run2, b.x, b.y, arcStart + k * 0.36, spd * 0.76, 11);
        }
        b.fire4 = (b.fire4 || 1.6) - dt;
        if (b.fire4 <= 0 && run2.wells.length < 1) {
          b.fire4 = 4.8 * mkCad;
          const wx = rnd(80, run2.w - 80);
          const wy = rnd(run2.h * 0.38, run2.h * 0.64);
          run2.wells.push({ x: wx, y: wy, r: 162, rad: 162, str: 112 * Math.min(1.22, mkb), t: 0, life: 5.2, maxLife: 5.2, collapseWarn: 1.3, burstCnt: 8, spinDir: Math.random() < 0.5 ? 1 : -1 });
          sfx("sine", 240, 110, 0.5, 0.08);
        }
      } else {
        // v0.30 Final Boss 5: Choreographed alternating beats tuned up from v0.29.3 (tighter pauses, faster bolts, 3-sweep P3, 3-slot P3 gate).
        // 0 pause, 1 curved ribbon volley, 2 pause, 3 well/escort bolts, 4 pause, 5 gate curtain, 6 pause.
        if (b.levBeat === undefined) { b.levBeat = 0; b.levBeatT = 0.36; b.levShots = 0; b.levSweepLeft = 0; b.gateQueue = 0; }
        b.levBeatT -= dt;
        const ribbon = phase === 3 ? 0.68 : 0.56;
        const boltSpd = spd * 0.76 * 0.95;
        const gateSpd = spd * 0.78 * 0.95;
        const fireRibbon = () => {
          b.levCurveDir = -(b.levCurveDir || 1);
          const dir = b.levCurveDir;
          const arcStart = (b.spin || 0) + (b.levShots || 0) * 0.2;
          const cnt = phase === 3 ? 10 : 8;
          for (let k = 0; k < cnt; k++) {
            eShoot(run2, b.x, b.y + 8, arcStart + k * 0.32, boltSpd, 11, { ribbonCurve: dir * ribbon });
          }
          b.levShots = (b.levShots || 0) + 1;
        };
        const spawnGate = (prevGap) => {
          const slots = 10;
          const gapSpan = phase === 3 ? 3 : 4; // P2: 4-slot gap, P3: 3-slot gap
          let gap = Math.floor(rnd(1, slots - gapSpan));
          if (typeof prevGap === "number" && Math.abs(gap - prevGap) < 3) {
            gap = prevGap < slots / 2 ? Math.min(slots - gapSpan - 1, prevGap + 4) : Math.max(1, prevGap - 4);
          }
          b.lastGap = gap;
          const oscAmp = phase === 3 ? 24 : 18;
          const oscFreq = phase === 3 ? 2.45 : 2.2;
          const oscPh = 0;
          for (let k = 0; k < slots; k++) {
            if (k >= gap && k < gap + gapSpan) continue;
            const sx = 20 + k * ((run2.w - 40) / (slots - 1));
            eShoot(run2, sx, b.y + 28, Math.PI / 2, gateSpd, 12, { baseX: sx, oscAmp, oscFreq, oscPh, t: 0 });
          }
        };
        if (b.levBeatT <= 0) {
          const beat = b.levBeat;
          if (beat === 0 || beat === 2 || beat === 4 || beat === 6) {
            b.levBeat = (beat + 1) % 7;
            const actDur = phase === 3 ? 1.15 : 1.2;
            b.levBeatT = b.levBeat === 0 ? 0.42 : (b.levBeat === 1 && phase === 3 ? 1.38 : actDur);
            if (b.levBeat === 1) { fireRibbon(); b.levSweepLeft = phase === 3 ? 2 : 1; b.levVolleyT = phase === 3 ? 0.46 : 0.62; }
            if (b.levBeat === 3) {
              if (phase === 3 && run2.wells.length < 1) {
                const wx = rnd(80, run2.w - 80);
                const wy = rnd(run2.h * 0.40, run2.h * 0.62);
                run2.wells.push({ x: wx, y: wy, r: 164, rad: 164, str: 112 * Math.min(1.22, mkb), t: 0, life: 2.55, maxLife: 2.55, collapseWarn: 0.9, burstCnt: 9, spinDir: b.levCurveDir || 1 });
                sfx("sine", 240, 110, 0.5, 0.08);
              }
              const aa = aim(run2, b.x, b.y);
              const eSpread = phase === 3 ? [-1, 0, 1] : [-1, 1];
              for (const sd of eSpread) eShoot(run2, b.x + sd * 38, b.y + 14, aa + sd * 0.24, boltSpd * 0.94, 11, { ribbonCurve: (b.levCurveDir || 1) * ribbon * 0.68 });
              if (run2.mines.length < 4) {
                const safeX = run2.wells.length ? (run2.wells[0].x < run2.w / 2 ? run2.w * 0.72 : run2.w * 0.28) : run2.w * 0.5;
                let mx = clamp(safeX + rnd(-30, 30), 48, run2.w - 48);
                run2.mines.push({ x: mx, y: rnd(run2.h * 0.46, run2.h * 0.64), r: 10, hp: 14, life: 4.8, arm: 0.7, shrapnel: true, amber: true });
              }
            }
            if (b.levBeat === 5) spawnGate(b.lastGap);
          } else {
            b.levBeat = (beat + 1) % 7;
            b.levBeatT = phase === 3 ? 0.40 : 0.44;
          }
        } else if (b.levBeat === 1 && (b.levSweepLeft || 0) > 0) {
          b.levVolleyT = (b.levVolleyT || 0) - dt;
          if (b.levVolleyT <= 0) {
            fireRibbon();
            b.levSweepLeft -= 1;
            b.levVolleyT = phase === 3 ? 0.46 : 9;
          }
        }
      }

    } else {
      // Boss 4 (v0.31): Tempest Carrier — hangar squadrons in formation, patterned squadron volleys,
      // deck rail salvos (P1/P2), plus wing-blades & missiles (P2) and storm sweeps.
      if (b.bayGlow > 0) b.bayGlow = Math.max(0, b.bayGlow - dt);
      b.stormCd = (b.stormCd === undefined ? 6.5 : b.stormCd) - dt;
      if (!b.stormSweep && b.stormCd <= 0) {
        b.stormSweep = true; b.stormT = 0; b.stormDir = b.x < run2.w * 0.5 ? 1 : -1;
        b.stormCd = phase === 3 ? 6.2 : 8.0;
      }
      if (b.stormSweep) {
        b.stormT += dt;
        const k = Math.min(1, b.stormT / 2.2);
        const sx = run2.w * 0.5 + b.stormDir * (k * 2 - 1) * (run2.w * 0.5 - 88);
        const sy = 126 + Math.sin(k * Math.PI) * (run2.h * 0.19);
        b.x += (sx - b.x) * Math.min(1, dt * 5.2);
        b.y += (sy - b.y) * Math.min(1, dt * 4.6);
        if (b.stormT >= 2.2) b.stormSweep = false;
      } else {
        b.tmpT = (b.tmpT || 0) + dt * (phase === 3 ? 1.02 : 0.82);
        const tx5 = run2.w * 0.5 + Math.sin(b.tmpT) * (run2.w * 0.5 - 92);
        const ty5 = 132 + Math.sin(b.tmpT * 2) * 32;
        b.x += (tx5 - b.x) * Math.min(1, dt * 4.2);
        b.y += (ty5 - b.y) * Math.min(1, dt * 3.8);
      }
      // Squadron launches (telegraphed by bay glow) in every phase; bounded active count.
      b.sqLaunchCd = (b.sqLaunchCd === undefined ? 1.4 : b.sqLaunchCd) - dt;
      if (b.sqTele > 0) {
        b.sqTele -= dt;
        b.bayGlow = Math.max(b.bayGlow || 0, 0.35 + 0.65 * Math.abs(Math.sin(b.sqTele * 14)));
        if (b.sqTele <= 0) {
          launchCarrierSquadron(run2, b, phase);
          b.sqLaunchCd = (phase === 3 ? 6.4 : phase === 2 ? 7.0 : 7.6) * mkCad;
        }
      } else if (b.sqLaunchCd <= 0) {
        b.sqTele = 0.85;
        b.sqLaunchCd = 99;
      }
      // Synchronized squadron volleys, offset from the carrier's own salvos.
      if (squadAliveCount(run2) > 0) {
        b.sqVolleyT = (b.sqVolleyT === undefined ? 2.4 : b.sqVolleyT) - dt / diffOf().fire;
        if (b.sqVolleyT <= 0) {
          b.sqVolleyT = (phase === 3 ? 1.55 : phase === 2 ? 1.8 : 2.05) * mkCad;
          fireSquadronVolley(run2, b, phase);
        }
      }
      // Deck rail salvos: telegraphed vertical lanes with one wide safe gap (P1 & P2, both in P3).
      b.railCd = (b.railCd === undefined ? 3.2 : b.railCd) - dt / diffOf().fire;
      if (b.railPending) {
        b.railPending.t -= dt;
        if (b.railPending.t <= 0) {
          const rp = b.railPending; b.railPending = null;
          for (const lx of rp.lanes) {
            for (let q = 0; q < 3; q++) eShoot(run2, lx, b.y + 26 - q * 34, Math.PI / 2, spd * 0.9, 11);
          }
          sfx("sawtooth", 700, 220, 0.16, 0.05);
        }
      } else if (b.railCd <= 0) {
        b.railCd = (phase === 3 ? 3.6 : phase === 2 ? 4.2 : 4.6) * mkCad;
        const cols = 7;
        const gapW = phase === 3 ? 2 : 2;
        let gap = Math.floor(rnd(0, cols - gapW + 0.99));
        if (typeof b.railGap === "number" && Math.abs(gap - b.railGap) < 2) gap = b.railGap <= (cols - gapW) / 2 ? Math.min(cols - gapW, b.railGap + 2) : Math.max(0, b.railGap - 2);
        b.railGap = gap;
        const lanes = [];
        for (let k = 0; k < cols; k++) {
          if (k >= gap && k < gap + gapW) continue;
          const lx = 26 + k * ((run2.w - 52) / (cols - 1));
          lanes.push(lx);
          run2.tele.push({ x: lx, y: 0, ang: Math.PI / 2, w: 16, t: 0.95, lock: 0.25, track: false, lance: false, railWarn: true });
        }
        b.railPending = { lanes, t: 0.95 };
        pop(run2, b.x, b.y + 52, "DECK RAILS", "#ffd24c", 11);
      }
      if (useP1) {
        b.fire -= dt / diffOf().fire;
        if (b.fire <= 0) {
          b.fire = 1.7 * fast;
          // Twin-wing sweeping chevrons leaving clean center & outer dodge lanes
          for (const sd of [-1, 1]) {
            const ox = sd * 44;
            for (let k = -1; k <= 1; k++) eShoot(run2, b.x + ox, b.y + 18, Math.PI / 2 + sd * 0.16 + k * 0.14, spd * 0.92, 11);
          }
        }
      }
      if (useP2) {
        // Alternate cleanly between Tracking Missiles and Parallel Wing-Blade Corridors
        b.fire2 -= dt / diffOf().fire;
        if (b.fire2 <= 0) {
          b.seq = (b.seq || 0) + 1;
          if (b.seq % 2 === 1) {
            b.fire2 = (phase === 3 ? 2.4 : 2.9) * mkCad;
            for (const sd of [-1, 1]) spawnEMissile(run2, b.x + sd * 40, b.y + 16, Math.PI / 2 + sd * 0.45, 195 * mkb, 16);
          } else {
            b.fire2 = (phase === 3 ? 2.5 : 3.0) * mkCad;
            const lanes = phase === 3 || oc ? 3 : 2;
            const baseX = clamp(run2.px + rnd(-30, 30), 60, run2.w - 60);
            for (let li = 0; li < lanes; li++) {
              const lx = clamp(baseX + (li - (lanes - 1) / 2) * 96, 36, run2.w - 36);
              run2.tele.push({ x: lx, y: 0, ang: Math.PI / 2, w: 22, t: 1.05, lock: 0.25, track: false, lance: true });
            }
            sfx("sine", 1100, 1800, 0.35, 0.06);
            const a = clamp(aim(run2, b.x, b.y), Math.PI / 2 - 0.35, Math.PI / 2 + 0.35);
            for (const ox of [-46, 46]) run2.tele.push({ x: b.x + ox, y: b.y + 20, ox, oy: 20, follow: b, ang: a, w: 15, t: 1.05, lock: 0.35, track: true, lance: true });
            pop(run2, b.x, b.y + 52, "WING BLADES", "#ff8fb0", 12);
            sfx("sine", 1100, 1700, 0.35, 0.04);
          }
        }
      }
    }
  };
  const triggerHitMods = (run2, e, x, y, dmg, crit, isRail, skipAoe) => {
    const aoeLv = skipAoe ? 0 : (save.tech.aoe || 0) + (run2.pas.aoe || 0);
    if (aoeLv > 0) {
      const rad = 38 + 14 * aoeLv;
      const sdmg = dmg * (0.22 + 0.12 * aoeLv);
      run2.parts.push({ x, y, vx: 0, vy: 0, life: 0.24, max: 0.24, size: rad, color: "#ff9b42", kind: "ring" });
      for (const o of run2.enemies) {
        if (o !== e && isTargetable(o) && dist2(x, y, o.x, o.y) < (rad + o.r) * (rad + o.r)) damageEnemy(run2, o, sdmg, false);
      }
    }
    const chainLv = (crit ? (run2.pas.chain || 0) : 0) + (isRail ? (save.tech.railarc || 0) : 0);
    if (chainLv > 0) {
      const pts = [x, y];
      const hit = [e];
      let from = { x, y };
      for (let k = 0; k < Math.min(3, chainLv); k++) {
        let best = null, bd = 155 * 155;
        for (const o of run2.enemies) {
          if (!isTargetable(o) || hit.includes(o)) continue;
          const d = dist2(from.x, from.y, o.x, o.y);
          if (d < bd) { bd = d; best = o; }
        }
        if (!best) break;
        hit.push(best); pts.push(best.x, best.y);
        damageEnemy(run2, best, dmg * 0.45, false);
        from = { x: best.x, y: best.y };
      }
      if (pts.length > 2) run2.arcs.push({ pts, t: 0.14 });
    }
  };
  // v0.20: Single-cadence alternating Homing Micro-Missiles with smart target spreading
  const MISSILE_CADENCE = [0, 0.92, 0.66, 0.48, 0.40, 0.32];
  const pickMissileTarget = (run2, x, y, self) => {
    const counts = new Map();
    for (const om of run2.missiles) {
      if (om !== self && om.life > 0 && om.target && isTargetable(om.target)) {
        counts.set(om.target, (counts.get(om.target) || 0) + 1);
      }
    }
    let best = null, bestCnt = 1e9, bestD = 1e9, hasNonAst = false;
    for (const e of run2.enemies) {
      if (!isTargetable(e) || e.kind === "asteroid") continue;
      hasNonAst = true;
      const cnt = counts.get(e) || 0;
      const d = Math.max(0, Math.hypot(e.x - x, e.y - y) - e.r);
      if (cnt < bestCnt || (cnt === bestCnt && d < bestD)) { bestCnt = cnt; bestD = d; best = e; }
    }
    if (best || hasNonAst) return best;
    for (const e of run2.enemies) {
      if (!isTargetable(e) || e.kind !== "asteroid") continue;
      const cnt = counts.get(e) || 0;
      const d = Math.max(0, Math.hypot(e.x - x, e.y - y) - e.r);
      if (cnt < bestCnt || (cnt === bestCnt && d < bestD)) { bestCnt = cnt; bestD = d; best = e; }
    }
    return best;
  };
  const clearMissileQueue = (run2) => { run2.missileQueue = []; run2.missileQT = 0; run2.missileQIdx = 0; };

  const fireWeapons = (run2, dt) => {
    run2.ionBeams = [];
    if (run2.dying || run2.dead || run2.clearPhase) return;
    const rateMul = rateMulOf(run2);
    const lEff = effPrimaryLv(run2);
    const isApex = lEff >= 6;
    const corePrimMul = (run2.coreLv || 0) >= 3 ? 1.15 : 1;

    // Continuous Ion Laser primary (zero travel time straight-up beam; v0.12 accuracy-weighted DPS)
    if (run2.primary === "beam" && !(run2.intro > 0)) {
      const l = lEff;
      const emitters = l >= 5 ? [-12, 0, 12] : l >= 3 ? [-9, 9] : [0];
      const beamHom = run2.pu.homing > 0;
      const halfW = ((l >= 2 ? 6.5 : 4.5) + (isApex ? 2 : 0)) * (beamHom ? 1.20 : 1);
      const maxHits = isApex ? 3 : l >= 4 ? 2 : 1;
      const baseDps = 72 * corePrimMul * (1 + (l >= 2 ? 0.35 : 0) + (l >= 3 ? 0.45 : 0) + (l >= 4 ? 0.55 : 0) + (l >= 5 ? 0.75 : 0) + (isApex ? 0.45 : 0)) * rateMul;
      run2.beamTick += dt;
      run2.beamPulseT = Math.max(0, (run2.beamPulseT || 0) - dt);
      const doTick = run2.beamTick >= 0.08;
      const tickDt = doTick ? run2.beamTick : 0;
      if (doTick) run2.beamTick = 0;
      const perEmitterDmg = (baseDps * tickDt) / emitters.length;
      for (const ox of emitters) {
        const bx = run2.px + ox;
        const by = run2.py - 18;
        let lockT = null;
        if (beamHom) {
          let bestScore = Infinity;
          for (const e of run2.enemies) {
            if (!isTargetable(e) || e.y >= by - 8) continue;
            const dx = Math.abs(e.x - bx);
            if (dx > 105) continue;
            const sc = Math.hypot(dx, (by - e.y) * 0.45) + (e.kind === "asteroid" ? 160 : 0);
            if (sc < bestScore) { bestScore = sc; lockT = e; }
          }
        }
        const rayDx = lockT ? (lockT.x - bx) : 0;
        const rayDy = lockT ? (lockT.y - by) : -1;
        const rayLen = Math.hypot(rayDx, rayDy) || 1;
        const rux = rayDx / rayLen, ruy = rayDy / rayLen;
        const cands = [];
        for (const e of run2.enemies) {
          if (!isTargetable(e) || e.y >= by) continue;
          if (lockT) {
            const ex = e.x - bx, ey = e.y - by;
            const proj = ex * rux + ey * ruy;
            if (proj <= 0) continue;
            const perp = Math.abs(ex * (-ruy) + ey * rux);
            if (perp < halfW + e.r * 0.85) cands.push(e);
          } else {
            if (Math.abs(e.x - bx) < halfW + e.r * 0.85) cands.push(e);
          }
        }
        cands.sort((a, b) => b.y - a.y);
        const hits = cands.slice(0, maxHits);
        const endY = hits.length >= maxHits ? Math.max(0, hits[hits.length - 1].y) : 0;
        const endX = lockT ? (hits.length >= maxHits ? hits[hits.length - 1].x : (bx + rux * (by / Math.max(0.15, -ruy)))) : bx;
        const ibObj = { x: bx, x1: endX, y0: by, y1: endY, w: halfW * 2, lv: l, apex: isApex, hit: hits.length > 0, crit: false, locked: !!lockT };
        run2.ionBeams.push(ibObj);
        if (doTick && hits.length > 0) {
          for (const e of hits) {
            if (e.kind === "asteroid") {
              e.beamAstAcc = (e.beamAstAcc || 0) + tickDt * (l >= 4 ? 1.6 : 1.25) * rateMul;
              if (e.beamAstAcc >= BEAM_AST_TICK) {
                e.beamAstAcc = 0;
                damageEnemy(run2, e, 1, false, false, 1, false);
                const bp = weaponLevelPalette(l);
                if (run2.parts.length < 80) run2.parts.push({ x: bx + rnd(-4, 4), y: e.y + e.r * 0.7, vx: rnd(-70, 70), vy: rnd(20, 110), life: 0.18, max: 0.18, size: rnd(1.8, 3), color: bp.spark, kind: "dot" });
              }
            } else {
              const r = rollDmg(run2, perEmitterDmg);
              damageEnemy(run2, e, r.d, r.crit, l >= 5, undefined, false);
              if (l >= 2) {
                e.burnT = 2.2;
                e.burnDps = Math.max(e.burnDps || 0, baseDps * 0.18);
              }
              if (l >= 4 && e.armor > 0) e.armor = Math.max(0, e.armor - 0.04);
              if (r.crit) {
                ibObj.crit = true;
                run2.beamCritT = 0.18;
                burst(run2, bx, e.y, "#e0f2fe", 4, 130, 0.2, 2.8);
                triggerHitMods(run2, e, e.x, e.y, r.d, true, false);
              }
              if (run2.sig === "ricochet" && r.crit) {
                const bounces = SIGNATURES.ricochet.bounces[run2.sigLv || 1] || 0;
                let from = { x: e.x, y: e.y };
                const seen = [e];
                for (let bk = 0; bk < bounces; bk++) {
                  let nb = null, nbd = 220 * 220;
                  for (const o of run2.enemies) {
                    if (!isTargetable(o) || seen.includes(o)) continue;
                    const dd = dist2(from.x, from.y, o.x, o.y);
                    if (dd < nbd) { nbd = dd; nb = o; }
                  }
                  if (!nb) break;
                  seen.push(nb);
                  damageEnemy(run2, nb, r.d * Math.pow(0.5, bk + 1), r.crit, false, undefined, false);
                  run2.ricochetBeams.push({ x0: from.x, y0: from.y, x1: nb.x, y1: nb.y, crit: r.crit, t: 0.16, maxT: 0.16 });
                  if (run2.parts.length < 80) run2.parts.push({ x: nb.x, y: nb.y, vx: rnd(-60, 60), vy: rnd(-60, 60), life: 0.16, max: 0.16, size: 2.5, color: r.crit ? "#e0f2fe" : "#8ff6ff", kind: "dot" });
                  from = { x: nb.x, y: nb.y };
                }
              }
            }
            if (l >= 5 && run2.beamPulseT <= 0) {
              run2.beamPulseT = isApex ? 0.45 : 0.65;
              const sr = 54;
              run2.parts.push({ x: bx, y: e.y, vx: 0, vy: 0, life: 0.24, max: 0.24, size: sr, color: isApex ? "#ffd23f" : "#6ef7ff", kind: "ring" });
              for (const o of run2.enemies) if (o !== e && isTargetable(o) && dist2(bx, e.y, o.x, o.y) < sr * sr) damageEnemy(run2, o, rollDmg(run2, baseDps * 0.22).d, false, false);
            }
          }
        }
      }
    }

    run2.fireCd -= dt;
    if (run2.primary !== "beam" && run2.fireCd <= 0) {
      const l = lEff;
      const P = run2.primary;
      let iv = P === "twin" ? 0.215 : P === "spread" ? 0.32 : P === "cannon" ? 0.84 : P === "spray" ? spraySpec(l).iv : 0.74;
      if (P === "twin") {
        if (l >= 3) iv *= 0.85;
        if (l >= 5) iv *= 0.86;
        if (isApex) iv *= 0.88;
      } else if (P === "spread") {
        if (l >= 4) iv *= 0.84;
        if (l >= 5) iv *= 0.90;
        if (isApex) iv *= 0.88;
      } else if (P === "prail") {
        if (l >= 4) iv *= 0.82;
        if (l >= 5) iv *= 0.88;
        if (isApex) iv *= 0.86;
      } else if (P === "cannon") {
        if (l >= 3) iv *= 0.84;
        if (l >= 5) iv *= 0.84;
        if (isApex) iv *= 0.88;
      }
      run2.fireCd = iv / rateMul;
      if (P === "prail") {
        const beams = l >= 5 ? 3 : l >= 3 ? 2 : 1;
        const wdt = (l >= 2 ? 28 : 18) + (save.tech.railarc || 0) * 6 + (isApex ? 8 : 0);
        const railDmg = 52 * corePrimMul * (1 + (l >= 2 ? 0.20 : 0) + (l >= 3 ? 0.14 : 0) + (l >= 4 ? 0.18 : 0) + (l >= 5 ? 0.20 : 0) + (isApex ? 0.22 : 0));
        const extraArc = isApex ? 5 : l >= 5 ? 4 : l >= 3 ? 2 : 0;
        const railHits = new Map();
        const railHom = run2.pu.homing > 0;
        const railRicBounces = run2.sig === "ricochet" ? (SIGNATURES.ricochet.bounces[run2.sigLv || 1] || 0) : 0;
        let railRicBudget = railRicBounces * 2;
        const y0 = run2.py - 18;
        for (let k = 0; k < beams; k++) {
          const bx = beams === 1 ? run2.px : run2.px + (k - (beams - 1) / 2) * (beams === 3 ? 28 : 34);
          let railAng = 0;
          if (railHom) {
            let bestT = null, bestD = Infinity;
            for (const e of run2.enemies) {
              if (!isTargetable(e) || e.y >= y0 - 10) continue;
              const a = Math.atan2(e.x - bx, y0 - e.y);
              if (Math.abs(a) > 0.314) continue;
              const d = Math.hypot(e.x - bx, y0 - e.y) + (e.kind === "asteroid" ? 180 : 0);
              if (d < bestD) { bestD = d; bestT = e; railAng = clamp(a, -0.314, 0.314); }
            }
          }
          const rux = Math.sin(railAng), ruy = -Math.cos(railAng);
          run2.beams.push({ x: bx, y0, w: wdt, t: 0.20, maxT: 0.20, lv: l, kinetic: true, ang: railAng });
          for (const e of run2.enemies) {
            if (!isTargetable(e) || e.y >= run2.py) continue;
            const ex = e.x - bx, ey = e.y - y0;
            const proj = ex * rux + ey * ruy;
            const perp = Math.abs(ex * (-ruy) + ey * rux);
            if (proj > -e.r && perp < wdt / 2 + e.r * 0.75) {
              const prevHits = railHits.get(e) || 0;
              railHits.set(e, prevHits + 1);
              const overlapMul = prevHits === 0 ? 1 : 0.45;
              const r = rollDmg(run2, railDmg * overlapMul);
              damageEnemy(run2, e, r.d, r.crit, true);
              if (e.kind === "asteroid" && l >= 2 && e.hp > 0) damageEnemy(run2, e, 1, false, true);
              triggerHitMods(run2, e, e.x, e.y, r.d, r.crit, true);
              if (railRicBounces > 0 && railRicBudget > 0 && e.kind !== "asteroid" && r.crit) {
                let from = { x: e.x, y: e.y };
                const seen = [e];
                for (let bk = 0; bk < railRicBounces && railRicBudget > 0; bk++) {
                  let nb = null, nbd = 220 * 220;
                  for (const o of run2.enemies) {
                    if (!isTargetable(o) || seen.includes(o)) continue;
                    const dd = dist2(from.x, from.y, o.x, o.y);
                    if (dd < nbd) { nbd = dd; nb = o; }
                  }
                  if (!nb) break;
                  seen.push(nb);
                  railRicBudget--;
                  damageEnemy(run2, nb, r.d * Math.pow(0.5, bk + 1), r.crit, false, undefined, false);
                  run2.ricochetBeams.push({ x0: from.x, y0: from.y, x1: nb.x, y1: nb.y, crit: r.crit, t: 0.20, maxT: 0.20 });
                  if (run2.parts.length < 80) run2.parts.push({ x: from.x, y: from.y, vx: 0, vy: 0, life: 0.16, max: 0.16, size: 16, color: "#e0f2fe", kind: "ring" });
                  from = { x: nb.x, y: nb.y };
                }
              }
              if (l >= 4) {
                const sr = 58;
                run2.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.22, max: 0.22, size: sr, color: "#7fe8ff", kind: "ring" });
                for (const o of run2.enemies) if (o !== e && isTargetable(o) && dist2(e.x, e.y, o.x, o.y) < sr * sr) damageEnemy(run2, o, r.d * 0.28, false, false);
              }
              if (extraArc > 0) {
                let from = e; const seen = [e]; const pts = [e.x, e.y];
                for (let j = 0; j < extraArc; j++) {
                  let best = null, bd = 175 * 175;
                  for (const o of run2.enemies) { if (isTargetable(o) && !seen.includes(o)) { const d = dist2(from.x, from.y, o.x, o.y); if (d < bd) { bd = d; best = o; } } }
                  if (!best) break;
                  seen.push(best); pts.push(best.x, best.y);
                  damageEnemy(run2, best, r.d * 0.32, false, false);
                  from = best;
                }
                if (pts.length > 2) run2.arcs.push({ pts, t: 0.16 });
              }
            }
          }
        }
        run2.shake = Math.max(run2.shake, 2.2);
        sfx("rail", 1150, 95, 0.24, 0.13);
      } else {
        const choke = save.tech.choke || 0;
        const shots = [];
        let dmgBase = 7.6;
        if (P === "twin") {
          dmgBase = 7.8 * corePrimMul * (1 + (l >= 2 ? 0.14 : 0) + (l >= 4 ? 0.14 : 0) + (l >= 5 ? 0.18 : 0) + (isApex ? 0.22 : 0)) * (l >= 4 ? 0.89 : 1);
          shots.push({ dx: -7, ang: 0 }, { dx: 7, ang: 0 });
          if (l >= 2) shots.push({ dx: 0, ang: 0 });
          if (l >= 4) shots.push({ dx: -15, ang: -0.09 }, { dx: 15, ang: 0.09 });
          if (isApex) shots.push({ dx: -11, ang: -0.04 }, { dx: 11, ang: 0.04 });
        } else if (P === "spray") {
          const SS = spraySpec(l);
          dmgBase = SS.dmg * corePrimMul;
          for (let q = 0; q < SS.pellets; q++) {
            // stratified random angle across the cone keeps the spray wide but evenly filled
            const u = (q + Math.random()) / SS.pellets;
            shots.push({ dx: rnd(-5, 5), ang: (u * 2 - 1) * SS.half + rnd(-0.05, 0.05), spd: SS.spd * rnd(0.84, 1.12), spray: SS });
          }
        } else if (P === "cannon") {
          dmgBase = 64 * corePrimMul * (1 + (l >= 2 ? 0.34 : 0) + (l >= 3 ? 0.34 : 0) + (l >= 4 ? 0.42 : 0) + (l >= 5 ? 0.50 : 0) + (isApex ? 0.35 : 0));
          shots.push({ dx: 0, ang: 0 });
        } else {
          dmgBase = 11.2 * corePrimMul * (1 + 0.1 * choke) * (1 + (l >= 2 ? 0.12 : 0) + (l >= 3 ? 0.15 : 0) + (l >= 5 ? 0.18 : 0) + (isApex ? 0.22 : 0));
          const sp = (choke > 0 ? 0.14 : 0.21) * Math.pow(0.87, Math.min(4, l - 1));
          shots.push({ dx: 0, ang: 0 }, { dx: -9, ang: -sp }, { dx: 9, ang: sp });
          if (l >= 2) shots.push({ dx: -15, ang: -sp * 1.85 }, { dx: 15, ang: sp * 1.85 });
          if (l >= 4) shots.push({ dx: -18, ang: -sp * 2.65 }, { dx: 18, ang: sp * 2.65 });
          if (isApex) shots.push({ dx: -20, ang: -sp * 3.3 }, { dx: 20, ang: sp * 3.3 });
        }
        for (const sh of shots) {
          const r = rollDmg(run2, dmgBase);
          const a = -Math.PI / 2 + sh.ang;
          const bonusPierce = (P === "twin" && l >= 3 && r.crit) ? 1 : (P === "spread" && l >= 5 ? 1 : (P === "cannon" && l >= 4 ? 1 : 0));
          const sigBounce = run2.sig === "ricochet" ? SIGNATURES.ricochet.bounces[run2.sigLv || 1] : 0;
          const bonusBounce = (run2.sig === "ricochet" && r.crit) ? sigBounce : 0;
          const bonusShrapnel = P === "spread" ? (choke + (l >= 3 ? 1 : 0)) : 0;
          const bonusSplash = P === "cannon" ? (46 + Math.min(5, l - 1) * 9) : (P === "spread" && l >= 5 ? 46 : 0);
          const projSpd = sh.spd || (P === "cannon" ? 490 : 660);
          const projR = P === "spray" ? 2.3 : P === "cannon" ? (8.5 + Math.min(5, l - 1) * 0.9) : P === "spread" ? (l >= 4 ? 5.2 : 4.4) : (l >= 4 ? 4.2 : 3.5);
          run2.pshots.push({
            x: run2.px + sh.dx, y: run2.py - 16,
            vx: Math.cos(a) * projSpd, vy: Math.sin(a) * projSpd,
            dmg: r.d, r: projR,
            pierce: bonusPierce, crit: r.crit,
            gold: run2.pu.overdrive > 0,
            surge: run2.pu.overclock > 0,
            primary: P, plv: l,
            bounces: bonusBounce, shrapnel: bonusShrapnel, splash: bonusSplash,
            splashFrac: P === "cannon" ? 0.45 : 0.35,
            astBonus: P === "cannon" && l >= 2 ? 1 : 0
          });
          if (sh.spray) {
            const ps = run2.pshots[run2.pshots.length - 1];
            ps.life = sh.spray.life; ps.maxLife = sh.spray.life; ps.drag = sh.spray.drag;
            ps.homeR = sh.spray.homeR; ps.turn = sh.spray.turn;
          }
        }
        if (P === "cannon") { sfx("boom", 195, 52, 0.16, 0.085); }
        else if (P === "spray") { sfx("square", 880, 420, 0.03, 0.012); }
        else { sfx("square", P === "spread" ? 320 : 620, 180, 0.05, 0.022); }
      }
    }
    const combo = activeAuxCombo(run2);
    const comboId = combo ? combo.id : "";
    const auxBonus = run2.featuredId === "aux_surge" ? 1.18 : 1 * (1 + 0.15 * (run2.tacAuxDmg || 0));
    if (run2.sig === "phase") {
      run2.flowFlash = Math.max(0, (run2.flowFlash || 0) - dt);
      if (run2.clearPhase || run2.intro > 0) {
        run2.flowGrace = Math.max(0, (run2.flowGrace || 0) - dt * 0.35);
      } else if ((run2.flowGrace || 0) > 0) {
        run2.flowGrace = Math.max(0, run2.flowGrace - dt);
      } else if ((run2.flowStacks || 0) > 0) {
        const plv = clamp(run2.sigLv || 1, 1, 5);
        const dec = (SIGNATURES.phase.decay && SIGNATURES.phase.decay[plv]) || 1.0;
        run2.flowStacks = Math.max(0, run2.flowStacks - dec * dt);
      }
    }
    const auxRateMul = rateMul * (1 + 0.12 * (run2.tacAuxRate || 0) + 0.18 * ((save.tech && save.tech.apex_salvo) || 0));
    if (auxLv(run2, "missiles") > 0) {
      run2.misCd -= dt;
      if (run2.misCd <= 0) {
        const l = clamp(auxLv(run2, "missiles"), 1, 5);
        run2.misCd = (MISSILE_CADENCE[l] || 0.92) / auxRateMul;
        const idx = run2.missileQIdx = (run2.missileQIdx || 0) + 1;
        const side = idx % 2 === 1 ? -1 : 1;
        const pod = 13;
        const a = -Math.PI / 2 + side * 0.34;
        const isStorm = comboId === "arc+missiles" && idx % 3 === 0;
        const r = rollDmg(run2, 17 * (1 + (l >= 3 ? 0.35 : 0) + (l >= 5 ? 0.35 : 0)) * run2.blastMul * auxBonus * (isStorm ? 1.25 : 1));
        const mx = run2.px + side * pod, my = run2.py - 2;
        const tgt = pickMissileTarget(run2, mx, my, null);
        run2.missiles.push({ x: mx, y: my, vx: Math.cos(a) * (isStorm ? 275 : 235), vy: Math.sin(a) * (isStorm ? 275 : 235), life: 3.1, dmg: r.d, trail: 0, target: tgt, storm: isStorm });
        if (run2.parts.length < 80) run2.parts.push({ x: mx, y: run2.py, vx: 0, vy: 0, life: 0.18, max: 0.18, size: isStorm ? 22 : 15, color: isStorm ? "#38e8ff" : "#fef3c7", kind: "ring" });
        sfx("sawtooth", isStorm ? 320 : 210, isStorm ? 880 : 520, 0.095, 0.025);
        if (comboId === "blades+missiles" && idx % 3 === 1) {
          const bl = auxLv(run2, "blades");
          const cnt = bl + 1;
          const brad = 62 + (bl >= 2 ? 10 : 0) + (bl >= 4 ? 8 : 0);
          for (let i = 0; i < cnt; i++) {
            const ba = (run2.bladeAng || 0) + (i * TAU) / cnt;
            const bx = run2.px + Math.cos(ba) * brad;
            const by = run2.py + Math.sin(ba) * brad;
            run2.pshots.push({ x: bx, y: by, vx: Math.cos(ba) * 440, vy: Math.sin(ba) * 440, dmg: 14 * auxBonus, r: 3, pierce: 0, crit: false, gold: true, fromAux: true });
          }
        }
      }
    }
    if (auxLv(run2, "arc") > 0) {
      run2.arcCd -= dt;
      if (run2.arcCd <= 0) {
        const l = auxLv(run2, "arc");
        run2.arcCd = 1.35 / auxRateMul;
        const chains = (l >= 5 ? 6 : l >= 3 ? 4 : l >= 2 ? 3 : 2) + (comboId === "arc+cryo" ? 2 : 0);
        let from = { x: run2.px, y: run2.py - 10 };
        const hit = [];
        const pts = [from.x, from.y];
        let range = 420;
        for (let k = 0; k < chains; k++) {
          let best = null;
          let bd = range * range;
          for (const e of run2.enemies) {
            if (!isTargetable(e) || hit.includes(e)) continue;
            const d = dist2(from.x, from.y, e.x, e.y);
            if (d < bd) {
              bd = d;
              best = e;
            }
          }
          if (!best) break;
          hit.push(best);
          pts.push(best.x, best.y);
          const chillMul = (comboId === "arc+cryo" && (best.chillT || 0) > 0) ? 1.3 : 1;
          const r = rollDmg(run2, 22 * (1 + (l >= 3 ? 0.35 : 0) + (l >= 5 ? 0.55 : 0)) * run2.droneMul * auxBonus * chillMul);
          damageEnemy(run2, best, r.d, r.crit, false, undefined, true);
          from = { x: best.x, y: best.y };
          range = 245;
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
            if (isTargetable(e) && e.y < run2.py && Math.abs(e.x - bx) < wdt / 2 + e.r * 0.7) {
              const r = rollDmg(run2, 55 * (1 + (l >= 3 ? 0.4 : 0) + (l >= 5 ? 0.4 : 0)));
              damageEnemy(run2, e, r.d, r.crit, true);
            }
          }
        }
        run2.shake = Math.max(run2.shake, 1.2);
        sfx("rail", 1600, 110, 0.28, 0.11);
      }
    }
    const dl = auxLv(run2, "drones");
    const apexSalvoLv = (save.tech && save.tech.apex_salvo) || 0;
    const want = dl <= 0 ? 0 : Math.min(5 + (apexSalvoLv >= 1 ? 1 : 0), dl + (apexSalvoLv >= 1 ? 1 : 0));
    while (run2.drones.length < want) run2.drones.push({ cd: (run2.drones.length * 0.11) % 0.45 });
    if (run2.drones.length > want) run2.drones.length = want;
    run2.droneAng = (run2.droneAng || 0) + dt * 1.8 * (1 + 0.25 * (save.tech.dronesyn || 0));
    const hasDroneSync = auxLv(run2, "cryo") > 0 || auxLv(run2, "arc") > 0;
    run2.drones.forEach((d, i) => {
      d.cd -= dt;
      if (d.cd > 0) return;
      const ang = run2.droneAng + (TAU * i) / Math.max(1, run2.drones.length);
      const dx = run2.px + Math.cos(ang) * 46;
      const dy = run2.py + Math.sin(ang) * 46;
      const droneCands = [];
      let droneHasNonAst = false;
      for (const e of run2.enemies) {
        if (!isTargetable(e)) continue;
        const dd = Math.max(0, Math.hypot(e.x - dx, e.y - dy) - e.r);
        if (dd > 355) continue;
        if (e.kind !== "asteroid") droneHasNonAst = true;
        droneCands.push(e);
      }
      const pool = droneHasNonAst ? droneCands.filter((e) => e.kind !== "asteroid") : droneCands;
      let best = null;
      if (pool.length) {
        const nearestOf = (list) => {
          let b0 = null, bd = 1e9;
          for (const e of list) {
            const dd = Math.max(0, Math.hypot(e.x - dx, e.y - dy) - e.r);
            if (dd < bd) { bd = dd; b0 = e; }
          }
          return b0;
        };
        const drone0 = nearestOf(pool);
        if (i === 0) best = drone0;
        else if (i === 1) {
          let bf = -1;
          for (const e of pool) {
            const spdE = Math.hypot(e.estVx || 0, e.estVy || 0);
            if (spdE > bf + 8) { bf = spdE; best = e; }
            else if (Math.abs(spdE - bf) <= 8) {
              const dd = Math.hypot(e.x - dx, e.y - dy);
              const bd = best ? Math.hypot(best.x - dx, best.y - dy) : 1e9;
              if (dd < bd) { best = e; bf = Math.max(bf, spdE); }
            }
          }
          if (!best) best = drone0;
        } else if (i === 2) {
          const alt = pool.length >= 2 && drone0 ? pool.filter((e) => e !== drone0) : pool;
          let bh = -1;
          for (const e of alt) {
            const hp = (e.hp || 0) + (e.shieldHp || 0);
            if (hp > bh) { bh = hp; best = e; }
          }
        } else {
          const alt = pool.length >= 2 && drone0 ? pool.filter((e) => e !== drone0) : pool;
          let by = -1e9;
          for (const e of alt) {
            if (e.y > by) { by = e.y; best = e; }
          }
        }
      }
      if (!best) {
        d.cd = 0.2;
        return;
      }
      const dIv = dl >= 3 ? 0.36 : dl >= 2 ? 0.45 : 0.54;
      d.cd = dIv / auxRateMul;
      let aimX = best.x, aimY = best.y;
      if (i >= 1) {
        const boltSpd = 580;
        const dist = Math.hypot(best.x - dx, best.y - dy);
        const leadT = clamp(dist / boltSpd, 0, 0.55);
        aimX = best.x + (best.estVx || 0) * leadT;
        aimY = best.y + (best.estVy || 0) * leadT;
      }
      const a = Math.atan2(aimY - dy, aimX - dx);
      const isSync = hasDroneSync && i === 0 && ((run2.droneSalvoCount = (run2.droneSalvoCount || 0) + 1) % 4 === 0);
      const r = rollDmg(run2, 6.5 * (1 + (dl >= 4 ? 0.30 : 0) + (dl >= 5 ? 0.25 : 0)) * run2.droneMul * (1 + 0.15 * (run2.tacAuxDmg || 0)) * (isSync ? 1.45 : 1));
      if (isSync) {
        const pxOff = -Math.sin(a) * 5, pyOff = Math.cos(a) * 5;
        run2.pshots.push({ x: dx + pxOff, y: dy + pyOff, vx: Math.cos(a - 0.05) * 630, vy: Math.sin(a - 0.05) * 630, dmg: r.d * 0.65, r: 3.4, pierce: 0, crit: r.crit, primary: "drone", plv: 4 });
        run2.pshots.push({ x: dx - pxOff, y: dy - pyOff, vx: Math.cos(a + 0.05) * 630, vy: Math.sin(a + 0.05) * 630, dmg: r.d * 0.65, r: 3.4, pierce: 0, crit: r.crit, primary: "drone", plv: 4 });
        if (run2.parts.length < 80) run2.parts.push({ x: dx, y: dy, vx: 0, vy: 0, life: 0.22, max: 0.22, size: 22, color: "#a855f7", kind: "ring" });
        pop(run2, run2.px, run2.py - 34, "⚡ OVERCLOCK SYNC", "#c084fc", 10);
      } else {
        run2.pshots.push({ x: dx, y: dy, vx: Math.cos(a) * 580, vy: Math.sin(a) * 580, dmg: r.d, r: 2.8, pierce: 0, crit: r.crit, primary: "drone" });
      }
    });
    if (auxLv(run2, "nova") > 0) {
      if ((run2.novaCharges || 0) > 0 && !run2.dying && !run2.dead && !run2.clearPhase && run2.inv <= 0) {
        const dangerR = run2.hitR + 28;
        const dangerR2 = dangerR * dangerR;
        let threat = false;
        for (const s of run2.eshots) { if (dist2(run2.px, run2.py, s.x, s.y) < dangerR2) { threat = true; break; } }
        if (!threat) for (const em of run2.emissiles) { if (em.hp > 0 && dist2(run2.px, run2.py, em.x, em.y) < (dangerR + em.r) * (dangerR + em.r)) { threat = true; break; } }
        if (!threat) for (const mn of run2.mines) { if (mn.arm <= 0 && dist2(run2.px, run2.py, mn.x, mn.y) < (dangerR + mn.r) * (dangerR + mn.r)) { threat = true; break; } }
        if (threat) tryReactiveEmp(run2);
      }
    }
    // Aux: Plasma Blades (orbiting energy saw-blades)
    if (auxLv(run2, "blades") > 0 && !run2.clearPhase) {
      const bl = auxLv(run2, "blades");
      const count = bl + 1;
      const rad = 88 + (bl >= 2 ? 12 : 0) + (bl >= 4 ? 12 : 0);
      const spin = (3.4 + bl * 0.58) * (1 + 0.2 * (save.tech.dronesyn || 0)) * (comboId === "blades+grav" ? 1.3 : 1);
      run2.bladeAng = (run2.bladeAng || 0) + spin * dt;
      run2.bladeSfxCd = Math.max(0, (run2.bladeSfxCd || 0) - dt);
      const bDmg = 34 * (1 + (bl >= 2 ? 0.25 : 0) + (bl >= 4 ? 0.35 : 0) + (bl >= 5 ? 0.35 : 0)) * run2.droneMul * auxBonus;
      for (let i = 0; i < count; i++) {
        const a = run2.bladeAng + (i * TAU) / count;
        const bx = run2.px + Math.cos(a) * rad;
        const by = run2.py + Math.sin(a) * rad;
        for (const e of run2.enemies) {
          if (!isTargetable(e) || (e.bladeCd || 0) > 0) continue;
          const hr = e.r + 28;
          if (dist2(bx, by, e.x, e.y) < hr * hr) {
            if (e.kind === "asteroid") {
              e.bladeCd = 0.11;
              damageEnemy(run2, e, bDmg, false, false, 3, true);
              burst(run2, bx, by, "#7dd3fc", 5, 130, 0.22, 2.6);
              continue;
            }
            e.bladeCd = 0.17;
            let mul = 1;
            if (comboId === "blades+grav" && run2.gravPods.some((gp) => gp.travel <= 0 && dist2(gp.x, gp.y, e.x, e.y) < gp.rad * gp.rad)) mul *= 1.4;
            if (comboId === "blades+cryo") {
              if ((e.chillT || 0) > 0) mul *= 1.35;
              e.chillT = Math.max(e.chillT || 0, 2.0);
            }
            const r = rollDmg(run2, bDmg * mul);
            damageEnemy(run2, e, r.d, r.crit, false, undefined, true);
            if (bl >= 3 && e.armor > 0) e.armor = Math.max(0, e.armor - 0.06);
            if (comboId === "arc+blades") {
              let nb = null, nbd = 175 * 175;
              for (const o of run2.enemies) if (o !== e && isTargetable(o)) { const dd = dist2(e.x, e.y, o.x, o.y); if (dd < nbd) { nbd = dd; nb = o; } }
              if (nb) {
                damageEnemy(run2, nb, r.d * 0.5, false, false, undefined, true);
                run2.arcs.push({ pts: [e.x, e.y, nb.x, nb.y], t: 0.13 });
              }
            }
            burst(run2, bx, by, comboId === "blades+cryo" ? "#9ef6ff" : "#a5b4fc", 5, 145, 0.22, 2.8);
            if (run2.parts.length < 80) run2.parts.push({ x: bx, y: by, vx: 0, vy: 0, life: 0.14, max: 0.14, size: 20, color: comboId === "blades+cryo" ? "#9ef6ff" : "#a5b4fc", kind: "ring" });
            if ((run2.bladeSfxCd || 0) <= 0) { run2.bladeSfxCd = 0.09; sfx("sawtooth", 920, 420, 0.045, 0.024); }
          }
        }
      }
    }
    // Aux: Cryo Lance (auto-locking frost beams that chill & shatter)
    if (auxLv(run2, "cryo") > 0 && !run2.clearPhase) {
      run2.cryoCd = (run2.cryoCd || 0) - dt;
      if (run2.cryoCd <= 0) {
        const cl = auxLv(run2, "cryo");
        run2.cryoCd = (cl >= 4 ? 1.55 : 1.85) / auxRateMul;
        const maxT = cl >= 5 ? 4 : cl >= 4 ? 3 : cl >= 2 ? 2 : 1;
        const chillDur = cl >= 4 ? 3.2 : cl >= 2 ? 2.8 : 2.2;
        const cands = run2.enemies.filter((e) => isTargetable(e) && e.kind !== "asteroid" && dist2(run2.px, run2.py, e.x, e.y) < 370 * 370);
        cands.sort((a, b) => dist2(run2.px, run2.py, a.x, a.y) - dist2(run2.px, run2.py, b.x, b.y));
        const targets = cands.slice(0, maxT);
        const hasNovaSync = comboId === "cryo+missiles" || run2.primary === "rail";
        let novaPopped = false;
        for (const e of targets) {
          const wasChilled = (e.chillT || 0) > 0;
          const shatter = wasChilled && cl >= 3;
          const baseD = 22 * (1 + (cl >= 2 ? 0.25 : 0) + (cl >= 5 ? 0.35 : 0)) * (shatter ? 1.35 : 1) * run2.droneMul * auxBonus;
          const r = rollDmg(run2, baseD);
          damageEnemy(run2, e, r.d, r.crit, false, undefined, true);
          e.chillT = Math.max(e.chillT || 0, chillDur);
          run2.cryoBeams.push({ x0: run2.px, y0: run2.py - 10, x1: e.x, y1: e.y, t: 0.32, shatter });
          if (run2.parts.length < 80) run2.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.22, max: 0.22, size: shatter ? 32 : 20, color: "#a5f3fc", kind: "ring" });
          const cHit = run2.cryoHitCount = (run2.cryoHitCount || 0) + 1;
          if (hasNovaSync && !novaPopped && cHit % 3 === 0) {
            novaPopped = true;
            const novaR = 115;
            for (const o of run2.enemies) {
              if (isTargetable(o) && dist2(e.x, e.y, o.x, o.y) < (novaR + o.r) * (novaR + o.r)) {
                o.chillT = Math.max(o.chillT || 0, chillDur + 0.6);
                damageEnemy(run2, o, baseD * 1.1, false, false, undefined, true);
              }
            }
            burst(run2, e.x, e.y, "#67e8f9", 16, 195, 0.38, 3.6);
            run2.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.36, max: 0.36, size: novaR, color: "#67e8f9", kind: "ring" });
            run2.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.26, max: 0.26, size: novaR * 0.62, color: "#ecfeff", kind: "ring" });
            pop(run2, e.x, e.y - 20, "❄ SHATTER NOVA", "#67e8f9", 12);
            sfx("sine", 1900, 740, 0.22, 0.06);
          } else if (shatter) {
            burst(run2, e.x, e.y, "#9ef6ff", 9, 145, 0.32, 3.0);
            pop(run2, e.x, e.y - 16, "SHATTER", "#9ef6ff", 11);
          }
        }
        if (targets.length) sfx("sine", 1500, 920, 0.14, 0.04);
      }
    }
    for (const cb of run2.cryoBeams) cb.t -= dt;
    run2.cryoBeams = run2.cryoBeams.filter((cb) => cb.t > 0);
    // Aux: Gravity Pod (launches singularity well that pulls enemies inward then collapses)
    if (auxLv(run2, "grav") > 0 && !run2.clearPhase) {
      run2.gravCd = (run2.gravCd || 0) - dt;
      if (run2.gravCd <= 0) {
        const gl = auxLv(run2, "grav");
        run2.gravCd = (gl >= 5 ? 3.2 : 3.6) / auxRateMul;
        const count = gl >= 4 ? 2 : 1;
        const rad = (102 + (gl >= 2 ? 24 : 0) + (gl >= 5 ? 22 : 0)) * (1 + 0.12 * (save.tech.dronesyn || 0));
        const dmg = 42 * (1 + (gl >= 2 ? 0.35 : 0) + (gl >= 5 ? 0.45 : 0)) * run2.blastMul;
        const gIdx = run2.gravPodCount = (run2.gravPodCount || 0) + 1;
        const isTesla = comboId === "arc+grav" && gIdx % 2 === 0;
        const isVortexShred = comboId === "blades+grav" && gIdx % 2 === 0;
        for (let k = 0; k < count; k++) {
          const ox = count === 1 ? 0 : (k === 0 ? -46 : 46);
          run2.gravPods.push({ x: clamp(run2.px + ox, 40, run2.w - 40), y: run2.py - 26, vy: -470, travel: 0.50, life: 2.3, maxLife: 2.3, rad, dmg, lv: gl, t: 0, tesla: isTesla, vortexShred: isVortexShred, announced: false });
        }
        sfx("triangle", 280, 120, 0.18, 0.05);
      }
    }
    for (const gp of run2.gravPods) {
      gp.t += dt;
      if (gp.travel > 0) {
        gp.travel -= dt;
        gp.y = clamp(gp.y + gp.vy * dt, 64, run2.h - 80);
        gp.vy *= 1 - dt * 1.9;
      } else {
        gp.life -= dt;
        gp.y = clamp(gp.y - 34 * dt, 64, run2.h - 80);
        gp.comboTick = (gp.comboTick || 0) - dt;
        const pullStr = gp.lv >= 3 ? 135 : 100;
        const trapped = [];
        for (const e of run2.enemies) {
          if (!isTargetable(e)) continue;
          const dx = gp.x - e.x, dy = gp.y - e.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < gp.rad) {
            trapped.push(e);
            if (e.kind !== "boss" && e.kind !== "turret" && e.kind !== "vex") {
              const p = (1 - d / gp.rad) * pullStr;
              e.x = clamp(e.x + (dx / d) * p * dt, 18, run2.w - 18);
              e.y = clamp(e.y + (dy / d) * p * dt, 24, run2.h - 40);
            }
          }
        }
        if (gp.comboTick <= 0 && trapped.length > 0) {
          if (comboId === "arc+grav") {
            gp.comboTick = gp.tesla ? 0.34 : 0.50;
            const maxZ = gp.tesla ? trapped.length : 2;
            const pts = [gp.x, gp.y];
            for (const te of trapped.slice(0, maxZ)) {
              pts.push(te.x, te.y);
              damageEnemy(run2, te, (gp.tesla ? 16 : 9) * auxBonus, false, false, undefined, true);
            }
            if (pts.length > 2) run2.arcs.push({ pts, t: gp.tesla ? 0.22 : 0.14, storm: !!gp.tesla });
            if (gp.tesla && !gp.announced) {
              gp.announced = true;
              pop(run2, gp.x, gp.y - 24, "⚡ TESLA SINGULARITY", "#38e8ff", 12);
              run2.parts.push({ x: gp.x, y: gp.y, vx: 0, vy: 0, life: 0.30, max: 0.30, size: gp.rad * 0.9, color: "#38e8ff", kind: "ring" });
            }
          } else if (comboId === "cryo+grav") {
            gp.comboTick = 0.45;
            for (const te of trapped) {
              te.chillT = Math.max(te.chillT || 0, 1.8);
              damageEnemy(run2, te, 8 * auxBonus, false, false, undefined, true);
            }
          }
        }
        if (gp.life <= 0) {
          gp.done = true;
          const shred = !!gp.vortexShred;
          const blastR = shred ? gp.rad * 1.35 : gp.rad;
          const blastMul = shred ? 1.55 : 1;
        run2.parts.push({ x: gp.x, y: gp.y, vx: 0, vy: 0, life: 0.44, max: 0.44, size: blastR * 1.12, color: shred ? "#ff3b9a" : "#c27dff", kind: "ring" });
        run2.parts.push({ x: gp.x, y: gp.y, vx: 0, vy: 0, life: 0.32, max: 0.32, size: blastR * 0.72, color: shred ? "#ffffff" : "#e9d5ff", kind: "ring" });
        if (shred) { run2.shake = Math.max(run2.shake, 3.2); pop(run2, gp.x, gp.y - 18, "VORTEX SHRED!", "#ff7ad9", 13); }
          burst(run2, gp.x, gp.y, shred ? "#ff5cc8" : "#c27dff", shred ? 22 : 16, shred ? 220 : 175, 0.40, 3.6);
          if (shred) pop(run2, gp.x, gp.y - 20, "🌀 VORTEX SHRED", "#ff7ad9", 13);
          for (const e of run2.enemies) {
            if (isTargetable(e) && dist2(gp.x, gp.y, e.x, e.y) < (blastR + e.r) * (blastR + e.r)) {
              const r = rollDmg(run2, gp.dmg * auxBonus * blastMul);
              damageEnemy(run2, e, r.d, r.crit, false, undefined, true);
            }
          }
          sfx("boom", shred ? 440 : 320, 70, 0.30, 0.11);
        }
      }
    }
    run2.gravPods = run2.gravPods.filter((gp) => !gp.done);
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
    if (run2.clearPhase) { run2.ionBeams = []; run2.ricochetBeams = []; }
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
      for (const kd of run2.keyDrops) {
        if (vac(kd, spd)) { kd.got = true; run2.dataKeys++; run2.st.keysEarned++; burst(run2, run2.px, run2.py, "#ffd24c", 6, 110, 0.3, 3); sfx("triangle", 800, 1600, 0.15, 0.06); }
      }
      run2.keyDrops = run2.keyDrops.filter((kd) => !kd.got);
      for (const cd of run2.coreDrops) {
        if (vac(cd, spd)) { const firstC = !coresDiscovered(save, run2); cd.got = true; run2.starCores++; run2.st.coresEarned = (run2.st.coresEarned || 0) + 1; burst(run2, run2.px, run2.py, "#e879f9", firstC ? 22 : 10, 160, 0.45, 3.5); if (firstC) { pop(run2, run2.px, run2.py - 46, "★ +1 ✦ STAR CORE", "#f0abfc", 14); radioMsg(run2, "TACTICAL", "Quantum relic recovered — Star Core ✦ unlocked in Tech Tree!", "#e879f9", 4.4); sfx("triangle", 520, 1380, 0.45, 0.10); } sfx("triangle", 980, 1960, 0.22, 0.09); }
      }
      run2.coreDrops = run2.coreDrops.filter((cd) => !cd.got);
      if (run2.clearT >= 0.75) {
        // collect anything still out there
        for (const sc of run2.scraps) { run2.scrap += sc.v; run2.scrapEarned += sc.v; run2.st.scrapEarned += sc.v; }
        for (const kd of run2.keyDrops) { run2.dataKeys++; run2.st.keysEarned++; }
        for (const cd of run2.coreDrops) { run2.starCores++; run2.st.coresEarned = (run2.st.coresEarned || 0) + 1; }
        run2.scraps = []; run2.keyDrops = []; run2.coreDrops = []; clearActiveBuffs(run2, true);
        const bonus = Math.round((2 + run2.wave) * scrapMul(run2));
        run2.scrap += bonus; run2.scrapEarned += bonus; run2.st.scrapEarned += bonus;
        run2.st.wavesCleared++;
        recordContract("waves", 1);
        if (run2.waveHits === 0) { run2.st.noHitWaves++; recordContract("noHitWave", 1); }
        syncProgression(run2, false);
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
        run2.bannerT = 0; run2.banner = ""; run2.bannerSub = "";
        if (run2.wave === 20 && !run2.overdrive && !run2.victoryChosen) {
          run2.sectorVictory = true;
          setMode("victory_choice");
          return;
        }
        draft = rollDraft(run2);
        recordTelemetryOffered(draft);
        rerolls = tsum("reroll", "reroll2") + ((run2.coreLv || 0) >= 4 ? 1 : 0);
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
    if (run2.empSlowT > 0) run2.empSlowT = Math.max(0, run2.empSlowT - dt);
    const spd = 330 * run2.speed * (run2.empSlowT > 0 ? 0.72 : 1);
    let kx = 0, ky = 0;
    if (run2.keys["arrowleft"] || run2.keys["a"]) kx -= 1;
    if (run2.keys["arrowright"] || run2.keys["d"]) kx += 1;
    if (run2.keys["arrowup"] || run2.keys["w"]) ky -= 1;
    if (run2.keys["arrowdown"] || run2.keys["s"]) ky += 1;
    if (!run2.dying) run2.px += kx * spd * dt;
    if (!run2.dying) run2.py += ky * spd * dt;
    if (hasMut(run2, "ion") && run2.graceT <= 0) {
      const ang = (run2.ionBaseAng || 0) + run2.t * 0.28 + Math.sin(run2.t * 0.45) * 0.65;
      const mag = 175 + 85 * Math.sin(run2.t * 0.9);
      run2.driftAng = ang;
      run2.driftX = Math.cos(ang) * mag;
      run2.driftY = Math.sin(ang) * mag;
      run2.drift = run2.driftX;
      if (!run2.dying) {
        run2.px += run2.driftX * 0.08 * dt;
        run2.py += run2.driftY * 0.08 * dt;
      }
    } else {
      run2.drift = 0; run2.driftX = 0; run2.driftY = 0;
    }
    if (run2.envWells && run2.envWells.length && !run2.dying) {
      const nd = wellNudge(run2, run2.px, run2.py, dt, 1);
      run2.px += nd[0]; run2.py += nd[1];
    }
    run2.px = clamp(run2.px, 16, run2.w - 16);
    run2.py = clamp(run2.py, 60, run2.h - 30);
    const _vx = dt > 0.001 && Number.isFinite(run2._prevPx) ? (run2.px - run2._prevPx) / dt : 0;
    run2._prevPx = run2.px;
    const _tBank = clamp(_vx * 0.0007, -0.18, 0.18);
    run2.bank = (run2.bank || 0) + (_tBank - (run2.bank || 0)) * Math.min(1, dt * 14);
    run2.regenDelay -= dt;
    if (run2.regenDelay <= 0 && run2.shield < run2.maxShield) run2.shield = Math.min(run2.maxShield, run2.shield + (3 + 1.6 * run2.pas.shield) * run2.regen * dt);
    if (Math.random() < 0.8 && run2.parts.length < 80) run2.parts.push({ x: run2.px + rnd(-3, 3), y: run2.py + 14, vx: rnd(-10, 10), vy: rnd(60, 120), life: 0.3, max: 0.3, size: rnd(1.5, 3), color: "#6fd3ff", kind: "dot" });
    fireWeapons(run2, dt);
    run2.waveT += dt;
    if (run2.radio) { run2.radio.t -= dt; if (run2.radio.t <= 0) run2.radio = null; }
    // Spawn mid-wave miniboss or recurring rival Vex
    if (run2.mutator !== "boss" && !run2.miniSpawned && run2.wave >= 2 && run2.spawned >= Math.floor(run2.quota * 0.5)) {
      run2.miniSpawned = true;
      const hadBuff = COMBAT_BUFF_IDS.some((k) => run2.pu[k] > 0);
      for (const k of COMBAT_BUFF_IDS) run2.pu[k] = 0;
      run2.aegisCharges = 0; run2.activeBuff = null;
      if (hadBuff) pop(run2, run2.px, run2.py - 44, "BUFFS JAMMED", "#ff6b85", 12);
      if (run2.wave % (SECTOR_WAVES * 2) === 3) { // v0.13: every other sector (waves 3, 11, 19)
        run2.vexCount++;
        const vx = mkEnemy(run2, "vex", run2.w / 2, -45, 0);
        vexArrivalBlast(run2, vx);
        run2.enemies.push(vx); run2.mini = vx;
        run2.banner = "DUEL ENGAGED · 1v1";
        run2.bannerSub = vx.label + " · Regular spawns paused";
        run2.bannerT = 2.0;
        const totalVex = Math.floor(vx.vl || 1);
        const vMsg = totalVex <= 1 ? "Clear the lane. Just you and me, pilot."
          : totalVex === 2 ? "Found you again, pilot. 1-on-1 — try tracking my holo-decoy!"
          : totalVex === 3 ? "Round 3 duel. Hunter missiles & blink-thrusters online."
          : "Encounter #" + totalVex + " — full crimson arsenal. Survive this!";
        radioMsg(run2, "VEX", vMsg, "#ff4d6d", 3.8);
        sfx("sawtooth", 240, 620, 0.3, 0.08);
      } else if (run2.wave >= 6 && run2.wave % SECTOR_WAVES === 2) {
        const mkKind = MINIBOSS_IDS[Math.floor((run2.wave - 6) / SECTOR_WAVES) % MINIBOSS_IDS.length];
        const teamChance = run2.wave >= 15 ? 0.60 : (run2.wave >= 10 || (run2.threatLv || 0) >= 2) ? 0.35 : 0;
        if (Math.random() < teamChance) {
          const partners = TEAMUP_MINI_IDS.filter((id) => id !== mkKind);
          const mk2 = partners[Math.floor(Math.random() * partners.length)];
          const m1 = mkEnemy(run2, mkKind, run2.w * 0.30, -45, 0);
          const m2 = mkEnemy(run2, mk2, run2.w * 0.70, -52, 0);
          for (const m of [m1, m2]) {
            m.hp = Math.round(m.hp * 0.80); m.maxHp = m.hp;
            if (m.maxShieldHp) { m.maxShieldHp = Math.round(m.maxShieldHp * 0.80); m.shieldHp = m.maxShieldHp; }
          }
          run2.enemies.push(m1, m2); run2.mini = m1;
          run2.banner = "MINIBOSS TEAM-UP";
          run2.bannerSub = MINIBOSSES[mkKind].name + " + " + MINIBOSSES[mk2].name;
          run2.bannerT = 2.0;
          sfx("sawtooth", 180, 520, 0.42, 0.09);
        } else {
          const mb = mkEnemy(run2, mkKind, run2.w / 2, -45, 0);
          run2.enemies.push(mb); run2.mini = mb;
          pop(run2, run2.w / 2, 54, "MINIBOSS", MINIBOSSES[mkKind].color, 13);
          sfx("sawtooth", 180, 420, 0.35, 0.08);
        }
      }
    }
    // v0.23: Kestrel-7 is now summoned via the rare KESTREL-7 beacon pickup (or Distress Beacon passive).
    // Safety net: a normal escort never stays in a boss fight
    if (run2.mutator === "boss" && run2.ally && !run2.ally.rescue && !run2.ally.leaving) run2.ally.leaving = true;
    if (run2.ally) {
      const a = run2.ally;
      a.t += dt;
      if (!a.leaving) {
        const tx = run2.w * 0.5 + Math.sin(a.t * 1.4) * (run2.w * 0.32);
        const ty = run2.h * 0.72 + Math.cos(a.t * 1.9) * 26;
        a.x += (tx - a.x) * Math.min(1, dt * 4);
        a.y += (ty - a.y) * Math.min(1, dt * 4);
        if (!a.pulsed && a.t >= 5.5) {
          a.pulsed = true;
          run2.shield = Math.min(run2.maxShield, run2.shield + Math.round(run2.maxShield * 0.3));
          run2.kestrelBarrier = Math.min(2, run2.kestrelBarrier + 1);
          run2.parts.push({ x: run2.px, y: run2.py, vx: 0, vy: 0, life: 0.45, max: 0.45, size: 55, color: "#4de3ff", kind: "ring" });
          pop(run2, run2.px, run2.py - 36, "SHIELD & BARRIER BOOST", "#4de3ff", 13);
          sfx("sine", 700, 1400, 0.25, 0.06);
        }
        a.pdFlash = Math.max(0, (a.pdFlash || 0) - dt);
        // Point-Defense Aura: vaporize enemy bullets & missiles within 52px
        const pdR2 = 52 * 52;
        for (const sh of run2.eshots) {
          if (dist2(a.x, a.y, sh.x, sh.y) < pdR2) {
            sh.y = 9999;
            a.pdFlash = 0.18;
            if (run2.pdLines.length < 10) run2.pdLines.push({ x0: a.x, y0: a.y, x1: sh.x, y1: sh.y, t: 0.12 });
            burst(run2, sh.x, sh.y, "#4de3ff", 2, 70, 0.2, 2);
          }
        }
        for (const em of run2.emissiles) {
          if (dist2(a.x, a.y, em.x, em.y) < pdR2) {
            em.hp = 0; em.dead = true;
            a.pdFlash = 0.18;
            if (run2.pdLines.length < 10) run2.pdLines.push({ x0: a.x, y0: a.y, x1: em.x, y1: em.y, t: 0.16 });
            burst(run2, em.x, em.y, "#4de3ff", 5, 110, 0.3, 2.5);
          }
        }
        a.fire -= dt;
        if (a.fire <= 0) {
          const best = pickHomingTarget(run2, a.x, a.y, 1e9, null, 1e9);
          if (best) {
            const ang = Math.atan2(best.y - a.y, best.x - a.x);
            const r = rollDmg(run2, 9 + run2.wave * 1.2);
            run2.pshots.push({ x: a.x - 6, y: a.y - 10, vx: Math.cos(ang) * 620, vy: Math.sin(ang) * 620, dmg: r.d * 0.8, r: 3.5, pierce: 0, crit: false, gold: true });
            run2.pshots.push({ x: a.x + 6, y: a.y - 10, vx: Math.cos(ang) * 620, vy: Math.sin(ang) * 620, dmg: r.d * 0.8, r: 3.5, pierce: 0, crit: false, gold: true });
            a.fire = 0.46;
          } else a.fire = 0.2;
        }
        if (a.t >= a.dur) {
          a.leaving = true;
          radioMsg(run2, "KESTREL-7", "Fuel low \u2014 see you next sector!", "#4de3ff", 3.2);
        }
      } else {
        a.y -= 520 * dt;
        if (run2.parts.length < 80) run2.parts.push({ x: a.x, y: a.y + 14, vx: rnd(-15, 15), vy: 180, life: 0.3, max: 0.3, size: 3, color: "#4de3ff", kind: "dot" });
        if (a.y < -60) run2.ally = null;
      }
    }
    run2.pupDropCd = Math.max(0, (run2.pupDropCd || 0) - dt);
    const vexDuel = run2.enemies.some(vexAlive);
    const miniActive = run2.enemies.some((e) => e.hp > 0 && !e.sectorHeavy && (e.kind === "mfrigate" || e.kind === "mcruiser" || e.kind === "mcarrier" || e.kind === "mdredger" || e.kind === "msolar" || e.kind === "mprism" || e.kind === "elite"));
    const champActive = !miniActive && run2.enemies.some((e) => e.hp > 0 && e.hero);
    if (run2.overdrive && !run2.dead && !run2.dying) {
      run2.odTime = (run2.odTime || 0) + dt;
      const tMin = run2.odTime / 60;
      const odScale = 1 + 0.08 * tMin + 0.045 * tMin * tMin;
      run2.odThreat = odScale;
      const drip = 25 * odScale * dt;
      run2.odBonus = (run2.odBonus || 0) + drip;
      run2.score += drip;
      run2.odSpawnT = (run2.odSpawnT || 0) - dt;
      const odCap = Math.min(28, 12 + Math.floor(tMin * 2.5));
      if (run2.odSpawnT <= 0 && activeRegularEnemies(run2) < odCap) {
        const beforeLen = run2.enemies.length;
        spawnOne(run2);
        for (let i = beforeLen; i < run2.enemies.length; i++) {
          const ne = run2.enemies[i];
          if (ne && ne.kind !== "asteroid") {
            ne.hp = Math.round(ne.hp * odScale); ne.maxHp = ne.hp;
            if (ne.maxShieldHp) { ne.maxShieldHp = Math.round(ne.maxShieldHp * odScale); ne.shieldHp = ne.maxShieldHp; }
          }
        }
        run2.odSpawnT = Math.max(0.16, 0.72 / Math.sqrt(odScale)) * rnd(0.8, 1.15);
      }
      run2.odMiniCd = (run2.odMiniCd === undefined ? 26 : run2.odMiniCd) - dt;
      if (run2.odMiniCd <= 0 && !miniActive) {
        run2.odMiniCd = Math.max(18, 28 - tMin * 1.4);
        const k1 = TEAMUP_MINI_IDS[Math.floor(Math.random() * TEAMUP_MINI_IDS.length)];
        const others = TEAMUP_MINI_IDS.filter((id) => id !== k1);
        const k2 = others[Math.floor(Math.random() * others.length)];
        const m1 = mkEnemy(run2, k1, run2.w * 0.30, -45, 0);
        const m2 = mkEnemy(run2, k2, run2.w * 0.70, -52, 0);
        for (const m of [m1, m2]) {
          m.hp = Math.round(m.hp * 0.80 * odScale); m.maxHp = m.hp;
          if (m.maxShieldHp) { m.maxShieldHp = Math.round(m.maxShieldHp * 0.80 * odScale); m.shieldHp = m.maxShieldHp; }
        }
        run2.enemies.push(m1, m2); run2.mini = m1;
        run2.banner = "OVERDRIVE TEAM-UP";
        run2.bannerSub = MINIBOSSES[k1].name + " + " + MINIBOSSES[k2].name;
        run2.bannerT = 1.9;
        sfx("sawtooth", 190, 540, 0.38, 0.08);
      }
      run2.odVexCd = (run2.odVexCd === undefined ? 55 : run2.odVexCd) - dt;
      if (run2.odVexCd <= 0 && !vexDuel) {
        run2.odVexCd = Math.max(38, 55 - tMin * 2);
        run2.vexCount = (run2.vexCount || 0) + 1;
        const vx = mkEnemy(run2, "vex", run2.w / 2, -45, 0);
        vx.hp = Math.round(vx.hp * Math.min(2.5, 0.75 * odScale)); vx.maxHp = vx.hp;
        run2.enemies.push(vx); run2.mini = vx;
        radioMsg(run2, "VEX", "Overdrive ambush — let's see how long you last!", "#ff4d6d", 3.0);
        sfx("sawtooth", 240, 620, 0.3, 0.08);
      }
    }
    if (!run2.overdrive && run2.mutator !== "boss" && !vexDuel && !miniActive && run2.spawned < run2.quota) {
      run2.spawnT -= dt;
      if (run2.spawnT <= 0) {
        const cap = champActive ? Math.max(3, Math.floor(maxActiveEnemies(run2) * 0.55)) : maxActiveEnemies(run2);
        if (activeRegularEnemies(run2) < cap) {
          spawnOne(run2);
          run2.spawned++;
          const tCad = Math.max(0.55, 1 - 0.12 * (run2.threatLv || 0));
          const baseIv = (hasMut(run2, "swarm") ? 0.62 : (run2.wave <= 2 ? 1.02 : 0.88)) * (hasThreat(run2, "relentless_vanguard") ? 0.76 : 1) * tCad * (champActive ? 2.2 : 1);
          const breather = run2.spawned % 8 === 0 ? 1.45 : 0;
          run2.spawnT = Math.max(0.26, baseIv - (run2.wave - 1) * 0.026) * rnd(0.8, 1.2) + breather;
        } else {
          run2.spawnT = 0.25;
        }
      }
    }
    if ((hasMut(run2, "asteroids") || run2.waveTheme === "asteroid_gauntlet") && !vexDuel && run2.spawned < run2.quota) {
      run2.astT -= dt;
      if (run2.astT <= 0) {
        const gaunt = run2.waveTheme === "asteroid_gauntlet";
        run2.astT = gaunt ? rnd(0.95, 1.55) : rnd(1.8, 3.0);
        const activeAst = run2.enemies.filter((x) => x.kind === "asteroid" && x.hp > 0);
        const bigAst = activeAst.filter((x) => (x.astStage || 1) >= 2).length;
        if (activeAst.length < (gaunt ? 8 : 6) && bigAst < (gaunt ? 5 : 4)) {
          let ax = rnd(36, run2.w - 36);
          for (let tries = 0; tries < 6; tries++) {
            const cand = rnd(36, run2.w - 36);
            if (!activeAst.some((o) => o.y < 160 && Math.abs(o.x - cand) < 70)) { ax = cand; break; }
          }
          const a = mkEnemy(run2, "asteroid", ax, -42, rnd(-20, 20));
          run2.enemies.push(a);
        }
      }
    }
    if ((hasMut(run2, "crossfire") || run2.waveTheme === "crossfire_corridor") && !vexDuel) {
      run2.sideT -= dt;
      if (run2.sideT <= 0) {
        run2.sideT = rnd(2.8, 4.2);
        if (run2.enemies.filter((x) => x.kind === "side" && x.hp > 0).length < 2 && activeRegularEnemies(run2) < maxActiveEnemies(run2) + 1) {
          const left = Math.random() < 0.5;
          const s = mkEnemy(run2, "side", left ? -20 : run2.w + 20, rnd(run2.h * 0.12, run2.h * 0.45), left ? 90 : -90);
          run2.enemies.push(s);
        }
      }
    }
    for (const e of run2.enemies) {
      if (e.vexDefeat) { updateVexDefeat(run2, e, dt); continue; }
      if (e.hp <= 0) continue;
      e.t += dt;
      e.flash = Math.max(0, e.flash - dt);
      if (e.bladeCd > 0) e.bladeCd = Math.max(0, e.bladeCd - dt);
      if (e.chillT > 0) e.chillT = Math.max(0, e.chillT - dt);
      if (e.burnT > 0) {
        e.burnT = Math.max(0, e.burnT - dt);
        e.burnAcc = (e.burnAcc || 0) + dt;
        if (e.burnAcc >= 0.25) {
          const bdt = e.burnAcc; e.burnAcc = 0;
          if (e.hp > 0) damageEnemy(run2, e, (e.burnDps || 8) * bdt, false, false);
          if (e.hp <= 0) continue;
        }
      }
      if (e.warpIn > 0) e.warpIn = Math.max(0, e.warpIn - dt);
      const edt = e.chillT > 0 ? dt * 0.65 : dt;
      // v0.31: Tempest Carrier squadron craft fly in synchronized formation and fire patterned volleys
      if (e.squad) { updateSquadronCraft(run2, e, edt); continue; }
      // v0.23: Hero Escort Wingmen smoothly hold tight formation alongside their Hero Commander
      if (e.escortOf) {
        if (e.escortOf.hp > 0) {
          const tx = clamp(e.escortOf.x + (e.escortOx || 0), 18, run2.w - 18);
          const ty = clamp(e.escortOf.y + (e.escortOy || 22), -20, run2.h * 0.78);
          e.x += (tx - e.x) * Math.min(1, edt * 5.2);
          e.y += (ty - e.y) * Math.min(1, edt * 5.2);
          e.fire -= edt / (diffOf().fire * waveFireMul(run2.wave));
          if (e.fire <= 0 && e.y > 28 && e.y < run2.py - 55) {
            e.fire = rnd(1.55, 2.35);
            eShoot(run2, e.x, e.y + 10, aim(run2, e.x, e.y), eShotSpd(run2, 205), 10);
          }
          continue;
        } else {
          e.escortOf = null;
        }
      }
      // v0.21/v0.23: Differentiated spatial movement choreography (dive swoopers, V-flythrough, diagonal ribbons, pincers, flankers, advancing siege)
      if (e.moveStyle === "dive_swoop") {
        const dir = e.swoopDir || 1;
        const peak = e.swoopPeakY || run2.h * 0.52;
        if (!e.swoopTurning) {
          e.y += e.vy * edt;
          e.x += dir * (48 + (e.y / Math.max(1, peak)) * 65) * edt;
          if (e.y >= peak) e.swoopTurning = true;
        } else {
          e.y += e.vy * 0.58 * edt;
          e.x += dir * 138 * edt;
        }
        e.fire -= edt / (diffOf().fire * waveFireMul(run2.wave));
        if (e.fire <= 0 && e.y > 40 && e.y < run2.py - 70) {
          e.fire = rnd(1.5, 2.2);
          eShoot(run2, e.x, e.y + 10, aim(run2, e.x, e.y), eShotSpd(run2, 205), 9);
        }
        if (e.x < -38 || e.x > run2.w + 38 || e.y > run2.h + 36) e.hp = 0;
        continue;
      }
      if (e.moveStyle === "diag_ribbon") {
        const dir = e.swoopDir || 1;
        const peak = e.swoopPeakY || run2.h * 0.68;
        if (e.y < peak) {
          e.y += e.vy * edt;
          e.x += dir * 92 * edt;
        } else {
          e.y += e.vy * 0.42 * edt;
          e.x += dir * 165 * edt;
        }
        e.fire -= edt / (diffOf().fire * waveFireMul(run2.wave));
        if (e.fire <= 0 && e.y > 35 && e.y < run2.py - 55) {
          e.fire = rnd(1.25, 1.85);
          const a = aim(run2, e.x, e.y);
          eShoot(run2, e.x, e.y + 10, a, eShotSpd(run2, 220), 9);
          if (run2.wave >= 4 || (run2.threatLv || 0) >= 1) eShoot(run2, e.x, e.y + 10, a + dir * 0.12, eShotSpd(run2, 210), 9);
        }
        if (e.x < -42 || e.x > run2.w + 42 || e.y > run2.h + 42) e.hp = 0;
        continue;
      }
      if (e.moveStyle === "lane_pincer") {
        const sd = e.pincerSide || 1;
        const depth = e.pincerDepth || run2.h * 0.64;
        if (e.y < depth) {
          e.y += e.vy * edt;
          e.x = clamp(e.x - sd * 24 * edt, 22, run2.w - 22);
        } else {
          e.y += e.vy * 0.35 * edt;
          e.x -= sd * 135 * edt;
        }
        e.fire -= edt / (diffOf().fire * waveFireMul(run2.wave));
        if (e.fire <= 0 && e.y > 36 && e.y < run2.py - 45) {
          e.fire = rnd(1.3, 1.9);
          const a = aim(run2, e.x, e.y);
          eShoot(run2, e.x, e.y + 10, a - 0.08, eShotSpd(run2, 215), 9);
          eShoot(run2, e.x, e.y + 10, a + 0.08, eShotSpd(run2, 215), 9);
        }
        if (e.x < -42 || e.x > run2.w + 42 || e.y > run2.h + 42) e.hp = 0;
        continue;
      }
      if (e.moveStyle === "v_flythrough") {
        e.y += e.vy * edt;
        e.x = clamp((e.vOriginX !== undefined ? e.vOriginX : e.x) + Math.sin(e.t * 1.8) * 28, 18, run2.w - 18);
        e.fire -= edt / (diffOf().fire * waveFireMul(run2.wave));
        if (e.fire <= 0 && e.y > 30 && e.y < run2.py - 70) {
          e.fire = rnd(1.55, 2.25);
          const a = Math.PI / 2 + rnd(-0.12, 0.12);
          if (run2.wave >= 8 || (run2.threatLv || 0) >= 2) {
            for (let k = -1; k <= 1; k++) eShoot(run2, e.x, e.y + 10, a + k * 0.14, eShotSpd(run2, 205), 9);
          } else if (run2.wave >= 4 || (run2.threatLv || 0) >= 1) {
            eShoot(run2, e.x - 5, e.y + 10, a, eShotSpd(run2, 202), 8);
            eShoot(run2, e.x + 5, e.y + 10, a, eShotSpd(run2, 202), 8);
          } else {
            eShoot(run2, e.x, e.y + 10, a, eShotSpd(run2, 195), 8);
          }
        }
        if (e.y > run2.h + 50 || e.x < -60 || e.x > run2.w + 60) e.hp = 0;
        continue;
      }
      if (e.moveStyle === "side_sweep") {
        const dir = e.sweepDir || (e.vx >= 0 ? 1 : -1);
        e.x += dir * 108 * edt;
        e.y = clamp((e.sweepBaseY || e.y) + Math.sin(e.t * 2.4 + (e.ph || 0)) * 38, 46, run2.h * 0.62);
        e.vx = dir * 108;
        e.fire -= edt / (diffOf().fire * waveFireMul(run2.wave));
        if (e.fire <= 0 && e.x > 16 && e.x < run2.w - 16) {
          e.fire = rnd(1.15, 1.65);
          const a = aim(run2, e.x, e.y);
          eShoot(run2, e.x, e.y + 8, a - 0.10, eShotSpd(run2, 205), 9);
          eShoot(run2, e.x, e.y + 8, a + 0.10, eShotSpd(run2, 205), 9);
        }
        if ((dir > 0 && e.x > run2.w + 36) || (dir < 0 && e.x < -36)) e.hp = 0;
        continue;
      }
      if (e.moveStyle === "advancing_siege") {
        const floorY = e.siegeFloor || run2.h * 0.44;
        const distToP = Math.hypot(run2.px - e.x, run2.py - e.y);
        if (e.y < floorY && distToP > 130) {
          e.y += Math.max(22, e.vy * 0.62) * edt;
        } else if (distToP < 115 && e.y > 70) {
          e.y -= 30 * edt;
        }
        e.x = clamp(e.x + Math.sin(e.t * 0.85 + (e.ph || 0)) * 58 * edt, 28, run2.w - 28);
      }
      switch (e.kind) {
        case "scout":
          e.y += e.vy * edt;
          if (e.flank) { e.x += e.flank * 55 * edt + Math.sin(e.t * 2 + e.ph) * 20 * edt; e.vx = e.flank; }
          else e.x += Math.sin(e.t * 2 + e.ph) * 34 * edt;
          e.fire -= edt / (diffOf().fire * waveFireMul(run2.wave));
          if (e.fire <= 0 && e.y > 20 && e.y < run2.py - 72) {
            e.fire = rnd(1.85, 2.7);
            const sa = aim(run2, e.x, e.y);
            if (run2.wave >= 8 || (run2.threatLv || 0) >= 2) {
              for (let k = -1; k <= 1; k++) eShoot(run2, e.x, e.y + 10, sa + k * 0.15, eShotSpd(run2, 208), 9);
            } else if (run2.wave >= 4 || (run2.threatLv || 0) >= 1) {
              eShoot(run2, e.x, e.y + 10, sa - 0.08, eShotSpd(run2, 202), 9);
              eShoot(run2, e.x, e.y + 10, sa + 0.08, eShotSpd(run2, 202), 9);
            } else {
              eShoot(run2, e.x, e.y + 10, sa, eShotSpd(run2, 195), 8);
            }
          }
          break;
        case "volatile": {
          const targetY = Math.min(run2.h * 0.54, 155 + Math.sin(e.t * 1.4 + e.ph) * 62);
          if (e.y < targetY) e.y += e.vy * edt;
          else e.y += (targetY - e.y) * 1.5 * edt;
          e.x = clamp(e.x + Math.sin(e.t * 2.0 + e.ph) * 76 * edt, 24, run2.w - 24);
          e.fire -= edt / (diffOf().fire * waveFireMul(run2.wave));
          if (e.fire <= 0 && e.y > 30 && e.y < run2.py - 60) {
            e.fire = rnd(1.9, 2.6);
            const va = aim(run2, e.x, e.y);
            eShoot(run2, e.x, e.y + 12, va - 0.16, eShotSpd(run2, 195), 10);
            eShoot(run2, e.x, e.y + 12, va + 0.16, eShotSpd(run2, 195), 10);
          }
          break;
        }
        case "sniper": {
          if (e.y < run2.h * 0.14) e.y += e.vy * edt;
          else e.x += Math.sin(e.t * 0.7 + e.ph) * 40 * edt;
          if (e.aim > 0) {
            e.aim -= edt;
            if (e.aim > 0.35) e.aimAng = aim(run2, e.x, e.y);
            if (e.aim <= 0) { eShoot(run2, e.x, e.y + 8, e.aimAng, eShotSpd(run2, 520), 16); e.fire = rnd(2.2, 3); sfx("sawtooth", 900, 200, 0.12, 0.04); }
          } else {
            e.fire -= edt / diffOf().fire;
            if (e.fire <= 0 && e.y > 0) e.aim = 1.0;
          }
          break;
        }
        case "sdrone": {
          // v0.22 Aggressive Hive Escort: swoops toward upper-mid band & fires 3-way needle bursts
          const targetY = Math.min(run2.h * 0.56, 175 + Math.sin(e.t * 1.6 + e.ph) * 58);
          e.y += (e.y < targetY ? e.vy : (targetY - e.y) * 1.8) * edt;
          e.x = clamp(e.x + Math.sin(e.t * 2.6 + e.ph) * 115 * edt, 26, run2.w - 26);
          e.fire = (e.fire === undefined ? 1.2 : e.fire) - edt / (diffOf().fire * waveFireMul(run2.wave));
          if (e.fire <= 0 && e.y > 24 && e.y < run2.h * 0.72) {
            e.fire = rnd(1.75, 2.35);
            const a = aim(run2, e.x, e.y);
            for (let k = -1; k <= 1; k++) {
              run2.eshots.push({ x: e.x, y: e.y + 10, vx: Math.cos(a + k * 0.22) * eShotSpd(run2, 215), vy: Math.sin(a + k * 0.22) * eShotSpd(run2, 215), r: 3.6, dmg: 11, needle: true });
            }
          }
          break;
        }
        case "pod": {
          // v0.11: Swarm Pods slowly seek the player like live organic enemies
          const dx = run2.px - e.x, dy = run2.py - e.y;
          const d = Math.hypot(dx, dy) || 1;
          const seekSpd = 48;
          e.vx += ((dx / d) * seekSpd - e.vx) * Math.min(1, edt * 2.4);
          e.vy += ((dy / d) * seekSpd - e.vy) * Math.min(1, edt * 2.4);
          e.x = clamp(e.x + (e.vx + Math.sin(e.t * 4.2 + e.ph) * 14) * edt, 18, run2.w - 18);
          e.y += e.vy * edt;
          if (e.t > 8.5 || d < 58) {
            for (let k = 0; k < 2; k++) { const sd = mkEnemy(run2, "sdrone", e.x + (k === 0 ? -12 : 12), e.y, 0); sd.ph = k * 3; run2.enemies.push(sd); }
            burst(run2, e.x, e.y, "#b6ff4d", 10, 120, 0.4, 3);
            e.hp = 0;
          }
          break;
        }
        case "cruiser": {
          if (e.y < run2.h * 0.24) e.y += e.vy * edt;
          else e.x = clamp(e.x + Math.sin(e.t * 0.9 + e.ph) * 44 * edt, 32, run2.w - 32);
          e.fire -= edt / (diffOf().fire * waveFireMul(run2.wave));
          if (e.fire <= 0 && e.y > 20) {
            e.fire = rnd(2.2, 3.0);
            const a = aim(run2, e.x, e.y);
            for (let k = -1; k <= 1; k++) eShoot(run2, e.x + k * 10, e.y + 16, a + k * 0.16, eShotSpd(run2, 185), 11);
            if (hasThreat(run2, "missile_barrage") && Math.random() < 0.72) spawnEMissile(run2, e.x, e.y + 18, a, 185, 15);
          }
          break;
        }
        case "turret": {
          const b = run2.boss;
          if (!b || b.hp <= 0) { e.hp = 0; e.wreck = false; break; }
          e.x = b.x + e.side * (b.btype === "dread" ? 74 : 50);
          e.y = b.y + 10;
          if (e.wreck) {
            e.smoke = (e.smoke || 0) - edt;
            if (e.smoke <= 0 && run2.parts.length < 80) { e.smoke = 0.16; run2.parts.push({ x: e.x + rnd(-4, 4), y: e.y - 6, vx: rnd(-12, 12), vy: rnd(-50, -25), life: 0.7, max: 0.7, size: rnd(3, 5), color: Math.random() < 0.3 ? "#ff8a3d" : "#6b6b78", kind: "dot" }); }
            break;
          }
          if (b.y < 60 || (e.hardpoint && !e.active)) break;
          if (e.role === "mortar") {
            e.mortarCd = (e.mortarCd === undefined ? 2.2 : e.mortarCd) - edt / diffOf().fire;
            if (e.mortarCd <= 0 && !b.sweeping) {
              e.mortarCd = run2.bossPhase === 3 ? 3.1 : 3.8;
              const mc = run2.bossPhase >= 2 ? 2 : 1;
              for (let k = 0; k < mc; k++) {
                const tx = clamp(run2.px + (k - (mc - 1) / 2) * 86 + rnd(-22, 22), 32, run2.w - 32);
                const ty = clamp(run2.py + rnd(-20, 26), 90, run2.h - 46);
                mortar(run2, e.x, e.y + 14, tx, ty, 1.45 + k * 0.18, true);
              }
              /* quiet */
              sfx("sine", 340, 160, 0.14, 0.05);
            }
          }
          e.fire -= edt / diffOf().fire;
          if (e.fire <= 0) {
            if (b.sweeping) { e.fire = 0.6; break; }
            e.fire = run2.bossPhase === 3 ? 2.1 : 2.5;
            const a = aim(run2, e.x, e.y);
            eShoot(run2, e.x, e.y + 12, a, eShotSpd(run2, 185), 10);
          }
          break;
        }
        case "weaver":
          e.y += e.vy * edt;
          e.x += Math.cos(e.t * 2.6 + e.ph) * 150 * edt;
          e.fire -= edt / (diffOf().fire * waveFireMul(run2.wave));
          if (run2.wave >= 1 && e.fire <= 0 && e.y > 10 && e.y < run2.py - 120) { e.fire = rnd(2.6, 3.8); const a = aim(run2, e.x, e.y); for (let k = -1; k <= 1; k += 2) eShoot(run2, e.x, e.y + 8, a + k * 0.25, eShotSpd(run2, 188), 8); }
          break;
        case "frag":
          e.y += e.vy * edt;
          e.x += e.vx * edt;
          e.vx *= 1 - edt * 1.5;
          break;
        case "splitter":
          e.y += e.vy * edt;
          e.x += Math.sin(e.t * 1.2 + e.ph) * 40 * edt;
          break;
        case "gunship":
          if (e.y < run2.h * 0.22) e.y += e.vy * edt;
          else e.x += Math.sin(e.t * 0.8 + e.ph) * 60 * edt;
          e.fire -= edt / (diffOf().fire * waveFireMul(run2.wave));
          if (e.fire <= 0 && e.y > 0) {
            e.fire = rnd(1.9, 2.6) * (run2.wave >= 3 ? 1 : 1.2);
            const a = aim(run2, e.x, e.y);
            if (run2.wave >= 7) {
              for (let k = -1; k <= 1; k++) eShoot(run2, e.x, e.y + 12, a + k * 0.32, eShotSpd(run2, 215), 11);
            } else {
              for (const k of [-1, 1]) eShoot(run2, e.x, e.y + 12, a + k * 0.20, eShotSpd(run2, 210), 11);
            }
          }
          break;
        case "elite":
          if (e.y < run2.h * 0.18) e.y += e.vy * edt;
          else e.x += Math.sin(e.t * 0.6 + e.ph) * 80 * edt;
          e.fire -= edt / diffOf().fire;
          if (e.fire <= 0 && e.y > 0) {
            e.fire = 1.55;
            const a = aim(run2, e.x, e.y);
            for (let k = -1; k <= 1; k++) eShoot(run2, e.x, e.y + 14, a + k * 0.22, eShotSpd(run2, 240), 13);
          }
          break;
        case "lancer": {
          if (e.dashing) {
            e.y += 520 * edt;
            if (run2.parts.length < 80) run2.parts.push({ x: e.x + rnd(-3, 3), y: e.y - 14, vx: rnd(-15, 15), vy: -80, life: 0.22, max: 0.22, size: 3, color: "#ff6a3d", kind: "dot" });
          } else if (e.dashTele > 0) {
            e.dashTele -= edt;
            if (e.dashTele <= 0) {
              e.dashing = true;
              sfx("sawtooth", 300, 900, 0.16, 0.04);
            }
          } else {
            if (e.y < run2.h * 0.16) e.y += e.vy * edt;
            else {
              e.x += clamp(run2.px - e.x, -120 * edt, 120 * edt);
              e.dashTele = 0.85;
            }
          }
          break;
        }
        case "prism": {
          e.rot = (e.rot || 0) + edt * 0.9;
          if (e.y < run2.h * 0.26) e.y += e.vy * edt;
          else e.x += Math.sin(e.t * 0.8 + e.ph) * 55 * edt;
          if (e.pulseT > 0) {
            e.pulseT -= edt;
            if (e.pulseT <= 0) {
              const baseA = e.rot;
              for (let k = 0; k < 4; k++) eShoot(run2, e.x, e.y, baseA + k * (Math.PI / 2), eShotSpd(run2, 155), 11);
              sfx("triangle", 640, 420, 0.12, 0.035);
            }
          } else {
            e.fire -= edt / (diffOf().fire * waveFireMul(run2.wave));
            if (e.fire <= 0 && e.y > 24) { e.pulseT = 0.6; e.fire = rnd(2.2, 3.0); }
          }
          break;
        }
        case "mortar": {
          if (e.y < run2.h * 0.20) e.y += e.vy * edt;
          else e.x += Math.sin(e.t * 0.55 + e.ph) * 48 * edt;
          e.fire -= edt / (diffOf().fire * waveFireMul(run2.wave));
          if (e.fire <= 0 && e.y > 20) {
            e.fire = rnd(2.8, 3.6);
            const tx = clamp(run2.px + rnd(-32, 32), 36, run2.w - 36);
            const ty = clamp(run2.py + rnd(-36, 18), 90, run2.h - 52);
            run2.mortars.push({ x: e.x, y: e.y + 12, sx: e.x, sy: e.y + 12, tx, ty, t: 1.55, T: 1.55, cluster: true });
            sfx("sine", 240, 140, 0.16, 0.04);
          }
          break;
        }
        case "stalker": {
          if (e.y < run2.h * 0.19) e.y += e.vy * edt;
          else e.x += Math.sin(e.t * 0.95 + e.ph) * 85 * edt;
          if (e.aim > 0) {
            e.aim -= edt;
            if (e.aim > 0.35) e.aimAng = aim(run2, e.x, e.y);
            if (e.aim <= 0) {
              eShoot(run2, e.x, e.y + 8, e.aimAng, eShotSpd(run2, 540), 17);
              e.fire = rnd(2.3, 3.1);
              sfx("sawtooth", 1100, 260, 0.14, 0.045);
            }
          } else {
            e.fire -= edt / diffOf().fire;
            if (e.fire <= 0 && e.y > 16) e.aim = 0.8;
          }
          break;
        }
        case "asteroid":
          e.y += e.vy * edt;
          e.x += e.vx * edt;
          if (e.x < e.r || e.x > run2.w - e.r) e.vx = -e.vx;
          break;
        case "side":
          e.x += e.vx * edt;
          e.fire -= edt / diffOf().fire;
          if (e.fire <= 0) {
            e.fire = 1.1;
            eShoot(run2, e.x, e.y + 8, aim(run2, e.x, e.y), eShotSpd(run2, 210), 10);
          }
          if (e.vx > 0 && e.x > run2.w + 30 || e.vx < 0 && e.x < -30) e.hp = 0;
          break;
        case "mfrigate": {
          if (e.y < run2.h * 0.19) e.y += e.vy * edt;
          else e.x += Math.sin(e.t * 0.9) * 85 * edt;
          e.fire -= edt / diffOf().fire;
          if (e.fire <= 0) {
            e.fire = 1.35;
            const a = aim(run2, e.x, e.y + 12);
            for (let k = -1; k <= 1; k++) eShoot(run2, e.x + k * 14, e.y + 14, a + k * 0.14, eShotSpd(run2, 230), 12);
          }
          e.fire2 -= edt / diffOf().fire;
          if (e.fire2 <= 0) {
            e.fire2 = 3.0;
            for (let k = 0; k < 6; k++) eShoot(run2, e.x, e.y + 6, e.t + k * TAU / 6, eShotSpd(run2, 170), 12);
          }
          break;
        }
        case "mcruiser": {
          if (e.y < run2.h * 0.2) e.y += e.vy * edt;
          else e.x += Math.sin(e.t * 0.75) * 95 * edt;
          if (e.shieldHp <= 0) { e.sRegen = (e.sRegen || 0) + edt; if (e.sRegen > 4.2) { e.shieldHp = Math.round(e.maxShieldHp * 0.5); e.sRegen = 0; } }
          e.fire -= edt / diffOf().fire;
          if (e.fire <= 0) {
            e.fire = 1.6;
            const a = aim(run2, e.x, e.y);
            for (let k = -1; k <= 1; k++) eShoot(run2, e.x, e.y + 14, a + k * 0.24, eShotSpd(run2, 215), 13);
          }
          break;
        }
        case "mdredger": {
          if (e.y < run2.h * 0.21) e.y += e.vy * edt;
          else e.x = clamp(e.x + Math.sin(e.t * 0.72 + (e.ph || 0)) * 84 * edt, 48, run2.w - 48);
          e.fire -= edt / diffOf().fire;
          if (e.fire <= 0) {
            e.fire = 1.85;
            const a = aim(run2, e.x, e.y + 10);
            eShoot(run2, e.x - 14, e.y + 12, a - 0.14, eShotSpd(run2, 200), 11);
            eShoot(run2, e.x + 14, e.y + 12, a + 0.14, eShotSpd(run2, 200), 11);
          }
          e.fire2 = (e.fire2 === undefined ? 1.8 : e.fire2) - edt;
          if (e.fire2 <= 0 && !isEntryInvuln(e) && (run2.noGoZones || []).length < 3) {
            e.fire2 = rnd(2.8, 3.4);
            const zr = rnd(62, 76);
            const zx = clamp(run2.px + rnd(-80, 80), zr + 16, run2.w - zr - 16);
            const zy = clamp(run2.py + rnd(-110, 40), run2.h * 0.36, run2.h * 0.80);
            const ang = rnd(0, TAU);
            const spdZ = rnd(18, 28);
            run2.noGoZones.push({ x: zx, y: zy, r: zr, vx: Math.cos(ang) * spdZ, vy: Math.sin(ang) * spdZ * 0.65 + 10, t: 0, warn: 1.0, dur: 6.0, emitter: e });
            sfx("sine", 180, 340, 0.28, 0.05);
          }
          break;
        }
        case "mcarrier": {
          if (e.y < run2.h * 0.18) e.y += e.vy * edt;
          else e.x += Math.sin(e.t * 0.7) * 75 * edt;
          e.fire -= edt / diffOf().fire;
          if (e.fire <= 0) {
            e.fire = 1.4;
            const a = aim(run2, e.x, e.y);
            eShoot(run2, e.x - 14, e.y + 12, a - 0.1, eShotSpd(run2, 225), 11);
            eShoot(run2, e.x + 14, e.y + 12, a + 0.1, eShotSpd(run2, 225), 11);
          }
          e.fire2 -= edt / diffOf().fire;
          if (e.fire2 <= 0 && run2.enemies.length < 18) {
            e.fire2 = 3.4;
            for (const sd of [-1, 1]) { const dr = mkEnemy(run2, "sdrone", e.x + sd * 18, e.y + 14, sd * 30); run2.enemies.push(dr); }
          }
          break;
        }
        case "msolar": {
          if (e.y < run2.h * 0.19) e.y += e.vy * edt;
          else e.x = clamp(e.x + Math.sin(e.t * 0.85) * 90 * edt, 46, run2.w - 46);
          e.fire -= edt / diffOf().fire;
          if (e.fire <= 0) {
            e.fire = 1.7;
            const a = aim(run2, e.x, e.y + 10);
            for (let k = -1; k <= 1; k++) eShoot(run2, e.x + k * 14, e.y + 14, a + k * 0.18, eShotSpd(run2, 215), 11);
          }
          break;
        }
        case "mprism": {
          if (e.y < run2.h * 0.19) e.y += e.vy * edt;
          else e.x = clamp(e.x + Math.sin(e.t * 0.78) * 92 * edt, 46, run2.w - 46);
          e.fire -= edt / diffOf().fire;
          if (e.fire <= 0) {
            e.fire = 1.75;
            const a = aim(run2, e.x, e.y + 10);
            eShoot(run2, e.x - 14, e.y + 12, a - 0.14, eShotSpd(run2, 210), 11);
            eShoot(run2, e.x + 14, e.y + 12, a + 0.14, eShotSpd(run2, 210), 11);
          }
          break;
        }
        case "bulwark": {
          if (e.y < run2.h * 0.25) e.y += e.vy * edt;
          else e.x += Math.sin(e.t * 0.65 + e.ph) * 42 * edt;
          e.fire -= edt / (diffOf().fire * waveFireMul(run2.wave));
          if (e.fire <= 0 && e.y > 16) {
            e.fire = e.hero ? rnd(1.5, 2.1) : rnd(2.0, 2.8);
            const a = aim(run2, e.x, e.y);
            const cnt = e.hero ? 3 : 2;
            for (let k = 0; k < cnt; k++) {
              const off = (k - (cnt - 1) / 2) * 0.22;
              eShoot(run2, e.x, e.y + 14, a + off, eShotSpd(run2, 195), 11);
            }
          }
          break;
        }
        case "bomber": {
          if (e.y < run2.h * 0.23) e.y += e.vy * edt;
          else e.x += Math.sin(e.t * 0.9 + e.ph) * 95 * edt;
          e.mineCd = (e.mineCd === undefined ? 1.8 : e.mineCd) - edt / (diffOf().fire * waveFireMul(run2.wave));
          if (e.mineCd <= 0 && e.y > 20 && run2.mines.length < 18) {
            e.mineCd = e.hero ? rnd(1.9, 2.5) : rnd(2.6, 3.4);
            run2.mines.push({ x: clamp(e.x, 28, run2.w - 28), y: e.y + 14, vy: 46, r: 9, hp: 10, life: 6.8, arm: 0.75, shrapnel: !!e.hero, amber: true });
          }
          e.fire -= edt / (diffOf().fire * waveFireMul(run2.wave));
          if (e.fire <= 0 && e.y > 16) {
            e.fire = e.hero ? rnd(1.7, 2.3) : rnd(2.2, 3.0);
            const a = aim(run2, e.x, e.y);
            for (const sd of [-1, 1]) eShoot(run2, e.x + sd * 14, e.y + 12, a + sd * 0.14, eShotSpd(run2, 175), 12);
          }
          break;
        }
        case "minelayer": {
          if (e.y < run2.h * 0.24) e.y += e.vy * edt;
          else e.x += Math.cos(e.t * 1.1 + e.ph) * 110 * edt;
          e.fire -= edt / diffOf().fire;
          if (e.fire <= 0 && e.y > 20 && run2.mines.length < 40) {
            e.fire = rnd(2.2, 3.0);
            run2.mines.push({ x: e.x, y: e.y + 14, vy: 28, r: 9, hp: 15, life: 5.2, arm: 0.6, shrapnel: true, amber: true });
            sfx("sine", 320, 180, 0.12, 0.04);
          }
          break;
        }
        case "bombardier": {
          if (e.y < run2.h * 0.2) e.y += e.vy * edt;
          else e.x += Math.sin(e.t * 0.8 + e.ph) * 65 * edt;
          e.fire -= edt / diffOf().fire;
          if (e.fire <= 0 && e.y > 15) {
            e.fire = rnd(2.6, 3.4);
            spawnEMissile(run2, e.x - 12, e.y + 14, Math.PI / 2 - 0.2, 195, 16);
            if (run2.wave >= 5) spawnEMissile(run2, e.x + 12, e.y + 14, Math.PI / 2 + 0.2, 195, 16);
            sfx("sawtooth", 240, 520, 0.18, 0.04);
          }
          break;
        }
        case "vex": {
          if (e.y < 135) { e.y += 140 * edt; break; }
          if (e.pShield > 0) {
            e.pShieldT -= edt;
            if (e.pShieldT <= 0) vexPhase2(run2, e, false);
          }
          const p2 = e.vphase === 2;
          const vl = (e.vl || 1) + (p2 ? 0.6 : 0);
          e.st -= edt;
          const enc = e.enc || 1;
          e.blinkCd = Math.max(0, (e.blinkCd || 0) - edt);
          if (enc >= 2 || p2) {
            e.fire2 = (e.fire2 || 2.1) - edt;
            if (e.fire2 <= 0) {
              e.fire2 = (enc >= 3 ? 2.1 : 2.7) * (p2 ? 0.80 : 1);
              spawnEMissile(run2, e.x - 12, e.y + 16, Math.PI / 2 - 0.25, 235, 17);
              if (p2) spawnEMissile(run2, e.x + 12, e.y + 16, Math.PI / 2 + 0.25, 235, 17);
              /* quiet */
            }
          }
          if (enc >= 3 || p2) {
            e.fire3 = (e.fire3 || 3.4) - edt;
            if (e.fire3 <= 0) { e.fire3 = p2 ? 2.9 : 3.5; run2.tele.push({ x: e.x, y: e.y + 14, follow: e, oy: 14, ang: aim(run2, e.x, e.y), w: 16, t: 0.80, lock: 0.24, track: true, lance: true }); }
          }
          if (e.state === "fight") {
            e.x += Math.sin(e.t * (2.6 + vl * 0.24)) * (165 + vl * 22) * edt;
            e.y = (p2 ? 148 : 132) + Math.sin(e.t * 2.1) * (p2 ? 40 : 28);
            if (e.st <= 0) {
              e.state = "dash";
              e.tx = e.x < run2.w / 2 ? rnd(run2.w * 0.62, run2.w - 38) : rnd(38, run2.w * 0.38);
              if (enc >= 2 && run2.vexDecoys.length < (enc >= 3 ? 2 : 1)) {
                run2.vexDecoys.push({ x: e.x, y: e.y, vx: e.x < run2.w / 2 ? -52 : 52, life: 3.4, fire: 0.45 });
                /* quiet */
              }
            }
          } else {
            const dx = e.tx - e.x;
            e.x += Math.sign(dx) * Math.min(Math.abs(dx), (560 + vl * 55) * edt);
            if (run2.parts.length < 80) run2.parts.push({ x: e.x, y: e.y, vx: 0, vy: 0, life: 0.2, max: 0.2, size: 7, color: "#ff2e4d", kind: "dot" });
            if (Math.abs(dx) < 6) {
              e.state = "fight"; e.st = Math.max(p2 ? 0.72 : 0.90, 1.55 - vl * 0.14);
              const a = aim(run2, e.x, e.y);
              const spread = Math.min(3, 1 + Math.floor(vl / 1.8));
              for (let k = -spread; k <= spread; k++) eShoot(run2, e.x, e.y + 14, a + k * 0.14, eShotSpd(run2, 275 + vl * 14), 13);
            }
          }
          e.fire -= edt / diffOf().fire;
          if (e.fire <= 0) {
            e.vSeq = (e.vSeq || 0) + 1;
            e.fire = Math.max(p2 ? 0.46 : 0.56, (0.94 - vl * 0.06) * (p2 ? 0.86 : 1));
            const a = aim(run2, e.x, e.y + 10);
            eShoot(run2, e.x - 10, e.y + 12, a, eShotSpd(run2, 285 + vl * 13), 12);
            eShoot(run2, e.x + 10, e.y + 12, a, eShotSpd(run2, 285 + vl * 13), 12);
            if (e.vSeq % 2 === 0 || p2) {
              eShoot(run2, e.x - 16, e.y + 12, a - 0.18, eShotSpd(run2, 260 + vl * 12), 11);
              eShoot(run2, e.x + 16, e.y + 12, a + 0.18, eShotSpd(run2, 260 + vl * 12), 11);
            }
          }
          break;
        }
        case "boss":
          updateBoss(run2, e, dt);
          break;
      }
      if (e.aegisRegen && e.maxShieldHp > 0 && e.shieldHp < e.maxShieldHp && e.hp > 0) {
        e.sRegen = (e.sRegen || 0) + edt;
        if (e.sRegen >= 3.5) {
          e.shieldHp = Math.min(e.maxShieldHp, e.shieldHp + Math.round(e.maxShieldHp * 0.6));
          e.sRegen = 0;
          /* quiet */
        }
      }
      if (e.empCd !== undefined && e.hp > 0 && e.y > 30 && e.y < run2.h * 0.78) {
        e.empCd -= edt;
        if (e.empCd <= 0 && run2.empRings.length < 3) {
          e.empCd = rnd(5.2, 7.0);
          run2.empRings.push({ x: e.x, y: e.y, owner: e, r: 118, t: 0, warn: 1.1, fired: false });
          pop(run2, e.x, e.y - e.r - 12, "EMP CHARGE!", "#c084fc", 11);
          sfx("sine", 360, 740, 0.28, 0.05);
        }
      }
      if (hasThreat(run2, "missile_barrage") && (e.kind === "gunship" || e.kind === "bomber") && e.hp > 0 && e.y > 24 && e.y < run2.h * 0.65) {
        e.threatMisCd = (e.threatMisCd === undefined ? rnd(2.4, 4.2) : e.threatMisCd) - edt / diffOf().fire;
        if (e.threatMisCd <= 0) {
          e.threatMisCd = rnd(3.8, 5.2);
          spawnEMissile(run2, e.x, e.y + 14, aim(run2, e.x, e.y), 160, 12);
        }
      }
      if (run2.envWells && run2.envWells.length && e.hp > 0 && e.kind !== "boss") {
        const nd = wellNudge(run2, e.x, e.y, dt, e.kind === "asteroid" ? 0.5 : 1);
        e.x += nd[0]; e.y += nd[1];
      }
      e.x = e.kind === "side" ? e.x : clamp(e.x, e.r * 0.6, run2.w - e.r * 0.6);
      if (e.y > run2.h + 50) {
        if (e.kind === "asteroid") { e.y = -e.r - 30 - Math.random() * 40; e.wraps = (e.wraps || 0) + 1; }
        else e.hp = 0;
      }
      if (dt > 0) {
        e.estVx = (e.x - (e.prevX === undefined ? e.x : e.prevX)) / dt;
        e.estVy = (e.y - (e.prevY === undefined ? e.y : e.prevY)) / dt;
      }
      e.prevX = e.x;
      e.prevY = e.y;
      if (isTargetable(e)) {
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
    const homLv = run2.pu.homing > 0 ? 2 : 0;
    const homRange2 = (140 + 45 * homLv) * (140 + 45 * homLv);
    const extraShots = [];
    for (const s of run2.pshots) {
      if (s.primary === "spray") {
        s.life -= dt;
        if (s.life <= 0) { s.y = -999; continue; }
        const dk = Math.exp(-(s.drag || 1.15) * dt);
        s.vx *= dk; s.vy *= dk;
        // weak close homing (+75% lock radius & turn rate during Homing Overclock)
        const spHomMul = homLv > 0 ? 1.75 : 1;
        let hb = null, hbd = (s.homeR || 140) * spHomMul;
        for (const e of run2.enemies) {
          if (!isTargetable(e) || e.y > s.y + 6) continue;
          const d = Math.max(0, Math.hypot(e.x - s.x, e.y - s.y) - e.r);
          if (d < hbd && (e.kind !== "asteroid" || !hb)) { if (e.kind === "asteroid" && hb) continue; hbd = d; hb = e; }
        }
        if (hb) {
          const spd = Math.hypot(s.vx, s.vy) || 1;
          const cur = Math.atan2(s.vy, s.vx);
          let diff = Math.atan2(hb.y - s.y, hb.x - s.x) - cur;
          while (diff > Math.PI) diff -= TAU;
          while (diff < -Math.PI) diff += TAU;
          const turn = (s.turn || 1.5) * spHomMul * dt;
          const na = cur + clamp(diff, -turn, turn);
          s.vx = Math.cos(na) * spd; s.vy = Math.sin(na) * spd;
        }
      }
      if ((homLv > 0 && s.primary && s.primary !== "spray") || s.homing) {
        const best = pickHomingTarget(run2, s.x, s.y, s.homing ? 420 * 420 : homRange2, s.lastHit, Math.max(homRange2, 360 * 360));
        if (best) {
          const spd = Math.hypot(s.vx, s.vy) || 640;
          const cur = Math.atan2(s.vy, s.vx);
          const want = Math.atan2(best.y - s.y, best.x - s.x);
          let diff = want - cur;
          while (diff > Math.PI) diff -= TAU;
          while (diff < -Math.PI) diff += TAU;
          const turn = (2.1 + 1.15 * (s.homing ? 2.8 : homLv)) * dt;
          const na = cur + clamp(diff, -turn, turn);
          s.vx = Math.cos(na) * spd; s.vy = Math.sin(na) * spd;
        }
      }
      if (run2.driftX || run2.driftY) { s.vx += (run2.driftX || 0) * 0.75 * dt; s.vy += (run2.driftY || 0) * 0.55 * dt; }
      if (run2.envWells && run2.envWells.length) {
        for (const gw of run2.envWells) repulseShot(gw, s, dt);
      }
      const pdt = hasMut(run2, "nebula") ? applyNebulaShot(run2, s, dt, false) : dt;
      if (s.y < -900) continue;
      s.x += s.vx * pdt;
      s.y += s.vy * pdt;
      let hitHazard = false;
      for (const em of run2.emissiles) {
        if (em.hp > 0 && dist2(s.x, s.y, em.x, em.y) < (em.r + s.r + 4) * (em.r + s.r + 4)) {
          em.hp -= s.dmg; burst(run2, em.x, em.y, "#ff7b9c", 3, 90, 0.25, 2);
          if (em.hp <= 0) { em.dead = true; run2.score += 35 * diffOf().reward; }
          s.y = -999; hitHazard = true; break;
        }
      }
      if (!hitHazard) for (const mn of run2.mines) {
        if (mn.hp > 0 && dist2(s.x, s.y, mn.x, mn.y) < (mn.r + s.r + 3) * (mn.r + s.r + 3)) {
          mn.hp -= s.dmg; burst(run2, mn.x, mn.y, "#ffd24c", 2, 70, 0.2, 2);
          if (mn.hp <= 0) { mn.life = 0; run2.score += 20 * diffOf().reward; burst(run2, mn.x, mn.y, mn.amber ? "#ffaa22" : "#b6ff4d", 6, 110, 0.3, 2.5); if (!mn.amber && run2.boss && run2.boss.btype === "hive" && (run2.bossPhase || 1) >= 2 && Math.random() < 0.25) spawnBioCell(run2, mn.x, mn.y); }
          s.y = -999; hitHazard = true; break;
        }
      }
      if (hitHazard) continue;
      for (const e of run2.enemies) {
        if (!isTargetable(e) || e === s.lastHit) continue;
        const rr = e.r + s.r;
        if (dist2(s.x, s.y, e.x, e.y) < rr * rr) {
          const astDmgHits = (s.primary === "cannon" && e.kind === "asteroid") ? Math.max(99, e.hits || 99) : (s.astBonus && e.kind === "asteroid" ? 1 + s.astBonus : undefined);
          // v0.27 Flux Spray droplets lose punch as they slow/fade: 100% fresh -> 30% at expiry
          const hitDmg = s.primary === "spray" ? s.dmg * (0.30 + 0.70 * clamp((s.life || 0) / (s.maxLife || 0.8), 0, 1)) : s.dmg;
          damageEnemy(run2, e, hitDmg, s.crit, false, astDmgHits, !!s.fromAux);
          if (s.primary) triggerHitMods(run2, e, s.x, s.y, s.dmg, s.crit, false, s.primary === "cannon");
          if (s.splash > 0) {
            const aoeLv = s.primary === "cannon" ? ((save.tech.aoe || 0) + (run2.pas.aoe || 0)) : 0;
            const effRad = s.splash + aoeLv * 12;
            const effFrac = (s.splashFrac || 0.35) + aoeLv * 0.12;
            const sCol = s.primary === "cannon" ? weaponLevelPalette(s.plv || 1).main : "#67e8f9";
            run2.parts.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.26, max: 0.26, size: effRad, color: sCol, kind: "ring" });
            if (aoeLv > 0) run2.parts.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.20, max: 0.20, size: effRad * 0.68, color: "#67e8f9", kind: "ring" });
            if (s.primary === "cannon") { run2.shake = Math.max(run2.shake, aoeLv > 0 ? 2.2 : 1.5); burst(run2, s.x, s.y, sCol, aoeLv > 0 ? 9 : 6, 145, 0.26, 3.4); }
            for (const o of run2.enemies) if (o !== e && isTargetable(o) && dist2(s.x, s.y, o.x, o.y) < (effRad + o.r) * (effRad + o.r)) damageEnemy(run2, o, s.dmg * effFrac, false, false, s.primary === "cannon" && o.kind === "asteroid" ? 3 : undefined);
          }
          if (s.shrapnel > 0 && extraShots.length < 24) {
            for (let q = 0; q < 2; q++) {
              const ang = Math.random() * TAU;
              extraShots.push({ x: s.x, y: s.y, vx: Math.cos(ang) * 420, vy: Math.sin(ang) * 420, dmg: s.dmg * (0.28 + 0.1 * s.shrapnel), r: 2.5, pierce: 0, crit: false, gold: true, lastHit: e });
            }
            s.shrapnel = 0;
          }
          burst(run2, s.x, s.y, "#bfefff", 2, 80, 0.2, 2);
          if (s.bounces > 0) {
            if (!s.hitSeen) s.hitSeen = [];
            if (!s.hitSeen.includes(e)) s.hitSeen.push(e);
            let nb = null, nbd = 220 * 220;
            for (const o of run2.enemies) { if (o !== e && isTargetable(o) && !s.hitSeen.includes(o)) { const d = dist2(s.x, s.y, o.x, o.y); if (d < nbd) { nbd = d; nb = o; } } }
            if (nb) {
              const spd = Math.hypot(s.vx, s.vy) || 640;
              const a = Math.atan2(nb.y - s.y, nb.x - s.x);
              s.vx = Math.cos(a) * spd; s.vy = Math.sin(a) * spd;
              s.dmg *= 0.5;
              s.bounces--; s.lastHit = e; s.bounced = true;
              s.hitSeen.push(nb);
              run2.ricochetBeams.push({ x0: s.x, y0: s.y, x1: nb.x, y1: nb.y, crit: !!s.crit, t: 0.14, maxT: 0.14 });
              if (run2.parts.length < 80) run2.parts.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.15, max: 0.15, size: 15, color: "#e0f2fe", kind: "ring" });
              break;
            }
          }
          if (s.pierce > 0) { s.pierce--; s.lastHit = e; }
          else {
            s.y = -999;
            break;
          }
        }
      }
    }
    for (const sh of extraShots) run2.pshots.push(sh);
    run2.pshots = run2.pshots.filter((s) => s.y > -20 && s.y < run2.h + 20 && s.x > -20 && s.x < run2.w + 20);
    for (const m of run2.missiles) {
      m.life -= dt;
      if (!m.target || !isTargetable(m.target)) m.target = pickMissileTarget(run2, m.x, m.y, m);
      const best = m.target;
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
        m.trail = m.storm ? 0.020 : 0.026;
        run2.parts.push({ x: m.x, y: m.y, vx: rnd(-14, 14), vy: rnd(8, 28), life: 0.30, max: 0.30, size: m.storm ? 3.2 : 2.5, color: m.storm ? (Math.random() < 0.5 ? "#38e8ff" : "#e0faff") : (Math.random() < 0.5 ? "#e0f2fe" : "#7dd3fc"), kind: "dot" });
      }
      for (const e of run2.enemies) {
        if (!isTargetable(e)) continue;
        const rr = e.r + 4;
        if (dist2(m.x, m.y, e.x, e.y) < rr * rr) {
          const mCombo = activeAuxCombo(run2);
          const mCid = mCombo ? mCombo.id : "";
          const nearGrav = mCid === "grav+missiles" && (run2.gravPods || []).some((gp) => gp.travel <= 0 && dist2(gp.x, gp.y, m.x, m.y) < (gp.rad + 48) * (gp.rad + 48));
          const splash = (auxLv(run2, "missiles") >= 4 ? 68 : 52) * (run2.ship === "bastion" ? 1.2 : 1) * (nearGrav ? 1.5 : 1) * (m.storm ? 1.25 : 1);
          const mDmg = m.dmg * ((mCid === "cryo+missiles" && (e.chillT || 0) > 0) ? 1.45 : 1);
          damageEnemy(run2, e, mDmg, false, false, undefined, true);
          for (const o of run2.enemies) if (o !== e && isTargetable(o) && dist2(m.x, m.y, o.x, o.y) < (splash + o.r) * (splash + o.r)) damageEnemy(run2, o, mDmg * 0.5, false, false, undefined, true);
          if (mCid === "cryo+missiles") {
            e.chillT = Math.max(e.chillT || 0, 2.2);
            burst(run2, m.x, m.y, "#9ef6ff", 10, 165, 0.34, 3.2);
          }
          if (m.storm) {
            const pts = [m.x, m.y];
            const hitA = [e];
            let fr = { x: m.x, y: m.y };
            for (let ak = 0; ak < 4; ak++) {
              let nb = null, nbd = 230 * 230;
              for (const o of run2.enemies) if (isTargetable(o) && !hitA.includes(o)) { const dd = dist2(fr.x, fr.y, o.x, o.y); if (dd < nbd) { nbd = dd; nb = o; } }
              if (!nb) break;
              hitA.push(nb); pts.push(nb.x, nb.y);
              damageEnemy(run2, nb, mDmg * 0.65, false, false, undefined, true);
              fr = { x: nb.x, y: nb.y };
            }
            if (pts.length > 2) run2.arcs.push({ pts, t: 0.24, storm: true });
            burst(run2, m.x, m.y, "#38e8ff", 16, 210, 0.42, 4.0);
            run2.parts.push({ x: m.x, y: m.y, vx: 0, vy: 0, life: 0.34, max: 0.34, size: splash * 1.15, color: "#38e8ff", kind: "ring" });
            run2.parts.push({ x: m.x, y: m.y, vx: 0, vy: 0, life: 0.24, max: 0.24, size: splash * 0.65, color: "#e0faff", kind: "ring" });
            pop(run2, m.x, m.y - 18, "⚡ STORM SALVO", "#38e8ff", 12);
          }
          burst(run2, m.x, m.y, m.storm ? "#38e8ff" : "#ff9f43", 16, 185, 0.45, 4.2);
          run2.parts.push({ x: m.x, y: m.y, vx: 0, vy: 0, life: 0.32, max: 0.32, size: splash, color: m.storm ? "#7dd3fc" : "#ffcf8a", kind: "ring" });
          sfx("boom", 800, 100, 0.25, 0.08);
          m.life = 0;
          break;
        }
      }
    }
    run2.missiles = run2.missiles.filter((m) => m.life > 0);
    const activeGravs = (run2.gravPods || []).filter((gp) => gp.travel <= 0 && !gp.done);
    const isPhantomFlow = run2.sig === "phase" && !run2.dying && !run2.dead && !run2.clearPhase && !(run2.intro > 0);
    const flowPlv = isPhantomFlow ? clamp(run2.sigLv || 1, 1, 5) : 1;
    const flowRingR = isPhantomFlow ? ((SIGNATURES.phase.ringR && SIGNATURES.phase.ringR[flowPlv]) || 40) : 0;
    for (const s of run2.eshots) {
      let spdMul = 1;
      s._gravSlow = false;
      for (let gi = 0; gi < activeGravs.length; gi++) {
        const gp = activeGravs[gi];
        if (dist2(gp.x, gp.y, s.x, s.y) < gp.rad * gp.rad) {
          spdMul = 0.48;
          s._gravSlow = true;
          break;
        }
      }
      let sdt = dt * spdMul;
      if (hasMut(run2, "nebula")) {
        sdt = applyNebulaShot(run2, s, sdt, true);
        if (s.y > 9000) continue;
      }
      if (s.ribbonCurve) {
        const rspd = Math.hypot(s.vx, s.vy) || 1;
        const rang = Math.atan2(s.vy, s.vx) + s.ribbonCurve * sdt;
        s.vx = Math.cos(rang) * rspd;
        s.vy = Math.sin(rang) * rspd;
      }
      if (s.oscAmp) {
        s.t = (s.t || 0) + sdt;
        s.baseX = (s.baseX === undefined ? s.x : s.baseX) + s.vx * sdt;
        s.x = clamp(s.baseX + Math.sin(s.t * s.oscFreq + s.oscPh) * s.oscAmp, 10, run2.w - 10);
      } else {
        s.x += s.vx * sdt;
      }
      if (run2.driftX || run2.driftY) { s.vx += (run2.driftX || 0) * 1.05 * sdt; s.vy += (run2.driftY || 0) * 0.75 * sdt; }
      if (run2.envWells && run2.envWells.length) {
        for (const gw of run2.envWells) repulseShot(gw, s, sdt);
      }
      if (run2.wells.length > 0 && !s.oscAmp && !s.ribbonCurve) {
        for (let wi = 0; wi < run2.wells.length; wi++) {
          const gw = run2.wells[wi];
          const wdx = gw.x - s.x, wdy = gw.y - s.y;
          const wd2 = wdx * wdx + wdy * wdy;
          const pullR = (gw.rad || 175) * 1.15;
          if (wd2 > 144 && wd2 < pullR * pullR) {
            const wd = Math.sqrt(wd2);
            const f = (1 - wd / pullR) * 280 * sdt;
            const nx = wdx / wd, ny = wdy / wd;
            const dir = gw.spinDir || 1;
            // Centripetal + tangential orbital slingshot curve
            s.vx += (nx * 0.45 - ny * dir * 0.85) * f;
            s.vy += (ny * 0.45 + nx * dir * 0.85) * f;
            const curSpd = Math.hypot(s.vx, s.vy);
            if (curSpd > 330) { s.vx *= 330 / curSpd; s.vy *= 330 / curSpd; }
            s.gravCurved = true;
          }
        }
      }
      s.y += s.vy * sdt;
      let hitAst = false;
      for (let ai = 0; ai < run2.enemies.length; ai++) {
        const ae = run2.enemies[ai];
        if (ae.kind !== "asteroid" || ae.hp <= 0) continue;
        const ar = ae.r + s.r;
        if (dist2(s.x, s.y, ae.x, ae.y) < ar * ar) {
          s.y = 9999;
          hitAst = true;
          ae.hits = Math.max(0, (ae.hits || 1) - 1);
          ae.hp = ae.hits;
          ae.flash = 0.08;
          burst(run2, s.x, s.y, "#d6cbb8", 3, 95, 0.22, 2.2);
          if (ae.hits <= 0) { ae._brokenByEnemy = true; killEnemy(run2, ae); }
          break;
        }
      }
      if (hitAst) continue;
      const rr = s.r + run2.hitR;
      const d2p = dist2(s.x, s.y, run2.px, run2.py);
      if (d2p < rr * rr) {
        hurtPlayer(run2, s.dmg);
        s.y = 9999;
      } else if (isPhantomFlow && !s._grazed) {
        const gr = flowRingR + s.r;
        if (d2p < gr * gr) {
          s._grazed = true;
          run2.flowStacks = Math.min(30, (run2.flowStacks || 0) + 1);
          run2.flowGrace = (SIGNATURES.phase.grace && SIGNATURES.phase.grace[flowPlv]) || 1.4;
          run2.flowFlash = 0.22;
          const gx = run2.px + (s.x - run2.px) * 0.72;
          const gy = run2.py + (s.y - run2.py) * 0.72;
          for (let k = 0; k < 4; k++) {
            if (run2.parts.length >= 80) break;
            const ang = Math.random() * TAU;
            const sp = rnd(55, 130);
            run2.parts.push({ x: gx, y: gy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 0.22, max: 0.22, size: rnd(1.8, 3.0), color: k % 2 === 0 ? "#c084fc" : "#38bdf8", kind: "dot" });
          }
          sfx("sine", 1140 + Math.min(30, run2.flowStacks) * 18, 1700, 0.05, 0.028);
        }
      }
    }
    run2.eshots = run2.eshots.filter((s) => s.y > -30 && s.y < run2.h + 30 && s.x > -30 && s.x < run2.w + 30);
    const mag = run2.pu.magnet > 0 ? 4000 : run2.magnet * (1 + 0.45 * run2.pas.magnet) * (run2.core === "salvage" ? 1.6 : 1) * (run2.tacMagnetWave > 0 ? 2.0 : 1);
    for (const s of run2.scraps) {
      const d = Math.sqrt(dist2(s.x, s.y, run2.px, run2.py));
      if (d < mag) {
        const k = clamp(1 - d / mag, 0, 1);
        const damp = Math.max(0, 1 - dt * (6 + 12 * k));
        const lockSpd = 200 + 820 * k * k;
        const nx = (run2.px - s.x) / (d + 0.01), ny = (run2.py - s.y) / (d + 0.01);
        s.vx = s.vx * damp + nx * lockSpd * (1 - damp);
        s.vy = s.vy * damp + ny * lockSpd * (1 - damp);
      } else {
        s.vy += 30 * dt;
        s.vx *= Math.max(0, 1 - dt);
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
    for (const kd of run2.keyDrops) {
      kd.t += dt;
      const d = Math.sqrt(dist2(kd.x, kd.y, run2.px, run2.py));
      if (d < mag * 1.25) {
        const k = clamp(1 - d / (mag * 1.25), 0, 1);
        const damp = Math.max(0, 1 - dt * (6 + 12 * k));
        const lockSpd = 240 + 860 * k * k;
        const nx = (run2.px - kd.x) / (d + 0.01), ny = (run2.py - kd.y) / (d + 0.01);
        kd.vx = kd.vx * damp + nx * lockSpd * (1 - damp);
        kd.vy = kd.vy * damp + ny * lockSpd * (1 - damp);
      } else { kd.vy += 28 * dt; kd.vx *= Math.max(0, 1 - dt); }
      kd.x += kd.vx * dt; kd.y += kd.vy * dt;
      if (d < 26) {
        kd.got = true; run2.dataKeys++; run2.st.keysEarned++;
        pop(run2, run2.px, run2.py - 34, "+1 ⚷", "#facc15", 13);
        burst(run2, kd.x, kd.y, "#facc15", 10, 140, 0.35, 3);
        sfx("triangle", 800, 1600, 0.2, 0.08);
      }
    }
    run2.keyDrops = run2.keyDrops.filter((kd) => !kd.got && kd.y < run2.h + 40);
    for (const cd of run2.coreDrops) {
      cd.t += dt;
      const d = Math.sqrt(dist2(cd.x, cd.y, run2.px, run2.py));
      if (d < mag * 1.35) {
        const k = clamp(1 - d / (mag * 1.35), 0, 1);
        const damp = Math.max(0, 1 - dt * (6 + 12 * k));
        const lockSpd = 260 + 880 * k * k;
        const nx = (run2.px - cd.x) / (d + 0.01), ny = (run2.py - cd.y) / (d + 0.01);
        cd.vx = cd.vx * damp + nx * lockSpd * (1 - damp);
        cd.vy = cd.vy * damp + ny * lockSpd * (1 - damp);
      } else { cd.vy += 26 * dt; cd.vx *= Math.max(0, 1 - dt); }
      cd.x += cd.vx * dt; cd.y += cd.vy * dt;
      if (d < 28) {
        const firstC = !coresDiscovered(save, run2);
        cd.got = true; run2.starCores++; run2.st.coresEarned = (run2.st.coresEarned || 0) + 1;
        if (firstC) {
          pop(run2, run2.px, run2.py - 46, "★ +1 ✦ STAR CORE", "#f0abfc", 14);
          radioMsg(run2, "TACTICAL", "Quantum relic recovered — Star Core ✦ unlocked in Tech Tree!", "#e879f9", 4.4);
          sfx("triangle", 520, 1380, 0.45, 0.10);
        } else {
          pop(run2, run2.px, run2.py - 36, "+1 ✦", "#e879f9", 14);
        }
        burst(run2, cd.x, cd.y, "#e879f9", 14, 170, 0.42, 3.6);
        sfx("triangle", 980, 1960, 0.25, 0.10);
      }
    }
    run2.coreDrops = run2.coreDrops.filter((cd) => !cd.got && cd.y < run2.h + 45);
    updateTeles(run2, dt);
    updateHazards(run2, dt);
    // timed power-ups (v0.8: exclusive combat buff slot + scrap-only Magnet)
    for (const k of PUP_IDS) run2.pu[k] = Math.max(0, run2.pu[k] - dt);
    run2.pu.homing = Math.max(0, run2.pu.homing - dt);
    if (run2.pu.aegis <= 0) run2.aegisCharges = 0;
    if (run2.activeBuff && run2.pu[run2.activeBuff] <= 0) run2.activeBuff = null;
    // v0.20: EMP pickup is a 30s Armed Reactive Charge (triggers in hurtPlayer only when needed)
    for (const p of run2.pups) {
      p.t += dt;
      p.y += p.vy * dt;
      p.x += Math.sin(p.t * 3) * 25 * dt;
      // Soft close-range magnetism for buff orbs (~118px); Scrap Magnet remains scrap/keys only
      const pd2 = dist2(p.x, p.y, run2.px, run2.py);
      if (pd2 < 118 * 118 && pd2 > 1) {
        const pd = Math.sqrt(pd2);
        const pull = (190 + (1 - pd / 118) * 150) * dt;
        p.x += ((run2.px - p.x) / pd) * pull;
        p.y += ((run2.py - p.y) / pd) * pull;
      }
      if (pd2 < 34 * 34) {
        p.got = true;
        run2.st.powerUpsCollected++;
    recordContract("pups", 1);
        if (p.kind === "magnet") {
          run2.pu.magnet = PUPS.magnet.dur;
          pop(run2, run2.px, run2.py - 40, PUPS.magnet.name + "!", PUPS.magnet.color, 14);
        } else if (p.kind === "emp") {
          const refreshed = run2.pu.emp > 0;
          run2.pu.emp = PUPS.emp.dur;
          pop(run2, run2.px, run2.py - 40, refreshed ? "EMP REFRESHED (30s)" : "EMP ARMED (30s)", PUPS.emp.color, 14);
        } else if (p.kind === "kestrel") {
          if (run2.kestrelUsedWave || run2.ally) {
            run2.scrap += 30; run2.scrapEarned = (run2.scrapEarned || 0) + 30;
            pop(run2, run2.px, run2.py - 42, "ESCORT ON COOLDOWN · +30 ◆", "#4de3ff", 13);
          } else {
            run2.kestrelUsedWave = true;
            run2.st.allyAssists++;
            run2.ally = { x: run2.w * 0.2, y: run2.h + 40, t: 0, dur: 11, fire: 0.35, pulsed: false, leaving: false, rescue: false };
            run2.kestrelBarrier = Math.max(run2.kestrelBarrier, 2);
            pop(run2, run2.px, run2.py - 42, "KESTREL-7 INBOUND!", "#4de3ff", 15);
            radioMsg(run2, "KESTREL-7", "Signal locked — escort barrier online!", "#4de3ff", 3.6);
          }
        } else {
          const prev = activateCombatBuff(run2, p.kind);
          const lbl = prev ? PUPS[p.kind].name + " (REPLACED)" : PUPS[p.kind].name + "!";
          pop(run2, run2.px, run2.py - 40, lbl, PUPS[p.kind].color, 14);
        }
        burst(run2, p.x, p.y, PUPS[p.kind].color, 12, 150, 0.4, 3);
        sfx("triangle", 600, 1400, 0.25, 0.08);
      }
    }
    run2.pups = run2.pups.filter((p) => !p.got && p.y < run2.h + 30);
    // Boss 2 (Hive Sovereign) fight-specific Bio-Disruptor Cells (stack to 3, never touch normal buffs)
    for (const bc of run2.bioCells) {
      bc.t += dt;
      bc.y += bc.vy * dt;
      bc.x += Math.sin(bc.t * 4) * 18 * dt;
      const d = Math.sqrt(dist2(bc.x, bc.y, run2.px, run2.py)) || 1;
      if (d < 95) { bc.x += (run2.px - bc.x) / d * 210 * dt; bc.y += (run2.py - bc.y) / d * 210 * dt; }
      if (d < 30) {
        bc.got = true;
        const b = run2.boss;
        if (b && b.btype === "hive" && b.hp > 0) {
          burst(run2, bc.x, bc.y, "#5dffc2", 12, 160, 0.35, 3.2);
          run2.cellBolts.push({ x: run2.px, y: run2.py - 18, t: 0, done: false });
          /* quiet */
          sfx("triangle", 640, 1680, 0.22, 0.09);
        }
      }
    }
    run2.bioCells = run2.bioCells.filter((bc) => !bc.got && bc.y < run2.h + 30);
    if (run2.vexShock) { run2.vexShock.t += dt; if (run2.vexShock.t >= run2.vexShock.max) run2.vexShock = null; }
    // v0.24 Defensive safety cull: no offscreen or NaN regular enemy can ever soft-lock wave clear
    for (const e of run2.enemies) {
      if (e.hp > 0 && e.kind !== "boss" && e.kind !== "turret" && e.kind !== "asteroid") {
        if (!Number.isFinite(e.x) || !Number.isFinite(e.y) || e.y > run2.h + 90 || e.x < -120 || e.x > run2.w + 120 || (e.y < -220 && (e.t || 0) > 6)) {
          e.hp = 0;
        }
      }
    }
    run2.enemies = run2.enemies.filter((e) => e.hp > 0 || e.vexDefeat);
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
    run2.beamCritT = Math.max(0, (run2.beamCritT || 0) - dt);
    for (const rb of run2.ricochetBeams || []) rb.t -= dt;
    run2.ricochetBeams = (run2.ricochetBeams || []).filter((rb) => rb.t > 0);
    for (const t of toasts) t.t -= dt;
    toasts = toasts.filter((t) => t.t > 0);
    for (const a of run2.arcs) a.t -= dt;
    run2.arcs = run2.arcs.filter((a) => a.t > 0);
    for (const n of run2.novas) n.t -= dt;
    run2.novas = run2.novas.filter((n) => n.t > 0);
    if (run2.dead) return;
    const hasRealEnemies = run2.enemies.some((e) => (e.hp > 0 || e.vexDefeat) && e.kind !== "turret" && e.kind !== "asteroid");
    const done = run2.overdrive ? false : (run2.mutator === "boss" ? run2.boss === null : (run2.spawned >= run2.quota && !hasRealEnemies));
    if (done && !run2.clearPhase) {
      run2.clearPhase = "vacuum";
      run2.clearT = 0;
      run2.drag = null;
      for (const sh of run2.eshots) { if (run2.parts.length < 80) run2.parts.push({ x: sh.x, y: sh.y, vx: rnd(-40, 40), vy: rnd(-40, 40), life: 0.35, max: 0.35, size: 3, color: "#ffd9a0", kind: "dot" }); }
      for (const ast of run2.enemies) { if (ast.kind === "asteroid") burst(run2, ast.x, ast.y, "#b9ad9c", 5, 80, 0.35, 2.5); }
      run2.eshots = [];
      run2.tele = []; run2.mortars = []; run2.mines = []; run2.grids = []; run2.emissiles = []; run2.wells = []; run2.rotBeams = []; run2.vexDecoys = []; run2.empRings = []; run2.cellBolts = []; run2.solarFlares = []; run2.orbitalLasers = []; run2.noGoZones = []; run2.deathBursts = [];
      run2.enemies = [];
      run2.banner = "WAVE " + run2.wave + " CLEAR";
      run2.bannerSub = "Collecting salvage...";
      run2.bannerT = 1.0;
      sfx("triangle", 520, 1040, 0.35, 0.08);
    }
  };
  const render = (c, run2, w, h, tt, attract) => {
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = "#05040d";
    c.fillRect(0, 0, w, h);
    const _bgSpd = run2 ? (run2.clearPhase === "fly" ? 2.6 : 1.0) : 0.65;
    bgScrollDeep += 14 * 0.016 * _bgSpd;
    bgScrollMid += 34 * 0.016 * _bgSpd;
    const _wantBossBg = run2 && (run2.boss || (run2.wave || 0) >= 10) ? 1 : 0;
    bossBgMix += (_wantBossBg - bossBgMix) * 0.025;
    // Layer 0: Deep seamless volumetric nebula + smooth boss-arena crossfade
    const _imDeep = spr("bg_nebula_deep");
    const _imBoss = spr("bg_nebula_boss");
    if (_imDeep) {
      drawTiledBg(c, _imDeep, w, h, bgScrollDeep, 0.58); // v0.17 deeper backdrop
    } else {
      c.fillStyle = "rgba(95,38,165,0.12)"; c.beginPath(); c.arc(w * 0.75, h * 0.3, w * 0.55, 0, TAU); c.fill();
      c.fillStyle = "rgba(35,85,175,0.10)"; c.beginPath(); c.arc(w * 0.2, h * 0.75, w * 0.45, 0, TAU); c.fill();
    }
    if (_imBoss && bossBgMix > 0.01) {
      drawTiledBg(c, _imBoss, w, h, bgScrollDeep * 1.15, bossBgMix * 0.62); // v0.17
    }
    if (starsFar.length === 0) initParallaxStars();
    // Layer 1: Far depth-of-field bokeh stars
    for (const s of starsFar) {
      s.y += s.sp * 0.016 * _bgSpd / h;
      if (s.y > 1.04) { s.y = -0.04; s.x = Math.random(); }
      const tw = 0.55 + 0.35 * Math.sin(tt * 1.6 + s.ph);
      c.globalAlpha = tw;
      c.drawImage(STAR_SPRITES[s.k], s.x * w - s.s * 0.5, s.y * h - s.s * 0.5, s.s, s.s);
    }
    c.globalAlpha = 1;
    // Layer 2: Seamless mid-layer transparent parallax nebula tendrils
    const _imMid = spr("bg_nebula_mid");
    if (_imMid) {
      drawTiledBg(c, _imMid, w, h, bgScrollMid, 0.30); // v0.17
    }
    // Layer 3: Mid-field crisp stars
    for (const s of starsMid) {
      s.y += s.sp * 0.016 * _bgSpd / h;
      if (s.y > 1.03) { s.y = -0.03; s.x = Math.random(); }
      const tw = 0.65 + 0.35 * Math.sin(tt * 3.1 + s.ph);
      c.globalAlpha = tw;
      c.drawImage(STAR_SPRITES[s.k], s.x * w - s.s * 0.5, s.y * h - s.s * 0.5, s.s, s.s);
    }
    c.globalAlpha = 1;
    // Layer 4: Sparse foreground speed-dust streaks
    for (const s of starsFore) {
      s.y += s.sp * 0.016 * _bgSpd / h;
      if (s.y > 1.05) { s.y = -0.05; s.x = Math.random(); }
      c.fillStyle = "rgba(180,225,255," + s.a.toFixed(2) + ")";
      c.fillRect(s.x * w, s.y * h, 1.3, s.len * (_bgSpd > 1.5 ? 1.8 : 1));
    }
    // v0.17: deep-space contrast scrim over all background layers, before gameplay entities
    c.fillStyle = "rgba(4, 3, 12, 0.34)";
    c.fillRect(0, 0, w, h);
    if (!run2) {
      if (attract === "splash") {
        // Distant ringed planet + nebula vista (zero gradients, zero shadowBlur)
        const px = w * 0.72, py = h * 0.27, pr = Math.min(w, h) * 0.22;
        c.fillStyle = "rgba(60,120,255,0.09)"; c.beginPath(); c.arc(w * 0.25, h * 0.22, w * 0.45, 0, TAU); c.fill();
        c.fillStyle = "rgba(210,70,180,0.07)"; c.beginPath(); c.arc(w * 0.8, h * 0.65, w * 0.42, 0, TAU); c.fill();
        // Back half of planetary rings
        c.save(); c.translate(px, py); c.rotate(-0.34);
        c.strokeStyle = "rgba(130,195,255,0.28)"; c.lineWidth = 10;
        c.beginPath(); c.ellipse(0, 0, pr * 1.95, pr * 0.42, 0, Math.PI, TAU); c.stroke();
        c.strokeStyle = "rgba(255,190,130,0.22)"; c.lineWidth = 4;
        c.beginPath(); c.ellipse(0, 0, pr * 1.65, pr * 0.34, 0, Math.PI, TAU); c.stroke();
        c.restore();
        // Planet body + shadowed crescent
        c.fillStyle = "#1a285a"; c.beginPath(); c.arc(px, py, pr, 0, TAU); c.fill();
        c.fillStyle = "#2b4288"; c.beginPath(); c.arc(px - pr * 0.14, py - pr * 0.12, pr * 0.9, 0, TAU); c.fill();
        c.fillStyle = "#0a102e"; c.beginPath(); c.arc(px + pr * 0.32, py + pr * 0.22, pr * 0.96, 0, TAU); c.fill();
        c.strokeStyle = "rgba(120,210,255,0.45)"; c.lineWidth = 2;
        c.beginPath(); c.arc(px, py, pr, Math.PI * 0.85, Math.PI * 1.75); c.stroke();
        // Front half of planetary rings
        c.save(); c.translate(px, py); c.rotate(-0.34);
        c.strokeStyle = "rgba(145,210,255,0.42)"; c.lineWidth = 10;
        c.beginPath(); c.ellipse(0, 0, pr * 1.95, pr * 0.42, 0, 0, Math.PI); c.stroke();
        c.strokeStyle = "rgba(255,205,150,0.34)"; c.lineWidth = 4;
        c.beginPath(); c.ellipse(0, 0, pr * 1.65, pr * 0.34, 0, 0, Math.PI); c.stroke();
        c.restore();
        // Hero ship hovering gently
        drawShip(c, save.ship || "viper", w * 0.5, h * 0.54 + Math.sin(tt * 1.6) * 10, 2.0, tt, true);
      } else if (attract) {
        const ids = ["viper", "bastion", "swarm"];
        ids.forEach((id, i) => drawShip(c, id, w * (0.22 + i * 0.28), h * 0.2 + Math.sin(tt * 1.3 + i) * 8, 1.4, tt, true));
      }
      return;
    }
    c.save();
    if (run2.shake > 0) c.translate(rnd(-run2.shake, run2.shake), rnd(-run2.shake, run2.shake));
    // ── LAYER 2: Gravity Wells & Area Fields (bottom combat layer) ──
    for (const gp of run2.gravPods || []) {
      const active = gp.travel <= 0;
      c.save(); c.translate(gp.x, gp.y);
      if (active) {
        c.fillStyle = gp.tesla ? "rgba(14,116,144,0.16)" : gp.vortexShred ? "rgba(157,23,77,0.15)" : "rgba(88,28,135,0.16)";
        c.beginPath(); c.arc(0, 0, gp.rad, 0, TAU); c.fill();
        c.strokeStyle = gp.tesla ? "rgba(56,232,255,0.68)" : gp.vortexShred ? "rgba(165,180,252,0.68)" : "rgba(192,132,252,0.64)"; c.lineWidth = 2.4;
        c.setLineDash([12, 7]);
        c.beginPath(); c.arc(0, 0, gp.rad, -gp.t * 2.3, -gp.t * 2.3 + TAU); c.stroke();
        c.strokeStyle = gp.tesla ? "rgba(165,243,252,0.56)" : "rgba(129,140,248,0.58)"; c.lineWidth = 1.9;
        c.setLineDash([7, 7]);
        c.beginPath(); c.arc(0, 0, gp.rad * (0.36 + 0.56 * (gp.life / gp.maxLife)), gp.t * 3.1, gp.t * 3.1 + TAU); c.stroke();
        c.setLineDash([]);
      }
      c.fillStyle = "#1e0b38"; c.strokeStyle = "#c084fc"; c.lineWidth = 2.2;
      c.beginPath(); c.arc(0, 0, active ? 11 : 7, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = "#f5d0fe"; c.beginPath(); c.arc(0, 0, 2.8, 0, TAU); c.fill();
      c.restore();
    }
    for (const gw of run2.wells) {
      const R = gw.r || gw.rad || 175;
      const warnW = gw.collapseWarn || 1.3;
      const collapsing = gw.life <= warnW;
      const colFrac = collapsing ? clamp(1 - gw.life / warnW, 0, 1) : 0;
      const dir = gw.spinDir || 1;
      // Outer gravity boundary
      c.strokeStyle = collapsing ? "rgba(244,114,182,0.55)" : "rgba(168,85,247,0.36)";
      c.lineWidth = collapsing ? 2.4 : 1.5;
      c.setLineDash([7, 6]);
      c.beginPath(); c.arc(gw.x, gw.y, R, 0, TAU); c.stroke();
      c.setLineDash([]);
      // Inward pulsing suction rings
      const p1 = 1 - ((gw.t * 1.35) % 1);
      c.strokeStyle = collapsing ? "rgba(250,204,21,0.75)" : "rgba(192,132,252,0.62)";
      c.lineWidth = 2.2;
      c.beginPath(); c.arc(gw.x, gw.y, Math.max(14, R * p1), 0, TAU); c.stroke();
      // Collapse charge zone
      if (collapsing) {
        c.fillStyle = "rgba(232,121,249," + (0.12 + 0.22 * colFrac).toFixed(2) + ")";
        c.beginPath(); c.arc(gw.x, gw.y, 50 * colFrac + 14, 0, TAU); c.fill();
        c.strokeStyle = "#fde047"; c.lineWidth = 2.6;
        c.beginPath(); c.arc(gw.x, gw.y, 50 * (1 - colFrac * 0.7), 0, TAU); c.stroke();
      }
      // Singularity core
      c.fillStyle = "#140526"; c.beginPath(); c.arc(gw.x, gw.y, 14, 0, TAU); c.fill();
      c.strokeStyle = collapsing ? "#fde047" : "#e879f9"; c.lineWidth = 2.6;
      c.beginPath(); c.arc(gw.x, gw.y, 14, 0, TAU); c.stroke();
    }
    for (const er of run2.empRings) {
      const k = clamp(er.t / er.warn, 0, 1);
      c.strokeStyle = "rgba(192,132,252,0.55)"; c.lineWidth = 2;
      c.setLineDash([6, 5]);
      c.beginPath(); c.arc(er.x, er.y, er.r, 0, TAU); c.stroke();
      c.setLineDash([]);
      c.fillStyle = "rgba(192,132,252," + (0.06 + 0.14 * k).toFixed(2) + ")";
      c.beginPath(); c.arc(er.x, er.y, er.r * k, 0, TAU); c.fill();
      c.strokeStyle = "#e879f9"; c.lineWidth = 2.8;
      c.beginPath(); c.arc(er.x, er.y, er.r * k, 0, TAU); c.stroke();
    }
    for (const n of run2.novas) {
      const k = 1 - n.t / 0.45;
      c.strokeStyle = "rgba(140,220,255," + (1 - k).toFixed(2) + ")";
      c.lineWidth = 6 * (1 - k) + 1;
      c.beginPath(); c.arc(run2.px, run2.py, n.r * k, 0, TAU); c.stroke();
      c.strokeStyle = "rgba(220,160,255," + (0.6 * (1 - k)).toFixed(2) + ")";
      c.lineWidth = 2;
      c.beginPath(); c.arc(run2.px, run2.py, n.r * k * 0.8, 0, TAU); c.stroke();
    }
    if (run2.vexShock) {
      const vs = run2.vexShock;
      const k = clamp(vs.t / vs.max, 0, 1);
      const maxR = Math.hypot(run2.w, run2.h);
      c.save();
      c.globalAlpha = 1 - k;
      c.strokeStyle = "#ff3b4f"; c.lineWidth = 10 * (1 - k) + 2;
      c.beginPath(); c.arc(vs.x, vs.y, 20 + maxR * k, 0, TAU); c.stroke();
      c.strokeStyle = "#ffb347"; c.lineWidth = 4 * (1 - k) + 1;
      c.beginPath(); c.arc(vs.x, vs.y, 10 + maxR * k * 0.82, 0, TAU); c.stroke();
      if (k < 0.3) { c.fillStyle = "rgba(255,120,90," + (0.35 * (1 - k / 0.3)).toFixed(3) + ")"; c.beginPath(); c.arc(vs.x, vs.y, 30 + 120 * k, 0, TAU); c.fill(); }
      c.restore();
    }

    // ── LAYER 3: ALL Player Weapon Effects (underneath enemies, ship & enemy bullets!) ──
    if (!run2.dying && !run2.dead && !run2.clearPhase) {
      for (const ib of run2.ionBeams || []) {
        const pal = weaponLevelPalette(ib.lv || 1);
        const isCrit = ib.crit || (run2.beamCritT || 0) > 0;
        // Toned-down outer halo (~0.24 alpha) + crisp sleek core so enemy bullets read effortlessly over beam
        const ex1 = ib.x1 !== undefined ? ib.x1 : ib.x;
        c.strokeStyle = pal.outer; c.lineWidth = ib.w + (ib.apex ? 8 : 5); c.lineCap = "round";
        c.beginPath(); c.moveTo(ib.x, ib.y0); c.lineTo(ex1, ib.y1); c.stroke();
        c.globalAlpha = 0.42;
        c.strokeStyle = ib.locked ? "#c084fc" : pal.main; c.lineWidth = ib.w * 0.56;
        c.beginPath(); c.moveTo(ib.x, ib.y0); c.lineTo(ex1, ib.y1); c.stroke();
        c.globalAlpha = 0.58;
        c.strokeStyle = pal.core; c.lineWidth = Math.max(1.8, ib.w * 0.22);
        c.beginPath(); c.moveTo(ib.x, ib.y0); c.lineTo(ex1, ib.y1); c.stroke();
        c.globalAlpha = 1;
        if (ib.hit) {
          c.globalAlpha = 0.56;
          c.fillStyle = isCrit ? "#e0f2fe" : (ib.locked ? "#c084fc" : pal.main);
          c.beginPath(); c.arc(ex1, ib.y1, ib.w * (isCrit ? 0.82 : 0.62) + Math.sin(tt * 40) * 1.5, 0, TAU); c.fill();
          c.fillStyle = "#ffffff";
          c.beginPath(); c.arc(ex1, ib.y1, ib.w * (isCrit ? 0.42 : 0.28), 0, TAU); c.fill();
          c.globalAlpha = 1;
          if (isCrit) {
            c.strokeStyle = "#e0f2fe"; c.lineWidth = 2;
            const gr = ib.w * 1.05;
            c.beginPath();
            c.moveTo(ex1 - gr, ib.y1); c.lineTo(ex1 + gr, ib.y1);
            c.moveTo(ex1, ib.y1 - gr); c.lineTo(ex1, ib.y1 + gr);
            c.stroke();
          }
          if (ib.locked) {
            c.strokeStyle = "rgba(192,132,252,0.72)"; c.lineWidth = 1.5;
            const lr = ib.w * 0.95 + 4;
            poly(c, [ex1, ib.y1 - lr, ex1 + lr, ib.y1, ex1, ib.y1 + lr, ex1 - lr, ib.y1]);
            c.stroke();
          }
        }
      }
      for (const rb of run2.ricochetBeams || []) {
        const ra = clamp(rb.t / (rb.maxT || 0.16), 0, 1);
        const pal = weaponLevelPalette(effPrimaryLv(run2));
        c.globalAlpha = ra * 0.44;
        c.strokeStyle = rb.crit ? "#38bdf8" : pal.main;
        c.lineWidth = rb.crit ? 5.5 : 4; c.lineCap = "round";
        c.beginPath(); c.moveTo(rb.x0, rb.y0); c.lineTo(rb.x1, rb.y1); c.stroke();
        c.globalAlpha = ra * 0.58;
        c.strokeStyle = rb.crit ? "#e0f2fe" : pal.core;
        c.lineWidth = 1.8;
        c.beginPath(); c.moveTo(rb.x0, rb.y0); c.lineTo(rb.x1, rb.y1); c.stroke();
        c.fillStyle = rb.crit ? "#e0f2fe" : pal.spark;
        poly(c, [rb.x1, rb.y1 - 5, rb.x1 + 5, rb.y1, rb.x1, rb.y1 + 5, rb.x1 - 5, rb.y1]);
        c.fill();
        c.globalAlpha = 1;
      }
    }
    for (const b of run2.beams) {
      const pal = weaponLevelPalette(b.lv || 1);
      const maxT = b.maxT || 0.22;
      const a = clamp(b.t / maxT, 0, 1);
      const p = 1 - a;
      const y0 = b.y0 || run2.py - 18;
      const headY = y0 * (1 - Math.min(1, p * 2.4));
      if (b.ang) { c.save(); c.translate(b.x, y0); c.rotate(b.ang); c.translate(-b.x, -y0); }
      if (p < 0.35) {
        const mf = 1 - p / 0.35;
        c.globalAlpha = 0.44 * mf;
        c.fillStyle = pal.main;
        poly(c, [b.x, y0 - 22 * mf, b.x + 11 * mf, y0 + 4, b.x, y0 - 4, b.x - 11 * mf, y0 + 4]);
        c.fill();
        c.globalAlpha = 1;
      }
      c.globalAlpha = 0.30 * a;
      c.strokeStyle = pal.main;
      c.lineWidth = Math.max(2, b.w * 0.22);
      c.setLineDash([12, 10]);
      c.beginPath(); c.moveTo(b.x, y0); c.lineTo(b.x, headY); c.stroke();
      c.setLineDash([]);
      const hw = Math.max(10, b.w * 0.54);
      c.globalAlpha = 0.46 * a;
      c.strokeStyle = pal.spark;
      c.lineWidth = 1.8;
      c.beginPath();
      for (let k = 0; k < 3; k++) {
        const cy = headY + 26 + k * 42;
        if (cy < y0 - 8) {
          c.moveTo(b.x - hw * (1 - k * 0.14), cy + 12);
          c.lineTo(b.x, cy - 5);
          c.lineTo(b.x + hw * (1 - k * 0.14), cy + 12);
        }
      }
      c.stroke();
      if (headY > -40) {
        const sw = Math.max(4.5, b.w * 0.21);
        c.globalAlpha = Math.min(0.56, a * 1.35);
        c.fillStyle = pal.main;
        poly(c, [b.x, headY - 22, b.x + sw, headY + 10, b.x + sw * 0.55, headY + 44, b.x - sw * 0.55, headY + 44, b.x - sw, headY + 10]);
        c.fill();
        c.fillStyle = pal.core;
        poly(c, [b.x, headY - 18, b.x + sw * 0.48, headY + 10, b.x, headY + 32, b.x - sw * 0.48, headY + 10]);
        c.fill();
        c.fillStyle = "#ffffff";
        c.beginPath(); c.arc(b.x, headY - 12, sw * 0.4, 0, TAU); c.fill();
      }
      c.globalAlpha = 1;
      if (b.ang) c.restore();
    }
    // Aux: Cryo Lance frost crystal beams (v0.21 bigger, crisper frost visuals on lower combat layer)
    for (const cb of run2.cryoBeams || []) {
      const al = clamp(cb.t / 0.32, 0, 1);
      c.strokeStyle = "rgba(103,232,249," + (al * 0.42).toFixed(2) + ")"; c.lineWidth = cb.shatter ? 12 : 8.5; c.lineCap = "round";
      c.beginPath(); c.moveTo(cb.x0, cb.y0); c.lineTo(cb.x1, cb.y1); c.stroke();
      c.strokeStyle = "rgba(236,254,255," + (al * 0.95).toFixed(2) + ")"; c.lineWidth = 2.6;
      c.beginPath(); c.moveTo(cb.x0, cb.y0); c.lineTo(cb.x1, cb.y1); c.stroke();
      c.fillStyle = "rgba(207,250,254," + al.toFixed(2) + ")";
      const cs = cb.shatter ? 14 : 10.5;
      poly(c, [cb.x1, cb.y1 - cs, cb.x1 + cs * 0.78, cb.y1, cb.x1, cb.y1 + cs, cb.x1 - cs * 0.78, cb.y1]);
      c.fill();
      c.strokeStyle = "rgba(186,230,253," + (al * 0.85).toFixed(2) + ")";
      c.lineWidth = cb.shatter ? 2.2 : 1.5;
      c.beginPath();
      for (let k = 0; k < 3; k++) {
        const fa = (k * Math.PI) / 3;
        c.moveTo(cb.x1 - Math.cos(fa) * cs * 1.15, cb.y1 - Math.sin(fa) * cs * 1.15);
        c.lineTo(cb.x1 + Math.cos(fa) * cs * 1.15, cb.y1 + Math.sin(fa) * cs * 1.15);
      }
      c.stroke();
    }
    // Aux: Arc Lightning jagged cyan-white bolts with crackle spark nodes
    for (const a of run2.arcs) {
      const al = clamp(a.t / (a.storm ? 0.24 : 0.16), 0, 1);
      c.strokeStyle = a.storm ? "rgba(56,232,255," + (al * 0.65).toFixed(2) + ")" : "rgba(56,189,248," + (al * 0.56).toFixed(2) + ")";
      c.lineWidth = a.storm ? 9.5 : 7.2;
      c.lineCap = "round";
      c.beginPath();
      const segPts = [];
      for (let i = 0; i < a.pts.length - 2; i += 2) {
        const x1 = a.pts[i], y1 = a.pts[i + 1], x2 = a.pts[i + 2], y2 = a.pts[i + 3];
        c.moveTo(x1, y1);
        const segs = 6;
        const local = [[x1, y1]];
        const jit = a.storm ? 12 : 9;
        for (let k = 1; k < segs; k++) {
          const f = k / segs;
          const px2 = x1 + (x2 - x1) * f + rnd(-jit, jit), py2 = y1 + (y2 - y1) * f + rnd(-jit, jit);
          c.lineTo(px2, py2);
          local.push([px2, py2]);
        }
        c.lineTo(x2, y2);
        local.push([x2, y2]);
        segPts.push(local);
      }
      c.stroke();
      c.strokeStyle = "rgba(236,254,255," + al.toFixed(2) + ")";
      c.lineWidth = a.storm ? 3.0 : 2.4;
      c.beginPath();
      for (const local of segPts) {
        c.moveTo(local[0][0], local[0][1]);
        for (let k = 1; k < local.length; k++) c.lineTo(local[k][0], local[k][1]);
      }
      c.stroke();
      c.fillStyle = "rgba(236,254,255," + al.toFixed(2) + ")";
      const ns = a.storm ? 9.5 : 7.5;
      // v0.26: Branching mini-forks off arc midpoints for bigger lightning spectacle
      c.strokeStyle = a.storm ? "rgba(165,243,252," + (al * 0.85).toFixed(2) + ")" : "rgba(125,211,252," + (al * 0.72).toFixed(2) + ")";
      c.lineWidth = a.storm ? 2.2 : 1.6;
      c.beginPath();
      for (const local of segPts) {
        if (local.length >= 4) {
          const mid = local[Math.floor(local.length / 2)];
          c.moveTo(mid[0], mid[1]);
          c.lineTo(mid[0] + rnd(-22, 22), mid[1] + rnd(-22, 22));
        }
      }
      c.stroke();
      for (let i = 2; i < a.pts.length; i += 2) {
        const nx = a.pts[i], ny = a.pts[i + 1];
        poly(c, [nx, ny - ns * 1.2, nx + ns * 0.85, ny, nx, ny + ns * 1.2, nx - ns * 0.85, ny]);
        c.fill();
      }
    }
    // Aux: Plasma Blades — cool violet-blue crescent slash arcs with trailing motion smears (v0.28)
    if (auxLv(run2, "blades") > 0 && !run2.dying && !run2.clearPhase) {
      const bl = auxLv(run2, "blades");
      const count = bl + 1;
      const rad = 88 + (bl >= 2 ? 12 : 0) + (bl >= 4 ? 12 : 0);
      for (let i = 0; i < count; i++) {
        const a = (run2.bladeAng || 0) + (i * TAU) / count;
        const bx = run2.px + Math.cos(a) * rad;
        const by = run2.py + Math.sin(a) * rad;
        c.strokeStyle = "rgba(99,102,241,0.40)";
        c.lineWidth = 11;
        c.lineCap = "round";
        c.beginPath(); c.arc(run2.px, run2.py, rad, a - 0.72, a); c.stroke();
        c.strokeStyle = "rgba(165,180,252,0.82)";
        c.lineWidth = 3.6;
        c.beginPath(); c.arc(run2.px, run2.py, rad, a - 0.44, a); c.stroke();
        c.save(); c.translate(bx, by); c.rotate(a + Math.PI / 2);
        c.fillStyle = "rgba(129,140,248,0.38)"; c.beginPath(); c.arc(0, 0, 19, 0, TAU); c.fill();
        c.fillStyle = "#818cf8"; c.strokeStyle = "#e0f2fe"; c.lineWidth = 1.6;
        poly(c, [0, -17, 7.5, -5, 16, 0, 6.5, 6.5, 0, 16, -6.5, 6.5, -16, 0, -7.5, -5]); c.fill(); c.stroke();
        c.restore();
      }
    }
    // Player Bullets (v0.28: ghosted ~0.42 alpha, cool-only Lv.1 Mint -> Lv.5 Cobalt so enemy bolts pop)
    const PS_BODY = 0.42, PS_CORE = 0.56;
    for (const s of run2.pshots) {
      c.globalAlpha = (s.bounced ? 0.62 : PS_BODY) * (s.nebFlicker ? 0.55 : 1);
      const m = Math.hypot(s.vx, s.vy) || 1;
      const ux = s.vx / m, uy = s.vy / m;
      const ang = Math.atan2(s.vy, s.vx) + Math.PI / 2;
      if (s.primary === "spread") {
        const pal = weaponLevelPalette(s.plv || 1);
        c.strokeStyle = pal.outer;
        c.lineWidth = s.r * 1.15;
        c.lineCap = "round";
        c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x - ux * 11, s.y - uy * 11); c.stroke();
        c.save(); c.translate(s.x, s.y); c.rotate(ang);
        const hr = s.r * 1.32;
        c.fillStyle = pal.main;
        c.beginPath();
        c.moveTo(0, -hr * 1.25); c.lineTo(hr * 0.9, 0); c.lineTo(0, hr * 0.95); c.lineTo(-hr * 0.9, 0);
        c.closePath(); c.fill();
        c.globalAlpha = PS_CORE;
        c.fillStyle = s.crit ? "#ffffff" : pal.core;
        c.beginPath(); c.arc(0, -hr * 0.15, hr * (s.crit ? 0.52 : 0.40), 0, TAU); c.fill();
        c.restore();
      } else if (s.primary === "drone") {
        c.strokeStyle = s.crit ? "#bae6fd" : "#38bdf8";
        c.lineWidth = 3.0;
        c.lineCap = "round";
        c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x - ux * 11, s.y - uy * 11); c.stroke();
        c.globalAlpha = PS_CORE;
        c.fillStyle = "#f0f9ff";
        c.beginPath(); c.arc(s.x, s.y, 1.9, 0, TAU); c.fill();
      } else if (s.primary === "cannon") {
        const pal = weaponLevelPalette(s.plv || 1);
        c.strokeStyle = pal.outer;
        c.lineWidth = s.r * 1.6;
        c.lineCap = "round";
        c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x - ux * 24, s.y - uy * 24); c.stroke();
        c.fillStyle = pal.outer;
        c.beginPath(); c.arc(s.x, s.y, s.r * 1.28, 0, TAU); c.fill();
        c.fillStyle = pal.main;
        c.beginPath(); c.arc(s.x, s.y, s.r * 0.94, 0, TAU); c.fill();
        c.globalAlpha = PS_CORE;
        c.fillStyle = s.crit ? "#ffffff" : pal.core;
        c.beginPath(); c.arc(s.x, s.y - 1.5, s.r * (s.crit ? 0.56 : 0.45), 0, TAU); c.fill();
      } else if (s.primary === "spray") {
        const pal = weaponLevelPalette(s.plv || 1);
        const lf = clamp((s.life === undefined ? 1 : s.life) / (s.maxLife || 0.62), 0, 1);
        const fade = Math.min(1, lf * 2.2);
        const sc = 0.45 + 0.55 * lf;
        c.globalAlpha = PS_BODY * fade;
        c.strokeStyle = pal.outer;
        c.lineWidth = s.r * 1.6 * sc;
        c.lineCap = "round";
        c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x - ux * 9 * sc, s.y - uy * 9 * sc); c.stroke();
        c.fillStyle = pal.main;
        c.beginPath(); c.arc(s.x, s.y, s.r * 1.05 * sc, 0, TAU); c.fill();
        c.globalAlpha = PS_CORE * fade;
        c.fillStyle = s.crit ? "#ffffff" : pal.core;
        c.beginPath(); c.arc(s.x, s.y, s.r * 0.5 * sc, 0, TAU); c.fill();
      } else if (s.primary === "twin") {
        const pal = weaponLevelPalette(s.plv || 1);
        const twinHi = (s.plv || 1) >= 5;
        c.strokeStyle = pal.outer;
        c.lineWidth = s.r * (twinHi ? 1.7 : 1.45);
        c.lineCap = "round";
        c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x - ux * (twinHi ? 26 : 16), s.y - uy * (twinHi ? 26 : 16)); c.stroke();
        c.save(); c.translate(s.x, s.y); c.rotate(ang);
        const w = s.r * (twinHi ? 0.95 : 0.85), len = s.r * (twinHi ? 3.7 : 3.05);
        c.fillStyle = pal.main;
        c.beginPath();
        c.moveTo(0, -len * 0.6); c.lineTo(w, len * 0.35); c.lineTo(0, len * 0.15); c.lineTo(-w, len * 0.35);
        c.closePath(); c.fill();
        c.globalAlpha = PS_CORE;
        c.fillStyle = s.crit ? "#ffffff" : pal.core;
        c.fillRect(-w * 0.38, -len * 0.42, w * 0.76, len * 0.58);
        if (twinHi) {
          c.strokeStyle = pal.spark;
          c.lineWidth = 1.3;
          c.beginPath();
          c.moveTo(-w * 1.15, len * 0.05); c.lineTo(0, -len * 0.28); c.lineTo(w * 1.15, len * 0.05);
          c.moveTo(-w * 0.85, len * 0.42); c.lineTo(0, len * 0.12); c.lineTo(w * 0.85, len * 0.42);
          c.stroke();
        }
        c.restore();
      } else {
        // Ricochet / overdrive / aux / shrapnel / Kestrel shots: cool ice-cyan (was warm gold)
        c.strokeStyle = s.gold ? "rgba(56,189,248,0.34)" : "rgba(56,189,248,0.52)";
        c.lineWidth = s.r * 1.35;
        c.lineCap = "round";
        c.beginPath(); c.moveTo(s.x, s.y); c.lineTo(s.x - ux * 13, s.y - uy * 13); c.stroke();
        c.fillStyle = s.gold ? "#a5f3fc" : "#7dd3fc";
        c.beginPath(); c.arc(s.x, s.y, s.r * 0.9, 0, TAU); c.fill();
      }
    }
    c.globalAlpha = 1;
    // Aux: Homing Micro-Missiles — sleek ice-cyan / steel-blue dart, ghosted (v0.28)
    for (const m of run2.missiles) {
      c.save();
      c.globalAlpha = 0.5;
      c.translate(m.x, m.y);
      c.rotate(Math.atan2(m.vy, m.vx) + Math.PI / 2);
      c.fillStyle = "rgba(56,189,248,0.32)";
      poly(c, [0, 3, 4.5, 15, 0, 11, -4.5, 15]);
      c.fill();
      c.fillStyle = "#38bdf8";
      poly(c, [0, -4, 5.2, 4.5, 0, 2.5, -5.2, 4.5]);
      c.fill();
      c.fillStyle = "#e0f2fe";
      poly(c, [0, -8.5, 2.4, 2.5, -2.4, 2.5]);
      c.fill();
      c.fillStyle = "#ffffff";
      c.fillRect(-1.1, 2.5, 2.2, 4.2);
      c.restore();
    }
    // Weapon impact particles & rings (kept below enemies & enemy bullets for crisp readability; v0.28 subtler)
    for (const p of run2.parts) {
      const k = p.life / p.max;
      c.globalAlpha = clamp(k, 0, 1) * 0.58;
      if (p.kind === "ring") {
        c.strokeStyle = p.color;
        c.lineWidth = 3 * k + 0.5;
        c.beginPath(); c.arc(p.x, p.y, p.size * (1 - k) + 2, 0, TAU); c.stroke();
      } else {
        c.fillStyle = p.color;
        c.beginPath(); c.arc(p.x, p.y, p.size * k + 0.3, 0, TAU); c.fill();
      }
    }
    c.globalAlpha = 1;

    // ── LAYER 4: Pickups & Scrap ──
    for (const s of run2.scraps) {
      c.save();
      c.translate(s.x, s.y);
      c.rotate(tt * 3 + s.v);
      c.fillStyle = "rgba(93,255,194,0.25)";
      const gr = 5 + Math.min(4, s.v * 0.6);
      c.beginPath(); c.arc(0, 0, gr * 1.8, 0, TAU); c.fill();
      c.fillStyle = "#5dffc2";
      const r = 3 + Math.min(4, s.v * 0.6);
      poly(c, [0, -r * 1.4, r, 0, 0, r * 1.4, -r, 0]);
      c.fill();
      c.restore();
    }
    for (const kd of run2.keyDrops) {
      c.save(); c.translate(kd.x, kd.y); c.rotate(kd.t * 3);
      c.fillStyle = "rgba(255,210,76,0.3)"; c.beginPath(); c.arc(0, 0, 17, 0, TAU); c.fill();
      c.fillStyle = "#ffd24c"; c.strokeStyle = "#ffffff"; c.lineWidth = 1.5;
      poly(c, [0, -11, 8, 0, 0, 11, -8, 0]); c.fill(); c.stroke();
      c.restore();
      c.fillStyle = "#ffd24c"; c.font = "bold 9px sans-serif"; c.textAlign = "center";
      c.fillText("KEY", kd.x, kd.y - 16);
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
      c.fillText(p.kind === "kestrel" ? "K7" : p.kind === "magnet" ? "2X" : p.kind === "overdrive" ? "OD" : p.kind === "aegis" ? "A" : p.kind === "homing" ? "◎" : p.kind === "overclock" ? "+1" : "E", p.x, p.y + 4);
      c.fillStyle = P.color; c.font = "bold 10px sans-serif";
      c.fillText(P.name, clamp(p.x, 34, run2.w - 34), p.y - 20);
    }
    for (const cd of run2.coreDrops) {
      c.save(); c.translate(cd.x, cd.y); c.rotate(cd.t * 3.2);
      c.fillStyle = "rgba(232,121,249,0.34)"; c.beginPath(); c.arc(0, 0, 19, 0, TAU); c.fill();
      c.fillStyle = "#e879f9"; c.strokeStyle = "#fdf4ff"; c.lineWidth = 1.8;
      poly(c, [0, -13, 9, 0, 0, 13, -9, 0]); c.fill(); c.stroke();
      c.fillStyle = "#ffffff"; poly(c, [0, -5, 3.5, 0, 0, 5, -3.5, 0]); c.fill();
      c.restore();
      c.fillStyle = "#f0abfc"; c.font = "bold 9px sans-serif"; c.textAlign = "center";
      c.fillText("CORE", cd.x, cd.y - 17);
    }
    for (const bc of run2.bioCells) {
      // Subtle pulsing energy tether linking Cell directly to Hive Sovereign's shield!
      if (run2.boss && run2.boss.btype === "hive" && run2.boss.hp > 0 && ((run2.boss.shieldSegs || 0) > 0 || run2.boss.carapaceExposed > 0)) {
        c.strokeStyle = "rgba(93,255,194," + (0.22 + 0.16 * Math.sin(tt * 8)).toFixed(2) + ")";
        c.lineWidth = 1.6;
        c.setLineDash([5, 6]);
        c.beginPath(); c.moveTo(bc.x, bc.y); c.lineTo(run2.boss.x, run2.boss.y); c.stroke();
        c.setLineDash([]);
      }
      c.save(); c.translate(bc.x, bc.y);
      c.fillStyle = "#5dffc2"; c.globalAlpha = 0.28; c.beginPath(); c.arc(0, 0, 18, 0, TAU); c.fill(); c.globalAlpha = 1;
      c.rotate(bc.t * 3.2);
      c.fillStyle = "#facc15"; c.strokeStyle = "#5dffc2"; c.lineWidth = 2.2;
      poly(c, [0, -11, 10, -5, 10, 5, 0, 11, -10, 5, -10, -5]); c.fill(); c.stroke();
      c.restore();
      c.fillStyle = "#0b0e1f"; c.font = "bold 10px sans-serif"; c.textAlign = "center";
      c.fillText("⚡", bc.x, bc.y + 3.5);
      c.fillStyle = "#5dffc2"; c.font = "bold 9px sans-serif";
      c.fillText("SHIELD CELL", clamp(bc.x, 36, run2.w - 36), bc.y - 16);
    }
    for (const cb of run2.cellBolts) {
      c.save();
      c.strokeStyle = "rgba(93,255,194,0.85)"; c.lineWidth = 5;
      c.beginPath(); c.arc(cb.x, cb.y, 11, 0, TAU); c.stroke();
      c.fillStyle = "#ffd24c";
      c.beginPath(); c.arc(cb.x, cb.y, 7.5, 0, TAU); c.fill();
      c.fillStyle = "#ffffff";
      c.beginPath(); c.arc(cb.x, cb.y, 3.6, 0, TAU); c.fill();
      c.restore();
    }

    // ── LAYER 5: Asteroids, Enemies, Minibosses, Bosses, Wing Pods & Telegraphs ──
    for (const e of run2.enemies) {
      if (e.escortOf && e.escortOf.hp > 0) {
        c.strokeStyle = "rgba(255,210,76,0.22)"; c.lineWidth = 1.3; c.setLineDash([4, 5]);
        c.beginPath(); c.moveTo(e.x, e.y); c.lineTo(e.escortOf.x, e.escortOf.y); c.stroke(); c.setLineDash([]);
      }
      drawEnemy(c, e, tt);
      if (e.hp > 0 && isEntryInvuln(e)) {
        c.save();
        c.strokeStyle = "rgba(186, 245, 255, 0.72)";
        c.lineWidth = 2;
        c.beginPath();
        c.arc(e.x, e.y, (e.r || 28) + 8, 0, TAU);
        c.stroke();
        c.strokeStyle = "rgba(255, 255, 255, 0.28)";
        c.lineWidth = 1.2;
        c.beginPath();
        c.arc(e.x, e.y, (e.r || 28) + 13, 0, TAU);
        c.stroke();
        c.restore();
      }
      if (e.kind === "volatile" && e.hp > 0) {
        const dmgFrac = 1 - clamp(e.hp / Math.max(1, e.maxHp), 0, 1);
        const vp = 0.5 + 0.5 * Math.sin(tt * (7 + dmgFrac * 14));
        c.strokeStyle = "rgba(255,95,55," + (0.35 + vp * 0.55).toFixed(2) + ")";
        c.lineWidth = 1.6 + dmgFrac * 1.4;
        c.beginPath(); c.arc(e.x, e.y, e.r + 4 + vp * 4, 0, TAU); c.stroke();
      }
      if (e.kind === "boss" && e.btype === "prism" && e.state === "blink" && e.tx !== undefined) {
        c.save();
        c.strokeStyle = "rgba(127,212,255,0.55)"; c.lineWidth = 2; c.setLineDash([7, 6]);
        c.beginPath(); c.moveTo(e.x, e.y); c.lineTo(e.tx, e.ty); c.stroke(); c.setLineDash([]);
        c.strokeStyle = "rgba(127,212,255,0.85)"; c.lineWidth = 2.4;
        c.beginPath(); c.arc(e.tx, e.ty, 26 + Math.sin(tt * 20) * 5, 0, TAU); c.stroke();
        c.restore();
      }
      if (e.chillT > 0 && !(e.hardpoint && !e.active)) {
        const cr = e.r + 5;
        c.strokeStyle = "rgba(165,243,252,0.85)"; c.lineWidth = 1.8;
        poly(c, [e.x, e.y - cr, e.x + cr * 0.86, e.y - cr * 0.5, e.x + cr * 0.86, e.y + cr * 0.5, e.x, e.y + cr, e.x - cr * 0.86, e.y + cr * 0.5, e.x - cr * 0.86, e.y - cr * 0.5]);
        c.stroke();
        c.fillStyle = "rgba(224,250,255,0.85)";
        poly(c, [e.x, e.y - cr - 4, e.x + 3.5, e.y - cr, e.x, e.y - cr + 4, e.x - 3.5, e.y - cr]);
        c.fill();
      }
      if (e.kind === "turret" && e.hardpoint && e.active && !e.wreck && e.hp > 0) {
        const bw2 = 34, bx2 = e.x - bw2 / 2, by2 = e.y - e.r - 12;
        c.fillStyle = "rgba(0,0,0,0.55)"; c.fillRect(bx2, by2, bw2, 4);
        c.fillStyle = e.role === "mortar" ? "#ff9f43" : "#ff5d73";
        c.fillRect(bx2, by2, bw2 * clamp(e.hp / e.maxHp, 0, 1), 4);
        c.font = "bold 8px sans-serif"; c.textAlign = "center";
        c.fillStyle = e.role === "mortar" ? "#ffd28a" : "#ffb3bf";
        c.fillText(e.role === "mortar" ? "MORTAR" : "SWEEP", e.x, by2 - 3);
      }
      if (e.elite && e.kind !== "boss" && e.hp < e.maxHp) {
        c.fillStyle = "rgba(0,0,0,0.5)";
        c.fillRect(e.x - 16, e.y - e.r - 9, 32, 3);
        c.fillStyle = "#ffd23f";
        c.fillRect(e.x - 16, e.y - e.r - 9, 32 * (e.hp / e.maxHp), 3);
      }
    }
    for (const dc of run2.vexDecoys) {
      const holoA = 0.68 + 0.16 * Math.sin(tt * 14 + dc.x * 0.1);
      const jitterX = Math.sin(tt * 38 + dc.y) > 0.75 ? (Math.sin(tt * 71) * 2.5) : 0;
      c.save();
      c.globalAlpha = holoA;
      drawEnemy(c, { kind: "vex", x: dc.x + jitterX, y: dc.y, r: 24, hp: 1, maxHp: 1, flash: 0, vphase: 1, pShield: 0, t: tt }, tt);
      // Holographic cyan/magenta shimmer ring & scanlines (zero shadowBlur)
      c.strokeStyle = Math.floor(tt * 10) % 2 === 0 ? "rgba(56,189,248,0.85)" : "rgba(255,77,158,0.85)";
      c.lineWidth = 2;
      c.setLineDash([7, 5]);
      c.beginPath(); c.arc(dc.x, dc.y, 31 + Math.sin(tt * 12) * 2, 0, TAU); c.stroke();
      c.setLineDash([]);
      c.fillStyle = "rgba(56,189,248,0.38)";
      for (let sy = -18; sy <= 18; sy += 9) c.fillRect(dc.x - 18, dc.y + sy + ((tt * 32) % 9) - 4, 36, 1.5);
      c.textAlign = "center";
      c.font = "bold 8.5px sans-serif";
      c.fillStyle = "#7fe8ff";
      c.fillText("HOLO", dc.x, dc.y - 34);
      c.restore();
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
      if (e.kind === "lancer" && e.dashTele > 0 && e.hp > 0) {
        const blink = e.dashTele < 0.3 && Math.floor(tt * 20) % 2 === 0;
        c.fillStyle = blink ? "rgba(255,90,90,0.28)" : "rgba(255,60,90,0.14)";
        c.fillRect(e.x - 13, e.y, 26, h - e.y);
        c.strokeStyle = blink ? "#fff1a6" : "rgba(255,80,100,0.85)";
        c.lineWidth = 1.6;
        c.beginPath(); c.moveTo(e.x, e.y + 16); c.lineTo(e.x, h); c.stroke();
      }
      if ((e.kind === "sniper" || e.kind === "stalker") && e.aim > 0 && e.hp > 0) {
        const locked = e.aim <= 0.35;
        c.save();
        c.strokeStyle = locked ? "rgba(255,50,60,0.9)" : "rgba(255,90,90,0.4)";
        c.lineWidth = locked ? 2.5 : 1;
        c.setLineDash(locked ? [] : [6, 8]);
        c.beginPath(); c.moveTo(e.x, e.y + 8); c.lineTo(e.x + Math.cos(e.aimAng) * 1200, e.y + 8 + Math.sin(e.aimAng) * 1200); c.stroke();
        c.restore();
      }
    }
    for (const m of run2.mortars) {
      c.strokeStyle = "rgba(255,160,60,0.8)"; c.lineWidth = 2;
      c.beginPath(); c.arc(m.tx, m.ty, 46, 0, TAU); c.stroke();
      c.fillStyle = "rgba(255,90,60,0.2)";
      c.beginPath(); c.arc(m.tx, m.ty, 46 * clamp(1 - m.t / m.maxT, 0, 1), 0, TAU); c.fill();
      c.fillStyle = "#ffd23f"; c.beginPath(); c.arc(m.x, m.y, 6, 0, TAU); c.fill();
    }
    for (const m of run2.mines) {
      const pulse = 0.5 + 0.5 * Math.sin(tt * 10);
      c.fillStyle = m.arm > 0 ? "#8892b0" : "#ff4d6d";
      c.beginPath(); c.arc(m.x, m.y, 8, 0, TAU); c.fill();
      c.strokeStyle = "rgba(255,120,140," + (0.4 + 0.5 * pulse).toFixed(2) + ")"; c.lineWidth = 1.5;
      c.beginPath(); c.arc(m.x, m.y, 12 + pulse * 4, 0, TAU); c.stroke();
    }
    for (const g of run2.grids) {
      const hot = g.t <= g.hot;
      c.strokeStyle = hot ? "rgba(255,60,120,0.9)" : "rgba(255,100,150,0.35)";
      c.lineWidth = hot ? 5 : 2;
      c.setLineDash(hot ? [] : [10, 8]);
      c.beginPath();
      if (g.horiz) { c.moveTo(0, g.pos); c.lineTo(w, g.pos); }
      else { c.moveTo(g.pos, 0); c.lineTo(g.pos, h); }
      c.stroke();
      c.setLineDash([]);
    }

    // ── LAYER 6: Player Ship, Kestrel-7 Escort, Orbital Drones & Phantom Graze Halo ──
    if (run2.ally) {
      drawAlly(c, run2.ally, tt);
      c.fillStyle = "#4de3ff";
      c.font = "bold 9px sans-serif";
      c.textAlign = "center";
      c.fillText("KESTREL-7", run2.ally.x, run2.ally.y - 26);
      if (run2.kestrelBarrier > 0 && !run2.dead) {
        c.strokeStyle = "rgba(77,227,255,0.52)"; c.lineWidth = 2; c.setLineDash([6, 5]);
        c.beginPath(); c.moveTo(run2.ally.x, run2.ally.y); c.lineTo(run2.px, run2.py); c.stroke(); c.setLineDash([]);
      }
      for (const pl of run2.pdLines) {
        const a0 = clamp(pl.t / 0.16, 0, 1);
        c.strokeStyle = "rgba(77,227,255," + (a0 * 0.55).toFixed(2) + ")"; c.lineWidth = 5;
        c.beginPath(); c.moveTo(pl.x0, pl.y0); c.lineTo(pl.x1, pl.y1); c.stroke();
        c.strokeStyle = "rgba(224,250,255," + a0.toFixed(2) + ")"; c.lineWidth = 2;
        c.beginPath(); c.moveTo(pl.x0, pl.y0); c.lineTo(pl.x1, pl.y1); c.stroke();
      }
      if (run2.ally.t < 0.7 && run2.ally.t > 0.1) {
        const k = (run2.ally.t - 0.1) / 0.6;
        c.strokeStyle = "rgba(77,227,255," + (1 - k).toFixed(2) + ")";
        c.lineWidth = 4 * (1 - k);
        c.beginPath(); c.arc(run2.ally.x, run2.ally.y, 170 * k, 0, TAU); c.stroke();
      }
    }
    // Aux: Wingman Orbital Drones — strictly evenly spaced around player with Dark-Mecha HD sprite
    const _wdim = spr("drone_wingman");
    const _dLen = Math.max(1, run2.drones.length);
    run2.drones.forEach((d, i) => {
      const ang = (run2.droneAng || 0) + (TAU * i) / _dLen;
      const dx = run2.px + Math.cos(ang) * 46;
      const dy = run2.py + Math.sin(ang) * 46;
      c.save(); c.translate(dx, dy);
      if (_wdim) {
        c.fillStyle = "rgba(56,232,255,0.65)";
        c.beginPath(); c.arc(0, 12, 2.4 + Math.sin(tt * 28 + i) * 0.6, 0, TAU); c.fill();
        drawSpr(c, _wdim, 28, 28);
      } else {
        c.fillStyle = "#38bdf8"; c.strokeStyle = "#e0f2fe"; c.lineWidth = 1.2;
        poly(c, [0, -7.5, 5.5, 0, 0, 6.5, -5.5, 0]); c.fill(); c.stroke();
        c.fillStyle = "#ffffff"; c.beginPath(); c.arc(0, -1, 2.1, 0, TAU); c.fill();
      }
      c.restore();
    });
    if (!Number.isFinite(run2.px)) run2.px = run2.w / 2;
    if (!Number.isFinite(run2.py)) run2.py = run2.h * 0.78;
    if (!run2.clearPhase && !(run2.intro > 0)) {
      run2.px = clamp(run2.px, 16, run2.w - 16);
      run2.py = clamp(run2.py, 60, run2.h - 30);
    }
    if ((!run2.dead || (run2.dying && run2.deathT < 1.35)) && !(run2.inv > 0 && !run2.dying && Math.floor(tt * 18) % 2 === 0)) {
      if (run2.dying) {
        c.save();
        c.globalAlpha = clamp(1 - run2.deathT / 1.35, 0, 1) * (Math.floor(run2.deathT * 24) % 3 === 0 ? 0.55 : 1);
        c.translate(run2.px, run2.py);
        c.rotate(run2.deathT * 2.4);
        c.translate(-run2.px, -run2.py);
        drawShip(c, run2.ship, run2.px, run2.py, 1.2 * (1 - 0.35 * clamp(run2.deathT / 1.35, 0, 1)), tt, false);
        c.restore();
      } else drawShip(c, run2.ship, run2.px, run2.py, 1.2, tt, true, run2.bank || 0);
      if (run2.sig === "phase" && !run2.dying && !run2.clearPhase) {
        const plv = clamp(run2.sigLv || 1, 1, 5);
        const gr = (SIGNATURES.phase.ringR && SIGNATURES.phase.ringR[plv]) || 31;
        const frac = clamp((run2.flowStacks || 0) / 30, 0, 1);
        const fl = clamp((run2.flowFlash || 0) / 0.22, 0, 1);
        c.strokeStyle = "rgba(192,132,252," + (0.28 + frac * 0.34 + fl * 0.38).toFixed(2) + ")";
        c.lineWidth = 1.3 + fl * 1.6;
        c.setLineDash([4, 4]);
        c.beginPath(); c.arc(run2.px, run2.py, gr, tt * 1.1, tt * 1.1 + TAU); c.stroke();
        c.setLineDash([]);
        if (frac > 0.01) {
          c.strokeStyle = fl > 0.2 ? "#38bdf8" : "rgba(56,189,248," + (0.48 + frac * 0.45).toFixed(2) + ")";
          c.lineWidth = 2.2;
          c.beginPath(); c.arc(run2.px, run2.py, gr + 2, -Math.PI / 2, -Math.PI / 2 + TAU * frac); c.stroke();
        }
      }
      if (run2.kestrelBarrier > 0) {
        const kp = 0.5 + 0.5 * Math.sin(tt * 8);
        c.save();
        c.fillStyle = "rgba(56,189,248," + (0.12 + kp * 0.07).toFixed(2) + ")";
        c.beginPath(); c.arc(run2.px, run2.py, 44, 0, TAU); c.fill();
        c.strokeStyle = "rgba(125,235,255," + (0.72 + kp * 0.25).toFixed(2) + ")";
        c.lineWidth = 2.8;
        c.beginPath(); c.arc(run2.px, run2.py, 44, 0, TAU); c.stroke();
        c.strokeStyle = "rgba(224,250,255,0.85)";
        c.lineWidth = 1.8; c.setLineDash([10, 6]);
        c.beginPath(); c.arc(run2.px, run2.py, 38, -tt * 2.2, -tt * 2.2 + TAU); c.stroke();
        c.setLineDash([]);
        for (let bi = 0; bi < run2.kestrelBarrier; bi++) {
          const ba = -Math.PI / 2 + (bi - (run2.kestrelBarrier - 1) / 2) * 0.35;
          c.fillStyle = "#e0f9ff";
          c.beginPath(); c.arc(run2.px + Math.cos(ba) * 44, run2.py + Math.sin(ba) * 44, 3.4, 0, TAU); c.fill();
        }
        c.restore();
      }
      if (run2.pu.aegis > 0) { c.strokeStyle = "rgba(56,189,248,0.88)"; c.lineWidth = 2.6; c.beginPath(); c.arc(run2.px, run2.py, 36, 0, TAU); c.stroke(); c.fillStyle = "rgba(56,189,248,0.10)"; c.beginPath(); c.arc(run2.px, run2.py, 36, 0, TAU); c.fill(); }
      if (run2.pu.overclock > 0) {
        c.strokeStyle = "rgba(192,132,252,0.85)"; c.lineWidth = 2;
        c.beginPath(); c.arc(run2.px, run2.py, 32 + Math.sin(tt * 16) * 1.2, 0, TAU); c.stroke();
      }
      // v0.24: Clean ship-integrated Shield (top) and Hull (bottom) arcs — no redundant concentric or dashed clutter
      {
        const sf = clamp(run2.shield / Math.max(1, run2.maxShield), 0, 1);
        c.lineWidth = run2.shieldFlash > 0 ? 5 : 3;
        c.strokeStyle = "rgba(255,255,255,0.14)";
        c.beginPath(); c.arc(run2.px, run2.py, 34, -Math.PI * 0.84, -Math.PI * 0.16); c.stroke();
        if (sf > 0) {
          c.strokeStyle = run2.shieldFlash > 0 ? "#ffffff" : "#4dd8ff";
          c.beginPath(); c.arc(run2.px, run2.py, 34, -Math.PI * 0.84, -Math.PI * 0.84 + Math.PI * 0.68 * sf); c.stroke();
        }
        const hf = clamp(run2.hull / Math.max(1, run2.maxHull), 0, 1);
        c.lineWidth = run2.hullFlash > 0 ? 5 : 3;
        c.strokeStyle = "rgba(255,255,255,0.12)";
        c.beginPath(); c.arc(run2.px, run2.py, 28, Math.PI * 0.16, Math.PI * 0.84); c.stroke();
        c.strokeStyle = run2.hullFlash > 0 ? "#ffffff" : hf > 0.5 ? "#4dffa6" : hf > 0.25 ? "#ffc23d" : "#ff4d5e";
        c.beginPath(); c.arc(run2.px, run2.py, 28, Math.PI * 0.84 - Math.PI * 0.68 * hf, Math.PI * 0.84); c.stroke();
      }
      if (run2.clearPhase === "fly" || run2.intro > 0) {
        const fl = 26 + Math.random() * 18;
        c.fillStyle = "rgba(255,170,60,0.85)";
        c.beginPath(); c.moveTo(run2.px - 6, run2.py + 14); c.lineTo(run2.px + 6, run2.py + 14); c.lineTo(run2.px, run2.py + 14 + fl); c.closePath(); c.fill();
        c.fillStyle = "rgba(255,245,200,0.9)";
        c.beginPath(); c.moveTo(run2.px - 3, run2.py + 14); c.lineTo(run2.px + 3, run2.py + 14); c.lineTo(run2.px, run2.py + 14 + fl * 0.6); c.closePath(); c.fill();
      }
    }

    // ── LAYER 7: Environmental Wave Hazards, Enemy Projectiles & Boss Beams (ALWAYS ON TOP!) ──
    if (run2.envNebula && run2.envNebula.length) {
      for (const nb of run2.envNebula) {
        c.fillStyle = nb.hue ? "rgba(105,48,175,0.20)" : "rgba(38,132,188,0.16)";
        c.beginPath(); c.arc(nb.x, nb.y, nb.r, 0, TAU); c.fill();
        c.fillStyle = nb.hue ? "rgba(168,85,247,0.12)" : "rgba(56,189,248,0.10)";
        c.beginPath(); c.arc(nb.x + nb.r * 0.28, nb.y - nb.r * 0.16, nb.r * 0.65, 0, TAU); c.fill();
      }
    }
    if (run2.envWells && run2.envWells.length) {
      for (const gw of run2.envWells) {
        const R = gw.r || 128;
        const wt = run2.t || 0;
        const dir = gw.dir || 1;
        const lifeA = wellLifeFactor(gw);
        c.save(); c.translate(gw.x, gw.y);
        c.globalAlpha = lifeA;
        // effective repulsion radius boundary
        c.strokeStyle = "rgba(216,180,254,0.55)"; c.lineWidth = 2;
        c.setLineDash([6, 7]);
        c.beginPath(); c.arc(0, 0, R, gw.ang * dir, gw.ang * dir + TAU); c.stroke();
        c.setLineDash([]);
        // expanding pulse ripple
        const pk = (wt * 0.75) % 1;
        c.globalAlpha = lifeA * 0.55 * (1 - pk);
        c.strokeStyle = "#e9d5ff"; c.lineWidth = 2.4 * (1 - pk) + 0.6;
        c.beginPath(); c.arc(0, 0, 12 + (R - 12) * pk, 0, TAU); c.stroke();
        const pk2 = (pk + 0.5) % 1;
        c.globalAlpha = lifeA * 0.35 * (1 - pk2);
        c.beginPath(); c.arc(0, 0, 12 + (R - 12) * pk2, 0, TAU); c.stroke();
        c.globalAlpha = lifeA;
        c.fillStyle = "rgba(168,85,247,0.35)";
        c.beginPath(); c.arc(0, 0, 13, 0, TAU); c.fill();
        c.fillStyle = "rgba(216,180,254,0.9)";
        c.beginPath(); c.arc(0, 0, 7, 0, TAU); c.fill();
        c.fillStyle = "#ffffff";
        c.beginPath(); c.arc(0, 0, 2.8, 0, TAU); c.fill();
        c.restore();
      }
    }
    if (run2.envMeteors && run2.envMeteors.length) {
      for (const mt of run2.envMeteors) {
        if (mt.t <= mt.warn) {
          c.strokeStyle = "rgba(255,180,70,0.36)"; c.lineWidth = 1.4; c.setLineDash([8, 6]);
          c.beginPath(); c.moveTo(mt.sx, mt.sy); c.lineTo(mt.sx + Math.cos(mt.ang) * 520, mt.sy + Math.sin(mt.ang) * 520); c.stroke();
          c.setLineDash([]);
        } else {
          c.strokeStyle = "rgba(255,145,50,0.55)"; c.lineWidth = 5; c.lineCap = "round";
          c.beginPath(); c.moveTo(mt.x, mt.y); c.lineTo(mt.x - mt.vx * 0.08, mt.y - mt.vy * 0.08); c.stroke();
          c.fillStyle = "#ffb347"; c.beginPath(); c.arc(mt.x, mt.y, mt.r, 0, TAU); c.fill();
          c.fillStyle = "#fef9c3"; c.beginPath(); c.arc(mt.x, mt.y, mt.r * 0.45, 0, TAU); c.fill();
        }
      }
    }
    for (const z of run2.noGoZones || []) {
      const armed = z.t > z.warn;
      const fadeOut = z.t > z.warn + z.dur ? clamp(1 - (z.t - (z.warn + z.dur)) / 0.35, 0, 1) : 1;
      if (z.emitter && z.emitter.hp > 0 && !armed) {
        c.strokeStyle = "rgba(245,158,11,0.34)";
        c.lineWidth = 1.5; c.setLineDash([5, 5]);
        c.beginPath(); c.moveTo(z.emitter.x, z.emitter.y); c.lineTo(z.x, z.y); c.stroke();
        c.setLineDash([]);
      }
      c.save();
      c.globalAlpha = fadeOut;
      if (!armed) {
        const frac = clamp(z.t / z.warn, 0, 1);
        const pulse = 0.45 + 0.4 * Math.abs(Math.sin(tt * 14));
        c.fillStyle = "rgba(245,158,11," + (0.06 + frac * 0.10).toFixed(2) + ")";
        c.beginPath(); c.arc(z.x, z.y, z.r, 0, TAU); c.fill();
        c.strokeStyle = "rgba(251,191,36," + pulse.toFixed(2) + ")";
        c.lineWidth = 2.2; c.setLineDash([8, 6]);
        c.beginPath(); c.arc(z.x, z.y, z.r, 0, TAU); c.stroke();
        c.setLineDash([]);
        c.strokeStyle = "rgba(255,90,47,0.75)"; c.lineWidth = 2;
        c.beginPath(); c.arc(z.x, z.y, z.r * frac, 0, TAU); c.stroke();
        c.fillStyle = "#fde68a"; c.font = "bold 10px sans-serif"; c.textAlign = "center";
        c.fillText("⚠ RIFT ZONE", z.x, z.y + 4);
      } else {
        c.fillStyle = "rgba(239,68,68,0.20)";
        c.beginPath(); c.arc(z.x, z.y, z.r, 0, TAU); c.fill();
        c.fillStyle = "rgba(245,158,11,0.12)";
        c.beginPath(); c.arc(z.x, z.y, z.r * 0.62, 0, TAU); c.fill();
        c.strokeStyle = "#ff5a2f"; c.lineWidth = 2.6;
        c.beginPath(); c.arc(z.x, z.y, z.r, 0, TAU); c.stroke();
        c.save(); c.translate(z.x, z.y); c.rotate(tt * 0.85);
        c.strokeStyle = "rgba(251,191,36,0.78)"; c.lineWidth = 1.8; c.setLineDash([10, 8]);
        c.beginPath(); c.arc(0, 0, z.r * 0.78, 0, TAU); c.stroke();
        c.setLineDash([]);
        c.restore();
        c.fillStyle = "rgba(255,210,130,0.75)"; c.font = "bold 10px sans-serif"; c.textAlign = "center";
        c.fillText("☢", z.x, z.y + 4);
      }
      c.restore();
    }
    for (const fl of run2.solarFlares) {
      const hot = fl.t > fl.warn;
      if (fl.emitter && fl.emitter.hp > 0) {
        c.strokeStyle = hot ? "rgba(255,190,70,0.62)" : "rgba(255,170,60,0.34)";
        c.lineWidth = hot ? 2.4 : 1.5;
        c.setLineDash([6, 6]);
        c.beginPath(); c.moveTo(fl.emitter.x, fl.emitter.y); c.lineTo(fl.x, 62); c.stroke();
        c.setLineDash([]);
      }
      if (!hot) {
        const pulse = 0.35 + 0.45 * Math.abs(Math.sin(tt * 14));
        c.fillStyle = "rgba(255,155,40," + (pulse * 0.22).toFixed(2) + ")";
        c.fillRect(fl.x - fl.w * 0.5, 0, fl.w, h);
        c.strokeStyle = "rgba(255,190,60," + pulse.toFixed(2) + ")"; c.lineWidth = 2; c.setLineDash([10, 8]);
        c.beginPath(); c.moveTo(fl.x - fl.w * 0.5, 0); c.lineTo(fl.x - fl.w * 0.5, h); c.moveTo(fl.x + fl.w * 0.5, 0); c.lineTo(fl.x + fl.w * 0.5, h); c.stroke(); c.setLineDash([]);
        c.fillStyle = "#ffd24c"; c.font = "bold 11px sans-serif"; c.textAlign = "center";
        c.fillText("▲ FLARE ▲", fl.x, 82);
      } else {
        c.fillStyle = "rgba(255,80,30,0.42)"; c.fillRect(fl.x - fl.w * 0.52, 0, fl.w * 1.04, h);
        c.fillStyle = "rgba(255,180,60,0.62)"; c.fillRect(fl.x - fl.w * 0.30, 0, fl.w * 0.60, h);
        c.fillStyle = "#fff5d6"; c.fillRect(fl.x - fl.w * 0.11, 0, fl.w * 0.22, h);
      }
    }
    for (const ol of run2.orbitalLasers) {
      const hot = ol.t > ol.warn;
      if (ol.emitter && ol.emitter.hp > 0) {
        c.strokeStyle = hot ? "rgba(255,77,158,0.52)" : "rgba(127,232,255,0.28)";
        c.lineWidth = 1.4;
        c.setLineDash([5, 6]);
        c.beginPath();
        c.moveTo(ol.emitter.x, ol.emitter.y); c.lineTo(ol.x1, ol.y1);
        c.moveTo(ol.emitter.x, ol.emitter.y); c.lineTo(ol.x2, ol.y2);
        c.stroke();
        c.setLineDash([]);
      }
      c.fillStyle = hot ? "#ff4d9e" : "#7fe8ff";
      c.beginPath(); c.arc(ol.x1, ol.y1, 7, 0, TAU); c.arc(ol.x2, ol.y2, 7, 0, TAU); c.fill();
      if (!hot) {
        const pulse = 0.4 + 0.5 * Math.abs(Math.sin(tt * 15));
        c.strokeStyle = "rgba(127,232,255," + pulse.toFixed(2) + ")"; c.lineWidth = 2.4; c.setLineDash([9, 7]);
        c.beginPath(); c.moveTo(ol.x1, ol.y1); c.lineTo(ol.x2, ol.y2); c.stroke(); c.setLineDash([]);
      } else {
        c.strokeStyle = "rgba(255,60,150,0.52)"; c.lineWidth = ol.w + 8;
        c.beginPath(); c.moveTo(ol.x1, ol.y1); c.lineTo(ol.x2, ol.y2); c.stroke();
        c.strokeStyle = "#fff0f8"; c.lineWidth = 4;
        c.beginPath(); c.moveTo(ol.x1, ol.y1); c.lineTo(ol.x2, ol.y2); c.stroke();
      }
    }
    for (const db of run2.deathBursts) {
      const k = clamp(db.t / db.dur, 0, 1);
      c.fillStyle = "rgba(12,4,20,0.88)"; c.beginPath(); c.arc(db.x, db.y, 7 * (1 - k * 0.5) + 2.2, 0, TAU); c.fill();
      c.strokeStyle = "rgba(255,95,55," + (0.95 - k * 0.35).toFixed(2) + ")"; c.lineWidth = 3;
      c.beginPath(); c.arc(db.x, db.y, 12 + k * 34, 0, TAU); c.stroke();
      c.fillStyle = "#ff5533"; c.beginPath(); c.arc(db.x, db.y, 7 * (1 - k * 0.5), 0, TAU); c.fill();
      c.fillStyle = "#ffffff"; c.beginPath(); c.arc(db.x, db.y, 7 * (1 - k * 0.5) * 0.48, 0, TAU); c.fill();
    }
    for (const rb of run2.rotBeams) {
      const b = run2.boss;
      if (!b || b.hp <= 0) continue;
      const blen = rb.len || (Math.max(w, h) + 180);
      const isWarn = rb.t <= rb.warn;
      const pulse = 0.5 + 0.5 * Math.sin(tt * 18);
      for (let k = 0; k < rb.arms; k++) {
        const ang = rb.ang + (k * TAU) / rb.arms;
        const ex = b.x + Math.cos(ang) * blen, ey = b.y + Math.sin(ang) * blen;
        if (isWarn) {
          c.strokeStyle = "rgba(255,190,80," + (0.18 + pulse * 0.14).toFixed(2) + ")"; c.lineWidth = (rb.w || 11) + 4;
          c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(ex, ey); c.stroke();
          c.strokeStyle = "rgba(255,215,110," + (0.65 + pulse * 0.35).toFixed(2) + ")"; c.lineWidth = 3; c.setLineDash([10, 8]);
          c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(ex, ey); c.stroke(); c.setLineDash([]);
        } else {
          c.strokeStyle = "rgba(210,70,255,0.45)"; c.lineWidth = (rb.w || 11) + 10;
          c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(ex, ey); c.stroke();
          c.strokeStyle = "rgba(255,70,150,0.82)"; c.lineWidth = (rb.w || 11) + 2;
          c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(ex, ey); c.stroke();
          c.strokeStyle = "#ffffff"; c.lineWidth = 4;
          c.beginPath(); c.moveTo(b.x, b.y); c.lineTo(ex, ey); c.stroke();
        }
      }
      c.fillStyle = isWarn ? "rgba(255,210,100,0.75)" : "#ffffff";
      c.beginPath(); c.arc(b.x, b.y, isWarn ? 10 + pulse * 4 : 13, 0, TAU); c.fill();
    }
    if (run2.boss && run2.boss.hp > 0 && run2.boss.btype === "dread" && run2.boss.sweeping && run2.boss.sweepT > 0) {
      const b = run2.boss;
      const sang = b.beamAng !== undefined ? b.beamAng : b.sweepAng;
      if (Number.isFinite(sang)) {
        const bx = b.x - 74, by = b.y + 20;
        const blen = Math.max(w, h) + 200;
        const ex = bx + Math.cos(sang) * blen, ey = by + Math.sin(sang) * blen;
        c.strokeStyle = "rgba(255,70,40,0.45)"; c.lineWidth = 26;
        c.beginPath(); c.moveTo(bx, by); c.lineTo(ex, ey); c.stroke();
        c.strokeStyle = "rgba(255,155,60,0.82)"; c.lineWidth = 14;
        c.beginPath(); c.moveTo(bx, by); c.lineTo(ex, ey); c.stroke();
        c.strokeStyle = "#fff7e6"; c.lineWidth = 5;
        c.beginPath(); c.moveTo(bx, by); c.lineTo(ex, ey); c.stroke();
        c.fillStyle = "#fff7e6";
        c.beginPath(); c.arc(bx, by, 10 + Math.sin(tt * 28) * 2.5, 0, TAU); c.fill();
      }
    }
    // v0.28 Oreo contrast: dark outer rim -> vivid hot body -> pure-white core (100% opaque)
    c.globalAlpha = 1;
    for (const em of run2.emissiles) {
      c.save(); c.translate(em.x, em.y); c.rotate(Math.atan2(em.vy, em.vx) + Math.PI / 2);
      c.fillStyle = "rgba(12,4,20,0.88)"; poly(c, [0, -10.4, 6, 7, -6, 7]); c.fill();
      c.fillStyle = "#ff3b6b"; poly(c, [0, -8, 4, 5, -4, 5]); c.fill();
      c.fillStyle = "#ffffff"; poly(c, [0, -5.2, 1.9, 2.6, -1.9, 2.6]); c.fill();
      c.fillStyle = "#ff5533"; c.fillRect(-2, 5, 4, 3.4);
      c.restore();
    }
    for (const s of run2.eshots) {
      c.globalAlpha = s.nebFlicker ? 0.55 : 1;
      if (s.nebFlicker) {
        c.strokeStyle = "rgba(103,232,249,0.8)";
        c.lineWidth = 1.2;
        c.beginPath(); c.arc(s.x, s.y, s.r + 4.2, 0, TAU); c.stroke();
      }
      c.fillStyle = "rgba(12,4,20,0.88)";
      c.beginPath(); c.arc(s.x, s.y, s.r + 2.0, 0, TAU); c.fill();
      if (s._gravSlow) {
        c.strokeStyle = "rgba(192,132,252,0.95)";
        c.lineWidth = 1.6;
        c.beginPath(); c.arc(s.x, s.y, s.r + 3.2, 0, TAU); c.stroke();
      }
      c.fillStyle = s.needle ? "#ff44cc" : s.r >= 6 ? "#ff5533" : "#ff3b6b";
      c.beginPath(); c.arc(s.x, s.y, s.r, 0, TAU); c.fill();
      c.fillStyle = "#ffffff";
      c.beginPath(); c.arc(s.x, s.y, s.r * 0.46, 0, TAU); c.fill();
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
    // v0.29 Slim Non-Overlapping Top HUD: Wave/Score/Currencies/Track/Buttons live in #playhud ABOVE #playfield
    {
      const waveTxt = run2.overdrive ? ("OD " + fmtMMSS(run2.odTime)) : ("W" + run2.wave);
      const subTag = run2.overdrive
        ? ("×" + (run2.odThreat || 1).toFixed(1) + "·" + (run2.odKills || 0) + "☠")
        : ((run2.threatLv > 0 ? "T" + run2.threatLv : "") + (save.difficulty && save.difficulty !== "standard" ? (run2.threatLv > 0 ? "·" : "") + diffOf().name.slice(0, 3).toUpperCase() : ""));
      const showC = coresDiscovered(save, run2);
      const scStr = Math.floor(run2.score).toLocaleString();
      const sig = waveTxt + "|" + subTag + "|" + scStr + "|" + run2.scrap + "|" + run2.dataKeys + "|" + (showC ? run2.starCores : "-");
      if (sig !== lastHudSig) {
        lastHudSig = sig;
        if (hudWaveEl) hudWaveEl.textContent = waveTxt;
        if (hudTagEl) {
          hudTagEl.textContent = subTag;
          hudTagEl.style.color = run2.overdrive ? "#f59e0b" : run2.threatLv > 0 ? "#e879f9" : (save.difficulty === "ace" ? "#ff8a95" : "#8dffbf");
        }
        if (hudScoreEl) hudScoreEl.textContent = scStr;
        if (hudScrapEl) hudScrapEl.textContent = "◆ " + run2.scrap;
        if (hudKeysEl) hudKeysEl.textContent = "⚷ " + run2.dataKeys;
        if (hudCoresEl) {
          hudCoresEl.hidden = !showC;
          if (showC) hudCoresEl.textContent = "✦ " + run2.starCores;
        }
      }
      updateTrackPills(false);
    }
    {
      const act = COMBAT_BUFF_IDS.filter((k) => run2.pu[k] > 0);
      if (run2.pu.emp > 0) act.push("emp");
      if (run2.pu.magnet > 0) act.push("magnet");
      const activeMinis = run2.enemies.filter((e) => e.hp > 0 && (e.kind === "vex" || isMinibossKind(e)));
      const top = (run2.boss && run2.boss.hp > 0) ? 46 : activeMinis.length > 0 ? 38 : 10;
      act.forEach((k, idx) => {
        const y = top + idx * 14;
        const P = PUPS[k];
        c.textAlign = "left"; c.font = "bold 9px sans-serif"; c.fillStyle = P.color;
        const label = k === "aegis" ? P.name + " " + run2.aegisCharges + "/2" : k === "overclock" ? P.name + " LV" + effPrimaryLv(run2) : P.name;
        c.fillText(label, 10, y + 8);
        c.fillStyle = "rgba(255,255,255,0.15)"; c.fillRect(92, y + 2, 62, 6);
        c.fillStyle = P.color; c.fillRect(92, y + 2, 62 * clamp(run2.pu[k] / (k === "homing" ? (run2.puMax.homing || P.dur) : P.dur), 0, 1), 6);
        c.fillStyle = "#ffffff"; c.fillText(run2.pu[k].toFixed(1) + "s", 158, y + 8);
      });
      if (auxLv(run2, "nova") > 0) {
        const y = top + act.length * 14;
        c.textAlign = "left"; c.font = "bold 9px sans-serif";
        const ch = run2.novaCharges || 0;
        if (ch > 0) {
          c.fillStyle = "#38bdf8";
          c.fillText("◉ EMP ×" + ch, 10, y + 8);
        } else {
          c.fillStyle = "#7f96b8";
          c.fillText("◎ EMP 0", 10, y + 8);
        }
      }
      if (run2.sig === "phase" && (run2.flowStacks || 0) > 0.05) {
        const y = top + (act.length + (auxLv(run2, "nova") > 0 ? 1 : 0)) * 14;
        const st = Math.min(30, Math.ceil(run2.flowStacks));
        c.textAlign = "left"; c.font = "bold 9px sans-serif";
        c.fillStyle = "#c084fc";
        c.fillText("◈ FLOW " + st + "/30", 10, y + 8);
        c.fillStyle = "rgba(255,255,255,0.15)"; c.fillRect(78, y + 2, 58, 6);
        c.fillStyle = st >= 20 ? "#38bdf8" : "#c084fc"; c.fillRect(78, y + 2, 58 * clamp(run2.flowStacks / 30, 0, 1), 6);
      }
    }
    if (hasMut(run2, "ion") && run2.graceT <= 0) {
      const ang = run2.driftAng || 0;
      const ux = Math.cos(ang), uy = Math.sin(ang);
      c.strokeStyle = "rgba(120,210,255,0.24)";
      c.lineWidth = 1.6;
      for (let i = 0; i < 7; i++) {
        const xx = (((run2.t * 150 * ux + i * 83) % w) + w) % w;
        const yy = (((run2.t * 150 * uy + 95 + i * 97) % (h - 90)) + (h - 90)) % (h - 90) + 60;
        c.beginPath(); c.moveTo(xx, yy); c.lineTo(xx + ux * 28, yy + uy * 28); c.stroke();
      }
      const iy = 16;
      c.save(); c.translate(w / 2 - 48, iy - 3); c.rotate(ang);
      c.strokeStyle = "#7fe8ff"; c.lineWidth = 2;
      c.beginPath(); c.moveTo(-7, 0); c.lineTo(7, 0); c.lineTo(3, -4); c.moveTo(7, 0); c.lineTo(3, 4); c.stroke();
      c.restore();
      c.textAlign = "left";
      c.font = "bold 10px sans-serif";
      c.fillStyle = "rgba(140,220,255,0.82)";
      c.fillText("ION DRIFT 360°", w / 2 - 34, iy);
    }
    if (run2.boss && run2.boss.hp > 0) {
      const b = run2.boss;
      const x0 = 16, y0 = 10, bwid = w - 32;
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
      const armTxt = b.btype === "hive"
        ? (b.carapaceExposed > 0 ? " · SHIELD BROKEN " + b.carapaceExposed.toFixed(1) + "s" : ((b.shieldSegs || 0) > 0 ? " · SHIELD " + b.shieldSegs + "/" + (b.shieldMaxSegs || 3) : ""))
        : (b.armor > 0 ? " · ARMOR " + Math.round(b.armor * 100) + "%" : "");
      c.fillText(run2.bossLabel + armTxt, x0 + 6, y0 + 27);
      c.textAlign = "right";
      c.fillStyle = run2.bossPhase === 3 ? "#ff8a3d" : run2.bossPhase === 2 ? "#ff7b8f" : "#e0a8ff";
      c.fillText(phTxt + (run2.bossPhase === 3 ? " OVERLOAD" : run2.bossPhase === 2 ? " NEW WEAPON" : ""), x0 + bwid - 6, y0 + 27);
      c.textAlign = "center";
      c.fillStyle = "rgba(255,255,255,0.75)";
      c.fillRect(x0 + bwid * 0.33 - 1, y0 - 2, 2, 14);
      c.fillRect(x0 + bwid * 0.66 - 1, y0 - 2, 2, 14);
    }
    const _hudMinis = !(run2.boss && run2.boss.hp > 0) ? run2.enemies.filter((e) => e.hp > 0 && (e.kind === "vex" || isMinibossKind(e))) : [];
    if (_hudMinis.length === 1) {
      const m = _hudMinis[0];
      const x0 = 24, y0 = 10, mwid = w - 48;
      const vexBar = m.kind === "vex";
      const bh = vexBar ? 11 : 8;
      c.fillStyle = "rgba(0,0,0,0.55)"; c.fillRect(x0, y0, mwid, bh);
      c.fillStyle = vexBar ? (m.vphase === 2 ? "#ff4d2e" : "#ff2e4d") : (MINIBOSSES[m.kind] ? MINIBOSSES[m.kind].color : "#ff9b42");
      c.fillRect(x0, y0, mwid * clamp(m.hp / m.maxHp, 0, 1), bh);
      if (vexBar && m.pShield > 0) {
        c.fillStyle = "#ff8fe0";
        c.fillRect(x0, y0, mwid * 0.5 * clamp(m.pShield / m.pShieldMax, 0, 1), bh);
      }
      c.strokeStyle = "rgba(255,255,255,0.45)"; c.lineWidth = 1; c.strokeRect(x0, y0, mwid, bh);
      if (vexBar) { c.fillStyle = "rgba(255,255,255,0.8)"; c.fillRect(x0 + mwid * 0.5 - 1, y0 - 2, 2, bh + 4); }
      const ly = vexBar ? 13 : 10;
      c.fillStyle = "rgba(3,6,20,0.72)"; c.fillRect(x0, y0 + ly, mwid, 15);
      c.font = "bold 10px sans-serif"; c.textAlign = "left";
      c.fillStyle = m.kind === "vex" ? "#ff8599" : "#ffc27a";
      const vTag = !vexBar ? "" : m.pShield > 0 ? " · PHASE SHIELD " + Math.ceil(Math.max(0, m.pShieldT)) + "s" : m.vphase === 2 ? " · P2 OVERDRIVE" : " · P1";
      c.fillText((m.label || "MINIBOSS") + vTag, x0 + 6, y0 + ly + 11);
      c.textAlign = "right"; c.fillStyle = "#ffd24c";
      c.fillText(vexBar && (m.vl || 1) >= 4 ? "⚷⚷ RIVAL BOUNTY" : "⚷ KEY DROP", x0 + mwid - 6, y0 + ly + 11);
      c.textAlign = "center";
    } else if (_hudMinis.length >= 2) {
      const pair = _hudMinis.slice(0, 2);
      const gap = 8, xStart = 14, eachW = (w - 28 - gap) / 2, y0 = 10, bh = 8;
      pair.forEach((m, idx) => {
        const x0 = xStart + idx * (eachW + gap);
        const col = m.kind === "vex" ? "#ff2e4d" : (MINIBOSSES[m.kind] ? MINIBOSSES[m.kind].color : "#ff9b42");
        c.fillStyle = "rgba(0,0,0,0.58)"; c.fillRect(x0, y0, eachW, bh);
        c.fillStyle = col; c.fillRect(x0, y0, eachW * clamp(m.hp / m.maxHp, 0, 1), bh);
        c.strokeStyle = "rgba(255,255,255,0.45)"; c.lineWidth = 1; c.strokeRect(x0, y0, eachW, bh);
        c.fillStyle = "rgba(3,6,20,0.75)"; c.fillRect(x0, y0 + 10, eachW, 14);
        c.font = "bold 9px sans-serif"; c.textAlign = "left"; c.fillStyle = col;
        c.fillText((m.label || "MINIBOSS").slice(0, 18), x0 + 4, y0 + 20);
      });
      c.textAlign = "center";
    }
    const wrapCanvasLines = (txt, maxW, maxLines) => {
      if (!txt) return [];
      const words = String(txt).split(/\s+/);
      const out = [];
      let line = "";
      for (let i = 0; i < words.length; i++) {
        const test = line ? (line + " " + words[i]) : words[i];
        if (c.measureText(test).width <= maxW || !line) {
          line = test;
        } else {
          out.push(line);
          line = words[i];
          if (out.length >= maxLines - 1) {
            const rest = words.slice(i).join(" ");
            let cut = rest;
            while (cut.length > 4 && c.measureText(cut).width > maxW) cut = cut.slice(0, -1);
            out.push(cut === rest ? cut : cut.trimEnd() + "…");
            return out;
          }
        }
      }
      if (line) out.push(line);
      return out;
    };
    if (run2.radio && mode === "play") {
      const rd = run2.radio;
      const ra = clamp(rd.t / 0.45, 0, 1) * clamp((rd.max - rd.t) / 0.2, 0, 1);
      const ry = (run2.boss && run2.boss.hp > 0) || _hudMinis.length > 0 ? 46 : 10;
      c.save(); c.globalAlpha = ra;
      c.font = "11px sans-serif";
      const rLines = wrapCanvasLines(rd.text, w - 46, 2);
      const rh = 18 + rLines.length * 13;
      c.fillStyle = "rgba(8,14,34,0.88)"; c.fillRect(14, ry, w - 28, rh);
      c.fillStyle = rd.color; c.fillRect(14, ry, 4, rh);
      c.textAlign = "left"; c.font = "bold 10px sans-serif"; c.fillStyle = rd.color;
      c.fillText(rd.sender, 24, ry + 12);
      c.font = "11px sans-serif"; c.fillStyle = "#eef4ff";
      rLines.forEach((ln, idx) => c.fillText(ln, 24, ry + 25 + idx * 13));
      c.restore();
    }
    if (toasts.length > 0 && mode === "play") {
      const tw = toasts[0];
      const ta = clamp(tw.t / 0.4, 0, 1) * clamp((tw.maxT - tw.t) / 0.2, 0, 1);
      c.save(); c.globalAlpha = ta;
      const bw = Math.min(w - 28, 310), bx = (w - bw) / 2, by = 14;
      c.font = "11px sans-serif";
      const sLines = tw.sub ? wrapCanvasLines(tw.sub, bw - 18, 2) : [];
      const bh = 24 + sLines.length * 14;
      c.fillStyle = "rgba(10,16,32,0.88)";
      c.fillRect(bx, by, bw, bh);
      c.strokeStyle = tw.color; c.lineWidth = 1.6;
      c.strokeRect(bx, by, bw, bh);
      c.textAlign = "center";
      c.font = "bold 12px sans-serif"; c.fillStyle = tw.color;
      c.fillText(tw.title, w / 2, by + 16);
      c.font = "11px sans-serif"; c.fillStyle = "#dce8ff";
      sLines.forEach((ln, idx) => c.fillText(ln, w / 2, by + 31 + idx * 14));
      c.restore();
    }
    if (run2.bannerT > 0 && mode === "play") {
      const a = clamp(run2.bannerT / 0.5, 0, 1) * clamp((2.4 - run2.bannerT) / 0.25, 0, 1);
      c.globalAlpha = a;
      const by = h * 0.36;
      const maxBW = w - 28;
      c.font = "bold " + (run2.banner.length > 24 ? 15 : 19) + "px sans-serif";
      const tLines = wrapCanvasLines(run2.banner, maxBW, 2);
      c.font = "12.5px sans-serif";
      const sLines = wrapCanvasLines(run2.bannerSub, maxBW, 3);
      const bh = 20 + tLines.length * 21 + (sLines.length ? 4 + sLines.length * 16 : 0);
      const bTop = by - bh / 2;
      c.fillStyle = "rgba(5,8,26,0.78)";
      c.fillRect(0, bTop, w, bh);
      c.fillStyle = "#4de3ff";
      c.fillRect(0, bTop, w, 2);
      c.fillRect(0, bTop + bh - 2, w, 2);
      c.textAlign = "center";
      c.fillStyle = "#ffffff";
      c.font = "bold " + (run2.banner.length > 24 ? 15 : 19) + "px sans-serif";
      let cy = bTop + 22;
      tLines.forEach((ln) => { c.fillText(ln, w / 2, cy); cy += 21; });
      if (sLines.length) {
        c.fillStyle = "#bcd0f5";
        c.font = "12.5px sans-serif";
        cy += 2;
        sLines.forEach((ln) => { c.fillText(ln, w / 2, cy); cy += 16; });
      }
      c.globalAlpha = 1;
    }
    if (run2.debris && run2.debris.length) {
      for (const d of run2.debris) {
        c.save();
        c.globalAlpha = clamp(d.life / 0.6, 0, 1);
        c.translate(d.x, d.y);
        c.rotate(d.rot);
        c.fillStyle = "#6f7c99"; c.strokeStyle = "#c9d6f2"; c.lineWidth = 1.2;
        poly(c, [-d.size, -d.size * 0.5, d.size * 0.8, -d.size * 0.7, d.size, d.size * 0.6, -d.size * 0.6, d.size * 0.8]);
        c.fill(); c.stroke();
        c.fillStyle = "#ff9a3c"; c.fillRect(-d.size * 0.3, -d.size * 0.2, d.size * 0.5, d.size * 0.35);
        c.restore();
      }
    }
    if (run2.dying || (run2.deathDone && mode !== "play")) {
      const ft = run2.dying ? run2.deathT : DEATH_DUR;
      // early red flash + smooth dark fade over the final ~1.2s
      const flash = clamp(1 - ft / 0.25, 0, 1) * 0.45;
      if (flash > 0) { c.fillStyle = "rgba(255,120,90," + flash.toFixed(3) + ")"; c.fillRect(0, 0, w, h); }
      const fade = clamp((ft - (DEATH_DUR - 1.2)) / 1.2, 0, 1);
      if (fade > 0) {
        const f = fade * fade * (3 - 2 * fade);
        c.fillStyle = "rgba(2,3,10," + (0.92 * f).toFixed(3) + ")";
        c.fillRect(0, 0, w, h);
      }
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
    resetLoopClock = () => { last = performance.now(); };
    forceRenderNow = () => {
      const cv = canvas;
      if (!cv) return;
      const c = cv.getContext("2d");
      if (!c) return;
      const m = mode;
      const inRun = m === "play" || m === "draft" || m === "pause" || m === "over";
      render(c, inRun ? run : null, size.w, size.h, attrT, m === "splash" ? "splash" : (m === "hangar" || m === "tech" || m === "stats"));
    };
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
      if (run2 && m === "play") {
        if (run2.dying) {
          const k = clamp(run2.deathT / DEATH_DUR, 0, 1);
          const scale = run2.deathT < 0.12 ? 0.08 : 0.35 + 0.15 * k;
          update(run2, dt * scale);
          updateDeath(run2, dt);
        } else update(run2, dt);
      }
      stepMusic(dt);
      const inRun = m === "play" || m === "draft" || m === "pause" || m === "over";
      render(c, inRun ? run2 : null, w, h, attrT, m === "splash" ? "splash" : (m === "hangar" || m === "tech" || m === "stats"));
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
    if (!run2 || mode !== "play" || run2.dying) return;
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
    const dragMul = run2.empSlowT > 0 ? 0.80 : 1.15;
    run2.px += (p.x - run2.drag.lx) * dragMul;
    run2.py += (p.y - run2.drag.ly) * dragMul;
    run2.drag.lx = p.x;
    run2.drag.ly = p.y;
    run2.px = clamp(run2.px, 16, run2.w - 16);
    run2.py = clamp(run2.py, 24, run2.h - 42);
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
    const im = h("img", "shipicon");
    im.src = "./assets/ship_" + id + ".webp";
    im.alt = (SHIPS[id] && SHIPS[id].name) || id;
    im.width = 58;
    im.height = 58;
    im.decoding = "async";
    return im;
  }
  const totalRanks = (tierMax) => {
    let n = 0;
    for (const t of TECH) if (!tierMax || t.tier <= tierMax) n += save.tech[t.id] || 0;
    return n;
  };
  // v0.24 Per-branch investment gates: encourage investing in each branch before unlocking its Tier 3/4 nodes
  const TECH_BRANCH_OF = (t) => {
    if (!t || t.id === "core" || t.group === "Core") return null;
    if (t.group === "Weapons" || t.id === "prim_cap4" || t.id === "prim_cap5" || t.id === "apex_overdrive") return "Weapons";
    if (t.group === "Defense" || t.id === "apex_aegis") return "Defense";
    if (t.group === "Systems" || t.id === "aux_cap45" || t.id === "apex_salvo") return "Systems";
    if (t.group === "Economy" || t.id === "apex_salvage") return "Economy";
    return null;
  };
  const BRANCH_TIER_REQ = { 3: 3, 4: 6 };
  const branchRanks = (branch) => {
    let n = 0;
    for (const t of TECH) if (TECH_BRANCH_OF(t) === branch) n += save.tech[t.id] || 0;
    return n;
  };
  const techMissing = (t) => {
    if (t.id === "core") return [];
    const miss = [];
    const br = TECH_BRANCH_OF(t);
    const brNeed = (br && BRANCH_TIER_REQ[t.tier]) || 0;
    if (br && brNeed > 0) {
      const brHave = branchRanks(br);
      if (brHave < brNeed) miss.push(br + " Branch: " + brHave + "/" + brNeed + " pts");
    }
    const ti = TECH_TIERS.find((x) => x.tier === t.tier);
    if (ti && ti.needTotal > 0) {
      const have = t.tier === 2 ? totalRanks(1) : totalRanks(t.tier - 1);
      if (have < ti.needTotal) miss.push((ti.needTotal - have) + " more Tier " + (t.tier === 2 ? "1" : "1-" + (t.tier - 1)) + " rank" + (ti.needTotal - have === 1 ? "" : "s"));
    }
    for (const [rid, need] of Object.entries(t.req || {})) {
      const have = save.tech[rid] || 0;
      if (have < need) {
        const pt = TECH_BY_ID[rid];
        miss.push((pt ? pt.name : rid) + " Lv " + need);
      }
    }
    if (t.gate && !t.gate.check(save)) {
      miss.push("Goal: " + t.gate.label);
    }
    return miss;
  };
  const techLocked = (t) => techMissing(t).length > 0;
  const buy = (id) => {
    const t = TECH_BY_ID[id]; if (!t) return;
    const r = save.tech[id] || 0;
    if (r >= t.max || techLocked(t)) return;
    const cost = t.costs[r];
    const kcost = (t.keyCosts && t.keyCosts[r]) || 0;
    const ccost = (t.coreCosts && t.coreCosts[r]) || 0;
    if (save.scrap < cost || (save.keys || 0) < kcost || (save.cores || 0) < ccost) return;
    ensureAudio(); sfx("triangle", 500, 1000, 0.15, 0.07);
    const ns = { ...save, scrap: save.scrap - cost, keys: (save.keys || 0) - kcost, cores: (save.cores || 0) - ccost, tech: { ...save.tech, [id]: r + 1 }, stats: { ...freshStats(), ...(save.stats || {}) } };
    if (kcost > 0) ns.stats.keysSpent = (ns.stats.keysSpent || 0) + kcost;
    if (ccost > 0) ns.stats.coresSpent = (ns.stats.coresSpent || 0) + ccost;
    commitSave(ns);
  };
  const pickShip = (id) => { if (!save.unlocks || !save.unlocks[id]) return; ensureAudio(); sfx("sine", 600, 900, 0.08, 0.05); commitSave({ ...save, ship: id }); };
  const toggleMute = () => { ensureAudio(); const m = !save.muted; muted = m; commitSave({ ...save, muted: m }); };
  const toggleMusic = () => { ensureAudio(); const m = !save.musicMuted; commitSave({ ...save, musicMuted: m }); if (m) syncMusicNow(); else unlockMusic(); };
  const doReset = () => {
    if (!confirmReset) { confirmReset = true; renderUI(); return; }
    const s = freshSave(); s.muted = save.muted; s.musicMuted = !!save.musicMuted; confirmReset = false; commitSave(s);
  };
  const muteLabel = () => (save.muted ? "🔇" : "🔊");
  const musicLabel = () => (save.musicMuted ? "♪ OFF" : "♪ ON");

  const affordable = () => {
    let n = 0;
    for (const t of TECH) {
      const r = save.tech[t.id] || 0;
      if (r >= t.max || techLocked(t)) continue;
      const kc = (t.keyCosts && t.keyCosts[r]) || 0;
      const cc = (t.coreCosts && t.coreCosts[r]) || 0;
      if (cc > 0 && !coresDiscovered(save)) continue;
      if (save.scrap >= t.costs[r] && (save.keys || 0) >= kc && (save.cores || 0) >= cc) n++;
    }
    return n;
  };
  const techButton = (primary) => {
    const n = affordable();
    const b = button("Tech Tree" + (n > 0 ? " \u00B7 " + n + " ready" : ""), n > 0 ? "ready" : primary ? "primary" : "", () => { confirmReset = false; setMode("tech"); });
    return b;
  };
  const PASSIVE_KEYS = ["hull", "shield", "magnet", "crit", "rescue", "aoe", "chain"];
  const PASSIVE_INFO = {
    hull: [PASSIVES.hull.name, "+12 max hull & 30 repair per stack"],
    shield: [PASSIVES.shield.name, "+10 max shield & faster regen per stack"],
    magnet: [PASSIVES.magnet.name, "+45% pickup magnet range per stack"],
    crit: [PASSIVES.crit.name, "+8% critical hit chance per stack"],
    rescue: ["Distress Beacon", "Auto-calls an emergency Kestrel-7 rescue when hull drops to 35% or less, or when your shield breaks while hull is under 65%. Clears nearby bullets and grants a 2-hit barrier. Once every 2 waves. Works in boss fights."],
    aoe: [PASSIVES.aoe.name, "Primary hits trigger explosive AoE splash"],
    chain: [PASSIVES.chain.name, "Crits discharge arc lightning to nearby foes"]
  };
  const toggleInspect = (item) => {
    if (inspectItem && inspectItem.kind === item.kind && inspectItem.id === item.id) inspectItem = null;
    else inspectItem = item;
    renderUI();
  };
  function inspectCard(r) {
    if (!inspectItem || !r) return null;
    const it = inspectItem;
    const box = h("div", "card inspect");
    const hd = h("div", "row");
    let title = "", sub = "", lines = [];
    if (it.kind === "primary") {
      const P = PRIMARIES[r.primary];
      const l = r.primaryLv;
      const rateMul = rateMulOf(r);
      let baseIv = r.primary === "twin" ? 0.215 : r.primary === "spread" ? 0.32 : r.primary === "cannon" ? 0.84 : r.primary === "spray" ? spraySpec(l).iv : 0.74;
      if (r.primary === "twin") { if (l >= 3) baseIv *= 0.85; if (l >= 5) baseIv *= 0.86; }
      else if (r.primary === "spread") { if (l >= 4) baseIv *= 0.84; if (l >= 5) baseIv *= 0.90; }
      else if (r.primary === "prail") { if (l >= 4) baseIv *= 0.82; if (l >= 5) baseIv *= 0.88; }
      else if (r.primary === "cannon") { if (l >= 3) baseIv *= 0.84; if (l >= 5) baseIv *= 0.84; }
      const iv = baseIv / rateMul;
      const corePrimMul = (r.coreLv || 0) >= 3 ? 1.15 : 1;
      const dmgMul = corePrimMul * (1 + 0.08 * tsum("fire", "fire2", "fire3") + 0.12 * (save.tech.apex_overdrive || 0)) * (1 + 0.1 * r.dmgBoost) * (r.core === "glass" ? 1.4 : 1) * (1 + 0.05 * (r.overcharge || 0));
      const baseD = r.primary === "prail" ? 52 * (1 + (l >= 2 ? 0.20 : 0) + (l >= 3 ? 0.14 : 0) + (l >= 4 ? 0.18 : 0) + (l >= 5 ? 0.20 : 0))
        : r.primary === "beam" ? 72 * (1 + (l >= 2 ? 0.35 : 0) + (l >= 3 ? 0.45 : 0) + (l >= 4 ? 0.55 : 0) + (l >= 5 ? 0.75 : 0))
        : r.primary === "cannon" ? 64 * (1 + (l >= 2 ? 0.34 : 0) + (l >= 3 ? 0.34 : 0) + (l >= 4 ? 0.42 : 0) + (l >= 5 ? 0.50 : 0))
        : r.primary === "spray" ? spraySpec(l).dmg
        : r.primary === "spread" ? 11.2 * (1 + 0.1 * (save.tech.choke || 0)) * (1 + (l >= 2 ? 0.12 : 0) + (l >= 3 ? 0.15 : 0) + (l >= 5 ? 0.18 : 0))
        : 7.8 * (1 + (l >= 2 ? 0.14 : 0) + (l >= 4 ? 0.14 : 0) + (l >= 5 ? 0.18 : 0));
      title = P.name + " · Lv " + l + "/5";
      sub = "Primary Mount";
      lines.push("Lv " + l + ": " + (P.ranks ? P.ranks[l] : P.desc));
      if (P.ranks && l < 5) lines.push("Next (Lv " + (l + 1) + "): " + P.ranks[l + 1]);
      if (r.primary === "beam") lines.push("Continuous beam: ~" + Math.round(baseD * dmgMul * rateMul) + " DPS · instant hit · Crit " + Math.round(r.crit * 100) + "%");
      else if (r.primary === "spray") {
        const SS = spraySpec(l);
        lines.push("Droplet: ~" + (baseD * dmgMul).toFixed(1) + " dmg · " + SS.pellets + " per spray · " + (1 / iv).toFixed(1) + " sprays/s · Crit " + Math.round(r.crit * 100) + "%");
        lines.push("Point-blank raw: ~" + Math.round(baseD * dmgMul * SS.pellets / iv) + " DPS · falls off sharply with range (droplets slow & fade)");
      }
      else lines.push("Effective hit: ~" + Math.round(baseD * dmgMul) + " dmg · " + (1 / iv).toFixed(1) + " volleys/s · Crit " + Math.round(r.crit * 100) + "%");
      const mods = [];
      const hom = r.pu.homing > 0 ? 1 : 0;
      const aoe = (save.tech.aoe || 0) + (r.pas.aoe || 0);
      if (hom > 0) mods.push("Homing Optics " + r.pu.homing.toFixed(1) + "s");
      if (aoe > 0) mods.push("AoE Detonation Lv " + aoe);
      if (r.primary === "spread" && (save.tech.choke || 0) > 0) mods.push("Choke & Shrapnel Lv " + save.tech.choke);
      if (r.primary === "prail" && (save.tech.railarc || 0) > 0) mods.push("Rail Arc Shockwave Lv " + save.tech.railarc);
      if (r.sig === "ricochet") mods.push("Ricochet ×" + SIGNATURES.ricochet.bounces[r.sigLv || 1]);
      if ((r.pas.chain || 0) > 0) mods.push("Crit Chain ×" + r.pas.chain);
      if (mods.length) lines.push("Active mods: " + mods.join(" · "));
    } else if (it.kind === "sig") {
      const S = SIGNATURES[r.sig];
      if (!S) return null;
      const sl = r.sigLv || 1;
      title = "★ " + S.name + " · Lv " + sl + "/5";
      sub = SHIPS[r.ship].name + " Exclusive Signature";
      lines.push("Current: " + S.desc[sl]);
      if (sl < 5) lines.push("Next (Lv " + (sl + 1) + "): " + S.desc[sl + 1]);
      if (r.sig === "nova") lines.push("Wave charges: " + (r.novaCharges || 0) + " / " + sl + " (refills every wave).");
      if (r.sig === "ricochet") lines.push("Total Crit: " + Math.round(r.crit * 100) + "% · Crit DMG: " + Math.round(r.critMul * 100) + "%");
      if (r.sig === "phase") lines.push("Graze Ring: " + ((S.ringR && S.ringR[sl]) || 31) + "px · Grace: " + ((S.grace && S.grace[sl]) || 1.4) + "s · Max 30 stacks (+25% Fire Rate & +30% Crit).");
    } else if (it.kind === "aux") {
      const a = r.aux[it.slot];
      if (!a) return null;
      const W = WEAPONS[a.id];
      title = W.name + " · Lv " + a.lv + "/5";
      sub = "Aux Slot " + (it.slot + 1);
      lines.push("Current: " + W.desc[a.lv]);
      if (a.lv < 5) lines.push("Next Lv: " + W.desc[a.lv + 1]);
      if ((save.tech.dronesyn || 0) > 0) lines.push("Aux Synergy Lv " + save.tech.dronesyn + " active (+speed / radius).");
    } else if (it.kind === "combo") {
      const cb = AUX_COMBOS[it.id];
      title = cb ? "⚡ " + cb.name : "Dual-Aux Combo";
      sub = "Active Dual-Aux Weapon Combo";
      if (cb) lines.push(cb.desc);
    } else if (it.kind === "core") {
      if (!r.core) return null;
      const C = CORES[r.core];
      title = C.name;
      sub = "Ship Core";
      lines.push(C.desc);
    } else if (it.kind === "passive") {
      if (it.id === "tuning") {
        title = "Weapon Tuning ×" + r.dmgBoost;
        sub = "Scrap Shop Upgrade";
        lines.push("+" + (r.dmgBoost * 10) + "% total weapon damage for this run (max ×5).");
      } else if (it.id === "overcharge") {
        title = "Core Overcharge ×" + r.overcharge;
        sub = "Scrap Shop Upgrade";
        lines.push("+" + (r.overcharge * 6) + "% crit chance and +" + (r.overcharge * 5) + "% weapon damage for this run (max ×3).");
      } else if (it.id === "coreawakening") {
        title = "Starfall Core Awakening · Lv " + (r.coreLv || 0);
        sub = "Permanent Tech Tree Core Passive";
        for (let k = 1; k <= (r.coreLv || 0); k++) if (CORE_PASSIVES[k]) lines.push("Lv " + k + " (" + CORE_PASSIVES[k].name + "): " + CORE_PASSIVES[k].short);
      } else {
        const cnt = r.pas[it.id] || 0;
        title = PASSIVE_INFO[it.id][0] + " ×" + cnt;
        sub = "Passive Skill";
        lines.push(PASSIVE_INFO[it.id][1]);
        if (it.id === "hull") lines.push("Total bonus: +" + (cnt * 12) + " max hull.");
        if (it.id === "shield") lines.push("Total bonus: +" + (cnt * 10) + " max shield & faster regen.");
        if (it.id === "magnet") lines.push("Total bonus: +" + (cnt * 45) + "% pickup range.");
        if (it.id === "crit") lines.push("Total bonus: +" + (cnt * 8) + "% crit chance (current " + Math.round(r.crit * 100) + "%).");
        if (it.id === "rescue") lines.push("Ready: " + (r.wave - (r.rescueWave === undefined ? -9 : r.rescueWave) >= 2 ? "yes" : "recharging"));
        if (false) lines.push("Combined Magnetism Lv " + ((save.tech.homing || 0) + cnt) + " (Tech + Run).");
        if (it.id === "aoe") lines.push("Combined AoE Blast Lv " + ((save.tech.aoe || 0) + cnt) + " (Tech + Run).");
      }
    }
    const th = h("div", "");
    th.appendChild(h("div", "inspecttitle", title));
    th.appendChild(h("div", "tiny", sub));
    hd.appendChild(th);
    const cls = button("✕", "small", () => { inspectItem = null; renderUI(); });
    cls.setAttribute("aria-label", "Close details");
    hd.appendChild(cls);
    box.appendChild(hd);
    for (const ln of lines) box.appendChild(h("div", "desc mt4", ln));
    return box;
  }
  function passiveList(r, interactive) {
    const box = h("div", "passives");
    box.appendChild(h("div", "slotlabel", "Passive skills" + (interactive ? " · tap to inspect" : "")));
    const items = [];
    for (const k of PASSIVE_KEYS) if ((r.pas[k] || 0) > 0) items.push({ id: k, text: PASSIVE_INFO[k][0] + " ×" + r.pas[k] });
    if (r.dmgBoost > 0) items.push({ id: "tuning", text: "Weapon Tuning ×" + r.dmgBoost + " (+" + r.dmgBoost * 10 + "% dmg)" });
    if ((r.overcharge || 0) > 0) items.push({ id: "overcharge", text: "Core Overcharge ×" + r.overcharge });
    if ((r.coreLv || 0) > 0 && CORE_PASSIVES[r.coreLv]) items.push({ id: "coreawakening", text: "✦ Core Lv" + r.coreLv + " · " + CORE_PASSIVES[r.coreLv].name });
    if (!items.length) { box.appendChild(h("div", "tiny", "None yet — passive cards appear in the draft.")); return box; }
    const wrap = h("div", "pills");
    for (const it of items) {
      if (interactive) {
        const active = inspectItem && inspectItem.kind === "passive" && inspectItem.id === it.id;
        const p = h("button", "pill clickable" + (active ? " active" : ""), it.text);
        p.type = "button";
        p.addEventListener("click", () => toggleInspect({ kind: "passive", id: it.id }));
        wrap.appendChild(p);
      } else {
        wrap.appendChild(h("span", "pill", it.text));
      }
    }
    box.appendChild(wrap);
    return box;
  }
  const killPct = (st) => st.enemiesSpawned > 0 ? Math.round(100 * Math.min(1, st.enemiesKilled / st.enemiesSpawned)) + "%" : "—";
  function statRows(rows) {
    const card = h("div", "card");
    for (const p of rows) { const row = h("div", "row stat"); row.appendChild(h("span", "", p[0])); row.appendChild(h("b", "", String(p[1]))); card.appendChild(row); }
    return card;
  }
  function draftStatsPanel(r) {
    const corePrimMul = (r.coreLv || 0) >= 1 ? 1.15 : 1;
    const dmgMul = corePrimMul * (1 + 0.08 * tsum("fire", "fire2", "fire3") + 0.12 * (save.tech.apex_overdrive || 0)) * (1 + 0.1 * (r.dmgBoost || 0)) * (r.core === "glass" ? 1.4 : 1) * (1 + 0.05 * (r.overcharge || 0));
    const grid = h("div", "stat-strip");
    const add = (lbl, val, cls) => {
      const cell = h("div", "stat-pill" + (cls ? " " + cls : ""));
      cell.appendChild(h("span", "sp-l", lbl));
      cell.appendChild(h("b", "sp-v", val));
      grid.appendChild(cell);
    };
    add("CRIT", Math.round((r.crit || 0) * 100) + "%", "c-gold");
    add("CRIT DMG", Math.round((r.critMul || 2) * 100) + "%", "c-gold");
    add("FIRE RATE", rateMulOf(r).toFixed(2) + "×", "c-cyan");
    add("DMG MULT", dmgMul.toFixed(2) + "×", "c-rose");
    add("SPEED", Math.round((r.speed || 1) * 100) + "%", "c-mint");
    add("SCRAP", scrapMul(r).toFixed(2) + "×", "c-violet");
    return grid;
  }
  function draftVitals(r) {
    const box = h("div", "vitals");
    const hullPct = r.maxHull > 0 ? Math.round(clamp(r.hull / r.maxHull, 0, 1) * 100) : 0;
    const shPct = r.maxShield > 0 ? Math.round(clamp(r.shield / r.maxShield, 0, 1) * 100) : 0;
    const hc = hullPct > 60 ? "ok" : hullPct >= 30 ? "warn" : "crit";
    const row = (label, val, max, pct, cls, tag) => {
      const rr = h("div", "vrow " + cls);
      const top = h("div", "vtop");
      top.appendChild(h("span", "vlabel", label));
      top.appendChild(h("span", "vnums", Math.round(val) + " / " + Math.round(max) + "  " + pct + "%"));
      rr.appendChild(top);
      const bar = h("div", "vbar");
      const fill = h("div", "vfill");
      fill.style.width = pct + "%";
      bar.appendChild(fill);
      rr.appendChild(bar);
      if (tag) rr.appendChild(h("span", "vtag", tag));
      return rr;
    };
    const hullTag = hullPct >= 100 ? "" : hullPct < 30 ? "CRITICAL · REPAIR" : "DAMAGED";
    box.appendChild(row("HULL", r.hull, r.maxHull, hullPct, "hull-" + hc, hullTag));
    box.appendChild(row("SHIELD", r.shield, r.maxShield, shPct, "shield", r.maxShield > 0 && r.shield <= 0 ? "DOWN" : ""));
    return box;
  }
  function slotStrip(r, interactive) {
    const box = h("div", "slots");
    const add = (label, value, cls, item) => {
      const active = interactive && item && inspectItem && inspectItem.kind === item.kind && inspectItem.id === item.id;
      const c = h(interactive && item ? "button" : "div", "slot" + (cls ? " " + cls : "") + (interactive && item ? " clickable" : "") + (active ? " active" : ""));
      if (interactive && item) { c.type = "button"; c.addEventListener("click", () => toggleInspect(item)); }
      c.appendChild(h("div", "slotlabel", label));
      c.appendChild(h("div", "slotval", value));
      box.appendChild(c);
    };
    add("Primary", PRIMARIES[r.primary].name + " Lv " + r.primaryLv, "", { kind: "primary", id: r.primary });
    if (r.sig && SIGNATURES[r.sig]) add("Signature", SIGNATURES[r.sig].short + " Lv " + (r.sigLv || 1), "sig", { kind: "sig", id: r.sig });
    for (let i = 0; i < r.auxSlots; i++) {
      const a = r.aux[i];
      add("Aux " + (i + 1), a ? WEAPONS[a.id].name.replace("Homing ", "").replace("Orbital ", "").replace("EMP / ", "") + " Lv " + a.lv : "empty", a ? "" : "empty", a ? { kind: "aux", id: a.id + "_" + i, slot: i } : null);
    }
    add("Core", r.core ? CORES[r.core].name.replace(" Core", "") : "empty", r.core ? "" : "empty", r.core ? { kind: "core", id: r.core } : null);
    const cb = activeAuxCombo(r);
    if (cb) add("Combo", "⚡ " + cb.name, "combo", { kind: "combo", id: cb.id });
    return box;
  }
  // v0.21.1: compact Fullscreen toggle beside Pause (hidden where the Fullscreen API is unavailable, e.g. iPhone Safari).
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  const fsSupported = () => {
    const d = document.documentElement;
    const canReq = typeof d.requestFullscreen === "function" || typeof d.webkitRequestFullscreen === "function";
    const enabled = document.fullscreenEnabled !== undefined ? document.fullscreenEnabled : (document.webkitFullscreenEnabled !== undefined ? document.webkitFullscreenEnabled : true);
    return canReq && enabled !== false;
  };
  const toggleFullscreen = () => {
    try {
      if (fsEl()) {
        const ex = document.exitFullscreen || document.webkitExitFullscreen;
        if (ex) { const p = ex.call(document); if (p && p.catch) p.catch(() => {}); }
      } else {
        const d = document.documentElement;
        const rq = d.requestFullscreen || d.webkitRequestFullscreen;
        if (rq) { const p = rq.call(d, { navigationUI: "hide" }); if (p && p.catch) p.catch(() => {}); }
      }
    } catch (_e) {}
  };
  const onFullscreenChange = () => {
    clearDrag();
    resetLoopClock();
    renderUI();
    measure(true);
    requestAnimationFrame(() => measure(true));
    window.setTimeout(() => measure(true), 80);
    window.setTimeout(() => measure(true), 280);
  };
  function renderUI() {
    requestAnimationFrame(updateHudBtnsBottom);
    const prevEl = ui.firstElementChild;
    const prevScroll = (prevEl && mode === lastMode) ? prevEl.scrollTop : 0;
    const prevVp = (prevEl && mode === lastMode) ? ui.querySelector(".tree-viewport") : null;
    const prevTreeX = prevVp ? prevVp.scrollLeft : null;
    const prevTreeY = prevVp ? prevVp.scrollTop : null;
    lastMode = mode;
    ui.replaceChildren();
    const inPlay = mode === "play" || mode === "pause";
    const hudWasHidden = playHud ? playHud.hidden : true;
    if (playHud) playHud.hidden = !inPlay;
    hudBtns.hidden = !inPlay;
    if (hudWasHidden !== !inPlay) {
      lastHudSig = "";
      requestAnimationFrame(() => measure(false));
    }
    const makeTrackPill = () => {
      const sp = h("span", "track-pill" + (save && save.musicMuted ? " muted" : ""), currentTrackLabel());
      sp.setAttribute("data-track-pill", "1");
      return sp;
    };
    const shortLine = (txt) => {
      if (!txt) return "";
      let s = String(txt)
        .replace(/^SWAP PRIMARY \(keeps Lv \d+\):\s*/i, "Swap: ")
        .replace(/^AUX FULL: tap to choose a slot to replace\.\s*/i, "Replace Aux · ")
        .replace(/^Rare aux weapon\.\s*/i, "")
        .replace(/\. Fits your Core Module slot$/i, "")
        .replace(/\. CORE: replaces .+$/i, " (replaces Core)");
      const parts = s.split(/\s*[·—]\s*/);
      if (parts.length > 2) s = parts.slice(0, 2).join(" · ");
      if (s.length > 62) s = s.slice(0, 59).trimEnd() + "…";
      return s;
    };
    const makeInfoBtn = (key) => {
      const ib = h("button", "info-btn", "i");
      ib.type = "button";
      ib.setAttribute("aria-label", "Details");
      ib.setAttribute("aria-expanded", expandedInfoKey === key ? "true" : "false");
      ib.addEventListener("click", (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
        expandedInfoKey = expandedInfoKey === key ? null : key;
        renderUI();
      });
      return ib;
    };
    if (inPlay) {
      hudBtns.replaceChildren();
      const mub = button(musicLabel(), "small musicbtn" + (save.musicMuted ? " muted" : ""), toggleMusic); mub.setAttribute("aria-label", "Toggle music");
      hudBtns.appendChild(mub);
      const mb = button(muteLabel(), "small", toggleMute); mb.setAttribute("aria-label", "Toggle sound effects");
      hudBtns.appendChild(mb);
      if (mode === "play") { const pb = button("❚❚", "small", () => setMode("pause")); pb.setAttribute("aria-label", "Pause"); hudBtns.appendChild(pb); }
      if (fsSupported()) {
        const on = !!fsEl();
        const fb = button(on ? "✕" : "⛶", "small fsbtn" + (on ? " on" : ""), (e) => { if (e) e.stopPropagation(); toggleFullscreen(); });
        fb.setAttribute("aria-label", on ? "Exit fullscreen" : "Enter fullscreen");
        fb.setAttribute("aria-pressed", on ? "true" : "false");
        fb.setAttribute("title", on ? "Exit fullscreen" : "Fullscreen");
        fb.addEventListener("pointerdown", (e) => e.stopPropagation());
        fb.addEventListener("touchstart", (e) => e.stopPropagation(), { passive: true });
        hudBtns.appendChild(fb);
      }
    }
    if (mode === "splash") {
      const { o, inner } = overlay("splash");
      const top = h("div", "row top");
      const hub = h("a", "hub", "← Hub"); hub.href = "/";
      top.appendChild(hub);
      const topR = h("div", "row tiny-gap");
      topR.appendChild(makeTrackPill());
      const smub = button(musicLabel(), "small light musicbtn" + (save.musicMuted ? " muted" : ""), toggleMusic); smub.setAttribute("aria-label", "Toggle music");
      topR.appendChild(smub);
      topR.appendChild(h("span", "verbadge", VERSION));
      top.appendChild(topR);
      inner.appendChild(top);
      const hero = h("div", "splash-hero");
      hero.appendChild(h("div", "splash-kicker", "DEEP SPACE ROGUELITE"));
      hero.appendChild(h("div", "splash-title", "STARFALL ROGUE"));
      hero.appendChild(h("p", "splash-sub", "Endless sectors · branching tech · rivals & wingmen"));
      inner.appendChild(hero);
      const foot = h("div", "stack small-gap splash-foot");
      const savedS = loadSavedRun();
      if (savedS) {
        const cb = button("", "primary continuebtn", continueRun);
        cb.appendChild(h("span", "cmain", "▶ Continue Run"));
        cb.appendChild(h("span", "csub", savedRunLabel(savedS)));
        foot.appendChild(cb);
      }
      foot.appendChild(button("Enter Hangar", savedS ? "" : "primary", () => setMode("hangar")));
      foot.appendChild(button((savedS ? "New Run · Quick Launch (" : "Quick Launch (") + SHIPS[save.ship].name + ")", "", launch));
      foot.appendChild(button("📊 Career Stats", "careerbtn", () => { statsBack = "splash"; setMode("stats"); }));
      inner.appendChild(foot);
      ui.appendChild(o);
    }
    if (mode === "pause") {
      const { o, inner } = overlay("panel center");
      const phd = h("div", "row base");
      phd.appendChild(h("div", "h1", "Paused"));
      phd.appendChild(makeTrackPill());
      inner.appendChild(phd);
      if (run) inner.appendChild(h("p", "sub", "Wave " + run.wave + (run.threatLv > 0 ? " · Threat " + run.threatLv : "") + " · ◆ " + run.scrap + " · ⚷ " + run.dataKeys + (threatUnlocked(save) || run.starCores > 0 ? " · ✦ " + (run.starCores || 0) : "") + " · Score " + Math.floor(run.score)));
      if (run) {
        inner.appendChild(slotStrip(run, true));
        inner.appendChild(passiveList(run, true));
        const ic = inspectCard(run);
        if (ic) inner.appendChild(ic);
        const st = run.st;
        inner.appendChild(statRows([["Enemies killed", st.enemiesKilled + " / " + st.enemiesSpawned], ["Kill rate", killPct(st)], ["Hits taken", st.hitsTaken], ["Waves cleared", st.wavesCleared]]));
        if (save.contracts && save.contracts.length) {
          const doneN = save.contracts.filter((x) => x && x.done).length;
          const cw = h("div", "contracts-mini");
          cw.appendChild(h("div", "slotlabel", doneN >= 3 ? "Run Contracts (3/3 Swept!)" : "Run Contracts (" + doneN + "/3 Complete)"));
          for (const ct of save.contracts) {
            const row = h("div", "cmini-row");
            row.appendChild(h("span", "", (ct.done ? "✓ " : "") + ct.title));
            row.appendChild(h("b", ct.done ? "creward" : "", ct.done ? "DONE" : ct.progress + "/" + ct.target));
            cw.appendChild(row);
          }
          inner.appendChild(cw);
        }
      }
      inner.appendChild(button("Resume", "primary", () => setMode("play")));
      const seb = button("Save & Exit", "saveexit", saveAndExit);
      inner.appendChild(seb);
      inner.appendChild(h("div", "tiny saverhint", "Keeps this run — continue later from the menu. Mid-wave saves restart this wave."));
      inner.appendChild(button("Music: " + (save.musicMuted ? "OFF" : "ON"), "musicbtn" + (save.musicMuted ? " muted" : ""), toggleMusic));
      inner.appendChild(button("Abandon Run (bank scrap & keys)", "danger abandon", () => { if (run) { clearSavedRun(); run.dead = true; endRun(run); } }));
      ui.appendChild(o);
    }
    if (mode === "draft" && run) {
      const { o, inner } = overlay("panel");
      const hd = h("div", "row base");
      hd.appendChild(h("div", "h1", "Wave " + run.wave + " cleared"));
      const cur = h("div", "currow");
      cur.appendChild(makeTrackPill());
      cur.appendChild(h("span", "scrapbig", "\u25C6 " + run.scrap));
      cur.appendChild(h("span", "keybig", "\u26B7 " + run.dataKeys));
      if (coresDiscovered(save, run)) cur.appendChild(h("span", "corebig", "✦ " + (run.starCores || 0)));
      hd.appendChild(cur);
      inner.appendChild(hd);
      inner.appendChild(draftVitals(run));
      inner.appendChild(draftStatsPanel(run));
      inner.appendChild(slotStrip(run, true));
      inner.appendChild(passiveList(run, true));
      const ic = inspectCard(run);
      if (ic) inner.appendChild(ic);
      if (pendingAux) {
        inner.appendChild(h("p", "sub", "AUX FULL \u2014 tap a slot to replace it with " + WEAPONS[pendingAux.id].name + "."));
        const rl = h("div", "stack small-gap");
        run.aux.forEach((a, i) => {
          rl.appendChild(button("Replace Slot " + (i + 1) + ": " + WEAPONS[a.id].name + " Lv " + a.lv, "warn", () => replaceAux(i)));
        });
        rl.appendChild(button("Keep my current aux weapons", "", () => { pendingAux = null; renderUI(); }));
        inner.appendChild(rl);
      } else {
        inner.appendChild(h("p", "sub", "Pick one upgrade · tap i for full stats."));
        const list = h("div", "stack");
        draft.forEach((c, idx) => {
          const infoKey = "draft:" + idx + ":" + c.kind + ":" + c.id;
          const b = h("button", "card pick kind-" + c.kind + " tier-" + c.tier.toLowerCase());
          b.type = "button";
          const top = h("div", "row"); top.appendChild(h("span", "picktitle", c.title));
          let badgeTxt;
          if (c.kind === "primary") {
            badgeTxt = c.id === run.primary
              ? "PRIMARY \u00B7 LV " + run.primaryLv + "\u2192" + Math.min(primaryCap(), run.primaryLv + 1)
              : "NEW PRIMARY";
          } else {
            const tag = c.kind === "aux" ? "AUX" : c.kind === "core" ? "CORE" : c.kind === "sig" ? "SIGNATURE" : c.kind === "tactical" ? "TACTICAL" : "PASSIVE";
            badgeTxt = tag + " \u00B7 " + c.tier;
          }
          const topR = h("div", "pick-top-r");
          topR.appendChild(h("span", "tier kind-badge-" + c.kind, badgeTxt));
          topR.appendChild(makeInfoBtn(infoKey));
          top.appendChild(topR);
          b.appendChild(top);
          b.appendChild(h("div", "desc", shortLine(c.desc)));
          const cp = c.kind === "aux" ? comboPreviewFor(run, c.id) : null;
          if (cp) b.appendChild(h("div", "comboprev mt4", "⚡ " + cp.name));
          if (expandedInfoKey === infoKey) {
            const dr = h("div", "info-drawer");
            dr.appendChild(h("div", "", c.desc));
            if (cp) dr.appendChild(h("div", "mt4", "⚡ Combo (" + cp.name + "): " + cp.short));
            if (c.kind === "primary" && PRIMARIES[c.id]) {
              dr.appendChild(h("div", "mt4", "Role: " + PRIMARIES[c.id].desc));
              if (run.sig === "ricochet") dr.appendChild(h("div", "mt4", "Ricochet: Viper crits bounce to nearby foes at 50% damage per bounce."));
            }
            b.appendChild(dr);
          }
          b.addEventListener("click", () => applyCard(c));
          list.appendChild(b);
        });
        inner.appendChild(list);
      }
      const shop = h("div", "card shop");
      shop.appendChild(h("div", "cardtitle", "Draft Utility \u00B7 \u25C6 " + run.scrap + " Scrap (unspent banks for Tech Tree at run end)"));
      const sg = h("div", "shopgrid");
      const pCap = primaryCap(), aCap = auxCap();
      const hitCap = (run.primaryLv >= pCap && pCap < 5) || (run.aux || []).some((a) => a.lv >= aCap && aCap < 5);
      if (hitCap) {
        inner.appendChild(h("div", "caphint", "Mastery Cap: Primary Lv." + pCap + " · Aux Lv." + aCap + " — unlock higher levels in Tech Tree"));
      }
      const rc = rerollCost(run);
      const totFree = rerolls + (run.sectorRerolls || 0);
      const free = totFree > 0;
      const rb = button(free ? "Reroll Draft (free \u00D7" + totFree + ")" : "Reroll Draft \u00B7 " + rc + " \u25C6", "shopbtn", reroll);
      rb.disabled = !free && run.scrap < rc;
      sg.appendChild(rb);
      shop.appendChild(sg);
      inner.appendChild(shop);
      ui.appendChild(o);
    }
    if (mode === "victory_choice" && run) {
      const { o, inner } = overlay("panel center victory-screen");
      const vhd = h("div", "row base");
      vhd.appendChild(h("div", "h1 gold-title", "★ SECTOR CLEARED"));
      vhd.appendChild(makeTrackPill());
      inner.appendChild(vhd);
      inner.appendChild(h("p", "sub", "Gravity Leviathan defeated · Wave 20 Victory achieved!"));
      const vc = h("div", "card victory-card");
      [
        ["Ship", SHIPS[run.ship] ? SHIPS[run.ship].name : run.ship],
        ["Current Score", Math.floor(run.score).toLocaleString("en-US")],
        ["Bosses Defeated", String(run.st.bossesDefeated || 5)],
        ["Banked Salvage", "◆ " + run.scrap + "  ·  ⚷ " + (run.dataKeys || 0) + (coresDiscovered(save, run) ? "  ·  ✦ " + (run.starCores || 0) : "")]
      ].forEach((p) => {
        const row = h("div", "row stat"); row.appendChild(h("span", "", p[0])); row.appendChild(h("b", "", p[1])); vc.appendChild(row);
      });
      inner.appendChild(vc);
      inner.appendChild(h("p", "tiny mt", "Extract now to lock in your Sector Victory, or push into Endless Overdrive — an escalating survival arena that stacks bonus score onto your Victory until the swarm outscales you."));
      const vActs = h("div", "stack mt");
      vActs.appendChild(button("★ Extract & Claim Victory", "primary victory-btn", () => {
        run.sectorVictory = true;
        run.victoryChosen = true;
        endRun(run);
      }));
      vActs.appendChild(button("⚡ Enter Endless Overdrive", "overdrive-btn", () => startOverdrive(run)));
      inner.appendChild(vActs);
      ui.appendChild(o);
    }
    if (mode === "over") {
      const { o, inner } = overlay("panel center over-screen");
      const ohd = h("div", "row base");
      const isVic = result.outcome === "victory" || result.outcome === "overdrive";
      const overTitle = result.outcome === "overdrive"
        ? "★ VICTORY · OD " + fmtMMSS(result.odTime)
        : result.outcome === "victory"
          ? "★ SECTOR VICTORY"
          : "Mission Debrief";
      ohd.appendChild(h("div", "h1" + (isVic ? " gold-title" : ""), overTitle));
      ohd.appendChild(makeTrackPill());
      inner.appendChild(ohd);
      inner.appendChild(h("p", "sub diffdone", "Difficulty: " + DIFFS[result.diff || "standard"].name + (result.threatLv > 0 ? " · Threat " + result.threatLv + " (+" + (result.threatLv * 20) + "% ◆)" : "") + " · Wave " + result.wave + (result.best ? " · ★ NEW BEST" : "")));
      if (result.outcome === "overdrive") {
        const odCard = h("div", "card debrief-card od-debrief");
        odCard.appendChild(h("div", "debrief-hd gold", "⚡ Endless Overdrive Summary"));
        [
          ["Time Survived", fmtMMSS(result.odTime)],
          ["Overdrive Kills", String(result.odKills || 0)],
          ["Peak Threat Scale", "×" + (result.odThreat || 1).toFixed(2)],
          ["Overdrive Bonus Score", "+" + (result.odBonus || 0).toLocaleString("en-US")]
        ].forEach((p) => {
          const row = h("div", "row stat"); row.appendChild(h("span", "", p[0])); row.appendChild(h("b", "", p[1])); odCard.appendChild(row);
        });
        inner.appendChild(odCard);
      }

      if (result.unlockedShips && result.unlockedShips.length > 0) {
        const uCard = h("div", "card debrief-card unlock-card");
        uCard.appendChild(h("div", "debrief-hd", "🚀 New Ship Unlocked!"));
        for (const sn of result.unlockedShips) uCard.appendChild(h("div", "debrief-item", sn + " is now ready in the Hangar"));
        inner.appendChild(uCard);
      }

      const aCard = h("div", "card debrief-card ach-debrief");
      const earned = result.earnedAchievements || [];
      if (earned.length > 0) {
        aCard.appendChild(h("div", "debrief-hd gold", "🏆 Achievements Earned This Run (" + earned.length + ")"));
        for (const a of earned) {
          const row = h("div", "debrief-ach-row");
          const top = h("div", "row");
          top.appendChild(h("span", "achname", "✓ " + a.name));
          top.appendChild(h("span", "creward", "+" + a.scrap + " ◆ · +" + a.keys + " ⚷"));
          row.appendChild(top);
          row.appendChild(h("div", "tiny", a.desc));
          aCard.appendChild(row);
        }
      } else {
        aCard.appendChild(h("div", "debrief-hd", "🏆 Closest Achievements"));
        const locked = ACHIEVEMENTS.filter((a) => !(save.achievements && save.achievements[a.id]) && a.prog).map((a) => {
          const [cur, tgt] = a.prog(save, result.run);
          return { a, cur: Math.min(cur, tgt), tgt, pct: tgt > 0 ? Math.min(1, cur / tgt) : 0 };
        }).sort((x, y) => y.pct - x.pct).slice(0, 2);
        for (const item of locked) {
          const row = h("div", "debrief-ach-row");
          const top = h("div", "row");
          top.appendChild(h("span", "ctitle", item.a.name));
          top.appendChild(h("span", "tiny", Math.floor(item.cur) + " / " + item.tgt));
          row.appendChild(top);
          row.appendChild(h("div", "tiny", item.a.desc));
          const bar = h("div", "ubardiv"); const fill = h("div", "ubarfill"); fill.style.width = Math.round(item.pct * 100) + "%"; bar.appendChild(fill);
          row.appendChild(bar);
          aCard.appendChild(row);
        }
      }
      inner.appendChild(aCard);

      const cCard = h("div", "card debrief-card con-debrief");
      const runCons = (result.runContracts && result.runContracts.length) ? result.runContracts : (save.contracts || []);
      const doneCount = runCons.filter((c) => c && c.done).length;
      const conTitle = doneCount >= 3 ? "📋 Run Contracts — 3/3 Swept!" : "📋 Run Contracts (" + doneCount + "/3 Complete)";
      cCard.appendChild(h("div", doneCount > 0 ? "debrief-hd mint" : "debrief-hd", conTitle));
      for (const c of runCons) {
        const top = h("div", c.done ? "row stat" : "cmini-row");
        top.appendChild(h("span", "", (c.done ? "✓ " : "") + c.title));
        top.appendChild(h("b", c.done ? "creward" : "", c.done ? ("+" + c.scrap + " ◆ · +" + c.keys + " ⚷") : (Math.floor(c.progress || 0) + "/" + c.target)));
        cCard.appendChild(top);
      }
      inner.appendChild(cCard);

      const card = h("div", "card");
      const rs = result.st || freshStats();
      [
        ["Reached", "Wave " + result.wave],
        ["Score", Math.floor(result.score).toLocaleString("en-US") + (result.best ? " · new best" : "")],
        ["Scrap banked", "+" + result.scrap + (result.contractScrap ? " (+" + result.contractScrap + " contracts)" : "")],
        ["Data Keys banked", "+" + (result.keys || 0) + (result.contractKeys ? " (+" + result.contractKeys + " contracts)" : "")],
        ...(coresDiscovered(save, result) ? [["Star Cores banked", "+" + (result.cores || 0) + " ✦"]] : []),
        ["Enemies killed", rs.enemiesKilled + " / " + rs.enemiesSpawned + " (" + killPct(rs) + ")"],
        ["Hero / Champion kills", String(rs.heroKills || 0)],
        ["Bosses / Minibosses / Vex", rs.bossesDefeated + " / " + (rs.minibossesDefeated || 0) + " / " + (rs.rivalDefeats || 0)],
        ["Waves cleared", rs.wavesCleared + (rs.noHitWaves > 0 ? " (" + rs.noHitWaves + " no-hit)" : "")],
        ["Damage dealt", Math.round(rs.damageDealt).toLocaleString("en-US")]
      ].forEach((p) => {
        const row = h("div", "row stat"); row.appendChild(h("span", "", p[0])); row.appendChild(h("b", "", String(p[1]))); card.appendChild(row);
      });
      inner.appendChild(card);
      if (result.run) inner.appendChild(passiveList(result.run, false));
      inner.appendChild(button("Fly again", "primary", launch));
      const bank = h("div", "bank");
      bank.appendChild(h("div", "tiny", "Banked Resources"));
      bank.appendChild(h("div", "bankv", "\u25C6 " + save.scrap + "   \u26B7 " + (save.keys || 0) + (coresDiscovered(save) ? "   ✦ " + (save.cores || 0) : "")));
      const na = affordable();
      bank.appendChild(h("div", "tiny", na > 0 ? na + " Tech Tree upgrade" + (na === 1 ? "" : "s") + " ready to buy" : "Earn more scrap & keys for the Tech Tree"));
      inner.appendChild(bank);
      inner.appendChild(techButton(false));
      inner.appendChild(button("📜 Play History", "histbtn", () => { historyBack = "over"; setMode("history"); }));
      inner.appendChild(button("Hangar", "", () => setMode("hangar")));
      ui.appendChild(o);
    }
    if (mode === "hangar") {
      const { o, inner } = overlay("");
      const head = h("div", "row top");
      const ht = h("div", "");
      const topBar = h("div", "row tiny-gap");
      const hub = h("a", "hub", "← Hub"); hub.href = "/";
      topBar.appendChild(hub);
      topBar.appendChild(h("span", "verbadge", VERSION));
      ht.appendChild(topBar);
      ht.appendChild(h("div", "h1 big", "Starfall"));
      head.appendChild(ht);
      const hBtns = h("div", "row tiny-gap");
      hBtns.appendChild(makeTrackPill());
      const mub = button(musicLabel(), "small light musicbtn" + (save.musicMuted ? " muted" : ""), toggleMusic); mub.setAttribute("aria-label", "Toggle music");
      hBtns.appendChild(mub);
      const mb = button(muteLabel(), "small light", toggleMute); mb.setAttribute("aria-label", "Toggle sound effects");
      hBtns.appendChild(mb);
      head.appendChild(hBtns);
      inner.appendChild(head);
      const hTabs = h("div", "hangar-tabs");
      const htMain = button("🚀 Hangar", "mini ach-tab" + (hangarTab === "hangar" ? " active" : ""), () => { hangarTab = "hangar"; telResetArm = false; renderUI(); });
      const htTel = button("📈 Telemetry", "mini ach-tab" + (hangarTab === "telemetry" ? " active" : ""), () => { hangarTab = "telemetry"; telResetArm = false; renderUI(); });
      hTabs.appendChild(htMain);
      hTabs.appendChild(htTel);
      // v0.31 progressive disclosure: telemetry appears once a run has been flown.
      const hgRuns = (save.stats && save.stats.runs) || 0;
      if (hgRuns >= 1) inner.appendChild(hTabs);
      else if (hangarTab === "telemetry") hangarTab = "hangar";
      if (hangarTab === "telemetry") {
        const tel = loadTelemetry();
        const totalRuns = Object.values(tel.runsByShip || {}).reduce((a, b) => a + (b || 0), 0);
        inner.appendChild(h("div", "section", "Runs by Ship (" + totalRuns + " recorded)"));
        const shipRow = h("div", "tel-ships");
        SHIP_IDS.forEach((sid) => {
          const ch = h("div", "tel-chip");
          ch.appendChild(h("span", "tiny", SHIPS[sid].name));
          ch.appendChild(h("strong", "", String((tel.runsByShip && tel.runsByShip[sid]) || 0)));
          shipRow.appendChild(ch);
        });
        inner.appendChild(shipRow);
        const fRow = h("div", "ach-tabs");
        ["All", "Primary", "Aux", "Signature", "Core", "Passive"].forEach((cat) => {
          fRow.appendChild(button(cat, "mini ach-tab" + (telFilter === cat ? " active" : ""), () => { telFilter = cat; renderUI(); }));
        });
        inner.appendChild(fRow);
        const sRow = h("div", "row small-gap tel-actions");
        const sortLabel = telSort === "pct_desc" ? "Sort: Pick % ↓" : telSort === "pct_asc" ? "Sort: Pick % ↑" : "Sort: Offered ↓";
        sRow.appendChild(button(sortLabel, "mini", () => {
          telSort = telSort === "pct_desc" ? "pct_asc" : telSort === "pct_asc" ? "offered" : "pct_desc";
          renderUI();
        }));
        sRow.appendChild(button(telCopyMsg || "Copy JSON", "mini primary", () => {
          const jsonStr = JSON.stringify(loadTelemetry(), null, 2);
          const done = () => { telCopyMsg = "Copied!"; renderUI(); setTimeout(() => { telCopyMsg = ""; if (mode === "hangar" && hangarTab === "telemetry") renderUI(); }, 1800); };
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(jsonStr).then(done).catch(() => {
              const ta = document.createElement("textarea"); ta.value = jsonStr; ta.style.position = "fixed"; ta.style.opacity = "0";
              document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (_e) {} document.body.removeChild(ta); done();
            });
          } else {
            const ta = document.createElement("textarea"); ta.value = jsonStr; ta.style.position = "fixed"; ta.style.opacity = "0";
            document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (_e) {} document.body.removeChild(ta); done();
          }
        }));
        sRow.appendChild(button(telResetArm ? "Tap again to confirm" : "Reset Stats", "mini" + (telResetArm ? " warn" : ""), () => {
          if (!telResetArm) {
            telResetArm = true;
            if (telResetTimer) clearTimeout(telResetTimer);
            telResetTimer = setTimeout(() => { telResetArm = false; if (mode === "hangar" && hangarTab === "telemetry") renderUI(); }, 4000);
            renderUI();
          } else {
            telResetArm = false;
            if (telResetTimer) { clearTimeout(telResetTimer); telResetTimer = null; }
            storeTelemetry(freshTelemetry());
            renderUI();
          }
        }));
        inner.appendChild(sRow);
        const rows = Object.values(tel.items || {}).filter((it) => it && (telFilter === "All" || it.category === telFilter)).map((it) => ({
          name: it.name,
          category: it.category,
          offered: it.offered || 0,
          picked: it.picked || 0,
          pct: (it.offered || 0) > 0 ? Math.round(((it.picked || 0) / it.offered) * 100) : 0
        }));
        rows.sort((a, b) => {
          if (telSort === "pct_desc") return (b.pct - a.pct) || (b.offered - a.offered);
          if (telSort === "pct_asc") return (a.pct - b.pct) || (b.offered - a.offered);
          return (b.offered - a.offered) || (b.pct - a.pct);
        });
        if (!rows.length) {
          inner.appendChild(h("div", "card desc", "No draft picks recorded yet. Play a run and draft upgrades to start tracking local pick-rate telemetry."));
        } else {
          const tbl = h("div", "tel-table");
          const hdr = h("div", "tel-row tel-hdr");
          hdr.appendChild(h("span", "tel-name", "Item"));
          hdr.appendChild(h("span", "tel-cat", "Cat"));
          hdr.appendChild(h("span", "tel-num", "Off"));
          hdr.appendChild(h("span", "tel-num", "Pick"));
          hdr.appendChild(h("span", "tel-pct", "Pick %"));
          tbl.appendChild(hdr);
          for (const r of rows) {
            const outlier = r.offered >= 3 ? (r.pct >= 70 ? " tel-high" : r.pct <= 15 ? " tel-low" : "") : "";
            const rw = h("div", "tel-row" + outlier);
            rw.appendChild(h("span", "tel-name", r.name));
            rw.appendChild(h("span", "tel-cat", r.category));
            rw.appendChild(h("span", "tel-num", String(r.offered)));
            rw.appendChild(h("span", "tel-num", String(r.picked)));
            rw.appendChild(h("span", "tel-pct", r.pct + "%"));
            tbl.appendChild(rw);
          }
          inner.appendChild(tbl);
          inner.appendChild(h("div", "tiny mt4", "Outliers highlighted at 3+ offers: green >=70% (always-pick), rose <=15% (rarely picked). Local only."));
        }
        ui.appendChild(o);
        return;
      }
      const stats = h("div", "stats stats4");
      const showCores = coresDiscovered(save);
      const statCards = [["Scrap", "\u25C6 " + save.scrap, "scrapcard"], ["Data Keys", "\u26B7 " + (save.keys || 0), "keycard"], showCores ? ["Star Cores", "✦ " + (save.cores || 0), "corecard"] : ["Best wave", String(save.bestWave), ""], showCores ? ["Best Wave / Score", "W" + save.bestWave + " · " + save.bestScore, ""] : ["Best score", String(save.bestScore), ""]];
      statCards.forEach((m) => {
        const c = h("div", "card stat-card" + (m[2] ? " " + m[2] : "")); c.appendChild(h("div", "tiny", m[0])); c.appendChild(h("div", "statv", m[1])); stats.appendChild(c);
      });
      inner.appendChild(stats);
      const ownedShips = SHIP_IDS.filter((id) => save.unlocks && save.unlocks[id]);
      if (ownedShips.length > 1) inner.appendChild(h("div", "section", "Choose your ship"));
      const ships = h("div", "stack small-gap");
      // v0.31: ships unlock via lifetime milestones, so locked hulls stay hidden until earned.
      ownedShips.forEach((id) => {
        const s = SHIPS[id];
        const unlocked = !!(save.unlocks && save.unlocks[id]);
        const sel = unlocked && save.ship === id;
        const b = h("button", "card ship" + (sel ? " selected" : "") + (unlocked ? "" : " locked"));
        b.type = "button";
        if (!unlocked) b.disabled = true;
        b.addEventListener("click", () => pickShip(id));
        b.appendChild(shipIcon(id));
        const info = h("div", "shipinfo");
        const sKey = "ship:" + id;
        const t = h("div", "row");
        t.appendChild(h("span", "shipname", (unlocked ? "" : "🔒 ") + s.name));
        const tr = h("div", "pick-top-r");
        tr.appendChild(h("span", "role", unlocked ? (sel ? "Selected" : s.role) : "Locked"));
        if (unlocked) tr.appendChild(makeInfoBtn(sKey));
        t.appendChild(tr);
        info.appendChild(t);
        if (unlocked) {
          info.appendChild(h("div", "tiny mt4", "Hull " + s.hull + " · Shield " + s.shield + " · ★ " + (s.sig && SIGNATURES[s.sig] ? SIGNATURES[s.sig].name : "Signature")));
          if (expandedInfoKey === sKey) {
            const dr = h("div", "info-drawer");
            dr.appendChild(h("div", "", s.blurb));
            if (s.sig && SIGNATURES[s.sig]) dr.appendChild(h("div", "mt4", "★ " + SIGNATURES[s.sig].name + ": " + SIGNATURES[s.sig].desc[1]));
            dr.appendChild(h("div", "mt4", "Speed " + Math.round(s.speed * 100) + "% · Slots: 1 Primary, 1 Sig, 2 Aux, 1 Core"));
            info.appendChild(dr);
          }
        } else {
          const u = SHIP_UNLOCKS[id];
          const pr = u.prog(save);
          const pct = Math.round(clamp(pr.cur / Math.max(1, pr.max), 0, 1) * 100);
          info.appendChild(h("div", "desc", "Unlock: " + u.label));
          const bar = h("div", "ubardiv");
          const fill = h("div", "ubarfill");
          fill.style.width = pct + "%";
          bar.appendChild(fill);
          info.appendChild(bar);
          info.appendChild(h("div", "tiny mt4", pr.txt + " (" + pct + "%)"));
        }
        b.appendChild(info);
        ships.appendChild(b);
      });
      inner.appendChild(ships);
      const hgContractProg = Array.isArray(save.contracts) && save.contracts.some((ct) => ct && (ct.done || (ct.progress || 0) > 0));
      const showContracts = hgRuns >= 1 || (save.bestWave || 0) >= 4 || hgContractProg || totalContractsDone(save) > 0;
      if (showContracts && save.contracts && save.contracts.length) {
        const doneH = save.contracts.filter((x) => x && x.done).length;
        inner.appendChild(h("div", "section", "Mission Contracts (3 per run · " + doneH + "/3 done)"));
        const cbox = h("div", "stack small-gap");
        for (const ct of save.contracts) {
          const cc = h("div", "card contract-card");
          const top = h("div", "row");
          top.appendChild(h("span", "ctitle", (ct.done ? "✓ " : "") + ct.title));
          top.appendChild(h("span", "creward", ct.done ? "DONE" : ("+" + ct.scrap + " ◆ · +" + ct.keys + " ⚷")));
          cc.appendChild(top);
          const pct = ct.done ? 100 : Math.round(clamp((ct.progress || 0) / Math.max(1, ct.target), 0, 1) * 100);
          const bar = h("div", "ubardiv");
          const fill = h("div", "ubarfill cfill");
          fill.style.width = pct + "%";
          bar.appendChild(fill);
          cc.appendChild(bar);
          cc.appendChild(h("div", "tiny", ct.done ? "Completed (new set dealt on next launch)" : ((ct.progress || 0) + " / " + ct.target)));
          cbox.appendChild(cc);
        }
        inner.appendChild(cbox);
      }
      const diffWrap = h("div", "diffwrap");
      diffWrap.appendChild(h("div", "slotlabel", "Difficulty"));
      const seg = h("div", "diffseg");
      seg.setAttribute("role", "radiogroup");
      const curDiff = DIFF_IDS.includes(save.difficulty) ? save.difficulty : "standard";
      for (const id of DIFF_IDS) {
        const db = h("button", "diffbtn" + (id === curDiff ? " sel" : ""), DIFFS[id].name);
        db.type = "button";
        db.setAttribute("role", "radio");
        db.setAttribute("aria-checked", id === curDiff ? "true" : "false");
        db.dataset.diff = id;
        db.addEventListener("click", () => { ensureAudio(); sfx("sine", 600, 900, 0.08, 0.05); commitSave({ ...save, difficulty: id }); });
        seg.appendChild(db);
      }
      diffWrap.appendChild(seg);
      diffWrap.appendChild(h("div", "tiny diffblurb", DIFFS[curDiff].blurb));
      inner.appendChild(diffWrap);
      // v0.22 Effect-Based Threat Protocol Panel (NO Sector Drop-In)
      // v0.31: hidden until Threat unlocks (first boss / Wave 5) or Star Cores are discovered.
      const showThreatPanel = threatUnlocked(save) || coresDiscovered(save) || (Array.isArray(save.threatMods) && save.threatMods.length > 0);
      const tWrap = h("div", "card threatwrap");
      const tUnlocked = threatUnlocked(save);
      const tActive = activeThreatMods(save);
      const tLv = tActive.length;
      const tHead = h("div", "row");
      tHead.appendChild(h("span", "threat-title", tUnlocked ? ("⚡ Threat Protocol · Lv " + tLv + "/6") : "🔒 Threat Protocol (Locked)"));
      tHead.appendChild(h("span", "threat-bonus" + (tLv > 0 ? " on" : ""), tUnlocked ? (tLv > 0 ? ("+" + (tLv * 20) + "% ◆" + (coresDiscovered(save) ? " · ✦ Cores Active" : " · ??? Anomaly Salvage")) : (coresDiscovered(save) ? "0% ◆ · Pick ≥1 for ✦ Cores" : "0% ◆ · Pick ≥1 for ??? Salvage")) : "Beat Boss 1 / Wave 5"));
      tWrap.appendChild(tHead);
      if (!tUnlocked) {
        tWrap.appendChild(h("div", "tiny mt4", "Defeat your first Sector Boss (or reach Wave 5) to unlock effect-based Threat Modifiers for bonus Scrap and ??? rare anomaly salvage."));
      } else {
        const tGrid = h("div", "threat-grid");
        for (const tm of THREAT_MODS) {
          const on = tActive.includes(tm.id);
          const tb = h("button", "threat-mod" + (on ? " on" : ""));
          tb.type = "button";
          tb.setAttribute("aria-pressed", on ? "true" : "false");
          tb.dataset.threat = tm.id;
          tb.addEventListener("click", () => {
            ensureAudio();
            sfx("sine", on ? 420 : 720, on ? 300 : 980, 0.08, 0.05);
            const next = on ? tActive.filter((x) => x !== tm.id) : [...tActive, tm.id];
            commitSave({ ...save, threatMods: next });
          });
          const tr = h("div", "row");
          tr.appendChild(h("span", "tm-name", tm.icon + " " + tm.name));
          tr.appendChild(h("span", "tm-pct", "+" + tm.scrapPct + "%"));
          tb.appendChild(tr);
          tb.appendChild(h("div", "tm-desc", tm.desc));
          tGrid.appendChild(tb);
        }
        tWrap.appendChild(tGrid);
      }
      if (showThreatPanel) inner.appendChild(tWrap);
      const acts = h("div", "stack small-gap mt");
      const fb = FEATURED_BONUSES[(save.featuredBonus || 0) % FEATURED_BONUSES.length];
      if (fb && hgRuns >= 1) acts.appendChild(h("div", "featuredpill", "✦ Run Bonus: " + fb.title));
      const savedH = loadSavedRun();
      if (savedH) {
        const cb = button("", "primary continuebtn", continueRun);
        cb.appendChild(h("span", "cmain", "▶ Continue Run"));
        cb.appendChild(h("span", "csub", savedRunLabel(savedH)));
        acts.appendChild(cb);
      }
      acts.appendChild(button(savedH ? "Launch New Run" : "Launch", savedH ? "" : "primary", launch));
      const hgTechRanks = totalTechRanksOf(save);
      if (hgRuns >= 1 || (save.scrap || 0) > 0 || (save.keys || 0) > 0 || hgTechRanks > 0) acts.appendChild(techButton(false));
      const achDone = ACHIEVEMENTS.filter((a) => save.achievements && save.achievements[a.id]).length;
      if (achDone >= 1 || hgRuns >= 2) acts.appendChild(button("🏆 Achievements (" + achDone + "/" + ACHIEVEMENTS.length + ")", "achbtn", () => setMode("ach")));
      if (hgRuns >= 1) acts.appendChild(button("📊 Career Stats", "careerbtn", () => { statsBack = "hangar"; setMode("stats"); }));
      if (hgRuns >= 1) acts.appendChild(button("📜 Play History", "histbtn", () => { historyBack = "hangar"; setMode("history"); }));
      if (save.refundNotice && (save.refundNotice.scrap > 0 || save.refundNotice.keys > 0)) {
        const rn = h("div", "card refund");
        rn.appendChild(h("div", "cardtitle", "Tech Tree expanded in v0.6"));
        rn.appendChild(h("div", "desc", "Your upgrades were moved to the new branches. Refunded: ◆ " + save.refundNotice.scrap + " scrap · ⚷ " + save.refundNotice.keys + " keys."));
        rn.appendChild(button("Got it", "small", () => { const ns = { ...save, refundNotice: null }; commitSave(ns); }));
        acts.appendChild(rn);
      }
      const sid = save.ship;
      const sigName = SHIPS[sid] && SIGNATURES[SHIPS[sid].sig] ? SIGNATURES[SHIPS[sid].sig].name : "Signature";
      const slotsInfo = h("div", "tiny slotsline", "Slots: 1 Primary \u00B7 1 Signature \u00B7 2 Aux \u00B7 1 Core. Starts with " + (sid === "bastion" ? "Scatter Burst" : sid === "phantom" ? "Piercing Rail" : "Pulse Repeater") + " + " + sigName + " Lv 1.");
      if (hgRuns >= 1) acts.appendChild(slotsInfo);
      inner.appendChild(acts);
      inner.appendChild(h("p", "tiny mt", "Drag to fly · auto-fire"));
      ui.appendChild(o);
    }
    if (mode === "ach") {
      const { o, inner } = overlay("stats-screen");
      const head = h("div", "row top");
      head.appendChild(h("div", "h1", "Achievements"));
      const ar = h("div", "row tiny-gap");
      ar.appendChild(makeTrackPill());
      ar.appendChild(button("Back", "small", () => setMode("hangar")));
      head.appendChild(ar);
      inner.appendChild(head);
      const doneCnt = ACHIEVEMENTS.filter((a) => save.achievements && save.achievements[a.id]).length;
      inner.appendChild(h("p", "sub", doneCnt + " / " + ACHIEVEMENTS.length + " unlocked · Contracts done: " + totalContractsDone(save) + " · Rewards pay out automatically."));
      const tabs = h("div", "ach-tabs");
      [
        ["all", "All"],
        ["todo", "In Progress"],
        ["done", "Completed"],
        ["contract", "Contracts"],
        ["longterm", "Long-Term"]
      ].forEach(([fid, lbl]) => {
        const tb = button(lbl, "mini ach-tab" + (achFilter === fid ? " active" : ""), () => { achFilter = fid; renderUI(); });
        tabs.appendChild(tb);
      });
      inner.appendChild(tabs);
      const filtered = ACHIEVEMENTS.filter((a) => {
        const done = !!(save.achievements && save.achievements[a.id]);
        if (achFilter === "todo") return !done;
        if (achFilter === "done") return done;
        if (achFilter === "contract") return a.cat === "contract";
        if (achFilter === "longterm") return a.cat === "longterm";
        return true;
      });
      const list = h("div", "stack small-gap");
      if (filtered.length === 0) {
        list.appendChild(h("p", "sub center", "No achievements in this filter yet."));
      }
      for (const a of filtered) {
        const done = !!(save.achievements && save.achievements[a.id]);
        const card = h("div", "card ach-card" + (done ? " done" : ""));
        const top = h("div", "row");
        top.appendChild(h("span", "achname", (done ? "✓ " : "○ ") + a.name));
        top.appendChild(h("span", "creward", done ? "Claimed" : ("+" + a.scrap + " ◆ · +" + a.keys + " ⚷")));
        card.appendChild(top);
        card.appendChild(h("div", "desc", a.desc));
        if (!done && a.prog) {
          const [cur, tgt] = a.prog(save, run);
          const clamped = Math.min(cur, tgt);
          const pct = tgt > 0 ? Math.min(100, Math.round((clamped / tgt) * 100)) : 0;
          const prow = h("div", "row tiny mt4");
          prow.appendChild(h("span", "", Math.floor(clamped).toLocaleString("en-US") + " / " + tgt.toLocaleString("en-US")));
          prow.appendChild(h("span", "", pct + "%"));
          card.appendChild(prow);
          const bar = h("div", "ubardiv"); const fill = h("div", "ubarfill" + (a.cat === "contract" ? " cfill" : "")); fill.style.width = pct + "%"; bar.appendChild(fill);
          card.appendChild(bar);
        }
        list.appendChild(card);
      }
      inner.appendChild(list);
      inner.appendChild(button("Back to Hangar", "primary mt", () => setMode("hangar")));
      ui.appendChild(o);
    }
    if (mode === "history") {
      const { o, inner } = overlay("stats-screen history-screen");
      const back = () => setMode(historyBack || "hangar");
      const head = h("div", "row top");
      head.appendChild(h("div", "h1", "Play History"));
      const hr = h("div", "row tiny-gap");
      hr.appendChild(makeTrackPill());
      hr.appendChild(button("Back", "small", back));
      head.appendChild(hr);
      inner.appendChild(head);
      const list = loadHistory();
      const victories = list.filter((x) => x.outcome === "victory" || x.outcome === "overdrive").length;
      const bestSc = list.reduce((m, x) => Math.max(m, x.score || 0), 0);
      const bestOd = list.reduce((m, x) => Math.max(m, x.odTime || 0), 0);
      const sum = h("div", "stat-strip hist-summary");
      const addS = (lbl, val, cls) => {
        const cell = h("div", "stat-pill " + cls);
        cell.appendChild(h("span", "sp-l", lbl));
        cell.appendChild(h("b", "sp-v", val));
        sum.appendChild(cell);
      };
      addS("RUNS", String(list.length), "c-cyan");
      addS("VICTORIES", String(victories), "c-gold");
      addS("BEST SCORE", bestSc ? bestSc.toLocaleString("en-US") : "—", "c-mint");
      addS("BEST OD", bestOd > 0 ? fmtMMSS(bestOd) : "—", "c-violet");
      inner.appendChild(sum);
      if (!list.length) {
        inner.appendChild(h("div", "card hist-empty", "No completed runs recorded yet. Finish a run to see your ship, loadout, and combat breakdown here."));
      } else {
        const stack = h("div", "stack small-gap hist-list");
        list.forEach((rec, idx) => {
          const infoKey = "hist:" + idx;
          const card = h("div", "card hist-card outcome-" + (rec.outcome || "defeat"));
          const top = h("div", "row base");
          const left = h("div", "hist-left");
          const sName = (SHIPS[rec.ship] && SHIPS[rec.ship].name) || rec.ship || "Ship";
          left.appendChild(h("span", "hist-ship", sName));
          const badgeTxt = rec.outcome === "overdrive"
            ? "★ OD " + fmtMMSS(rec.odTime)
            : rec.outcome === "victory"
              ? "★ VICTORY"
              : "WAVE " + (rec.wave || 1);
          left.appendChild(h("span", "hist-badge b-" + (rec.outcome || "defeat"), badgeTxt));
          top.appendChild(left);
          const right = h("div", "pick-top-r");
          right.appendChild(h("b", "hist-score", (rec.score || 0).toLocaleString("en-US")));
          right.appendChild(makeInfoBtn(infoKey));
          top.appendChild(right);
          card.appendChild(top);
          const dtStr = rec.ts ? new Date(rec.ts).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
          const metaLine = dtStr + (rec.diff && rec.diff !== "standard" ? " · " + (DIFFS[rec.diff] ? DIFFS[rec.diff].name : rec.diff) : "") + (rec.threatLv > 0 ? " · T" + rec.threatLv : "") + (rec.version ? " · " + rec.version : "");
          card.appendChild(h("div", "tiny hist-meta", metaLine));
          const pills = h("div", "hist-pills");
          if (rec.primary && rec.primary.id) {
            const pn = (PRIMARIES[rec.primary.id] && PRIMARIES[rec.primary.id].name) || rec.primary.id;
            pills.appendChild(h("span", "hpill hp-prim", pn + " Lv." + (rec.primary.lv || 1)));
          }
          for (const a of (rec.aux || [])) {
            const an = (WEAPONS[a.id] && WEAPONS[a.id].name.replace("Homing ", "").replace("Orbital ", "").replace("EMP / ", "")) || a.id;
            pills.appendChild(h("span", "hpill hp-aux", an + " Lv." + (a.lv || 1)));
          }
          if (rec.core && CORES[rec.core]) {
            pills.appendChild(h("span", "hpill hp-core", CORES[rec.core].name.replace(" Core", "")));
          }
          card.appendChild(pills);
          if (expandedInfoKey === infoKey) {
            const dr = h("div", "info-drawer hist-drawer");
            const rows = [
              ["Kills", String(rec.kills || 0)],
              ["Bosses / Mini / Vex", (rec.bosses || 0) + " / " + (rec.minibosses || 0) + " / " + (rec.vex || 0)],
              ["Damage Dealt", (rec.damageDealt || 0).toLocaleString("en-US")],
              ["Scrap Earned", "◆ " + (rec.scrapEarned || 0)],
              ["Duration", fmtMMSS(rec.duration || 0)]
            ];
            if (rec.outcome === "overdrive") {
              rows.push(["OD Kills / Bonus", (rec.odKills || 0) + " · +" + (rec.odBonus || 0).toLocaleString("en-US")]);
            }
            for (const r2 of rows) {
              const rr = h("div", "row stat"); rr.appendChild(h("span", "", r2[0])); rr.appendChild(h("b", "", r2[1])); dr.appendChild(rr);
            }
            card.appendChild(dr);
          }
          stack.appendChild(card);
        });
        inner.appendChild(stack);
      }
      inner.appendChild(button("Back", "primary mt", back));
      ui.appendChild(o);
    }
    if (mode === "stats") {
      const { o, inner } = overlay("stats-screen");
      const back = () => setMode(statsBack || "hangar");
      const head = h("div", "row top");
      head.appendChild(button("← Back", "small light", back));
      head.appendChild(h("div", "h1", "Career Stats"));
      head.appendChild(makeTrackPill());
      inner.appendChild(head);
      const L = { ...freshStats(), ...(save.stats || {}) };
      L.highestWave = Math.max(L.highestWave, save.bestWave);
      L.bestScore = Math.max(L.bestScore, save.bestScore);
      inner.appendChild(h("p", "sub", "Lifetime totals across every run."));
      const grid = h("div", "career-grid");
      const fmt = (v) => typeof v === "number" ? Math.round(v).toLocaleString("en-US") : String(v);
      const tile = (label, val, cls) => {
        const t = h("div", "ctile" + (cls ? " " + cls : ""));
        t.appendChild(h("div", "ctile-v", fmt(val)));
        t.appendChild(h("div", "ctile-l", label));
        grid.appendChild(t);
      };
      tile("Runs flown", L.runs, "hi");
      tile("Best wave", L.highestWave, "hi");
      tile("Best score", L.bestScore, "hi");
      tile("Enemies killed", L.enemiesKilled);
      tile("Kill rate", killPct(L));
      tile("Waves cleared", L.wavesCleared);
      tile("Bosses defeated", L.bossesDefeated);
      tile("Minibosses defeated", L.minibossesDefeated || 0);
      tile("Vex defeated", L.rivalDefeats || 0);
      tile("No-hit waves", L.noHitWaves);
      tile("Hits taken", L.hitsTaken);
      tile("Kestrel-7 assists", L.allyAssists || 0);
      inner.appendChild(grid);
      inner.appendChild(statRows([
        ["Enemies spawned", fmt(L.enemiesSpawned)],
        ["Shield hits / Hull hits", fmt(L.shieldHits) + " / " + fmt(L.hullHits)],
        ["Damage dealt", fmt(L.damageDealt)], ["Power-ups collected", fmt(L.powerUpsCollected)],
        ["Scrap earned", "◆ " + fmt(L.scrapEarned)], ["Scrap spent in shops", "◆ " + fmt(L.scrapSpent)],
        ["Data Keys earned", "⚷ " + fmt(L.keysEarned || 0)], ["Data Keys spent", "⚷ " + fmt(L.keysSpent || 0)],
        ["Shop purchases", fmt(L.shopPurchases)],
        ["Banked now", "◆ " + fmt(save.scrap) + "  ⚷ " + fmt(save.keys || 0)]
      ]));
      inner.appendChild(button("Back", "primary", back));
      ui.appendChild(o);
    }
    if (mode === "tech") {
      const o = h("div", "overlay tech-screen");
      const topBar = h("div", "tree-top");
      const titleRow = h("div", "row base");
      const backBtn = button("← Hangar", "mini", () => setMode("hangar"));
      const cur = h("div", "currow");
      cur.appendChild(h("span", "scrapbig", "◆ " + save.scrap));
      cur.appendChild(h("span", "keybig", "⚷ " + (save.keys || 0)));
      if (coresDiscovered(save)) cur.appendChild(h("span", "corebig", "✦ " + (save.cores || 0)));
      titleRow.appendChild(backBtn);
      titleRow.appendChild(h("div", "tree-title", "TECH TREE"));
      titleRow.appendChild(cur);
      topBar.appendChild(titleRow);

      const legend = h("div", "tree-legend");
      legend.appendChild(makeTrackPill());
      legend.appendChild(h("span", "leg-item", "Zoom/Drag · Green = buy"));
      const zCtrls = h("div", "tree-zoom-ctrls");
      const zOut = button("−", "mini zbtn", () => applyZoom(treeZoom - 0.2));
      const zLbl = button(Math.round(treeZoom * 100) + "%", "mini zbtn zpct", () => applyZoom(1));
      const zIn = button("+", "mini zbtn", () => applyZoom(treeZoom + 0.2));
      const rstBtn = button(confirmReset ? "Confirm Reset!" : "Reset", "mini danger-mini", doReset);
      zCtrls.appendChild(zOut); zCtrls.appendChild(zLbl); zCtrls.appendChild(zIn); zCtrls.appendChild(rstBtn);
      legend.appendChild(zCtrls);
      topBar.appendChild(legend);
      o.appendChild(topBar);

      const vp = h("div", "tree-viewport");
      const wrap = h("div", "tree-wrap");
      const stage = h("div", "tree-stage");
      stage.style.width = TREE_W + "px";
      stage.style.height = TREE_H + "px";

      const updateStageZoom = () => {
        wrap.style.width = Math.round(TREE_W * treeZoom) + "px";
        wrap.style.height = Math.round(TREE_H * treeZoom) + "px";
        stage.style.transform = "scale(" + treeZoom.toFixed(3) + ")";
        zLbl.textContent = Math.round(treeZoom * 100) + "%";
      };
      const applyZoom = (nextZ, anchorClientX, anchorClientY) => {
        const clamped = clamp(Math.round(nextZ * 100) / 100, 0.45, 1.8);
        const rect = vp.getBoundingClientRect();
        const ax = anchorClientX !== undefined ? (anchorClientX - rect.left) : vp.clientWidth / 2;
        const ay = anchorClientY !== undefined ? (anchorClientY - rect.top) : vp.clientHeight / 2;
        const sx = (vp.scrollLeft + ax) / treeZoom;
        const sy = (vp.scrollTop + ay) / treeZoom;
        treeZoom = clamped;
        updateStageZoom();
        vp.scrollLeft = Math.max(0, sx * treeZoom - ax);
        vp.scrollTop = Math.max(0, sy * treeZoom - ay);
        prevTreeCenter = { cx: (vp.scrollLeft + vp.clientWidth / 2) / treeZoom, cy: (vp.scrollTop + vp.clientHeight / 2) / treeZoom };
      };

      const NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(NS, "svg");
      svg.setAttribute("class", "tree-svg");
      svg.setAttribute("viewBox", "0 0 " + TREE_W + " " + TREE_H);
      svg.setAttribute("width", String(TREE_W));
      svg.setAttribute("height", String(TREE_H));
      const addEdge = (x1, y1, x2, y2, state, col) => {
        const ln = document.createElementNS(NS, "line");
        ln.setAttribute("x1", String(x1)); ln.setAttribute("y1", String(y1));
        ln.setAttribute("x2", String(x2)); ln.setAttribute("y2", String(y2));
        ln.setAttribute("class", "tree-edge " + state);
        if (state === "owned" || state === "maxed") ln.style.stroke = state === "maxed" ? "#ffd24c" : col;
        svg.appendChild(ln);
      };
      TECH.forEach((t) => {
        if (t.id === "core") return;
        if (t.group === "Apex" && !coresDiscovered(save)) return;
        const pos = TREE_POS[t.id]; if (!pos) return;
        const r = save.tech[t.id] || 0;
        const miss = techMissing(t);
        const state = r >= t.max ? "maxed" : r > 0 ? "owned" : miss.length === 0 ? "avail" : "locked";
        const parents = Object.keys(t.req || {});
        if (parents.length === 0) {
          addEdge(TREE_ROOT.x, TREE_ROOT.y, pos.x, pos.y, state, pos.col);
        } else {
          parents.forEach((pid) => {
            const pp = TREE_POS[pid];
            if (pp) addEdge(pp.x, pp.y, pos.x, pos.y, state, pos.col);
          });
        }
      });
      stage.appendChild(svg);

      TECH.forEach((t) => {
        if (t.group === "Apex" && !coresDiscovered(save)) return;
        const pos = TREE_POS[t.id]; if (!pos) return;
        const r = save.tech[t.id] || 0;
        const miss = techMissing(t);
        const locked = miss.length > 0;
        const maxed = r >= t.max;
        const cost = maxed ? 0 : t.costs[r];
        const kcost = maxed ? 0 : ((t.keyCosts && t.keyCosts[r]) || 0);
        const ccost = maxed ? 0 : ((t.coreCosts && t.coreCosts[r]) || 0);
        const can = !locked && !maxed && save.scrap >= cost && (save.keys || 0) >= kcost && (save.cores || 0) >= ccost;
        const unaffordable = !locked && !maxed && !can;
        const cls = "tree-node" + (t.id === "core" ? " root core-node" : "") + (locked ? " locked" : "") + (r > 0 ? " owned" : "") + (maxed ? " maxed" : "") + (can ? " can" : "") + (unaffordable ? " unaffordable" : "") + (selectedTechId === t.id ? " sel" : "");
        const btn = h("button", cls);
        btn.type = "button";
        btn.dataset.techId = t.id;
        btn.dataset.state = maxed ? "maxed" : locked ? "locked" : can ? "can" : "unaffordable";
        btn.style.left = pos.x + "px";
        btn.style.top = pos.y + "px";
        if (!locked && !unaffordable) btn.style.setProperty("--arm", pos.col);
        btn.appendChild(h("div", "tn-icon", locked ? "🔒" : pos.icon));
        btn.appendChild(h("div", "tn-label", pos.short));
        btn.appendChild(h("div", "tn-rank", maxed ? "MAX" : r + "/" + t.max));
        btn.addEventListener("click", () => {
          prevTreeCenter = { cx: (vp.scrollLeft + vp.clientWidth / 2) / treeZoom, cy: (vp.scrollTop + vp.clientHeight / 2) / treeZoom };
          selectedTechId = t.id;
          renderUI();
        });
        stage.appendChild(btn);
      });
      wrap.appendChild(stage);
      vp.appendChild(wrap);
      updateStageZoom();

      let drag = null;
      vp.addEventListener("pointerdown", (ev) => {
        if (ev.pointerType !== "mouse" || ev.target.closest("button")) return;
        drag = { x: ev.clientX, y: ev.clientY, sl: vp.scrollLeft, st: vp.scrollTop };
      });
      vp.addEventListener("pointermove", (ev) => {
        if (!drag) return;
        vp.scrollLeft = drag.sl - (ev.clientX - drag.x);
        vp.scrollTop = drag.st - (ev.clientY - drag.y);
      });
      vp.addEventListener("pointerup", () => {
        if (drag) prevTreeCenter = { cx: (vp.scrollLeft + vp.clientWidth / 2) / treeZoom, cy: (vp.scrollTop + vp.clientHeight / 2) / treeZoom };
        drag = null;
      });
      vp.addEventListener("pointercancel", () => { drag = null; });
      vp.addEventListener("wheel", (ev) => {
        ev.preventDefault();
        const factor = ev.deltaY < 0 ? 1.1 : 0.91;
        applyZoom(treeZoom * factor, ev.clientX, ev.clientY);
      }, { passive: false });

      let pinch = null;
      vp.addEventListener("touchstart", (ev) => {
        if (ev.touches.length === 2) {
          const [t0, t1] = [ev.touches[0], ev.touches[1]];
          pinch = {
            dist: Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1,
            zoom0: treeZoom
          };
        }
      }, { passive: true });
      vp.addEventListener("touchmove", (ev) => {
        if (pinch && ev.touches.length === 2) {
          ev.preventDefault();
          const [t0, t1] = [ev.touches[0], ev.touches[1]];
          const d = Math.hypot(t1.clientX - t0.clientX, t1.clientY - t0.clientY) || 1;
          const midX = (t0.clientX + t1.clientX) / 2;
          const midY = (t0.clientY + t1.clientY) / 2;
          applyZoom(pinch.zoom0 * (d / pinch.dist), midX, midY);
        }
      }, { passive: false });
      vp.addEventListener("touchend", (ev) => {
        if (ev.touches.length < 2) pinch = null;
        prevTreeCenter = { cx: (vp.scrollLeft + vp.clientWidth / 2) / treeZoom, cy: (vp.scrollTop + vp.clientHeight / 2) / treeZoom };
      }, { passive: true });
      o.appendChild(vp);

      const sel = TECH_BY_ID[selectedTechId] || TECH[0];
      const r = save.tech[sel.id] || 0;
      const miss = techMissing(sel);
      const locked = miss.length > 0;
      const maxed = r >= sel.max;
      const cost = maxed ? 0 : sel.costs[r];
      const kcost = maxed ? 0 : ((sel.keyCosts && sel.keyCosts[r]) || 0);
      const ccost = maxed ? 0 : ((sel.coreCosts && sel.coreCosts[r]) || 0);
      const can = !locked && !maxed && save.scrap >= cost && (save.keys || 0) >= kcost && (save.cores || 0) >= ccost;
      const insp = h("div", "tree-inspector");
      const left = h("div", "ti-info");
      const headRow = h("div", "ti-head");
      headRow.appendChild(h("span", "ti-name", sel.name));
      const selBr = TECH_BRANCH_OF(sel);
      const selBrStr = selBr ? " · " + selBr + " " + branchRanks(selBr) + " pts" : "";
      headRow.appendChild(h("span", "ti-badge", "T" + sel.tier + " · " + sel.group + selBrStr + " · " + (maxed ? "MAX" : r + "/" + sel.max)));
      left.appendChild(headRow);
      if (sel.id === "core") {
        const curP = r > 0 && CORE_PASSIVES[r] ? ("Active Lv" + r + ": " + CORE_PASSIVES[r].name + " (" + CORE_PASSIVES[r].short + ")") : "Unawakened — unlocks permanent starting passives from Wave 1.";
        left.appendChild(h("div", "ti-desc", curP));
        if (!maxed && CORE_PASSIVES[r + 1]) {
          left.appendChild(h("div", "ti-desc", "Next (Lv" + (r + 1) + "): " + CORE_PASSIVES[r + 1].name + " — " + CORE_PASSIVES[r + 1].desc));
        }
      } else {
        left.appendChild(h("div", "ti-desc", sel.desc));
      }
      if (sel.gate) {
        const gMet = sel.gate.check(save);
        const gTxt = (gMet ? "✓ Mastery Goal Met: " : "○ Mastery Goal: ") + sel.gate.label + (!gMet && sel.gate.prog ? " (" + sel.gate.prog(save) + ")" : "");
        left.appendChild(h("div", "ti-req " + (gMet ? "met" : "gate-locked"), gTxt));
      }
      if (locked) {
        left.appendChild(h("div", "ti-req locked", "🔒 Needs: " + miss.join(" · ")));
      } else if (!maxed && !can) {
        const need = [];
        if (save.scrap < cost) need.push("◆ " + (cost - save.scrap) + " more scrap");
        if ((save.keys || 0) < kcost) need.push("⚷ " + (kcost - (save.keys || 0)) + " more keys");
        if ((save.cores || 0) < ccost) need.push("✦ " + (ccost - (save.cores || 0)) + " more Star Cores");
        left.appendChild(h("div", "ti-req unaffordable", "Insufficient funds · Need " + need.join(" & ")));
      } else if (maxed) {
        left.appendChild(h("div", "ti-req maxed", "★ Mastered"));
      } else {
        left.appendChild(h("div", "ti-req met", "✓ Ready to upgrade"));
      }
      insp.appendChild(left);
      const buyLabel = locked ? "Locked" : maxed ? "Maxed" : "Upgrade\n" + cost + " ◆" + (kcost > 0 ? " + " + kcost + " ⚷" : "") + (ccost > 0 ? " + " + ccost + " ✦" : "");
      const buyBtn = button(buyLabel, "buy ti-buy" + (can ? " can" : "") + (kcost > 0 || ccost > 0 ? " keybuy" : ""), () => {
        prevTreeCenter = { cx: (vp.scrollLeft + vp.clientWidth / 2) / treeZoom, cy: (vp.scrollTop + vp.clientHeight / 2) / treeZoom };
        buy(sel.id);
      });
      buyBtn.disabled = !can;
      insp.appendChild(buyBtn);
      o.appendChild(insp);
      ui.appendChild(o);

      const targetC = prevTreeCenter || { cx: TREE_ROOT.x, cy: TREE_ROOT.y };
      vp.scrollLeft = Math.max(0, targetC.cx * treeZoom - vp.clientWidth / 2);
      vp.scrollTop = Math.max(0, targetC.cy * treeZoom - vp.clientHeight / 2);
    }
    updateTrackPills(true);
    if (prevScroll > 0 && ui.firstElementChild) ui.firstElementChild.scrollTop = prevScroll;
  }

  // ---------- boot ----------
  window.addEventListener("pointerdown", unlockMusic, { passive: true });
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", clearDrag);
  canvas.addEventListener("lostpointercapture", clearDrag);
  canvas.addEventListener("touchstart", (e) => { if (mode === "play") e.preventDefault(); }, { passive: false });
  canvas.addEventListener("touchmove", (e) => { if (mode === "play") e.preventDefault(); }, { passive: false });
  canvas.addEventListener("touchcancel", clearDrag, { passive: true });
  window.addEventListener("blur", clearDrag);
  document.addEventListener("fullscreenchange", onFullscreenChange);
  document.addEventListener("webkitfullscreenchange", onFullscreenChange);
  window.addEventListener("resize", () => measure(false));
  window.addEventListener("orientationchange", () => { clearDrag(); window.setTimeout(() => measure(true), 180); });
  if (window.visualViewport) window.visualViewport.addEventListener("resize", () => measure(false));
  document.addEventListener("visibilitychange", () => {
    clearDrag();
    if (document.hidden) {
      suspendAudioAndMusic();
      if (mode === "play") setMode("pause");
      saveRunCheckpoint();
    } else {
      resetLoopClock();
      resumeAudioAndMusic();
      requestAnimationFrame(() => measure(true));
    }
  });
  window.addEventListener("pagehide", () => { clearDrag(); suspendAudioAndMusic(); saveRunCheckpoint(); });
  document.addEventListener("freeze", () => { clearDrag(); suspendAudioAndMusic(); saveRunCheckpoint(); });
  window.addEventListener("pageshow", () => { clearDrag(); if (!document.hidden) { resetLoopClock(); resumeAudioAndMusic(); measure(true); } });
  measure();
  window.setTimeout(measure, 300);
  if (window.ResizeObserver) {
    const play = document.getElementById('game-play');
    if (play) new ResizeObserver(measure).observe(play);
  }
  renderUI();
})();
