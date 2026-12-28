/* ============================================================
   2027 내 통장 생존기 — game.js
   Canvas 2D arcade: 고지서를 피하고 월급을 지켜라!
   ============================================================ */
(() => {
'use strict';

/* ---------- 상수 ---------- */
const GAME_URL = 'https://primefinderno1-design.github.io/today-giveaway-data/wallet-2027-game/';
const YEAR_DAYS = 365;
const BASE_RATE = 3.8;          // 1초당 생존일
const START_LIVES = 3;
const GHOST_LIFE = 0.24;
const LS_BEST = 'wallet2027.best';
const LS_MUTE = 'wallet2027.mute';

/* 수익 채널 — 비행선 LED 배너에 순환 노출.
   ※ 추후 스폰서 연결 가능: 아래 배열에 { name, color, url } 항목을 추가하면 배너에 자동 반영됩니다. */
const CHANNELS = [
  { name: '신년운세 복주머니',   color: '#ffd45e', url: 'https://minion.toss.im/r0DYSJpg' },
  { name: '공짜사주복권',       color: '#ff8fd8', url: 'https://tossminiapp.com/s/xbk44s4y' },
  { name: '하루 5문제 상식 퀴즈', color: '#6fe3ff', url: 'https://tossminiapp.com/d/daily-quiz5' },
  { name: '오늘뭐뿌려?',         color: '#5ff0b4', url: 'https://minion.toss.im/BZk2Lyt7' },
  { name: '특가 꿀템 믹스마켓',   color: '#ffb86b', url: 'https://mixmarket.tistory.com/' },
  // { name: '추후 스폰서 연결 가능', color: '#ffffff', url: '' },
];

/* 먹으면 좋은 아이템 */
const ITEM_DEFS = {
  salary: { label: '월급', name: '월급 입금',       days: 8,  c1: '#ffe98f', c2: '#ffc03a', c3: '#d07d08', glow: '255,200,80',  icon: 'won',    ink: '#5a2a00' },
  gift:   { label: '경품', name: '무료 경품',       days: 4,  c1: '#86f9c8', c2: '#2fe09a', c3: '#0a8f60', glow: '70,235,170',  icon: 'gift' },
  coupon: { label: '쿠폰', name: '할인 쿠폰',       days: 3,  c1: '#93e9ff', c2: '#3fc3f7', c3: '#0f76c2', glow: '90,210,255',  icon: 'coupon', ink: '#0b4a7a' },
  lotto:  { label: '복권', name: '행운 복권',       days: 6,  c1: '#d9abff', c2: '#a45cf7', c3: '#5d20bd', glow: '175,110,255', icon: 'star',   effect: 'boost' },
  quiz:   { label: '퀴즈', name: '상식 퀴즈 보너스', days: 4,  c1: '#a7beff', c2: '#5b83f7', c3: '#2440b8', glow: '110,140,255', icon: 'quiz',   effect: 'shield', ink: '#1c3392' },
};
/* 피해야 할 장애물 */
const OBS_DEFS = {
  rent:     { label: '월세',     name: '월세 고지서', c1: '#ff9682', c2: '#f0505e', c3: '#a2142f', glow: '255,90,100',  icon: 'house' },
  price:    { label: '물가',     name: '물가 폭등',   c1: '#ffbb78', c2: '#ff7a3a', c3: '#c23510', glow: '255,130,70',  icon: 'arrow' },
  impulse:  { label: '충동결제', name: '충동 결제',   c1: '#ff9ab0', c2: '#f0436f', c3: '#a21042', glow: '255,80,120',  icon: 'bag' },
  delivery: { label: '배달비',   name: '배달비',      c1: '#ffbd6a', c2: '#f58a1f', c3: '#b04f06', glow: '255,150,60',  icon: 'box' },
  card:     { label: '카드값',   name: '카드값',      c1: '#ff8a9b', c2: '#e8324f', c3: '#910e27', glow: '255,70,95',   icon: 'card' },
  tax:      { label: '세금',     name: '세금 고지',   c1: '#f88b94', c2: '#d43a50', c3: '#740f25', glow: '230,80,100',  icon: 'doc' },
};
const OBS_KEYS = Object.keys(OBS_DEFS);
const ITEM_WEIGHTS = { salary: 30, coupon: 24, gift: 20, lotto: 14, quiz: 12 };
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/* ---------- 유틸 ---------- */
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function rr(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function starPath(c, cx, cy, R, r, n, rot) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const rad = i % 2 === 0 ? R : r;
    const a = (rot || -Math.PI / 2) + i * Math.PI / n;
    const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
    if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
  }
  c.closePath();
}
function drawSpark(c, x, y, r, color, alpha) {
  c.save();
  c.globalAlpha = alpha == null ? 1 : alpha;
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x + r * 0.16, y - r * 0.16, x + r, y);
  c.quadraticCurveTo(x + r * 0.16, y + r * 0.16, x, y + r);
  c.quadraticCurveTo(x - r * 0.16, y + r * 0.16, x - r, y);
  c.quadraticCurveTo(x - r * 0.16, y - r * 0.16, x, y - r);
  c.fill();
  c.restore();
}
function weightedPick(w) {
  let total = 0;
  for (const k in w) total += w[k];
  let r = Math.random() * total;
  for (const k in w) { r -= w[k]; if (r <= 0) return k; }
  return Object.keys(w)[0];
}
function dateFromDay(dayNum) {
  let d = clamp(Math.round(dayNum), 1, YEAR_DAYS), m = 0;
  while (d > MONTH_DAYS[m]) { d -= MONTH_DAYS[m]; m++; }
  return (m + 1) + '월 ' + d + '일';
}

/* ---------- DOM ---------- */
const $ = id => document.getElementById(id);
const stage = $('stage');
const canvas = $('scene');
const ctx = canvas.getContext('2d');
const titleScreen = $('titleScreen');
const resultScreen = $('resultScreen');
const hud = $('hud');
const yearTrack = $('yearTrack');
const yearFill = $('yearFill');
const hudDate = $('hudDate');
const hudLives = $('hudLives').children;
const chipShield = $('chipShield'), chipShieldT = $('chipShieldT');
const chipBoost = $('chipBoost'), chipBoostT = $('chipBoostT');
const muteBtn = $('muteBtn');
const startBtn = $('startBtn');
const titleBest = $('titleBest'), titleBestVal = $('titleBestVal');
const resLabel = $('resLabel'), resDate = $('resDate');
const resTypeIco = $('resTypeIco'), resTypeName = $('resTypeName'), resTypeDesc = $('resTypeDesc');
const resBestVal = $('resBestVal'), resNew = $('resNew'), resMeta = $('resMeta');
const shareBtn = $('shareBtn'), cardBtn = $('cardBtn'), againBtn = $('againBtn');
const toastEl = $('toast');

/* ---------- 상태 ---------- */
const S = {
  mode: 'title',
  W: 390, H: 844, dpr: 1,
  groundY: 760, horizonY: 591,
  t: 0,
  elapsed: 0, prog: 0, lives: START_LIVES,
  boost: 0, shield: 0, invuln: 0,
  combo: 0, comboT: 0, maxCombo: 0,
  nearMiss: 0, itemsGot: 0, obsDodged: 0,
  counts: { salary: 0, gift: 0, coupon: 0, lotto: 0, quiz: 0 },
  objs: [], parts: [], floats: [], trail: [], snow: [], motes: [], twinkles: [],
  player: { x: 195, y: 723, vx: 0, targetX: 195, tilt: 0, squash: 0, face: 'idle', faceT: 0 },
  spawnT: 0.6, lastX: -999, lastWasObs: false,
  shake: 0, hitstop: 0, flash: 0, flashColor: '255,80,80',
  overT: 0, win: false, result: null, titleSparkT: 0, paused: false, lastCollectAt: -99,
};
const blimp = { x: -999, y: 0, dir: 1, wait: 0, speed: 26, idx: 0, idxT: 0, init: false };
const keys = { left: false, right: false };
const LAY = {};
let SPR = {};
let noisePattern = null, noiseCanvas = null;
let lastHudDate = '';
const reduceMotion = false;

/* ---------- 저장 ---------- */
function getBest() {
  try { const v = parseInt(localStorage.getItem(LS_BEST) || '0', 10); return isFinite(v) && v > 0 ? Math.min(v, YEAR_DAYS) : 0; }
  catch (e) { return 0; }
}
function setBest(v) { try { localStorage.setItem(LS_BEST, String(v)); } catch (e) {} }

/* ---------- 사운드 (Web Audio) ---------- */
const Audio_ = {
  ctx: null, master: null,
  muted: false,
  init() {
    try { this.muted = localStorage.getItem(LS_MUTE) === '1'; } catch (e) {}
    this.applyBtn();
  },
  applyBtn() {
    muteBtn.classList.toggle('muted', this.muted);
    muteBtn.setAttribute('aria-pressed', this.muted ? 'true' : 'false');
  },
  unlock() {
    if (!this.ctx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.5;
        this.master.connect(this.ctx.destination);
      } catch (e) { return; }
    }
    if (this.ctx && this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) {} }
  },
  toggle() {
    this.muted = !this.muted;
    try { localStorage.setItem(LS_MUTE, this.muted ? '1' : '0'); } catch (e) {}
    this.applyBtn();
    if (!this.muted) { this.unlock(); this.tone(660, 0.07, { type: 'triangle', vol: 0.12 }); }
  },
  tone(freq, dur, o) {
    if (this.muted || !this.ctx) return;
    o = o || {};
    const t0 = this.ctx.currentTime + (o.delay || 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
    const vol = o.vol == null ? 0.16 : o.vol;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.04);
  },
  noise(dur, vol, freq, delay) {
    if (this.muted || !this.ctx) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const flt = this.ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(flt); flt.connect(g); g.connect(this.master);
    src.start(t0);
  },
  sfx(name) {
    if (this.muted || !this.ctx) return;
    if (name === 'click') { this.tone(720, 0.06, { type: 'triangle', vol: 0.12 }); this.tone(1080, 0.08, { type: 'triangle', vol: 0.1, delay: 0.045 }); }
    else if (name === 'coin') { this.tone(1046, 0.09, { type: 'triangle', vol: 0.17, to: 1568 }); this.tone(1568, 0.16, { type: 'sine', vol: 0.13, delay: 0.06 }); }
    else if (name === 'pick') { this.tone(784, 0.1, { type: 'triangle', vol: 0.15, to: 1175 }); this.tone(1175, 0.1, { type: 'sine', vol: 0.08, delay: 0.06 }); }
    else if (name === 'boost') { [784, 988, 1319, 1568].forEach((f, i) => this.tone(f, 0.12, { type: 'triangle', vol: 0.13, delay: i * 0.045 })); }
    else if (name === 'shield') { this.tone(523, 0.14, { type: 'sine', vol: 0.14 }); this.tone(784, 0.22, { type: 'sine', vol: 0.13, delay: 0.07 }); this.tone(1046, 0.22, { type: 'sine', vol: 0.09, delay: 0.13 }); }
    else if (name === 'hit') { this.noise(0.24, 0.4, 420); this.tone(170, 0.28, { type: 'sawtooth', vol: 0.26, to: 62 }); }
    else if (name === 'shieldBreak') { this.noise(0.16, 0.26, 2600); this.tone(1200, 0.26, { type: 'sine', vol: 0.15, to: 320 }); }
    else if (name === 'record') { [523, 659, 784, 1046, 1319].forEach((f, i) => this.tone(f, 0.2, { type: 'triangle', vol: 0.15, delay: i * 0.085 })); }
    else if (name === 'over') { [392, 330, 262].forEach((f, i) => this.tone(f, 0.22, { type: 'sine', vol: 0.16, delay: i * 0.12 })); }
  },
};

/* ---------- 토스트 ---------- */
let toastTimer = 0;
function toast(msg, ms) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms || 2400);
}

/* ============================================================
   스프라이트 (아이템 · 장애물 토큰)
   ============================================================ */
function drawIcon(c, icon, accent, ink) {
  c.save();
  c.lineCap = 'round'; c.lineJoin = 'round';
  const white = '#ffffff';
  switch (icon) {
    case 'won': {
      c.font = '900 31px Pretendard, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = ink || '#5a2a00';
      c.fillText('₩', 0, 1.5);
      break;
    }
    case 'gift': {
      c.fillStyle = white;
      rr(c, -8.5, -2.5, 17, 15, 3.2); c.fill();
      rr(c, -11, -8.5, 22, 6.8, 2.4); c.fill();
      c.beginPath(); c.ellipse(-4.8, -11.6, 4.5, 3.1, -0.55, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(4.8, -11.6, 4.5, 3.1, 0.55, 0, TAU); c.fill();
      c.strokeStyle = accent; c.lineWidth = 2.4;
      c.beginPath(); c.moveTo(0, -9); c.lineTo(0, 12.5); c.stroke();
      c.beginPath(); c.moveTo(-8.6, -5.1); c.lineTo(8.6, -5.1); c.stroke();
      break;
    }
    case 'coupon': {
      c.fillStyle = white;
      rr(c, -15.5, -10.5, 31, 21, 3.8); c.fill();
      c.fillStyle = accent;
      c.beginPath(); c.arc(-15.5, 0, 4.4, 0, TAU); c.fill();
      c.beginPath(); c.arc(15.5, 0, 4.4, 0, TAU); c.fill();
      c.strokeStyle = accent; c.lineWidth = 1.8; c.setLineDash([2.4, 2.4]);
      c.beginPath(); c.moveTo(-4.5, -8.5); c.lineTo(-4.5, 8.5); c.stroke();
      c.setLineDash([]);
      c.fillStyle = accent; c.font = '900 13.5px Pretendard, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('%', 4.6, 1);
      break;
    }
    case 'star': {
      c.fillStyle = white;
      starPath(c, 0, 1, 15.5, 6.8, 5, -Math.PI / 2); c.fill();
      c.fillStyle = accent;
      c.beginPath(); c.arc(0, 1, 2.6, 0, TAU); c.fill();
      break;
    }
    case 'quiz': {
      c.fillStyle = white;
      rr(c, -15, -14, 30, 23, 7.5); c.fill();
      c.beginPath(); c.moveTo(-7, 7); c.lineTo(-11, 14.5); c.lineTo(1, 8.4); c.closePath(); c.fill();
      c.fillStyle = accent; c.font = '900 17px Pretendard, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('?', 0, -2.2);
      break;
    }
    case 'house': {
      c.fillStyle = white;
      c.beginPath();
      c.moveTo(0, -14.5); c.lineTo(16, -1.5); c.lineTo(11, -1.5); c.lineTo(11, 13); c.lineTo(-11, 13); c.lineTo(-11, -1.5); c.lineTo(-16, -1.5);
      c.closePath(); c.fill();
      c.fillStyle = accent; rr(c, -4.2, 3, 8.4, 10, 1.6); c.fill();
      break;
    }
    case 'arrow': {
      c.strokeStyle = white; c.lineWidth = 4.2;
      c.beginPath(); c.moveTo(-13, 10); c.lineTo(-5, 1.5); c.lineTo(0, 5.5); c.lineTo(12, -9); c.stroke();
      c.beginPath(); c.moveTo(4, -9.5); c.lineTo(12.5, -9.5); c.lineTo(12.5, -1.5); c.stroke();
      break;
    }
    case 'bag': {
      c.fillStyle = white;
      c.beginPath();
      c.moveTo(-11.5, -4.5); c.lineTo(11.5, -4.5); c.lineTo(14, 13.5); c.lineTo(-14, 13.5); c.closePath();
      c.lineJoin = 'round'; c.lineWidth = 3; c.strokeStyle = white; c.stroke(); c.fill();
      c.lineWidth = 3.2; c.strokeStyle = white;
      c.beginPath(); c.arc(0, -4.5, 6.4, Math.PI, TAU); c.stroke();
      c.fillStyle = accent;
      c.beginPath(); c.arc(0, 5, 2.4, 0, TAU); c.fill();
      break;
    }
    case 'box': {
      c.fillStyle = white;
      rr(c, -9.5, -4, 21, 16, 2.8); c.fill();
      c.fillStyle = accent;
      c.fillRect(-4.4, -4, 4.2, 16);
      c.strokeStyle = white; c.lineWidth = 2.6;
      c.beginPath(); c.moveTo(-16.5, -5); c.lineTo(-12.5, -5); c.moveTo(-18, 1); c.lineTo(-14.5, 1); c.moveTo(-16.5, 7); c.lineTo(-12.5, 7); c.stroke();
      break;
    }
    case 'card': {
      c.fillStyle = white;
      rr(c, -15.5, -10.5, 31, 21, 3.8); c.fill();
      c.fillStyle = accent;
      c.fillRect(-15.5, -4.6, 31, 4.4);
      rr(c, -11.4, 2.2, 7, 5, 1.4); c.fill();
      break;
    }
    case 'doc': {
      c.fillStyle = white;
      c.beginPath();
      c.moveTo(-11, -15); c.lineTo(4, -15); c.lineTo(11.5, -7.5); c.lineTo(11.5, 15); c.lineTo(-11, 15);
      c.closePath(); c.fill();
      c.fillStyle = accent;
      c.beginPath(); c.moveTo(4, -15); c.lineTo(11.5, -7.5); c.lineTo(4, -7.5); c.closePath(); c.fill();
      c.strokeStyle = accent; c.lineWidth = 1.8;
      c.beginPath(); c.moveTo(-6, -7); c.lineTo(1, -7); c.moveTo(-6, -2.5); c.lineTo(6, -2.5); c.stroke();
      c.font = '900 12px Pretendard, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('%', -0.5, 6.5);
      break;
    }
  }
  c.restore();
}

function paintToken(c, cx, cy, size, def, isItem) {
  const half = size / 2, rad = size * 0.30;
  // glow
  let g = c.createRadialGradient(cx, cy, size * 0.22, cx, cy, size * 0.94);
  g.addColorStop(0, 'rgba(' + def.glow + ',' + (isItem ? 0.46 : 0.36) + ')');
  g.addColorStop(1, 'rgba(' + def.glow + ',0)');
  c.fillStyle = g; c.beginPath(); c.arc(cx, cy, size * 0.94, 0, TAU); c.fill();

  // body with soft shadow
  c.save();
  c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 7; c.shadowOffsetY = 4;
  rr(c, cx - half, cy - half, size, size, rad);
  let bg = c.createLinearGradient(cx - size * 0.3, cy - size * 0.55, cx + size * 0.25, cy + size * 0.55);
  bg.addColorStop(0, def.c1); bg.addColorStop(0.52, def.c2); bg.addColorStop(1, def.c3);
  c.fillStyle = bg; c.fill();
  c.restore();

  // glossy top + bottom shade
  c.save();
  rr(c, cx - half, cy - half, size, size, rad); c.clip();
  let hg = c.createLinearGradient(0, cy - half, 0, cy + size * 0.12);
  hg.addColorStop(0, 'rgba(255,255,255,.46)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = hg; c.fillRect(cx - half, cy - half, size, size * 0.64);
  let sg = c.createLinearGradient(0, cy + size * 0.08, 0, cy + half);
  sg.addColorStop(0, 'rgba(0,0,0,0)'); sg.addColorStop(1, 'rgba(0,0,0,.30)');
  c.fillStyle = sg; c.fillRect(cx - half, cy, size, half);
  c.restore();

  // border + rim highlight
  rr(c, cx - half + 0.8, cy - half + 0.8, size - 1.6, size - 1.6, rad - 0.8);
  c.strokeStyle = 'rgba(255,255,255,.36)'; c.lineWidth = 1.4; c.stroke();
  c.save();
  c.strokeStyle = 'rgba(255,255,255,.82)'; c.lineWidth = 2.1; c.lineCap = 'round';
  c.beginPath(); c.arc(cx, cy, half - 3.4, Math.PI * 1.07, Math.PI * 1.52); c.stroke();
  c.restore();

  // icon
  c.save();
  c.translate(cx, cy);
  c.shadowColor = 'rgba(0,0,0,.30)'; c.shadowBlur = 3; c.shadowOffsetY = 1.3;
  drawIcon(c, def.icon, def.c3, def.ink);
  c.restore();

  // item sparkles
  if (isItem) {
    drawSpark(c, cx - size * 0.44, cy - size * 0.40, 4.6, '#ffffff', 0.95);
    drawSpark(c, cx + size * 0.46, cy - size * 0.08, 3.2, '#ffffff', 0.8);
    drawSpark(c, cx - size * 0.22, cy + size * 0.45, 2.6, '#ffffff', 0.72);
  }
}

function paintLabel(c, cx, cy, text) {
  c.save();
  c.font = '700 12.5px Pretendard, sans-serif';
  const tw = c.measureText(text).width;
  const w = Math.max(34, tw + 17), h = 20;
  rr(c, cx - w / 2, cy - h / 2, w, h, h / 2);
  c.fillStyle = 'rgba(6,8,24,.86)'; c.fill();
  c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = 1; c.stroke();
  c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, cx, cy + 0.6);
  c.restore();
}

function buildSprites() {
  const SS = 2, W0 = 84, H0 = 104, cx = 42, cy = 40;
  SPR = {};
  const make = (def, isItem) => {
    const cv = document.createElement('canvas');
    cv.width = W0 * SS; cv.height = H0 * SS;
    const c = cv.getContext('2d');
    c.scale(SS, SS);
    paintToken(c, cx, cy, 54, def, isItem);
    paintLabel(c, cx, 86, def.label);
    return { canvas: cv, w: W0, h: H0, cx, cy };
  };
  for (const k in ITEM_DEFS) SPR[k] = make(ITEM_DEFS[k], true);
  for (const k in OBS_DEFS) SPR[k] = make(OBS_DEFS[k], false);
}

/* ============================================================
   배경 레이어 (하늘 · 원경 도시 · 중경 도시 · 지면)
   ============================================================ */
function mkLayer(w, h) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(w * S.dpr));
  cv.height = Math.max(1, Math.round(h * S.dpr));
  const c = cv.getContext('2d');
  c.scale(S.dpr, S.dpr);
  return { canvas: cv, c: c, w: w, h: h };
}

function buildSky() {
  const L = LAY.sky, c = L.c, W = L.w, H = L.h, hz = S.horizonY;
  const rng = mulberry32(77);
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#03051a');
  g.addColorStop(0.24, '#0a0f38');
  g.addColorStop(0.46, '#191a5e');
  g.addColorStop(0.60, '#3a2470');
  g.addColorStop(0.70, '#7c3170');
  g.addColorStop(0.78, '#d9575a');
  g.addColorStop(0.845, '#ff8a4a');
  g.addColorStop(0.90, '#ffb35c');
  g.addColorStop(1, '#2a1440');
  c.fillStyle = g; c.fillRect(0, 0, W, H);

  // sun glow
  const sx = W * 0.5, sy = hz - 4;
  let rg = c.createRadialGradient(sx, sy, 0, sx, sy, W * 0.82);
  rg.addColorStop(0, 'rgba(255,238,190,.92)');
  rg.addColorStop(0.10, 'rgba(255,205,120,.68)');
  rg.addColorStop(0.30, 'rgba(255,130,80,.30)');
  rg.addColorStop(0.62, 'rgba(190,70,110,.11)');
  rg.addColorStop(1, 'rgba(60,30,110,0)');
  c.fillStyle = rg; c.fillRect(0, 0, W, H);
  let dg = c.createRadialGradient(sx, sy, 0, sx, sy, 60);
  dg.addColorStop(0, 'rgba(255,250,225,1)');
  dg.addColorStop(0.55, 'rgba(255,215,130,.92)');
  dg.addColorStop(1, 'rgba(255,150,80,0)');
  c.fillStyle = dg; c.beginPath(); c.arc(sx, sy, 60, 0, TAU); c.fill();

  // clouds
  for (let i = 0; i < 10; i++) {
    const cy = hz - 26 - rng() * H * 0.30;
    const cw = W * (0.28 + rng() * 0.5), cx0 = rng() * W - cw * 0.15, ch = 7 + rng() * 15;
    const tone = rng() < 0.5 ? '255,150,140' : '255,190,120';
    const cg = c.createLinearGradient(cx0, cy - ch, cx0, cy + ch);
    cg.addColorStop(0, 'rgba(' + tone + ',0)');
    cg.addColorStop(0.5, 'rgba(' + tone + ',' + (0.10 + rng() * 0.10).toFixed(3) + ')');
    cg.addColorStop(1, 'rgba(' + tone + ',0)');
    c.fillStyle = cg;
    c.beginPath(); c.ellipse(cx0 + cw / 2, cy, cw / 2, ch, 0, 0, TAU); c.fill();
  }

  // stars
  for (let i = 0; i < 120; i++) {
    const x = rng() * W, y = rng() * H * 0.5, r = 0.4 + rng() * 1.1, a = 0.22 + rng() * 0.6;
    c.fillStyle = 'rgba(230,236,255,' + a.toFixed(2) + ')';
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    if (i % 19 === 0) drawSpark(c, x, y, 3.5 + rng() * 3, '#ffffff', 0.85);
  }
}

function buildCityLayer(L, o) {
  const c = L.c, W = L.w, H = L.h;
  const rng = mulberry32(o.seed);
  const base = o.baseline;
  let x = 2 + rng() * 12;
  while (x < W - 6) {
    const bw = o.minW + rng() * (o.maxW - o.minW);
    const bh = o.minH + Math.pow(rng(), o.pow) * (o.maxH - o.minH);
    const top = base - bh;
    const g = c.createLinearGradient(0, top, 0, H);
    g.addColorStop(0, o.top); g.addColorStop(0.5, o.mid); g.addColorStop(1, o.bot);
    c.fillStyle = g;
    c.fillRect(x, top, bw, H - top);
    // roof rim light
    c.fillStyle = 'rgba(255,196,138,' + o.rim + ')';
    c.fillRect(x, top, bw, 1.4);
    if (rng() < 0.3) {
      const rw = bw * (0.25 + rng() * 0.25), rh = 3 + rng() * 5;
      c.fillStyle = o.top; c.fillRect(x + bw * 0.2, top - rh, rw, rh);
      c.fillStyle = 'rgba(255,196,138,' + (o.rim * 0.7) + ')'; c.fillRect(x + bw * 0.2, top - rh, rw, 1);
    }
    if (bh > (o.minH + o.maxH) * 0.55 && rng() < o.antenna) {
      const ax = x + bw * 0.5;
      c.fillStyle = o.top; c.fillRect(ax - 0.7, top - 18, 1.4, 18);
      c.fillStyle = 'rgba(255,90,90,.95)'; c.beginPath(); c.arc(ax, top - 19, 1.8, 0, TAU); c.fill();
    }
    // windows
    const cols = Math.floor((bw - 6 + o.gapX) / (o.winW + o.gapX));
    const rows = Math.floor((bh - 8 + o.gapY) / (o.winH + o.gapY));
    const padX = (bw - (cols * o.winW + (cols - 1) * o.gapX)) / 2;
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) {
        if (rng() > o.winProb) continue;
        const wx = x + padX + q * (o.winW + o.gapX);
        const wy = top + 6 + r * (o.winH + o.gapY);
        if (wy > base - 4) continue;
        const col = o.winCols[(rng() * o.winCols.length) | 0];
        c.fillStyle = 'rgba(' + col + ',' + (o.winA * (0.45 + rng() * 0.55)).toFixed(2) + ')';
        c.fillRect(wx, wy, o.winW, o.winH);
      }
    }
    // neon signs (mid layer)
    if (o.neon && rng() < 0.44) {
      const colors = ['#57dcff', '#ff6ed0', '#ffd45e', '#5ff0b4'];
      const nc = colors[(rng() * colors.length) | 0];
      c.save();
      c.shadowColor = nc; c.shadowBlur = 10; c.fillStyle = nc;
      if (rng() < 0.55) {
        const sw = bw * (0.45 + rng() * 0.3), sh = 3.2;
        rr(c, x + (bw - sw) / 2, top + 9 + rng() * Math.min(26, bh * 0.18), sw, sh, 1.6); c.fill();
      } else {
        const sh = Math.min(34, bh * 0.32);
        rr(c, x + bw - 8, top + 8, 3.2, sh, 1.6); c.fill();
      }
      c.restore();
    }
    x += bw + (o.gapMin + rng() * (o.gapMax - o.gapMin));
  }
}

function buildGround() {
  const L = LAY.ground, c = L.c, W = L.w, H = L.h, gy = S.groundY;
  const g = c.createLinearGradient(0, gy - 8, 0, H);
  g.addColorStop(0, '#161c4c'); g.addColorStop(0.22, '#0b0f2c'); g.addColorStop(1, '#040513');
  c.fillStyle = g; c.fillRect(0, gy - 8, W, H - gy + 8);
  // neon rim
  const tg = c.createLinearGradient(0, 0, W, 0);
  tg.addColorStop(0, 'rgba(255,150,110,0)');
  tg.addColorStop(0.2, 'rgba(255,170,120,.55)');
  tg.addColorStop(0.5, 'rgba(255,224,150,.95)');
  tg.addColorStop(0.8, 'rgba(255,150,190,.55)');
  tg.addColorStop(1, 'rgba(120,200,255,0)');
  c.save(); c.shadowColor = 'rgba(255,170,100,.7)'; c.shadowBlur = 14;
  c.fillStyle = tg; c.fillRect(0, gy - 8, W, 2); c.restore();
  // reflective sheen
  const sg = c.createLinearGradient(0, gy - 6, 0, gy + 50);
  sg.addColorStop(0, 'rgba(255,170,120,.22)'); sg.addColorStop(1, 'rgba(255,170,120,0)');
  c.fillStyle = sg; c.fillRect(0, gy - 6, W, 56);
  const rng = mulberry32(303);
  for (let i = 0; i < 26; i++) {
    const x = rng() * W, w = 1 + rng() * 2.2, h = 10 + rng() * 34;
    const col = rng() < 0.7 ? '255,200,130' : '120,210,255';
    const lg = c.createLinearGradient(0, gy - 6, 0, gy - 6 + h);
    lg.addColorStop(0, 'rgba(' + col + ',' + (0.16 + rng() * 0.14).toFixed(2) + ')');
    lg.addColorStop(1, 'rgba(' + col + ',0)');
    c.fillStyle = lg; c.fillRect(x, gy - 6, w, h);
  }
  const bg = c.createLinearGradient(0, H - 120, 0, H);
  bg.addColorStop(0, 'rgba(2,3,12,0)'); bg.addColorStop(1, 'rgba(2,3,12,.55)');
  c.fillStyle = bg; c.fillRect(0, H - 120, W, 120);
}

function buildLayers() {
  const W = S.W, H = S.H, pad = 40;
  LAY.sky = mkLayer(W, H);
  LAY.far = mkLayer(W + pad * 2, H);
  LAY.mid = mkLayer(W + pad * 2, H);
  LAY.ground = mkLayer(W, H);
  buildSky();
  buildCityLayer(LAY.far, {
    baseline: S.horizonY + 12, minW: 15, maxW: 40, minH: 26, maxH: 118, pow: 1.7, seed: 4107,
    top: '#1a1e58', mid: '#232058', bot: '#2a1f56', rim: 0.5,
    winW: 2.2, winH: 3, gapX: 3, gapY: 4, winProb: 0.30, winA: 0.55,
    winCols: ['255,208,130', '255,208,130', '140,220,255'], neon: false, antenna: 0.35, gapMin: 2, gapMax: 8,
  });
  buildCityLayer(LAY.mid, {
    baseline: S.horizonY + 46, minW: 30, maxW: 64, minH: 56, maxH: 214, pow: 1.8, seed: 9013,
    top: '#0c1034', mid: '#0b0c2b', bot: '#080818', rim: 0.5,
    winW: 3.6, winH: 4.6, gapX: 5.4, gapY: 7, winProb: 0.22, winA: 0.78,
    winCols: ['255,208,130', '255,208,130', '140,220,255', '255,140,210'], neon: true, antenna: 0.4, gapMin: 3, gapMax: 11,
  });
  buildGround();
}

/* ---------- 노이즈 (필름 그레인) ---------- */
function getNoiseCanvas() {
  if (noiseCanvas) return noiseCanvas;
  const n = 160;
  noiseCanvas = document.createElement('canvas');
  noiseCanvas.width = n; noiseCanvas.height = n;
  const c = noiseCanvas.getContext('2d');
  const img = c.createImageData(n, n);
  const rng = mulberry32(1337);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 90 + rng() * 150;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  return noiseCanvas;
}

/* ---------- 앰비언트 (눈 · 금빛 먼지 · 별 반짝임) ---------- */
function initAmbient() {
  const W = S.W, H = S.H, rng = mulberry32(555);
  S.snow = [];
  for (let i = 0; i < 46; i++) {
    S.snow.push({
      x: rng() * W, y: rng() * H, r: 0.8 + rng() * 1.7,
      sp: 16 + rng() * 30, ph: rng() * TAU, dr: 8 + rng() * 16, a: 0.2 + rng() * 0.42, warm: rng() < 0.3,
    });
  }
  S.motes = [];
  for (let i = 0; i < 16; i++) {
    S.motes.push({ x: rng() * W, y: S.groundY - 40 - rng() * H * 0.55, r: 1 + rng() * 1.8, sp: 6 + rng() * 14, ph: rng() * TAU, a: 0.25 + rng() * 0.45 });
  }
  S.twinkles = [];
  for (let i = 0; i < 10; i++) {
    S.twinkles.push({ x: rng() * W, y: rng() * H * 0.42, r: 3 + rng() * 4, ph: rng() * TAU, sp: 1.2 + rng() * 2 });
  }
}

/* ============================================================
   그리기 — 하늘 연출 · 비행선 · 캐릭터 · 오브젝트 · 파티클
   ============================================================ */
const RAYS = [
  { a: -2.78, w: 0.10, len: 1.00, sp: 0.32, ph: 0.0 },
  { a: -2.46, w: 0.13, len: 0.94, sp: 0.26, ph: 1.7 },
  { a: -2.12, w: 0.08, len: 0.90, sp: 0.38, ph: 3.1 },
  { a: -1.72, w: 0.11, len: 1.02, sp: 0.29, ph: 4.4 },
  { a: -1.34, w: 0.09, len: 0.92, sp: 0.35, ph: 2.3 },
  { a: -0.96, w: 0.12, len: 0.88, sp: 0.24, ph: 5.6 },
  { a: -0.62, w: 0.09, len: 0.80, sp: 0.30, ph: 0.9 },
];
function drawRays(c) {
  const W = S.W, H = S.H, sx = W * 0.5, sy = S.horizonY - 2;
  c.save(); c.globalCompositeOperation = 'lighter';
  for (const r of RAYS) {
    const ang = r.a + Math.sin(S.t * r.sp + r.ph) * 0.045;
    const alpha = 0.5 + 0.5 * Math.sin(S.t * 0.7 + r.ph);
    const len = H * r.len * 0.95;
    const x1 = sx + Math.cos(ang - r.w) * len, y1 = sy + Math.sin(ang - r.w) * len;
    const x2 = sx + Math.cos(ang + r.w) * len, y2 = sy + Math.sin(ang + r.w) * len;
    const g = c.createLinearGradient(sx, sy, sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    g.addColorStop(0, 'rgba(255,214,150,' + (0.16 + 0.15 * alpha).toFixed(3) + ')');
    g.addColorStop(0.45, 'rgba(255,170,110,' + (0.06 + 0.06 * alpha).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,120,90,0)');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(sx, sy); c.lineTo(x1, y1); c.lineTo(x2, y2); c.closePath(); c.fill();
  }
  c.restore();
}
function drawTwinkles(c) {
  for (const k of S.twinkles) {
    const a = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(S.t * k.sp + k.ph), 2);
    drawSpark(c, k.x, k.y, k.r, '#ffffff', a * 0.9);
  }
}
function drawHaze(c) {
  const W = S.W, hz = S.horizonY;
  c.save();
  const g = c.createLinearGradient(0, hz - 70, 0, hz + 70);
  g.addColorStop(0, 'rgba(255,160,110,0)');
  g.addColorStop(0.5, 'rgba(255,170,120,.16)');
  g.addColorStop(1, 'rgba(255,160,120,0)');
  c.fillStyle = g; c.fillRect(0, hz - 70, W, 140);
  c.restore();
}

function updateBlimp(dt) {
  const targetY = S.mode === 'title' ? S.H * 0.44 : Math.max(126, S.H * 0.15);
  if (!blimp.init) { blimp.y = targetY; }
  blimp.y += (targetY - blimp.y) * Math.min(1, dt * 2.6);
  if (blimp.wait > 0) {
    blimp.wait -= dt;
    if (blimp.wait <= 0) {
      blimp.dir = Math.random() < 0.5 ? 1 : -1;
      blimp.x = blimp.dir === 1 ? -250 : S.W + 250;
      blimp.speed = 22 + Math.random() * 10;
      blimp.idx = (blimp.idx + 1) % CHANNELS.length;
      blimp.idxT = 0;
    }
    return;
  }
  blimp.x += blimp.dir * blimp.speed * dt;
  blimp.idxT += dt;
  if (blimp.idxT > 3.6) { blimp.idxT = 0; blimp.idx = (blimp.idx + 1) % CHANNELS.length; }
  if ((blimp.dir === 1 && blimp.x > S.W + 280) || (blimp.dir === -1 && blimp.x < -280)) { blimp.wait = 2.2; }
}

function drawBlimp(c) {
  if (S.mode === 'over') return;
  const x = blimp.x, y = blimp.y;
  if (x < -290 || x > S.W + 290) return;
  const ch = CHANNELS[blimp.idx] || CHANNELS[0];
  c.save();
  c.globalAlpha = S.mode === 'title' ? 1 : 0.92;
  // envelope
  c.save();
  c.translate(x, y); c.scale(blimp.dir, 1);
  // tail fins
  c.fillStyle = 'rgba(95,240,180,.85)';
  c.beginPath(); c.moveTo(-68, -4); c.lineTo(-106, -26); c.lineTo(-93, 0); c.lineTo(-106, 24); c.lineTo(-64, 8); c.closePath(); c.fill();
  // body
  const g = c.createLinearGradient(0, -28, 0, 28);
  g.addColorStop(0, '#6069e0'); g.addColorStop(0.42, '#3a3fa6'); g.addColorStop(0.8, '#231a60'); g.addColorStop(1, '#3c2b7e');
  c.shadowColor = 'rgba(110,170,255,.55)'; c.shadowBlur = 18;
  c.fillStyle = g;
  c.beginPath(); c.ellipse(0, 0, 86, 27, 0, 0, TAU); c.fill();
  c.shadowBlur = 0;
  // sheen
  c.save();
  c.beginPath(); c.ellipse(0, 0, 86, 27, 0, 0, TAU); c.clip();
  const hg = c.createLinearGradient(0, -27, 0, 4);
  hg.addColorStop(0, 'rgba(255,255,255,.36)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = hg; c.fillRect(-86, -28, 172, 32);
  c.restore();
  // neon rim + ribs
  c.strokeStyle = 'rgba(120,225,255,.75)'; c.lineWidth = 1.6;
  c.beginPath(); c.ellipse(0, 0, 86, 27, 0, 0, TAU); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 1.2;
  for (const rx of [-38, 0, 38]) { c.beginPath(); c.ellipse(rx, 0, 10, 26.2, 0, 0, TAU); c.stroke(); }
  // gondola
  c.fillStyle = '#141a48'; rr(c, -20, 24, 40, 12, 5); c.fill();
  c.fillStyle = 'rgba(255,214,110,.95)';
  for (let i = 0; i < 4; i++) c.fillRect(-13 + i * 7.5, 27, 4, 4);
  // beacon
  c.fillStyle = 'rgba(255,100,110,' + (0.55 + 0.45 * Math.sin(S.t * 5)).toFixed(2) + ')';
  c.beginPath(); c.arc(0, -30, 2.6, 0, TAU); c.fill();
  c.restore();

  // LED banner (not mirrored)
  c.font = '700 13.5px Pretendard, sans-serif';
  const tw = c.measureText(ch.name).width;
  const bw = tw + 44, bh = 30;
  const bx = x - bw / 2, by = y + 40;
  c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(x - 12, y + 27); c.lineTo(bx + 16, by); c.moveTo(x + 12, y + 27); c.lineTo(bx + bw - 16, by); c.stroke();
  c.shadowColor = ch.color; c.shadowBlur = 14;
  const pg = c.createLinearGradient(0, by, 0, by + bh);
  pg.addColorStop(0, 'rgba(10,14,42,.94)'); pg.addColorStop(1, 'rgba(6,8,28,.94)');
  c.fillStyle = pg; rr(c, bx, by, bw, bh, 9); c.fill();
  c.shadowBlur = 0;
  c.globalAlpha *= 0.75;
  c.strokeStyle = ch.color; c.lineWidth = 1.2; rr(c, bx + 0.6, by + 0.6, bw - 1.2, bh - 1.2, 8.6); c.stroke();
  c.globalAlpha /= 0.75;
  c.fillStyle = ch.color; c.beginPath(); c.arc(bx + 15, by + bh / 2, 3.4, 0, TAU); c.fill();
  c.fillStyle = '#ffffff'; c.textAlign = 'left'; c.textBaseline = 'middle';
  c.fillText(ch.name, bx + 25, by + bh / 2 + 0.8);
  c.restore();
}

function drawWallet(c, x, y, o) {
  const sc = o.scale || 1;
  c.save();
  c.translate(x, y);
  c.rotate(o.tilt || 0);
  c.scale(sc * (1 + (o.squash || 0)), sc * (1 - (o.squash || 0) * 0.8));
  if (o.boost) {
    c.save(); c.globalCompositeOperation = 'lighter';
    const ag = c.createRadialGradient(0, 0, 10, 0, 0, 64);
    ag.addColorStop(0, 'rgba(255,200,90,.5)'); ag.addColorStop(1, 'rgba(255,160,50,0)');
    c.fillStyle = ag; c.beginPath(); c.arc(0, 0, 64, 0, TAU); c.fill();
    c.restore();
  }
  // peeking coin
  c.save();
  const cg = c.createLinearGradient(0, -36, 0, -12);
  cg.addColorStop(0, '#fff4c4'); cg.addColorStop(0.55, '#ffd45e'); cg.addColorStop(1, '#e08e0e');
  c.fillStyle = cg; c.beginPath(); c.arc(0, -25, 11.5, 0, TAU); c.fill();
  c.lineWidth = 2; c.strokeStyle = '#b06100'; c.stroke();
  c.fillStyle = '#7a3d00'; c.font = '900 12px Pretendard, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('₩', 0, -24.5);
  c.restore();
  // feet
  c.fillStyle = '#5a2f1a';
  c.beginPath(); c.ellipse(-16, 26.5, 8, 4.2, 0, 0, TAU); c.fill();
  c.beginPath(); c.ellipse(16, 26.5, 8, 4.2, 0, 0, TAU); c.fill();
  // body
  c.save();
  c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 10; c.shadowOffsetY = 5;
  const bg = c.createLinearGradient(0, -25, 0, 25);
  bg.addColorStop(0, '#ffe9b8'); bg.addColorStop(0.45, '#ffc672'); bg.addColorStop(0.8, '#f29b46'); bg.addColorStop(1, '#dc7a2c');
  c.fillStyle = bg; rr(c, -32, -25, 64, 50, 16); c.fill();
  c.restore();
  // flap highlight
  c.save();
  rr(c, -32, -25, 64, 50, 16); c.clip();
  const fg = c.createLinearGradient(0, -25, 0, -4);
  fg.addColorStop(0, 'rgba(255,255,255,.30)'); fg.addColorStop(1, 'rgba(255,170,90,0)');
  c.fillStyle = fg; c.fillRect(-32, -25, 64, 22);
  c.strokeStyle = 'rgba(150,70,20,.42)'; c.lineWidth = 1.6;
  c.beginPath(); c.moveTo(-32, -5); c.quadraticCurveTo(0, 3, 32, -5); c.stroke();
  c.restore();
  // rim outline
  rr(c, -31.2, -24.2, 62.4, 48.4, 15.2);
  c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.4; c.stroke();
  // clasp
  c.save();
  const clg = c.createLinearGradient(20, -8, 28, 8); clg.addColorStop(0, '#fff3c2'); clg.addColorStop(1, '#f0a01c');
  c.fillStyle = clg; c.beginPath(); c.arc(25, 0, 7, 0, TAU); c.fill();
  c.strokeStyle = '#9a5600'; c.lineWidth = 1.6; c.stroke();
  c.fillStyle = 'rgba(120,66,0,.55)'; c.beginPath(); c.arc(25, 0, 2.2, 0, TAU); c.fill();
  c.restore();
  // cheeks
  c.fillStyle = 'rgba(255,110,110,.34)';
  c.beginPath(); c.ellipse(-21, 3, 4.8, 3.2, 0, 0, TAU); c.fill();
  c.beginPath(); c.ellipse(5, 3, 4.8, 3.2, 0, 0, TAU); c.fill();
  // eyes
  const ex1 = -15, ex2 = -2, ey = -5;
  c.fillStyle = '#2a1630'; c.strokeStyle = '#2a1630'; c.lineWidth = 2.4; c.lineCap = 'round';
  if (o.face === 'happy') {
    for (const ex of [ex1, ex2]) { c.beginPath(); c.arc(ex, ey + 2.6, 4.4, Math.PI * 1.12, Math.PI * 1.88); c.stroke(); }
  } else if (o.face === 'hurt') {
    for (const ex of [ex1, ex2]) { c.beginPath(); c.moveTo(ex - 3.4, ey - 3.4); c.lineTo(ex + 3.4, ey + 3.4); c.moveTo(ex + 3.4, ey - 3.4); c.lineTo(ex - 3.4, ey + 3.4); c.stroke(); }
  } else {
    for (const ex of [ex1, ex2]) {
      c.fillStyle = '#2a1630';
      c.beginPath(); c.ellipse(ex, ey, 3.7, 4.9, 0, 0, TAU); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(ex + 1.3, ey - 1.6, 1.35, 0, TAU); c.fill();
    }
  }
  // mouth
  c.strokeStyle = '#7a3b1e'; c.lineWidth = 2; c.lineCap = 'round';
  c.beginPath();
  if (o.face === 'happy') { c.arc(-8.5, 5.5, 4.2, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
  else if (o.face === 'hurt') { c.moveTo(-12, 9); c.quadraticCurveTo(-8.5, 5.4, -5, 9); c.stroke(); }
  else { c.arc(-8.5, 5, 4.2, 0.18 * Math.PI, 0.82 * Math.PI); c.stroke(); }
  c.restore();
}

function drawTrail(c) {
  for (const g of S.trail) {
    const a = Math.max(0, g.life / GHOST_LIFE);
    c.save();
    c.globalAlpha = a * 0.30;
    c.translate(g.x, g.y); c.rotate(g.tilt); c.scale(g.scale * (1 + a * 0.14), g.scale * (1 + a * 0.14));
    c.fillStyle = g.boost ? '#ffd76a' : '#ffb466';
    rr(c, -32, -25, 64, 50, 16); c.fill();
    c.beginPath(); c.arc(0, -25, 11.5, 0, TAU); c.fill();
    c.restore();
  }
}

function drawPlayer(c) {
  const p = S.player, gy = S.groundY;
  // two-stage soft contact shadow
  c.save();
  let sg = c.createRadialGradient(p.x, gy - 3, 2, p.x, gy - 3, 46);
  sg.addColorStop(0, 'rgba(0,0,0,.48)'); sg.addColorStop(0.55, 'rgba(0,0,0,.22)'); sg.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = sg;
  c.beginPath(); c.ellipse(p.x, gy - 3, 46, 12, 0, 0, TAU); c.fill();
  c.restore();
  // invulnerability blink
  let alpha = 1;
  if (S.mode === 'play' && S.invuln > 0) alpha = (Math.sin(S.t * 38) > 0) ? 0.32 : 1;
  const bob = S.mode === 'title' ? Math.sin(S.t * 2.1) * 3.2 : Math.sin(S.t * 6.5) * 1.1;
  const sc = S.mode === 'title' ? 1.14 : 1;
  const yAdj = S.mode === 'title' ? -29 * (sc - 1) : 0;
  c.save();
  c.globalAlpha = alpha;
  drawWallet(c, p.x, p.y + yAdj + bob, { tilt: p.tilt, squash: p.squash, face: p.face, boost: S.boost > 0, scale: sc });
  c.restore();
}

function drawShield(c) {
  if (S.mode !== 'play' || S.shield <= 0) return;
  const p = S.player;
  const blink = S.shield < 1 ? (0.5 + 0.5 * Math.abs(Math.sin(S.t * 14))) : 1;
  c.save();
  c.translate(p.x, p.y - 2);
  c.globalAlpha = blink;
  const r = 55;
  const g = c.createRadialGradient(0, 0, r * 0.55, 0, 0, r);
  g.addColorStop(0, 'rgba(90,210,255,.03)');
  g.addColorStop(0.8, 'rgba(90,210,255,.12)');
  g.addColorStop(1, 'rgba(140,235,255,.34)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(150,235,255,.92)'; c.lineWidth = 2.2;
  c.shadowColor = 'rgba(90,210,255,.9)'; c.shadowBlur = 16;
  c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
  c.shadowBlur = 0;
  c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 3; c.lineCap = 'round';
  c.beginPath(); c.arc(0, 0, r - 1.5, S.t * 2.2, S.t * 2.2 + 0.9); c.stroke();
  c.beginPath(); c.arc(0, 0, r - 1.5, S.t * 2.2 + Math.PI, S.t * 2.2 + Math.PI + 0.5); c.stroke();
  c.restore();
}

function drawObjects(c) {
  for (const o of S.objs) {
    if (o.dead) continue;
    const sp = SPR[o.key];
    if (!sp) continue;
    const pulse = o.isObs ? 1 : 1 + 0.035 * Math.sin(S.t * 5.2 + o.phase);
    const w = sp.w * pulse, h = sp.h * pulse;
    c.globalAlpha = clamp((o.y - 116) / 34, 0, 1);
    c.drawImage(sp.canvas, o.x - sp.cx * pulse, o.y - sp.cy * pulse, w, h);
  }
  c.globalAlpha = 1;
}

function addFloat(x, y, text, color, size, sub) {
  S.floats.push({ x: clamp(x, 56, S.W - 56), y: y, text: text, color: color || '#ffffff', size: size || 20, sub: !!sub, life: sub ? 1.0 : 0.95, max: sub ? 1.0 : 0.95 });
}
function drawFloats(c) {
  for (const f of S.floats) {
    const k = 1 - f.life / f.max;               // 0 → 1
    const alpha = k > 0.68 ? clamp((1 - k) / 0.32, 0, 1) : 1;
    let sc;
    if (k < 0.14) sc = 0.55 + (k / 0.14) * 0.62;
    else if (k < 0.32) sc = 1.17 - ((k - 0.14) / 0.18) * 0.17;
    else sc = 1;
    const ease = 1 - Math.pow(1 - k, 2.2);
    const y = f.y - ease * (f.sub ? 16 : 54);
    c.save();
    c.globalAlpha = alpha;
    c.translate(f.x, y); c.scale(sc, sc);
    c.font = '900 ' + f.size + 'px Pretendard, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineJoin = 'round';
    c.strokeStyle = 'rgba(6,8,26,.9)'; c.lineWidth = Math.max(3.5, f.size * 0.22);
    c.strokeText(f.text, 0, 0);
    c.fillStyle = f.color;
    c.fillText(f.text, 0, 0);
    c.restore();
  }
}

/* ---------- 파티클 ---------- */
function spawnBurst(x, y, rgb, n, speed, rgb2) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, sp = speed * (0.25 + Math.random() * 0.85);
    S.parts.push({
      kind: 'spark', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
      life: 0.35 + Math.random() * 0.4, max: 0.75, size: 1.6 + Math.random() * 2.4,
      color: Math.random() < 0.35 && rgb2 ? rgb2 : 'rgb(' + rgb + ')', grav: 260,
    });
  }
}
function spawnCoins(x, y, n) {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, sp = 120 + Math.random() * 190;
    S.parts.push({
      kind: 'coin', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0.55 + Math.random() * 0.35, max: 0.9, size: 3.2 + Math.random() * 2.6, grav: 520, color: '#ffd45e', rot: Math.random() * TAU, vr: 8 + Math.random() * 10,
    });
  }
}
function spawnRing(x, y, rgb) {
  S.parts.push({ kind: 'ring', x: x, y: y, r: 14, vr: 220, life: 0.42, max: 0.42, color: 'rgb(' + rgb + ')' });
}
function spawnDust(x, y, rgb) {
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, sp = 30 + Math.random() * 60;
    S.parts.push({ kind: 'spark', x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.3 + Math.random() * 0.2, max: 0.5, size: 1.4 + Math.random() * 1.6, color: 'rgb(' + rgb + ')', grav: 80 });
  }
}
function spawnConfetti() {
  const cols = ['#ffd45e', '#ff8fd8', '#6fe3ff', '#5ff0b4', '#ffffff', '#ffb86b'];
  for (let i = 0; i < 130; i++) {
    S.parts.push({
      kind: 'confetti', x: Math.random() * S.W, y: -20 - Math.random() * S.H * 0.45,
      vx: (Math.random() - 0.5) * 110, vy: 130 + Math.random() * 190, grav: 130,
      size: 4 + Math.random() * 5, color: cols[(Math.random() * cols.length) | 0],
      life: 3.0 + Math.random() * 1.4, max: 4.4, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 11,
    });
  }
}
function updateParticles(dt) {
  for (let i = S.parts.length - 1; i >= 0; i--) {
    const p = S.parts[i];
    p.life -= dt;
    if (p.kind === 'ring') { p.r += p.vr * dt; }
    else {
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += (p.grav || 0) * dt;
      const drag = Math.pow(0.12, dt);
      p.vx *= drag;
      if (p.kind === 'coin') p.vy *= Math.pow(0.5, dt);
      if (p.rot != null) p.rot += (p.vr || 0) * dt;
    }
    if (p.life <= 0) S.parts.splice(i, 1);
  }
  for (let i = S.floats.length - 1; i >= 0; i--) {
    S.floats[i].life -= dt;
    if (S.floats[i].life <= 0) S.floats.splice(i, 1);
  }
  for (let i = S.trail.length - 1; i >= 0; i--) {
    S.trail[i].life -= dt;
    if (S.trail[i].life <= 0) S.trail.splice(i, 1);
  }
}
function drawParticles(c) {
  for (const p of S.parts) {
    const a = clamp(p.life / p.max, 0, 1);
    if (p.kind === 'spark') {
      c.save();
      c.globalAlpha = a;
      c.strokeStyle = p.color; c.lineWidth = p.size; c.lineCap = 'round';
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028); c.stroke();
      c.restore();
    } else if (p.kind === 'coin') {
      c.save();
      c.globalAlpha = Math.min(1, a * 1.6);
      c.translate(p.x, p.y); c.rotate(p.rot);
      const cg = c.createLinearGradient(-p.size, 0, p.size, 0);
      cg.addColorStop(0, '#fff2b8'); cg.addColorStop(0.5, '#ffd45e'); cg.addColorStop(1, '#e08e0e');
      c.fillStyle = cg;
      c.beginPath(); c.ellipse(0, 0, p.size, p.size * Math.abs(Math.cos(p.rot)) * 0.7 + p.size * 0.3, 0, 0, TAU); c.fill();
      c.restore();
    } else if (p.kind === 'ring') {
      c.save();
      c.globalAlpha = a * 0.9;
      c.strokeStyle = p.color; c.lineWidth = 2.6;
      c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.stroke();
      c.restore();
    } else if (p.kind === 'confetti') {
      c.save();
      c.globalAlpha = Math.min(1, a * 1.5);
      c.translate(p.x, p.y); c.rotate(p.rot);
      c.fillStyle = p.color;
      c.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6);
      c.restore();
    }
  }
}

function drawAmbient(c, dt) {
  const W = S.W, H = S.H;
  // snow
  for (const f of S.snow) {
    f.y += f.sp * dt;
    f.ph += dt * 1.1;
    if (f.y > H + 6) { f.y = -6; f.x = Math.random() * W; }
    const x = f.x + Math.sin(f.ph) * f.dr * 0.4;
    c.fillStyle = (f.warm ? 'rgba(255,226,180,' : 'rgba(235,242,255,') + f.a.toFixed(2) + ')';
    c.beginPath(); c.arc(x, f.y, f.r, 0, TAU); c.fill();
  }
  // gold dust
  for (const m of S.motes) {
    m.y -= m.sp * dt;
    m.ph += dt * 1.6;
    if (m.y < S.horizonY - 40) { m.y = S.groundY - 20 - Math.random() * 60; m.x = Math.random() * W; }
    const tw = 0.45 + 0.55 * Math.abs(Math.sin(m.ph));
    c.save(); c.globalAlpha = m.a * tw;
    c.fillStyle = '#ffd98a';
    c.beginPath(); c.arc(m.x + Math.sin(m.ph) * 8, m.y, m.r, 0, TAU); c.fill();
    c.restore();
  }
}

function drawGrade(c) {
  const W = S.W, H = S.H;
  // color grading
  c.save();
  c.globalCompositeOperation = 'soft-light';
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(70,90,220,.30)');
  g.addColorStop(0.5, 'rgba(40,30,110,.10)');
  g.addColorStop(1, 'rgba(255,140,60,.28)');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.restore();
  // top shade (HUD legibility)
  const tg = c.createLinearGradient(0, 0, 0, 150);
  tg.addColorStop(0, 'rgba(3,5,20,.5)'); tg.addColorStop(1, 'rgba(3,5,20,0)');
  c.fillStyle = tg; c.fillRect(0, 0, W, 150);
  // film grain
  if (noisePattern) {
    c.save();
    c.globalAlpha = 0.06; c.globalCompositeOperation = 'overlay';
    const ox = ((S.t * 97) % 160) | 0, oy = ((S.t * 61) % 160) | 0;
    c.translate(-ox, -oy);
    c.fillStyle = noisePattern;
    c.fillRect(0, 0, W + 160, H + 160);
    c.restore();
  }
  // hit flash
  if (S.flash > 0.012) {
    c.fillStyle = 'rgba(' + S.flashColor + ',' + (S.flash * 0.75).toFixed(3) + ')';
    c.fillRect(0, 0, W, H);
  }
}

/* ============================================================
   렌더
   ============================================================ */
function render() {
  const c = ctx, W = S.W, H = S.H, pad = 40;
  c.save();
  if (S.shake > 0.05) c.translate((Math.random() - 0.5) * S.shake, (Math.random() - 0.5) * S.shake * 0.7);
  // sky
  c.drawImage(LAY.sky.canvas, 0, 0, W, H);
  drawTwinkles(c);
  drawRays(c);
  // city parallax
  const par = clamp((S.player.x - W / 2) / (W / 2), -1, 1);
  c.drawImage(LAY.far.canvas, -pad - par * 6, 0, W + pad * 2, H);
  drawHaze(c);
  c.drawImage(LAY.mid.canvas, -pad - par * 12, 0, W + pad * 2, H);
  // blimp
  drawBlimp(c);
  // ground
  c.drawImage(LAY.ground.canvas, 0, 0, W, H);
  // game objects
  drawObjects(c);
  // player
  drawTrail(c);
  drawPlayer(c);
  drawShield(c);
  // particles & texts
  drawParticles(c);
  drawFloats(c);
  // overlays
  drawGrade(c);
  c.restore();
  // ambient (above grade for crisp snow)
  drawAmbient(c, S._ambientDt || 0);
}

/* ============================================================
   게임 로직
   ============================================================ */
function resetPlay() {
  S.elapsed = 0; S.prog = 0; S.lives = START_LIVES;
  S.boost = 0; S.shield = 0; S.invuln = 0;
  S.combo = 0; S.comboT = 0; S.maxCombo = 0;
  S.nearMiss = 0; S.itemsGot = 0; S.obsDodged = 0;
  S.counts = { salary: 0, gift: 0, coupon: 0, lotto: 0, quiz: 0 };
  S.objs.length = 0; S.trail.length = 0; S.floats.length = 0; S.parts.length = 0;
  S.spawnT = 0.62; S.lastX = -999; S.lastWasObs = false;
  S.shake = 0; S.hitstop = 0; S.flash = 0; S.flashColor = '255,80,80';
  S.overT = 0; S.win = false; S.result = null;
  const p = S.player;
  p.x = S.W / 2; p.targetX = S.W / 2; p.vx = 0; p.tilt = 0; p.squash = 0; p.face = 'idle'; p.faceT = 0;
  lastHudDate = '';
  updateHud(true);
}

function startGame() {
  Audio_.unlock();
  resultScreen.classList.remove('show');
  resultScreen.setAttribute('aria-hidden', 'true');
  titleScreen.classList.add('hidden');
  resetPlay();
  S.mode = 'play';
  hud.classList.remove('hidden');
  yearTrack.classList.add('on');
  // 라운드 시작마다 비행선이 하늘에 다시 진입
  blimp.x = S.W * 0.70; blimp.dir = -1; blimp.wait = 0; blimp.speed = 24; blimp.idx = (blimp.idx + 1) % CHANNELS.length; blimp.idxT = 0;
  Audio_.sfx('click');
}

function getBestSafe() { return getBest(); }

function determineType(days) {
  if (days >= 365) return { name: '전설의 흑자 인생', ico: '👑', desc: '2028년 입성! 내 통장은 살아남았다' };
  if (days >= 240) return { name: '철벽 존버왕', ico: '🛡️', desc: '고지서가 쏟아져도 끄떡없는 통장 수호자' };
  const c = S.counts;
  const deal = c.coupon + c.gift + c.quiz;
  const total = S.itemsGot || 1;
  if (S.nearMiss >= 6) return { name: '물가 파도타기', ico: '🌊', desc: '고지서 사이를 춤추듯 빠져나간 스위퍼' };
  if (deal >= 4 && deal / total >= 0.5) return { name: '쿠폰 사냥꾼', ico: '🎯', desc: '할인과 경품은 절대 못 지나치는 알뜰 달인' };
  if (days >= 120) return { name: '월급 지킴이', ico: '💪', desc: '월급날까지 든든하게 지켜낸 방어력' };
  return { name: '현실파 방어러', ico: '🧱', desc: '오늘도 고지서를 피해 한 걸음 전진' };
}

function endGame(win) {
  if (S.mode !== 'play') return;
  S.mode = 'over'; S.win = !!win; S.overT = 0;
  const days = win ? 365 : clamp(Math.floor(S.prog) + 1, 1, 365);
  const dateStr = dateFromDay(days);
  const type = determineType(days);
  const prevBest = getBestSafe();
  const isNew = days > prevBest;
  const best = Math.max(prevBest, days);
  if (isNew) setBest(best);
  S.result = {
    days: days, dateStr: dateStr, win: !!win, type: type, best: best, prevBest: prevBest, isNew: isNew,
    counts: Object.assign({}, S.counts), itemsGot: S.itemsGot, obsDodged: S.obsDodged, maxCombo: S.maxCombo,
  };
  if (win) {
    spawnConfetti();
    spawnRing(S.player.x, S.player.y, '255,220,130');
    Audio_.sfx('record');
  } else {
    S.shake = Math.max(S.shake, 13);
    spawnRing(S.player.x, S.player.y, '255,90,100');
    Audio_.sfx('over');
  }
  clearTimeout(showResultTimer);
  showResultTimer = setTimeout(() => { if (S.mode === 'over' && S.result) showResult(); }, win ? 1000 : 680);
}
let showResultTimer = 0;

function showResult() {
  const r = S.result;
  if (!r) return;
  resLabel.textContent = r.win ? '2027년 내 통장 생존일 · 365일 완주' : '2027년 내 통장 생존일';
  resDate.textContent = r.win ? '2028년 입성!' : r.dateStr;
  resDate.classList.toggle('win', r.win);
  resTypeIco.textContent = r.type.ico;
  resTypeName.textContent = r.type.name;
  resTypeDesc.textContent = r.type.desc;
  resBestVal.textContent = dateFromDay(r.best);
  resNew.classList.toggle('hidden', !r.isNew);
  resMeta.textContent = '아이템 ' + r.itemsGot + '개 수집 · 고지서 ' + r.obsDodged + '장 회피';
  // 결과 화면을 깔끔하게 — 남은 오브젝트는 정리
  S.objs.length = 0;
  S.trail.length = 0;
  S.floats.length = 0;
  S.player.squash = 0; S.player.tilt = 0; S.player.face = 'idle';
  resultScreen.classList.add('show');
  resultScreen.setAttribute('aria-hidden', 'false');
  resultScreen.scrollTop = 0;
  hud.classList.add('hidden');
  yearTrack.classList.remove('on');
  if (r.isNew) Audio_.sfx('record');
}

function updateHud(force) {
  const dayStr = dateFromDay(Math.min(YEAR_DAYS, Math.floor(S.prog) + 1));
  if (force || dayStr !== lastHudDate) {
    hudDate.textContent = dayStr;
    lastHudDate = dayStr;
  }
  yearFill.style.width = clamp(S.prog / YEAR_DAYS * 100, 0, 100).toFixed(1) + '%';
  for (let i = 0; i < hudLives.length; i++) hudLives[i].classList.toggle('off', i >= S.lives);
  if (S.shield > 0) { chipShield.classList.add('on'); chipShieldT.textContent = S.shield.toFixed(1); }
  else chipShield.classList.remove('on');
  if (S.boost > 0) { chipBoost.classList.add('on'); chipBoostT.textContent = S.boost.toFixed(1); }
  else chipBoost.classList.remove('on');
}

function spawn() {
  const ramp = clamp(S.elapsed / 55, 0, 1);
  const isObs = Math.random() < (0.56 + 0.14 * ramp);
  const key = isObs ? OBS_KEYS[(Math.random() * OBS_KEYS.length) | 0] : weightedPick(ITEM_WEIGHTS);
  const margin = 44;
  let x = margin + Math.random() * (S.W - margin * 2);
  if (isObs && S.lastWasObs && Math.abs(x - S.lastX) < 88) {
    x = clamp(x + (x < S.W / 2 ? 92 : -92), margin, S.W - margin);
  }
  if (!isObs && S.lastWasObs && Math.abs(x - S.lastX) < 44 && Math.random() < 0.75) {
    x = clamp(x + (x < S.W / 2 ? 76 : -76), margin, S.W - margin);
  }
  const vy = 190 + ramp * 158 + Math.random() * 26;
  S.objs.push({
    key: key, def: isObs ? OBS_DEFS[key] : ITEM_DEFS[key], isObs: isObs, x: x, y: 122, vy: vy,
    phase: Math.random() * TAU, dead: false, passed: false,
  });
  S.lastX = x; S.lastWasObs = isObs;
}

function onCollect(o) {
  const p = S.player;
  o.dead = true;
  S.combo = S.comboT > 0 ? S.combo + 1 : 1;
  S.comboT = 2.4;
  if (S.combo > S.maxCombo) S.maxCombo = S.combo;
  const comboBonus = S.combo >= 2 ? Math.min(S.combo - 1, 3) : 0;
  const gain = Math.round(o.def.days) + comboBonus;
  S.prog = Math.min(YEAR_DAYS, S.prog + gain);
  S.counts[o.key]++; S.itemsGot++;
  S.lastCollectAt = S.elapsed;
  p.squash = Math.max(p.squash, 0.22);
  p.face = 'happy'; p.faceT = 0.28;
  let effText = '', effColor = '#ffffff';
  if (o.def.effect === 'shield') { S.shield = Math.max(S.shield, 4.5); effText = '실드 장착!'; effColor = '#9fe8ff'; }
  if (o.def.effect === 'boost') { S.boost = Math.max(S.boost, 5.0); effText = '2배 부스트!'; effColor = '#ffe27a'; }
  spawnBurst(o.x, o.y, o.def.glow, 14, 210, '#ffffff');
  if (o.key === 'salary') spawnCoins(o.x, o.y, 7);
  addFloat(o.x, o.y - 42, '+' + gain + '일', o.key === 'salary' ? '#ffe27a' : '#ffffff', 21, false);
  if (effText) addFloat(o.x, o.y - 6, effText, effColor, 15, true);
  else if (S.combo >= 3) addFloat(o.x, o.y - 6, S.combo + '콤보!', '#ffe9a8', 14, true);
  S.flash = Math.max(S.flash, 0.10); S.flashColor = o.def.glow;
  Audio_.sfx(o.def.effect || (o.key === 'salary' ? 'coin' : 'pick'));
  if (S.prog >= YEAR_DAYS) endGame(true);
}

function onHitObstacle(o) {
  const p = S.player;
  o.dead = true;
  if (S.shield > 0) {
    S.shield = 0; S.invuln = 0.7;
    spawnRing(p.x, p.y, '120,220,255');
    spawnBurst(o.x, o.y, '120,220,255', 18, 250, '#ffffff');
    addFloat(o.x, o.y - 26, '실드 방어!', '#9fe8ff', 17, true);
    S.shake = Math.max(S.shake, 7); S.hitstop = 0.05;
    Audio_.sfx('shieldBreak');
    return;
  }
  S.lives--; S.invuln = 1.5; S.combo = 0;
  p.face = 'hurt'; p.faceT = 0.7; p.squash = -0.12;
  S.shake = 13; S.hitstop = 0.085; S.flash = 0.56; S.flashColor = '255,70,80';
  spawnBurst(o.x, o.y, '255,110,110', 16, 250, '#ffd0c0');
  spawnRing(p.x, p.y, '255,90,100');
  addFloat(clamp(p.x, 70, S.W - 70), p.y - 58, o.def.name, '#ff9aa2', 15, true);
  Audio_.sfx('hit');
  if (S.lives <= 0) endGame(false);
}

function updatePlay(dt) {
  if (S.hitstop > 0) { S.hitstop -= dt; return; }
  S.elapsed += dt;
  const ramp = clamp(S.elapsed / 65, 0, 1);
  // day progress (boost ×2 on time flow)
  S.prog += dt * BASE_RATE * (S.boost > 0 ? 2 : 1);
  if (S.prog >= YEAR_DAYS) { S.prog = YEAR_DAYS; endGame(true); return; }
  S.boost = Math.max(0, S.boost - dt);
  S.shield = Math.max(0, S.shield - dt);
  S.invuln = Math.max(0, S.invuln - dt);
  if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 0; }

  // player
  const p = S.player;
  if (keys.left) p.targetX -= 620 * dt;
  if (keys.right) p.targetX += 620 * dt;
  p.targetX = clamp(p.targetX, 36, S.W - 36);
  const k = 1 - Math.exp(-dt * 16);
  const nx = p.x + (p.targetX - p.x) * k;
  p.vx = (nx - p.x) / Math.max(dt, 0.001);
  p.x = nx;
  p.tilt += (clamp(p.vx * 0.00042, -0.22, 0.22) - p.tilt) * Math.min(1, dt * 12);
  p.squash *= Math.exp(-dt * 9);
  if (p.faceT > 0) { p.faceT -= dt; if (p.faceT <= 0) p.face = 'idle'; }

  // motion trail (speed / boost / combo)
  const speed = Math.abs(p.vx);
  if ((speed > 230 || S.boost > 0) && S.trail.length < 16) {
    S.trail.push({ x: p.x, y: p.y + Math.sin(S.t * 6.5) * 1.1, tilt: p.tilt, scale: 1, boost: S.boost > 0, life: GHOST_LIFE });
  }

  // spawn
  S.spawnT -= dt;
  if (S.spawnT <= 0) {
    spawn();
    S.spawnT = (0.68 - 0.30 * ramp) * (0.86 + Math.random() * 0.28);
  }

  // objects
  for (const o of S.objs) {
    if (o.dead) continue;
    o.y += o.vy * dt;
    const dx = o.x - p.x, dy = o.y - (p.y - 2);
    const hitR = o.isObs ? 45 : 49;
    if (dx * dx + dy * dy < hitR * hitR) {
      if (o.isObs) {
        if (S.invuln <= 0) { onHitObstacle(o); if (S.mode !== 'play') return; }
        else { o.passed = true; o.dead = true; S.obsDodged++; }
      } else {
        onCollect(o);
        if (S.mode !== 'play') return;
      }
    }
    if (!o.dead && o.isObs && !o.passed && o.y > p.y + 44) {
      o.passed = true; S.obsDodged++;
      if (Math.abs(o.x - p.x) < 58) S.nearMiss++;
    }
    if (o.y > S.groundY + 26) {
      o.dead = true;
      spawnDust(o.x, S.groundY - 4, o.isObs ? '255,120,120' : '255,220,150');
    }
  }
  // sweep
  if (S.objs.length && S.objs.some(o => o.dead)) S.objs = S.objs.filter(o => !o.dead);
}

/* ---------- 스냅샷 (검증용) ---------- */
function snapshot() {
  return {
    mode: S.mode, W: S.W, H: S.H, elapsed: S.elapsed, prog: S.prog,
    days: Math.min(YEAR_DAYS, Math.floor(S.prog) + 1), lives: S.lives,
    shield: S.shield, boost: S.boost, invuln: S.invuln, combo: S.combo,
    px: S.player.x, py: S.player.y, groundY: S.groundY,
    objs: S.objs.filter(o => !o.dead).map(o => ({ key: o.key, isObs: o.isObs, x: o.x, y: o.y, vy: o.vy })),
    result: S.result ? { days: S.result.days, dateStr: S.result.dateStr, win: S.result.win, typeName: S.result.type.name, isNew: S.result.isNew, best: S.result.best } : null,
    resultShown: resultScreen.classList.contains('show'),
    floats: S.floats.length, parts: S.parts.length,
    sinceCollect: S.elapsed - S.lastCollectAt,
    blimpX: blimp.x, blimpWait: blimp.wait,
    best: getBest(),
  };
}

/* ============================================================
   공유 · 카드
   ============================================================ */
function buildShareText(r) {
  const line = r.win ? '내 통장 생존일: 2028년 입성! (' + r.type.name + ')' : '내 통장 생존일: ' + r.dateStr + ' (' + r.type.name + ')';
  return '🧾 2027 내 통장 생존기\n' + line + '\n너는 몇 월까지 버틸 수 있어?\n👉 ' + GAME_URL;
}
function legacyCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly', '');
  ta.style.position = 'fixed'; ta.style.left = '-999px'; ta.style.top = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } catch (e) {}
  ta.remove();
}
function copyText(text) {
  const done = () => toast('공유 문구가 복사됐어요! 친구에게 붙여넣어 보세요');
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(done).catch(() => { legacyCopy(text); done(); });
  } else { legacyCopy(text); done(); }
}
async function onShare() {
  const r = S.result;
  if (!r) return;
  Audio_.sfx('click');
  const text = buildShareText(r);
  if (navigator.share) {
    try {
      await navigator.share({ title: '2027 내 통장 생존기', text: text, url: GAME_URL });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
  }
  copyText(text);
}

/* ---------- 공유 카드 (1080 × 1350) ---------- */
function paintCardBackdrop(c, W, H, HZ, gy, k) {
  // sky
  let g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#03051a'); g.addColorStop(0.22, '#0a0f38'); g.addColorStop(0.44, '#191a5e');
  g.addColorStop(0.58, '#3a2470'); g.addColorStop(0.68, '#7c3170'); g.addColorStop(0.74, '#d9575a');
  g.addColorStop(0.79, '#ff8a4a'); g.addColorStop(0.84, '#ffb35c'); g.addColorStop(1, '#1b1030');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  const sx = W * 0.5, sy = HZ - 6;
  let rg = c.createRadialGradient(sx, sy, 0, sx, sy, W * 0.72);
  rg.addColorStop(0, 'rgba(255,236,190,.9)'); rg.addColorStop(0.12, 'rgba(255,200,120,.58)');
  rg.addColorStop(0.34, 'rgba(255,125,80,.26)'); rg.addColorStop(0.65, 'rgba(160,60,110,.10)'); rg.addColorStop(1, 'rgba(40,20,90,0)');
  c.fillStyle = rg; c.fillRect(0, 0, W, H);
  // rays
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const ang = -Math.PI / 2 + (i - 3) * 0.30 + 0.06 * Math.sin(i * 1.7);
    const hw = 0.06 + 0.035 * ((i * 7) % 3);
    const len = H * 0.95;
    const x1 = sx + Math.cos(ang - hw) * len, y1 = sy + Math.sin(ang - hw) * len;
    const x2 = sx + Math.cos(ang + hw) * len, y2 = sy + Math.sin(ang + hw) * len;
    const lg = c.createLinearGradient(sx, sy, sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
    lg.addColorStop(0, 'rgba(255,214,150,.20)'); lg.addColorStop(0.5, 'rgba(255,160,110,.08)'); lg.addColorStop(1, 'rgba(255,120,90,0)');
    c.fillStyle = lg; c.beginPath(); c.moveTo(sx, sy); c.lineTo(x1, y1); c.lineTo(x2, y2); c.closePath(); c.fill();
  }
  c.restore();
  const rng = mulberry32(2027);
  // stars
  for (let i = 0; i < 150; i++) {
    const x = rng() * W, y = rng() * H * 0.46, r = 0.8 + rng() * 2.0, a = 0.2 + rng() * 0.6;
    c.fillStyle = 'rgba(230,236,255,' + a.toFixed(2) + ')';
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  // city layers
  paintCardCity(c, W, H, HZ + 6 * k, {
    minW: 34 * k, maxW: 84 * k, minH: 60 * k, maxH: 230 * k, pow: 1.7, seed: 11,
    body: ['#1d2160', '#151a4e', '#10143c'], rim: 0.5, winW: 4, winH: 5, gapX: 6, gapY: 8, winProb: 0.32, winA: 0.5,
    winCols: ['255,206,130', '255,206,130', '140,220,255'], neon: false, antenna: 0.25, gapMin: 3, gapMax: 10,
  });
  paintCardCity(c, W, H, HZ + 40 * k, {
    minW: 60 * k, maxW: 130 * k, minH: 130 * k, maxH: 420 * k, pow: 1.9, seed: 29,
    body: ['#0c1034', '#0a0c2a', '#070819'], rim: 0.5, winW: 6, winH: 7, gapX: 9, gapY: 12, winProb: 0.22, winA: 0.75,
    winCols: ['255,206,130', '140,220,255', '255,140,210'], neon: true, antenna: 0.35, gapMin: 4, gapMax: 14,
  });
  // ground platform
  let gg = c.createLinearGradient(0, gy, 0, H);
  gg.addColorStop(0, '#12173f'); gg.addColorStop(0.3, '#0a0d28'); gg.addColorStop(1, '#030410');
  c.fillStyle = gg; c.fillRect(0, gy, W, H - gy);
  const tg = c.createLinearGradient(0, 0, W, 0);
  tg.addColorStop(0, 'rgba(255,150,110,0)'); tg.addColorStop(0.25, 'rgba(255,170,120,.5)');
  tg.addColorStop(0.5, 'rgba(255,220,150,.95)'); tg.addColorStop(0.75, 'rgba(255,150,190,.5)'); tg.addColorStop(1, 'rgba(120,200,255,0)');
  c.fillStyle = tg; c.fillRect(0, gy, W, 3);
  // snow
  for (let i = 0; i < 90; i++) {
    const x = rng() * W, y = rng() * H, r = (1 + rng() * 2.6) * k;
    c.fillStyle = 'rgba(255,255,255,' + (0.06 + rng() * 0.2).toFixed(2) + ')';
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  // color grade
  c.save(); c.globalCompositeOperation = 'soft-light';
  let cg = c.createLinearGradient(0, 0, 0, H);
  cg.addColorStop(0, 'rgba(70,90,220,.28)'); cg.addColorStop(0.55, 'rgba(40,30,110,.08)'); cg.addColorStop(1, 'rgba(255,140,60,.24)');
  c.fillStyle = cg; c.fillRect(0, 0, W, H); c.restore();
  // vignette
  let vg = c.createRadialGradient(W / 2, H * 0.46, H * 0.25, W / 2, H * 0.5, H * 0.78);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(0.7, 'rgba(0,0,0,.18)'); vg.addColorStop(1, 'rgba(2,3,12,.7)');
  c.fillStyle = vg; c.fillRect(0, 0, W, H);
  // grain
  try {
    c.save(); c.globalAlpha = 0.09; c.globalCompositeOperation = 'overlay';
    c.fillStyle = c.createPattern(getNoiseCanvas(), 'repeat'); c.fillRect(0, 0, W, H); c.restore();
  } catch (e) {}
}

function paintCardCity(c, W, H, base, o) {
  const rng = mulberry32(o.seed);
  const k = o.minW / (o.seed === 11 ? 34 : 60);
  let x = -10 + rng() * 20;
  while (x < W + 10) {
    const bw = o.minW + rng() * (o.maxW - o.minW);
    const bh = o.minH + Math.pow(rng(), o.pow) * (o.maxH - o.minH);
    const top = base - bh;
    const g = c.createLinearGradient(0, top, 0, H);
    g.addColorStop(0, o.body[0]); g.addColorStop(0.6, o.body[1]); g.addColorStop(1, o.body[2]);
    c.fillStyle = g; c.fillRect(x, top, bw, H - top);
    c.fillStyle = 'rgba(255,196,138,' + o.rim + ')'; c.fillRect(x, top, bw, 2.4 * k);
    if (rng() < 0.3) {
      const rw = bw * (0.25 + rng() * 0.25), rh = (6 + rng() * 10) * k;
      c.fillStyle = o.body[0]; c.fillRect(x + bw * 0.2, top - rh, rw, rh);
      c.fillStyle = 'rgba(255,196,138,' + (o.rim * 0.7) + ')'; c.fillRect(x + bw * 0.2, top - rh, rw, 1.8 * k);
    }
    if (bh > o.minH * 1.6 && rng() < o.antenna) {
      const ax = x + bw * 0.5;
      c.fillStyle = o.body[0]; c.fillRect(ax - 1.2 * k, top - 34 * k, 2.4 * k, 34 * k);
      c.fillStyle = 'rgba(255,90,90,.95)'; c.beginPath(); c.arc(ax, top - 36 * k, 3.4 * k, 0, TAU); c.fill();
    }
    const cols = Math.floor((bw - 12 * k + o.gapX) / (o.winW + o.gapX));
    const rows = Math.floor((bh - 14 * k + o.gapY) / (o.winH + o.gapY));
    const padX = (bw - (cols * o.winW + (cols - 1) * o.gapX)) / 2;
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++) {
        if (rng() > o.winProb) continue;
        const wx = x + padX + q * (o.winW + o.gapX), wy = top + 9 * k + r * (o.winH + o.gapY);
        if (wy > base + 6) continue;
        const col = o.winCols[(rng() * o.winCols.length) | 0];
        c.fillStyle = 'rgba(' + col + ',' + (o.winA * (0.45 + rng() * 0.55)).toFixed(2) + ')';
        c.fillRect(wx, wy, o.winW, o.winH);
      }
    }
    if (o.neon && rng() < 0.44) {
      const colors = ['#57dcff', '#ff6ed0', '#ffd45e', '#5ff0b4'];
      const nc = colors[(rng() * colors.length) | 0];
      c.save(); c.shadowColor = nc; c.shadowBlur = 22 * k; c.fillStyle = nc;
      if (rng() < 0.55) { const sw = bw * (0.45 + rng() * 0.3), sh = 6 * k; rr(c, x + (bw - sw) / 2, top + 18 * k + rng() * 40 * k, sw, sh, 3 * k); c.fill(); }
      else { const sh = Math.min(64 * k, bh * 0.3); rr(c, x + bw - 14 * k, top + 16 * k, 6 * k, sh, 3 * k); c.fill(); }
      c.restore();
    }
    x += bw + (o.gapMin * k + rng() * (o.gapMax - o.gapMin) * k);
  }
}

function buildCardCanvas(r) {
  const W = 1080, H = 1350, k = 1;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  paintCardBackdrop(c, W, H, 950, 1214, k);
  // readability shade
  let dk = c.createLinearGradient(0, 0, 0, H);
  dk.addColorStop(0, 'rgba(4,6,22,.44)'); dk.addColorStop(0.42, 'rgba(4,6,22,.22)');
  dk.addColorStop(0.72, 'rgba(4,6,22,.10)'); dk.addColorStop(1, 'rgba(4,6,22,.46)');
  c.fillStyle = dk; c.fillRect(0, 0, W, H);
  // soft scrim behind text block (keeps edges vivid)
  c.save();
  c.translate(W / 2, 450); c.scale(1, 1.05);
  let sc = c.createRadialGradient(0, 0, 60, 0, 0, 600);
  sc.addColorStop(0, 'rgba(4,6,24,.52)'); sc.addColorStop(0.62, 'rgba(4,6,24,.34)'); sc.addColorStop(1, 'rgba(4,6,24,0)');
  c.fillStyle = sc; c.beginPath(); c.arc(0, 0, 600, 0, TAU); c.fill();
  c.restore();
  // band scrim behind type / desc / stats
  let band = c.createLinearGradient(0, 560, 0, 920);
  band.addColorStop(0, 'rgba(4,6,24,0)'); band.addColorStop(0.28, 'rgba(4,6,24,.46)');
  band.addColorStop(0.72, 'rgba(4,6,24,.46)'); band.addColorStop(1, 'rgba(4,6,24,0)');
  c.fillStyle = band; c.fillRect(0, 560, W, 360);
  // frame
  const fg = c.createLinearGradient(34, 34, W - 34, H - 34);
  fg.addColorStop(0, 'rgba(255,230,160,.85)'); fg.addColorStop(0.5, 'rgba(255,190,90,.32)'); fg.addColorStop(1, 'rgba(255,230,160,.75)');
  rr(c, 34, 34, W - 68, H - 68, 54); c.strokeStyle = fg; c.lineWidth = 3; c.stroke();
  rr(c, 50, 50, W - 100, H - 100, 42); c.strokeStyle = 'rgba(255,255,255,.10)'; c.lineWidth = 1.5; c.stroke();

  c.textAlign = 'center'; c.textBaseline = 'middle';
  const FONT = 'Pretendard, -apple-system, sans-serif';
  // eyebrow
  c.save(); c.font = '700 30px ' + FONT; c.fillStyle = '#ffd98a';
  if ('letterSpacing' in c) c.letterSpacing = '6px';
  c.fillText('2027 연말 생존 아케이드', W / 2, 132); c.restore();
  // title
  c.save(); c.font = '800 66px ' + FONT; c.fillStyle = '#ffffff';
  c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 24; c.shadowOffsetY = 4;
  c.fillText('2027 내 통장 생존기', W / 2, 214); c.restore();
  // label
  c.save(); c.font = '600 38px ' + FONT; c.fillStyle = 'rgba(226,234,255,.82)';
  c.fillText(r.win ? '2027년 내 통장 생존일 · 365일 완주' : '2027년 내 통장 생존일', W / 2, 318); c.restore();
  // date
  c.save();
  const dg = c.createLinearGradient(0, 380, 0, 590);
  dg.addColorStop(0, '#fffbe6'); dg.addColorStop(0.38, '#ffe07a'); dg.addColorStop(0.66, '#ffbe3d'); dg.addColorStop(1, '#ff8c1f');
  c.font = '900 ' + (r.win ? 128 : 186) + 'px ' + FONT;
  c.fillStyle = dg; c.shadowColor = 'rgba(255,178,60,.5)'; c.shadowBlur = 48; c.shadowOffsetY = 0;
  c.fillText(r.win ? '2028년 입성!' : r.dateStr, W / 2, 482);
  c.restore();
  // type pill
  c.save();
  c.font = '800 52px ' + FONT;
  const icoW = 62, tw = c.measureText(r.type.name).width;
  const pw = tw + icoW + 10 + 42 + 46, ph = 104;
  const px = W / 2 - pw / 2, py = 600;
  c.shadowColor = 'rgba(255,180,60,.3)'; c.shadowBlur = 30;
  rr(c, px, py, pw, ph, ph / 2); c.fillStyle = 'rgba(255,200,90,.14)'; c.fill();
  c.shadowBlur = 0; c.strokeStyle = 'rgba(255,214,110,.7)'; c.lineWidth = 2.5; rr(c, px, py, pw, ph, ph / 2); c.stroke();
  c.textAlign = 'left'; c.fillStyle = '#ffe9b8';
  c.font = '46px ' + FONT; c.fillText(r.type.ico, px + 42, py + ph / 2 + 2);
  c.font = '800 52px ' + FONT; c.fillText(r.type.name, px + 42 + icoW + 10, py + ph / 2 + 3);
  c.restore();
  // desc
  c.save(); c.font = '500 36px ' + FONT; c.fillStyle = 'rgba(232,238,255,.88)'; c.fillText(r.type.desc, W / 2, 768); c.restore();
  // stats
  c.save(); c.font = '600 32px ' + FONT; c.fillStyle = 'rgba(214,224,255,.74)';
  c.fillText('최고 기록 ' + dateFromDay(r.best) + '  ·  아이템 ' + r.itemsGot + '개 수집', W / 2, 838);
  c.restore();
  // mascot + mini ledge
  c.save();
  const lgx = W / 2 - 230, lgy = 1108;
  let lgg = c.createLinearGradient(lgx, 0, lgx + 460, 0);
  lgg.addColorStop(0, 'rgba(255,150,110,0)'); lgg.addColorStop(0.5, 'rgba(255,220,150,.9)'); lgg.addColorStop(1, 'rgba(120,200,255,0)');
  c.fillStyle = lgg; c.fillRect(lgx, lgy, 460, 3);
  let wg = c.createRadialGradient(W / 2, 1010, 10, W / 2, 1010, 230);
  wg.addColorStop(0, 'rgba(255,190,90,.30)'); wg.addColorStop(1, 'rgba(255,160,60,0)');
  c.fillStyle = wg; c.beginPath(); c.arc(W / 2, 1010, 230, 0, TAU); c.fill();
  drawWallet(c, W / 2, 1018, { scale: 3.1, tilt: 0, squash: 0, face: 'idle', boost: false });
  c.restore();
  // CTA + URL
  c.save();
  c.font = '900 42px ' + FONT; c.fillStyle = '#ffe07a'; c.shadowColor = 'rgba(255,178,60,.55)'; c.shadowBlur = 22;
  c.fillText('나도 도전하기 →', W / 2, 1168); c.restore();
  c.save(); c.font = '600 28px ' + FONT; c.fillStyle = 'rgba(224,232,255,.78)';
  const urlTxt = 'primefinderno1-design.github.io/today-giveaway-data/wallet-2027-game';
  let ufs = 28;
  while (c.measureText(urlTxt).width > 860 && ufs > 17) { ufs -= 1; c.font = '600 ' + ufs + 'px ' + FONT; }
  c.fillText(urlTxt, W / 2, 1230); c.restore();
  return cv;
}

function downloadCard() {
  const r = S.result;
  if (!r) return;
  Audio_.sfx('click');
  const cv = buildCardCanvas(r);
  const save = (blob) => {
    if (!blob) { toast('카드 저장에 실패했어요'); return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'wallet2027_생존카드.png';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast('공유 카드를 저장했어요!');
  };
  if (cv.toBlob) cv.toBlob(save, 'image/png');
  else { const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = 'wallet2027_생존카드.png'; a.click(); toast('공유 카드를 저장했어요!'); }
}

/* ---------- OG 이미지 (1200 × 630) ---------- */
function buildOgCanvas() {
  const W = 1200, H = 630, k = W / 1080;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  paintCardBackdrop(c, W, H, 470, 520, k);
  let dk = c.createLinearGradient(0, 0, 0, H);
  dk.addColorStop(0, 'rgba(4,6,22,.55)'); dk.addColorStop(0.55, 'rgba(4,6,22,.26)'); dk.addColorStop(1, 'rgba(4,6,22,.55)');
  c.fillStyle = dk; c.fillRect(0, 0, W, H);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const FONT = 'Pretendard, -apple-system, sans-serif';
  c.save(); c.font = '700 28px ' + FONT; c.fillStyle = '#ffd98a';
  if ('letterSpacing' in c) c.letterSpacing = '6px';
  c.fillText('2027 연말 생존 아케이드', W / 2, 128); c.restore();
  c.save();
  const g = c.createLinearGradient(0, 170, 0, 360);
  g.addColorStop(0, '#fffbe6'); g.addColorStop(0.4, '#ffe07a'); g.addColorStop(0.75, '#ffbe3d'); g.addColorStop(1, '#ff8c1f');
  c.font = '900 120px ' + FONT; c.fillStyle = g;
  c.shadowColor = 'rgba(255,178,60,.5)'; c.shadowBlur = 40;
  c.fillText('2027 내 통장 생존기', W / 2, 258);
  c.restore();
  c.save(); c.font = '600 40px ' + FONT; c.fillStyle = 'rgba(232,238,255,.9)';
  c.fillText('고지서를 피하고 월급을 지켜라! 30초 생존 아케이드', W / 2, 380); c.restore();
  // wallet mascot left bottom
  c.save();
  let wg = c.createRadialGradient(210, 520, 10, 210, 520, 190);
  wg.addColorStop(0, 'rgba(255,190,90,.32)'); wg.addColorStop(1, 'rgba(255,160,60,0)');
  c.fillStyle = wg; c.beginPath(); c.arc(210, 520, 190, 0, TAU); c.fill();
  drawWallet(c, 210, 512, { scale: 2.3, tilt: 0, squash: 0, face: 'happy', boost: false });
  c.restore();
  // CTA pill right
  c.save();
  c.font = '900 44px ' + FONT;
  const txt = '지금 도전하기 →', tw = c.measureText(txt).width;
  const pw = tw + 96, ph = 92, px = W - 90 - pw, py = 470;
  c.shadowColor = 'rgba(255,160,40,.45)'; c.shadowBlur = 34;
  rr(c, px, py, pw, ph, 46); c.fillStyle = '#ffc94d'; c.fill();
  c.shadowBlur = 0; c.fillStyle = '#2b1500'; c.textAlign = 'center';
  c.fillText(txt, px + pw / 2, py + ph / 2 + 3);
  c.restore();
  return cv;
}

/* ============================================================
   입력
   ============================================================ */
function setTargetFromEvent(e) {
  const rect = stage.getBoundingClientRect();
  const x = e.clientX - rect.left;
  S.player.targetX = clamp(x, 36, S.W - 36);
}
stage.addEventListener('pointerdown', (e) => {
  Audio_.unlock();
  if (S.mode === 'play') setTargetFromEvent(e);
}, { passive: true });
stage.addEventListener('pointermove', (e) => {
  if (S.mode === 'play') setTargetFromEvent(e);
}, { passive: true });
window.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { keys.left = true; e.preventDefault(); }
  else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { keys.right = true; e.preventDefault(); }
  else if ((e.key === ' ' || e.key === 'Enter') && S.mode === 'title') { e.preventDefault(); startGame(); }
  else if (e.key === 'm' || e.key === 'M') { Audio_.toggle(); }
}, { passive: false });
window.addEventListener('keyup', (e) => {
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
  else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
});
muteBtn.addEventListener('click', (e) => { e.stopPropagation(); Audio_.unlock(); Audio_.toggle(); });
startBtn.addEventListener('click', () => { startGame(); });
againBtn.addEventListener('click', () => { startGame(); });
shareBtn.addEventListener('click', () => { onShare(); });
cardBtn.addEventListener('click', () => { downloadCard(); });

/* ============================================================
   루프 · 리사이즈 · 초기화
   ============================================================ */
let lastTs = 0;
function loop(ts) {
  const now = ts / 1000;
  let dt = lastTs ? Math.min(0.05, now - lastTs) : 0.016;
  lastTs = now;
  if (S.paused) { render(); requestAnimationFrame(loop); return; }
  S.t += dt;
  S._ambientDt = dt;
  // decay shake/flash (always)
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 46);
  if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 1.9);
  updateBlimp(dt);
  updateParticles(dt);

  if (S.mode === 'play') {
    updatePlay(dt);
    if (S.mode === 'play') updateHud(false);
  } else if (S.mode === 'title') {
    // idle spark near wallet
    S.titleSparkT -= dt;
    if (S.titleSparkT <= 0) {
      S.titleSparkT = 0.75;
      const p = S.player;
      S.parts.push({
        kind: 'spark', x: p.x + (Math.random() - 0.5) * 70, y: p.y + 4, vx: (Math.random() - 0.5) * 18, vy: -34 - Math.random() * 26,
        life: 0.9 + Math.random() * 0.4, max: 1.3, size: 1.8 + Math.random() * 1.2, color: '#ffe08a', grav: -8,
      });
    }
    const p = S.player;
    p.x += (S.W / 2 - p.x) * Math.min(1, dt * 4);
    p.targetX = S.W / 2;
    p.tilt += (0 - p.tilt) * Math.min(1, dt * 6);
  } else if (S.mode === 'over') {
    S.overT += dt;
  }
  render();
  requestAnimationFrame(loop);
}

let resizeRaf = 0;
function onResize() {
  cancelAnimationFrame(resizeRaf);
  resizeRaf = requestAnimationFrame(doResize);
}
function doResize() {
  const rect = stage.getBoundingClientRect();
  const W = Math.max(280, Math.round(rect.width)), H = Math.max(480, Math.round(rect.height));
  S.W = W; S.H = H;
  S.dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * S.dpr);
  canvas.height = Math.round(H * S.dpr);
  ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
  S.groundY = Math.round(H - clamp(H * 0.10, 76, 96));
  S.horizonY = Math.round(S.groundY - clamp(H * 0.20, 150, 190));
  S.player.y = S.groundY - 8 - 29;
  if (S.mode === 'title') { S.player.x = W / 2; S.player.targetX = W / 2; }
  if (!blimp.init) { blimp.init = true; blimp.x = W * 0.60; blimp.dir = -1; blimp.wait = 0; blimp.idx = 0; blimp.y = H * 0.44; blimp.idxT = 0; blimp.speed = 21; }
  buildLayers();
  initAmbient();
  updateHud(true);
}

function init() {
  Audio_.init();
  noiseCanvas = getNoiseCanvas();
  noisePattern = ctx.createPattern(noiseCanvas, 'repeat');
  buildSprites();
  // best record on title
  const b = getBest();
  if (b > 0) { titleBestVal.textContent = dateFromDay(b); titleBest.classList.remove('hidden'); }
  doResize();
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  document.addEventListener('visibilitychange', () => { lastTs = 0; });
  // 테스트/검증 훅
  window.__wallet2027 = {
    snapshot: snapshot,
    start: startGame,
    shareText: () => S.result ? buildShareText(S.result) : '',
    shareCardDataURL: () => S.result ? buildCardCanvas(S.result).toDataURL('image/png') : '',
    ogDataURL: () => buildOgCanvas().toDataURL('image/png'),
    spritesDataURL: () => {
      const keys = Object.keys(SPR);
      const cv = document.createElement('canvas'); cv.width = 84 * 4 * 2; cv.height = Math.ceil(keys.length / 4) * 104 * 2;
      const c = cv.getContext('2d'); c.fillStyle = '#0b1036'; c.fillRect(0, 0, cv.width, cv.height);
      keys.forEach((k, i) => { c.drawImage(SPR[k].canvas, (i % 4) * 168, Math.floor(i / 4) * 208, 168, 208); });
      return cv.toDataURL('image/png');
    },
    forceEnd: (win) => { if (S.mode === 'play') endGame(!!win); },
    setPaused: (v) => { S.paused = !!v; lastTs = 0; },
  };
  requestAnimationFrame(loop);
}

function boot() {
  if (!document.fonts || !document.fonts.load) { init(); return; }
  Promise.all([
    document.fonts.load('400 16px Pretendard', '내 통장 생존기'),
    document.fonts.load('600 16px Pretendard', '내 통장 생존기'),
    document.fonts.load('700 16px Pretendard', '내 통장 생존기'),
    document.fonts.load('800 16px Pretendard', '내 통장 생존기'),
    document.fonts.load('900 16px Pretendard', '내 통장 생존기'),
  ]).catch(() => {}).then(() => document.fonts.ready).then(() => init());
}
boot();

})();
