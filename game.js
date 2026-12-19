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
  viper: { name: "Viper Mk.IV", role: "Interceptor", speed: 1.22, hull: 80, shield: 30, regen: 1, hitR: 7, color: "#4de3ff", blurb: "Fast and nimble with a tight hitbox. Twin Pulse cannons and a built-in crit bonus, but a lighter hull.", tags: ["Twin Pulse", "+10% crit", "Light hull"] },
  bastion: { name: "Bastion", role: "Dreadnought", speed: 0.86, hull: 150, shield: 60, regen: 0.9, hitR: 13, color: "#ffb347", blurb: "Heavy hull and shield with a Tri-Spread Cannon. Missiles and nova hit 30% harder. Steady, slower handling.", tags: ["Tri-Spread", "+30% blast", "Heavy hull"] },
  swarm: { name: "Swarmkeeper", role: "Carrier", speed: 1, hull: 110, shield: 45, regen: 1.6, hitR: 10, color: "#9dff6a", blurb: "Balanced hull that launches with 2 Orbital Gun Drones and fast shield regen. Drones and arc deal 25% more.", tags: ["2 drones", "Fast regen", "Balanced"] }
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
  shield: { name: "Shield Capacitor", desc: "+15 max shield, faster regen, refill shield" },
  magnet: { name: "Magnet Core", desc: "+45% scrap magnet range" },
  crit: { name: "Crit Optics", desc: "+8% critical hit chance" }
};
const TECH = [
  { id: "fire", group: "Weapons", name: "Base Firepower", max: 5, costs: [20, 40, 70, 110, 160], desc: "+8% damage to all weapons per rank" },
  { id: "rate", group: "Weapons", name: "Fire Rate", max: 4, costs: [30, 60, 100, 150], desc: "+6% fire rate per rank" },
  { id: "start", group: "Weapons", name: "Starting Weapon Lv", max: 2, costs: [120, 260], desc: "Main cannon starts one level higher per rank" },
  { id: "hull", group: "Defense", name: "Max Hull", max: 5, costs: [20, 40, 70, 110, 160], desc: "+12 max hull per rank" },
  { id: "regen", group: "Defense", name: "Shield Regen", max: 4, costs: [25, 50, 85, 130], desc: "+15% shield regen per rank" },
  { id: "magnet", group: "Systems", name: "Magnet Range", max: 4, costs: [15, 35, 60, 95], desc: "+20% scrap pickup range per rank" },
  { id: "reroll", group: "Systems", name: "Draft Rerolls", max: 3, costs: [40, 90, 160], desc: "+1 reroll per draft per rank" },
  { id: "scrap", group: "Economy", name: "Scrap Multiplier", max: 5, costs: [25, 50, 85, 130, 190], desc: "+10% scrap from all sources per rank" },
  { id: "salvage", group: "Economy", name: "Boss Salvage", max: 3, costs: [50, 110, 190], desc: "+25 bonus scrap per boss per rank" }
];
const GROUPS = ["Weapons", "Defense", "Systems", "Economy"];
const MUTS = [
  { id: "asteroids", name: "Asteroid Field", desc: "Drifting rocks break into fragments" },
  { id: "swarm", name: "Swarm Surge", desc: "More scouts, coming faster" },
  { id: "elite", name: "Elite Patrol", desc: "Armored elites join the fight" },
  { id: "bounty", name: "Bounty Sector", desc: "+40% scrap this wave" },
  { id: "crossfire", name: "Crossfire Ambush", desc: "Flankers sweep in from the sides" },
  { id: "ion", name: "Ion Drift", desc: "Ion currents push your ship sideways" }
];
function freshSave() {
  return { scrap: 0, tech: { fire: 0, rate: 0, start: 0, hull: 0, regen: 0, magnet: 0, reroll: 0, scrap: 0, salvage: 0 }, ship: "viper", bestWave: 0, bestScore: 0, muted: false };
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
    tele: null,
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
      c.fillStyle = flash ? "#ffffff" : ph > 0.66 ? "#b5179e" : ph > 0.33 ? "#d62828" : "#ff5400";
      poly(c, [0, 34, 22, 22, 60, 30, 74, 4, 50, -18, 26, -10, 14, -28, -14, -28, -26, -10, -50, -18, -74, 4, -60, 30, -22, 22]);
      c.fill();
      c.strokeStyle = "#ffd6f5";
      c.lineWidth = 2;
      c.stroke();
      c.fillStyle = "#2b0a2a";
      c.fillRect(-56, 8, 12, 20);
      c.fillRect(44, 8, 12, 20);
      c.fillStyle = "#1a0520";
      poly(c, [0, 22, 14, 0, 0, -16, -14, 0]);
      c.fill();
      const glow = 0.6 + 0.4 * Math.sin(tt * 8);
      c.fillStyle = "rgba(255,80,120," + glow.toFixed(2) + ")";
      c.beginPath();
      c.arc(0, 2, 7, 0, TAU);
      c.fill();
      c.fillStyle = "#ffb703";
      c.fillRect(-30, -26, 6, 4);
      c.fillRect(24, -26, 6, 4);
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
    Object.keys(WEAPONS).forEach((id) => {
      const l = run2.lv[id];
      if (l >= 5) return;
      const tier = l === 0 ? id === "cannon" || id === "drones" ? "Common" : "Rare" : l >= 4 ? "Epic" : l >= 2 ? "Rare" : "Common";
      pool.push({ id, tier, title: l === 0 ? WEAPONS[id].name : WEAPONS[id].name + " Lv " + (l + 1), desc: l === 0 ? "New: " + WEAPONS[id].desc[1] : WEAPONS[id].desc[l + 1] });
    });
    Object.keys(PASSIVES).forEach((id) => {
      const l = run2.pas[id];
      if (l >= 5 && id !== "hull") return;
      pool.push({ id, tier: l >= 3 ? "Rare" : "Common", title: PASSIVES[id].name, desc: PASSIVES[id].desc });
    });
    const picks = [];
    while (picks.length < 3 && pool.length > 0) {
      const roll = Math.random();
      const want = roll < 0.12 + run2.wave * 0.01 ? "Epic" : roll < 0.45 ? "Rare" : "Common";
      let cands = pool.filter((c2) => c2.tier === want);
      if (cands.length === 0) cands = pool;
      const c = cands[Math.floor(Math.random() * cands.length)];
      picks.push(c);
      pool.splice(pool.indexOf(c), 1);
    }
    return picks;
  };
  const startWave = (run2, n) => {
    run2.wave = n;
    run2.waveT = 0;
    run2.spawnT = 0.6;
    run2.spawned = 0;
    run2.clearT = 0;
    run2.graceT = 2.2;
    run2.eshots = [];
    const bossWave = n % 3 === 0;
    if (bossWave) {
      run2.mutator = "boss";
      const hp = 700 + 380 * (n / 3 - 1) + 60 * n;
      const b = { kind: "boss", x: run2.w / 2, y: -80, vx: 60, vy: 60, hp, maxHp: hp, r: 48, t: 0, ph: 0, fire: 1.5, flash: 0, elite: true, score: 1500 * (n / 3), scrap: 40, dmg: 25 };
      run2.enemies.push(b);
      run2.boss = b;
      run2.bossPhase = 1;
      run2.tele = null;
      run2.teleCd = 5;
      run2.quota = 0;
      run2.banner = "WAVE " + n + "  \xB7  SECTOR BOSS";
      run2.bannerSub = "Watch for telegraphed attacks";
    } else {
      let mi = Math.floor(Math.random() * MUTS.length);
      if (n === 1) mi = Math.floor(Math.random() * 2);
      if (mi === run2.lastMut) mi = (mi + 1) % MUTS.length;
      run2.lastMut = mi;
      run2.mutIdx = mi;
      run2.mutator = MUTS[mi].id;
      run2.quota = run2.mutator === "swarm" ? 16 + n * 4 : 9 + n * 3;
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
    const ns = { ...s, scrap: s.scrap + run2.scrap, bestScore: Math.max(s.bestScore, run2.score), bestWave: Math.max(s.bestWave, run2.wave - (run2.clearT > 0 ? 0 : 1)) };
    commitSave(ns);
    result = ({ wave: run2.wave, score: Math.floor(run2.score), scrap: run2.scrap, best });
    setMode("over");
  };
  const applyCard = (card) => {
    const run2 = run;
    if (!run2) return;
    ensureAudio();
    if (card.id === "hull") {
      run2.pas.hull++;
      run2.maxHull += 12;
      run2.hull = Math.min(run2.maxHull, run2.hull + 30);
    } else if (card.id === "shield") {
      run2.pas.shield++;
      run2.maxShield += 15;
      run2.shield = run2.maxShield;
    } else if (card.id === "magnet") {
      run2.pas.magnet++;
    } else if (card.id === "crit") {
      run2.pas.crit++;
      run2.crit += 0.08;
    } else {
      run2.lv[card.id] = Math.min(5, run2.lv[card.id] + 1);
    }
    sfx("triangle", 440, 880, 0.18, 0.08);
    startWave(run2, run2.wave + 1);
    setMode("play");
  };
  const reroll = () => {
    const run2 = run;
    if (!run2 || rerolls <= 0) return;
    rerolls--;
    
    const d = rollDraft(run2);
    draft = d;
    draft = d;
    sfx("square", 300, 600, 0.12, 0.05);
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
  const scrapMul = (run2) => (1 + 0.1 * save.tech.scrap) * (run2.mutator === "bounty" ? 1.4 : 1);
  const dropScrap = (run2, x, y, amount) => {
    let left = Math.max(1, Math.round(amount * scrapMul(run2)));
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
    if (e.kind !== "asteroid" || Math.random() < 0.5) dropScrap(run2, e.x, e.y, e.scrap);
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
    if (e.kind === "boss") {
      run2.boss = null;
      run2.tele = null;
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
    e.hp -= dmg;
    e.flash = 0.08;
    if (crit) pop(run2, e.x + rnd(-6, 6), e.y - e.r, "CRIT " + Math.round(dmg), "#ffe066", 13);
    if (e.hp <= 0) killEnemy(run2, e);
    else if (Math.random() < 0.5) sfx("hit", 2400, 900, 0.05, 0.025);
  };
  const rollDmg = (run2, base) => {
    const crit = Math.random() < run2.crit;
    const d = base * (1 + 0.08 * save.tech.fire) * (crit ? run2.critMul : 1);
    return { d, crit };
  };
  function mkEnemy(run2, kind, x, y, vx) {
    const n = run2.wave;
    const hpS = 1 + 0.16 * (n - 1);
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
    const e = mkEnemy(run2, kind, rnd(30, run2.w - 30), -30, 0);
    if (run2.mutator === "swarm") e.vy *= 1.2;
    run2.enemies.push(e);
    if (run2.mutator === "elite" && run2.spawned % 4 === 3) run2.enemies.push(mkEnemy(run2, "elite", rnd(50, run2.w - 50), -60, 0));
  };
  const eShoot = (run2, x, y, ang, spd, dmg) => {
    if (run2.eshots.length > 260) return;
    run2.eshots.push({ x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, r: 4.5, dmg });
  };
  const aim = (run2, x, y) => Math.atan2(run2.py - y, run2.px - x);
  const hurtPlayer = (run2, dmg) => {
    if (run2.inv > 0 || run2.dead) return;
    let d = dmg;
    if (run2.shield > 0) {
      const a = Math.min(run2.shield, d);
      run2.shield -= a;
      d -= a;
    }
    run2.hull -= d;
    run2.inv = 0.9;
    run2.regenDelay = 3.5;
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
  const updateBoss = (run2, b, dt) => {
    const frac = b.hp / b.maxHp;
    const phase = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
    if (phase !== run2.bossPhase) {
      run2.bossPhase = phase;
      run2.banner = "BOSS PHASE " + phase;
      run2.bannerSub = phase === 2 ? "Spread volleys and aimed beams" : "Spiral barrage and escorts";
      run2.bannerT = 1.8;
      run2.tele = null;
      if (phase === 3) for (let k = 0; k < 3; k++) run2.enemies.push(mkEnemy(run2, "scout", rnd(40, run2.w - 40), -30, 0));
    }
    if (b.y < 130) {
      b.y += 60 * dt;
      return;
    }
    b.x += b.vx * dt * (phase === 3 ? 1.6 : 1);
    if (b.x < 80) {
      b.x = 80;
      b.vx = Math.abs(b.vx);
    }
    if (b.x > run2.w - 80) {
      b.x = run2.w - 80;
      b.vx = -Math.abs(b.vx);
    }
    b.y = 130 + Math.sin(b.t * 0.9) * 14;
    const spd = 170 + run2.wave * 4;
    b.fire -= dt;
    if (b.fire <= 0) {
      if (phase === 1) {
        const a = aim(run2, b.x, b.y + 20);
        for (let k = -2; k <= 2; k++) eShoot(run2, b.x, b.y + 24, a + k * 0.2, spd, 12);
        b.fire = 1.5;
      } else if (phase === 2) {
        for (let k = 0; k < 12; k++) eShoot(run2, b.x, b.y, Math.PI / 2 + (k - 5.5) * 0.2 + Math.sin(b.t) * 0.3, spd * 0.85, 11);
        b.fire = 1.7;
      } else {
        for (let k = 0; k < 3; k++) {
          const a = b.t * 2.4 + k * TAU / 3;
          eShoot(run2, b.x, b.y + 10, a, spd * 0.8, 11);
        }
        b.fire = 0.11;
      }
      if (Math.random() < 0.3) sfx("sawtooth", 180, 120, 0.08, 0.03);
    }
    if (phase >= 2) {
      run2.teleCd -= dt;
      if (!run2.tele && run2.teleCd <= 0) {
        run2.tele = { x: b.x, y: b.y + 20, ang: Math.PI / 2, w: 46, t: 1.1, max: 1.1 };
        sfx("sine", 900, 1400, 0.5, 0.04);
      }
      if (run2.tele) {
        const tl = run2.tele;
        tl.t -= dt;
        if (tl.t > 0.45) tl.ang = aim(run2, tl.x, tl.y);
        if (tl.t <= 0) {
          for (let d = 0; d < 900; d += 26) {
            const bx = tl.x + Math.cos(tl.ang) * d, by = tl.y + Math.sin(tl.ang) * d;
            if (bx < -20 || bx > run2.w + 20 || by > run2.h + 20) break;
            run2.eshots.push({ x: bx, y: by, vx: Math.cos(tl.ang) * 40, vy: Math.sin(tl.ang) * 40, r: 7, dmg: 22 });
          }
          run2.shake = Math.min(14, run2.shake + 6);
          sfx("sawtooth", 600, 80, 0.4, 0.14);
          run2.tele = null;
          run2.teleCd = phase === 3 ? 3.2 : 4.5;
        }
      }
    }
  };
  const fireWeapons = (run2, dt) => {
    const rateMul = 1 + 0.06 * save.tech.rate;
    const L = run2.lv;
    run2.fireCd -= dt;
    if (run2.fireCd <= 0) {
      const l = L.cannon;
      let iv = run2.ship === "viper" ? 0.15 : run2.ship === "bastion" ? 0.3 : 0.21;
      if (l >= 4) iv *= 0.78;
      run2.fireCd = iv / rateMul;
      const dmgBase = (run2.ship === "bastion" ? 9 : 7) * (1 + (l >= 3 ? 0.25 : 0) + (l >= 5 ? 0.3 : 0));
      const extra = (l >= 2 ? 1 : 0) + (l >= 5 ? 1 : 0);
      const shots = [];
      if (run2.ship === "viper") {
        shots.push({ dx: -6, ang: 0 }, { dx: 6, ang: 0 });
      } else if (run2.ship === "bastion") {
        shots.push({ dx: 0, ang: 0 }, { dx: -10, ang: -0.2 }, { dx: 10, ang: 0.2 });
      } else shots.push({ dx: 0, ang: 0 });
      for (let k = 0; k < extra; k++) {
        const s = k === 0 ? -1 : 1;
        shots.push({ dx: s * 14, ang: s * 0.1 * (k + 1) });
      }
      for (const s of shots) {
        const r = rollDmg(run2, dmgBase);
        const a = -Math.PI / 2 + s.ang;
        run2.pshots.push({ x: run2.px + s.dx, y: run2.py - 16, vx: Math.cos(a) * 640, vy: Math.sin(a) * 640, dmg: r.d, r: 3.5, pierce: 0, crit: r.crit });
      }
      sfx("square", run2.ship === "bastion" ? 320 : 620, 180, 0.05, 0.022);
    }
    if (L.missiles > 0) {
      run2.misCd -= dt;
      if (run2.misCd <= 0) {
        const l = L.missiles;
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
    if (L.arc > 0) {
      run2.arcCd -= dt;
      if (run2.arcCd <= 0) {
        const l = L.arc;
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
    if (L.rail > 0) {
      run2.railCd -= dt;
      if (run2.railCd <= 0) {
        const l = L.rail;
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
    const want = L.drones;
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
      d.cd = (L.drones >= 3 ? 0.38 : 0.55) / rateMul;
      const a = Math.atan2(best.y - dy, best.x - dx);
      const r = rollDmg(run2, 6 * (1 + (L.drones >= 5 ? 0.5 : 0)) * run2.droneMul);
      run2.pshots.push({ x: dx, y: dy, vx: Math.cos(a) * 560, vy: Math.sin(a) * 560, dmg: r.d, r: 2.6, pierce: 0, crit: r.crit });
    });
    if (L.nova > 0) {
      run2.novaCd -= dt;
      if (run2.novaCd <= 0) {
        const l = L.nova;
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
  const update = (run2, dt) => {
    run2.t += dt;
    run2.graceT = Math.max(0, run2.graceT - dt);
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
    if (run2.regenDelay <= 0 && run2.shield < run2.maxShield) run2.shield = Math.min(run2.maxShield, run2.shield + (5 + 2.5 * run2.pas.shield) * run2.regen * dt);
    if (Math.random() < 0.8 && run2.parts.length < 80) run2.parts.push({ x: run2.px + rnd(-3, 3), y: run2.py + 14, vx: rnd(-10, 10), vy: rnd(60, 120), life: 0.3, max: 0.3, size: rnd(1.5, 3), color: "#6fd3ff", kind: "dot" });
    fireWeapons(run2, dt);
    run2.waveT += dt;
    if (run2.mutator !== "boss" && run2.spawned < run2.quota) {
      run2.spawnT -= dt;
      if (run2.spawnT <= 0) {
        spawnOne(run2);
        run2.spawned++;
        run2.spawnT = Math.max(0.35, (run2.mutator === "swarm" ? 0.55 : 0.95) - run2.wave * 0.03) * rnd(0.7, 1.3);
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
          e.x += Math.sin(e.t * 2 + e.ph) * 30 * dt;
          break;
        case "weaver":
          e.y += e.vy * dt;
          e.x += Math.cos(e.t * 2.6 + e.ph) * 150 * dt;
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
            e.fire = rnd(2.2, 3);
            for (let k = -1; k <= 1; k++) eShoot(run2, e.x, e.y + 12, Math.PI / 2 + k * 0.32, 190, 10);
          }
          break;
        case "elite":
          if (e.y < run2.h * 0.18) e.y += e.vy * dt;
          else e.x += Math.sin(e.t * 0.6 + e.ph) * 80 * dt;
          e.fire -= dt;
          if (e.fire <= 0 && e.y > 0) {
            e.fire = 1.6;
            const a = aim(run2, e.x, e.y);
            for (let k = -1; k <= 1; k++) eShoot(run2, e.x, e.y + 14, a + k * 0.14, 240, 12);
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
            eShoot(run2, e.x, e.y + 8, aim(run2, e.x, e.y), 210, 10);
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
          const splash = (run2.lv.missiles >= 4 ? 62 : 46) * (run2.ship === "bastion" ? 1.2 : 1);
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
    const mag = run2.magnet * (1 + 0.45 * run2.pas.magnet);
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
        run2.scrap += s.v;
        s.v = -1;
        pop(run2, run2.px + rnd(-10, 10), run2.py - 26, "+" + Math.round(run2.scrap), "#7cf7c4", 0.1);
        run2.pops.pop();
        sfx("sine", 1200, 1800, 0.05, 0.025);
      }
    }
    run2.scraps = run2.scraps.filter((s) => s.v > 0 && s.y < run2.h + 30);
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
    const done = run2.mutator === "boss" ? run2.boss === null : run2.spawned >= run2.quota && run2.enemies.filter((e) => e.kind !== "asteroid").length === 0;
    if (done && run2.clearT <= 0) {
      run2.clearT = 1.6;
      const bonus = Math.round((3 + run2.wave * 2) * scrapMul(run2));
      run2.scrap += bonus;
      run2.banner = "WAVE " + run2.wave + " CLEAR";
      run2.bannerSub = "+" + bonus + " scrap bonus";
      run2.bannerT = 1.6;
      run2.eshots = [];
      sfx("triangle", 520, 1040, 0.35, 0.08);
    }
    if (run2.clearT > 0) {
      run2.clearT -= dt;
      if (run2.clearT <= 0) {
        const d = rollDraft(run2);
        draft = d;
        draft = d;
        rerolls = save.tech.reroll;
        
        setMode("draft");
      }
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
    if (run2.tele) {
      const tl = run2.tele;
      const len = 1200;
      const ex = tl.x + Math.cos(tl.ang) * len, ey = tl.y + Math.sin(tl.ang) * len;
      const locked = tl.t <= 0.45;
      c.save();
      c.strokeStyle = locked ? "rgba(255,60,80,0.85)" : "rgba(255,80,100,0.4)";
      c.lineWidth = locked ? tl.w * 0.5 : 2;
      c.setLineDash(locked ? [] : [10, 8]);
      c.beginPath();
      c.moveTo(tl.x, tl.y);
      c.lineTo(ex, ey);
      c.stroke();
      c.restore();
    }
    for (const s of run2.pshots) {
      c.strokeStyle = s.crit ? "#ffe066" : "#8ff3ff";
      c.lineWidth = s.r * (s.crit ? 1.8 : 1.4);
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
    if (!Number.isFinite(run2.px)) run2.px = run2.w / 2;
    if (!Number.isFinite(run2.py)) run2.py = run2.h * 0.78;
    run2.px = clamp(run2.px, 16, run2.w - 16);
    run2.py = clamp(run2.py, 60, run2.h - 30);
    if (!run2.dead && !(run2.inv > 0 && Math.floor(tt * 18) % 2 === 0)) {
      c.strokeStyle = "rgba(120,220,255,0.35)";
      c.lineWidth = 1;
      c.beginPath();
      c.arc(run2.px, run2.py, 30, 0, TAU);
      c.stroke();
      drawShip(c, run2.ship, run2.px, run2.py, 1.2, tt, true);
      if (run2.shield > 0) {
        c.strokeStyle = "rgba(110,200,255," + (0.18 + 0.35 * (run2.shield / run2.maxShield)).toFixed(2) + ")";
        c.lineWidth = 1.5;
        c.beginPath();
        c.arc(run2.px, run2.py, 24, 0, TAU);
        c.stroke();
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
    const pad = 10;
    c.fillStyle = "rgba(3,6,20,0.55)";
    c.fillRect(0, 0, w, 46);
    const bw = Math.min(150, w * 0.36);
    c.fillStyle = "rgba(255,255,255,0.12)";
    c.fillRect(pad, 9, bw, 9);
    c.fillRect(pad, 22, bw, 6);
    c.fillStyle = "#ff5d73";
    c.fillRect(pad, 9, bw * clamp(run2.hull / run2.maxHull, 0, 1), 9);
    c.fillStyle = "#4db8ff";
    c.fillRect(pad, 22, bw * clamp(run2.shield / Math.max(1, run2.maxShield), 0, 1), 6);
    c.font = "bold 10px sans-serif";
    c.textAlign = "left";
    c.fillStyle = "#ffffff";
    c.fillText(Math.ceil(run2.hull) + "/" + run2.maxHull, pad + 4, 17);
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
    c.fillText("\u25C6 " + run2.scrap, w - 84, 22);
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
      c.fillText("SECTOR WARDEN  \xB7  PHASE " + run2.bossPhase, w / 2, y0 + 21);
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
    if (!run2 || !run2.drag || mode !== "play") return;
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
        Object.keys(WEAPONS).filter((id) => run.lv[id] > 0).forEach((id) => {
          const row = h("div", "row muted"); row.appendChild(h("span", "", WEAPONS[id].name)); row.appendChild(h("span", "", "Lv " + run.lv[id])); card.appendChild(row);
        });
        inner.appendChild(card);
      }
      inner.appendChild(button("Resume", "primary", () => setMode("play")));
      inner.appendChild(button("End run (bank scrap)", "", () => { if (run) { run.dead = true; endRun(run); } }));
      ui.appendChild(o);
    }
    if (mode === "draft" && run) {
      const { o, inner } = overlay("panel");
      inner.appendChild(h("div", "h1", "Wave " + run.wave + " cleared"));
      inner.appendChild(h("p", "sub", "Pick one upgrade. Weapons stack up to level 5."));
      const list = h("div", "stack");
      draft.forEach((c) => {
        const b = h("button", "card pick tier-" + c.tier.toLowerCase());
        b.type = "button";
        const top = h("div", "row"); top.appendChild(h("span", "picktitle", c.title)); top.appendChild(h("span", "tier", c.tier));
        b.appendChild(top); b.appendChild(h("div", "desc", c.desc));
        b.addEventListener("click", () => applyCard(c));
        list.appendChild(b);
      });
      inner.appendChild(list);
      const rr = h("div", "mt");
      if (save.tech.reroll > 0) { const rb = button("Reroll (" + rerolls + " left)", "", reroll); rb.disabled = rerolls <= 0; rr.appendChild(rb); }
      else rr.appendChild(h("div", "tiny", "Unlock Draft Rerolls in the Tech Ladder (Systems)."));
      inner.appendChild(rr);
      inner.appendChild(h("div", "tiny mt", "Run scrap: " + run.scrap));
      ui.appendChild(o);
    }
    if (mode === "over") {
      const { o, inner } = overlay("panel center");
      inner.appendChild(h("div", "h1", "Ship lost"));
      const card = h("div", "card");
      [["Reached", "Wave " + result.wave], ["Score", result.score + (result.best ? "  · new best" : "")], ["Scrap banked", "+" + result.scrap], ["Total scrap", String(save.scrap)]].forEach((p) => {
        const row = h("div", "row stat"); row.appendChild(h("span", "", p[0])); row.appendChild(h("b", "", p[1])); card.appendChild(row);
      });
      inner.appendChild(card);
      inner.appendChild(button("Fly again", "primary", launch));
      inner.appendChild(button("Tech Ladder", "", () => setMode("tech")));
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
      ht.appendChild(h("p", "sub", "v0.1 playtest · vertical roguelite shooter"));
      head.appendChild(ht);
      const mb = button(muteLabel(), "small light", toggleMute); mb.setAttribute("aria-label", "Toggle sound");
      head.appendChild(mb);
      inner.appendChild(head);
      const stats = h("div", "stats");
      [["Scrap", String(save.scrap)], ["Best wave", String(save.bestWave)], ["Best score", String(save.bestScore)]].forEach((m) => {
        const c = h("div", "card stat-card"); c.appendChild(h("div", "tiny", m[0])); c.appendChild(h("div", "statv", m[1])); stats.appendChild(c);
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
      acts.appendChild(button("Tech Ladder", "", () => { confirmReset = false; setMode("tech"); }));
      inner.appendChild(acts);
      inner.appendChild(h("p", "sub mt", "Drag anywhere on the screen to fly; your thumb never covers the ship. Guns fire automatically. Clear a wave to draft one of three upgrades. Every third wave is a Sector Boss. Scrap collected during a run is banked when the run ends."));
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
