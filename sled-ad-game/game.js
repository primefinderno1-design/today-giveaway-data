/* ============================================================================
   겨울 썰매 질주 — 3D 눈썰매 다운힐 웹게임
   Three.js r170 (로컬 번들: vendor/three.module.min.js) · 외부 요청 없음
   ========================================================================== */
import * as THREE from './vendor/three.module.min.js';

/* ----------------------------------------------------------------------------
   1) 광고 슬롯 정의
   ----------------------------------------------------------------------------
   { label, sub, color, url } 네 가지 필드만 바꾸면 코스 양옆 광고판·깃발,
   점프대 아치 배너, 결과 화면의 CTA 링크까지 그대로 반영됩니다.
   glyph(원형 배지 글자)는 선택 사항이며, 없으면 label의 첫 글자를 사용합니다.

   ▼ 유료 스폰서 슬롯
   아래 배열의 항목을 같은 형식 { label, sub, color, url }으로 교체하거나
   추가하면 순환 노출 위치(광고판·깃발·아치 배너)에 자동으로 배치됩니다.
   화면에는 별도의 스폰서 안내 문구를 표시하지 않습니다.
---------------------------------------------------------------------------- */
const ADS = [
  { label: '신년운세 복주머니', sub: '2027년 한 해 운세 미리 보기', color: '#c8322a', url: 'https://minion.toss.im/r0DYSJpg', glyph: '복' },
  { label: '공짜사주복권', sub: '사주 한 장, 오늘의 행운 번호까지', color: '#5b3fc4', url: 'https://tossminiapp.com/s/xbk44s4y', glyph: '권' },
  { label: '하루 5문제 상식 퀴즈', sub: '매일 5문제, 1분 두뇌 체조', color: '#0e7c66', url: 'https://tossminiapp.com/d/daily-quiz5', glyph: '5' },
  { label: '오늘뭐뿌려?', sub: '오늘 열린 무료 경품 한눈에', color: '#d45a12', url: 'https://minion.toss.im/BZk2Lyt7', glyph: '선' },
  { label: '특가 꿀템 믹스마켓', sub: '오늘의 특가만 골라 담은 쇼핑', color: '#1a5fb8', url: 'https://mixmarket.tistory.com/', glyph: '특' },
];

/* 결과 화면 CTA — ADS 배열의 인덱스를 가리킵니다 (신년운세 · 하루 5문제 · 무료 경품 모음 / 작은 링크 2개) */
const RESULT_PRIMARY = [
  { i: 0, text: '신년운세 복주머니' },
  { i: 2, text: '하루 5문제 상식 퀴즈' },
  { i: 3, text: '무료 경품 모음' },
];
const RESULT_SMALL = [1, 4];

/* ----------------------------------------------------------------------------
   2) 상수 · 유틸
---------------------------------------------------------------------------- */
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade(hex, amt) { // amt -1..1 (음수: 어둡게, 양수: 밝게)
  const [r, g, b] = hexToRgb(hex);
  const f = (c) => Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}

const FINISH = 900;          // 결승선까지 거리 (m)
const SLOPE = 0.135;         // 기본 내리막 기울기
const GRAV = 13.5;           // 점프 체감 중력
const RAMP_L = 7.0, RAMP_W = 5.6, RAMP_H = 1.75, RAMP_HALF = RAMP_W / 2;
const BEST_KEY = 'sled_ad_best_v1';
const MUTE_KEY = 'sled_ad_mute_v1';

/* ----------------------------------------------------------------------------
   3) 코스 수학 — 렌더 지형과 충돌 높이가 같은 함수를 공유
---------------------------------------------------------------------------- */
function courseCenter(s) {
  return 7.2 * Math.sin(s * 0.0195) + 3.6 * Math.sin(s * 0.0083 + 1.1) + 1.6 * Math.sin(s * 0.041 + 0.4);
}
function courseHalf(s) {
  return 7.0 + 0.7 * Math.sin(s * 0.011 + 0.3);
}
/* 하이트맵 높이 함수 (x: 좌우, s: 진행 거리) */
function terrainHeight(x, s) {
  const ss = Math.max(0, s);
  const cx = courseCenter(ss), hw = courseHalf(ss);
  const d = Math.abs(x - cx);
  // 기본 내리막 + 완만한 롤러코스터 언덕
  let h = -SLOPE * ss
    + 2.4 * Math.sin(ss * 0.0165 + 0.6)
    + 1.0 * Math.sin(ss * 0.039 + 1.9)
    + 0.38 * Math.sin(ss * 0.085 + 0.2);
  // 활강로 살짝 파인 골
  const inside = Math.min(d, hw);
  h += 0.42 * (inside / hw) * (inside / hw);
  // 양옆 설벽 + 눈 언덕
  const out = Math.max(0, d - hw);
  h += 0.055 * Math.pow(out, 1.68);
  const t = smoothstep(0, 9, out);
  h += t * (Math.sin(x * 0.17 + ss * 0.11) * 0.55 + Math.sin(x * 0.38 - ss * 0.19) * 0.28 + Math.sin(ss * 0.052 + x * 0.06) * 1.2);
  // 활강로 위 잔설 요철
  h += Math.sin(ss * 0.34 + x * 0.45) * 0.04 + Math.sin(ss * 0.71 - x * 0.83) * 0.022;
  return h;
}

/* 점프대 */
const RAMPS = [128, 272, 418, 562, 706, 826].map((s0, i) => {
  const dx = [1.6, -2.0, 0.7, 2.1, -1.7, 0.2][i];
  const x = courseCenter(s0) + dx;
  return { s0, s1: s0 + RAMP_L, x, baseY: terrainHeight(x, s0) + 0.12, idx: i };
});
function rampTop(r, x, s) {
  if (s < r.s0 || s > r.s1) return null;
  if (Math.abs(x - r.x) > RAMP_HALF) return null;
  return r.baseY + ((s - r.s0) / (r.s1 - r.s0)) * RAMP_H;
}
/* 지면 높이 (하이트맵 + 점프대) */
function groundAt(x, s) {
  let h = terrainHeight(x, s);
  let ramp = null;
  for (let i = 0; i < RAMPS.length; i++) {
    const t = rampTop(RAMPS[i], x, s);
    if (t !== null && t > h) { h = t; ramp = RAMPS[i]; }
  }
  return { h, ramp };
}

/* 부스트 게이트 */
const GATES = [72, 186, 332, 472, 612, 748, 866].map((s) => ({ s, x: courseCenter(s), halfW: 2.45 }));

/* 광고판 위치 */
const BILL_S = [18, 86, 158, 230, 300, 372, 446, 518, 590, 662, 738, 808, 872];

/* ----------------------------------------------------------------------------
   4) 코스 오브젝트 배치 계산 (장애물 · 코인 · 나무/바위 목록)
---------------------------------------------------------------------------- */
function nearSpecial(s, m) {
  for (const r of RAMPS) if (s > r.s0 - m && s < r.s1 + m + 8) return true;
  for (const g of GATES) if (Math.abs(s - g.s) < m + 5) return true;
  if (s > FINISH - 30 || s < 32) return true;
  return false;
}
function isClear(s) {
  if (s < 36 || s > FINISH - 34) return true;
  for (const r of RAMPS) if (s > r.s0 - 8 && s < r.s1 + 30) return true;
  for (const g of GATES) if (Math.abs(s - g.s) < 9) return true;
  return false;
}

const OBST = [];
(function genObstacles() {
  const rnd = mulberry32(424242);
  const add = (x, s) => {
    const baseY = terrainHeight(x, s);
    if (rnd() < 0.62) {
      const sc = 0.95 + rnd() * 0.35;
      OBST.push({ kind: 'tree', x, s, baseY, sc, r: 0.74 * sc, h: 4.4 * sc });
    } else {
      const sc = 1.05 + rnd() * 0.55;
      OBST.push({ kind: 'rock', x, s, baseY, sc, r: 0.95 * sc, h: 1.5 * sc });
    }
  };
  let s = 40;
  while (s < FINISH - 38) {
    const cx = courseCenter(s), hw = courseHalf(s);
    if (!isClear(s)) {
      const wantPair = s > 240 && rnd() < 0.24 && !isClear(s + 4) && !isClear(s - 4);
      if (wantPair) {
        const r1 = 0.72 + rnd() * 0.18, r2 = 0.72 + rnd() * 0.18;
        const gapHalf = 2.7 + rnd() * 0.35;
        const gx = cx + (rnd() * 2 - 1) * Math.max(0, hw - 4.6);
        const x1 = gx - gapHalf - r1, x2 = gx + gapHalf + r2;
        if (Math.abs(x1 - cx) < hw - 1.2 && Math.abs(x2 - cx) < hw - 1.2) { add(x1, s); add(x2, s); }
        else add(cx + (rnd() * 2 - 1) * (hw - 2.4), s);
      } else {
        add(cx + (rnd() * 2 - 1) * (hw - 2.4), s);
      }
    }
    s += 14.4 - Math.min(3.4, s * 0.004) + rnd() * 4.2;
  }
})();

const COINS = [];
(function genCoins() {
  const rnd = mulberry32(777);
  const nearObst = (x, s, m) => OBST.some(o => Math.abs(o.s - s) < m + o.r && Math.abs(o.x - x) < m + o.r);
  for (let i = 0; i < 22; i++) {
    const s0 = 34 + i * 38.5 + rnd() * 10;
    if (s0 > FINISH - 40) break;
    if (nearSpecial(s0, 8) || nearSpecial(s0 + 10, 4)) continue;
    const cx0 = courseCenter(s0), hw0 = courseHalf(s0);
    const amp = (rnd() * 2 - 1) * (hw0 - 2.8);
    for (let k = 0; k < 4; k++) {
      const s = s0 + k * 2.5;
      const cxs = courseCenter(s), hws = courseHalf(s);
      const x = clamp(cxs + amp + Math.sin(k * 0.7 + i) * 0.5, cxs - (hws - 1.4), cxs + (hws - 1.4));
      if (nearObst(x, s, 1.3)) continue;
      COINS.push({ x, s, y: groundAt(x, s).h + 1.05, active: true, arc: false });
    }
  }
  // 점프대 공중 아크 코인
  for (const r of RAMPS) {
    const v0 = 25 * (RAMP_H / RAMP_L) * 1.18 + 1.4;
    for (let k = 0; k < 5; k++) {
      const t = 0.22 + k * 0.2;
      const s = r.s1 + 25 * t;
      const y = r.baseY + RAMP_H + v0 * t - 0.5 * GRAV * t * t + 0.95;
      COINS.push({ x: r.x, s, y, active: true, arc: true });
    }
  }
})();

/* 인스턴싱 목록 (전나무 · 바위) */
const PINES = [], ROCKS = [];
(function genVegetation() {
  const rnd = mulberry32(9911);
  for (const o of OBST) {
    if (o.kind === 'tree') PINES.push({ x: o.x, s: o.s, rot: rnd() * 6.28, sx: o.sc, sy: o.sc, sz: o.sc, tint: [0.92 + rnd() * 0.1, 0.95 + rnd() * 0.08, 1.0] });
    else ROCKS.push({ x: o.x, s: o.s, rot: rnd() * 6.28, sx: o.sc * (0.95 + rnd() * 0.2), sy: o.sc * (0.68 + rnd() * 0.2), sz: o.sc * (0.95 + rnd() * 0.2), tint: [0.9 + rnd() * 0.12, 0.93 + rnd() * 0.08, 1.0] });
  }
  for (let s = -40; s < 975; s += 5.2) {
    for (const side of [-1, 1]) {
      const cnt = rnd() < 0.75 ? 1 : 2;
      for (let k = 0; k < cnt; k++) {
        const cx = courseCenter(Math.max(0, s)), hw = courseHalf(Math.max(0, s));
        const out = 4.8 + Math.pow(rnd(), 1.35) * 27;
        if (BILL_S.some(bs => Math.abs(bs - s) < 5.5) && out > 6 && out < 12.5) continue;
        const x = cx + side * (hw + out);
        const sc = 0.85 + rnd() * 0.85;
        PINES.push({ x, s, rot: rnd() * 6.28, sx: sc, sy: sc * (0.92 + rnd() * 0.2), sz: sc, tint: [0.86 + rnd() * 0.18, 0.92 + rnd() * 0.1, 1.0] });
      }
    }
  }
  for (let i = 0; i < 95; i++) {
    const s = -30 + rnd() * 1000;
    const cx = courseCenter(Math.max(0, s)), hw = courseHalf(Math.max(0, s));
    const side = rnd() < 0.5 ? -1 : 1;
    const out = 3.4 + rnd() * 24;
    const x = cx + side * (hw + out);
    const sc = 0.5 + rnd() * 1.1;
    ROCKS.push({ x, s, rot: rnd() * 6.28, sx: sc * (0.9 + rnd() * 0.3), sy: sc * (0.6 + rnd() * 0.3), sz: sc * (0.9 + rnd() * 0.3), tint: [0.88 + rnd() * 0.16, 0.92 + rnd() * 0.1, 1.0] });
  }
})();

/* ----------------------------------------------------------------------------
   5) DOM
---------------------------------------------------------------------------- */
const $ = (id) => document.getElementById(id);
const stageEl = $('stage');
const hud = $('hud'), hudDist = $('hudDist'), hudBest = $('hudBest'), hudLives = $('hudLives');
const muteBtn = $('muteBtn');
const titleScreen = $('titleScreen'), startBtn = $('startBtn');
const titleBest = $('titleBest'), titleBestVal = $('titleBestVal');
const resultScreen = $('resultScreen');
const resEyebrow = $('resEyebrow'), resDist = $('resDist'), resSub = $('resSub');
const resBestChip = $('resBestChip'), resNew = $('resNew'), resCoinChip = $('resCoinChip');
const againBtn = $('againBtn'), ctaList = $('ctaList'), ctaMore = $('ctaMore');
const speedLines = $('speedLines'), hitFlash = $('hitFlash');

/* ----------------------------------------------------------------------------
   6) 렌더러 · 씬 · 카메라 · 빛
---------------------------------------------------------------------------- */
let vw = window.innerWidth, vh = window.innerHeight;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(vw, vh);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stageEl.appendChild(renderer.domElement);

let isSoftware = false;
try {
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const rname = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
  isSoftware = /swiftshader|llvmpipe|software/i.test(rname);
} catch (e) { /* ignore */ }

const scene = new THREE.Scene();
const FOG_COLOR = 0xf0b091;
scene.fog = new THREE.FogExp2(FOG_COLOR, 0.0066);
scene.background = new THREE.Color(FOG_COLOR);

const camera = new THREE.PerspectiveCamera(59, vw / vh, 0.1, 1400);

const sunDir = new THREE.Vector3(-0.2, 0.235, -0.95).normalize();

const sunLight = new THREE.DirectionalLight(0xffb174, 2.75);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.left = -24;
sunLight.shadow.camera.right = 24;
sunLight.shadow.camera.top = 24;
sunLight.shadow.camera.bottom = -24;
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 190;
sunLight.shadow.bias = -0.0004;
sunLight.shadow.normalBias = 0.05;
sunLight.shadow.radius = 3;
scene.add(sunLight);
scene.add(sunLight.target);

const hemiLight = new THREE.HemisphereLight(0x8fb2ff, 0xffc2a0, 1.05);
scene.add(hemiLight);

// 카메라 뒤쪽에서 비추는 보조광(눈·나무의 앞면이 죽지 않게)
const fillLight = new THREE.DirectionalLight(0xb9c4ff, 0.55);
fillLight.position.set(36, 26, 60);
scene.add(fillLight);

/* ----------------------------------------------------------------------------
   7) 캔버스 텍스처 (광고판 · 깃발 · 아치 · 게이트 · 결승선)
---------------------------------------------------------------------------- */
const FONT_STACK = 'Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
let maxAniso = 4;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}
function toTexture(cv) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
function wrapLines(g, text, weight, px, maxW) {
  g.font = `${weight} ${px}px ${FONT_STACK}`;
  const words = String(text).split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    const trial = cur ? cur + ' ' + w : w;
    if (g.measureText(trial).width <= maxW || !cur) cur = trial;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  const out = [];
  for (const ln of lines) {
    if (g.measureText(ln).width <= maxW) { out.push(ln); continue; }
    let c = '';
    for (const ch of ln) {
      if (g.measureText(c + ch).width > maxW && c) { out.push(c); c = ch; } else c += ch;
    }
    if (c) out.push(c);
  }
  return out;
}
function layoutLabel(g, text, weight, maxW, maxLines, startPx, minPx) {
  let px = startPx;
  let lines = wrapLines(g, text, weight, px, maxW);
  while (px > minPx && (lines.length > maxLines || lines.some(l => { g.font = `${weight} ${px}px ${FONT_STACK}`; return g.measureText(l).width > maxW; }))) {
    px -= 4;
    lines = wrapLines(g, text, weight, px, maxW);
  }
  if (lines.length > maxLines) lines = lines.slice(0, maxLines);
  return { lines, px };
}
function fitSingle(g, text, weight, maxW, startPx, minPx) {
  let px = startPx;
  for (;;) {
    g.font = `${weight} ${px}px ${FONT_STACK}`;
    if (g.measureText(text).width <= maxW || px <= minPx) break;
    px -= 2;
  }
  return px;
}
function drawBadge(g, cx, cy, R, ad) {
  const glyph = ad.glyph || [...ad.label][0];
  const grd = g.createLinearGradient(0, cy - R, 0, cy + R);
  grd.addColorStop(0, '#fff7d2');
  grd.addColorStop(0.55, '#ffd767');
  grd.addColorStop(1, '#ffb020');
  g.save();
  g.shadowColor = 'rgba(0,0,0,.32)';
  g.shadowBlur = R * 0.28;
  g.shadowOffsetY = R * 0.08;
  g.fillStyle = grd;
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
  g.restore();
  g.lineWidth = Math.max(4, R * 0.075);
  g.strokeStyle = 'rgba(255,255,255,.9)';
  g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.stroke();
  g.lineWidth = Math.max(2, R * 0.028);
  g.strokeStyle = 'rgba(130,60,0,.28)';
  g.beginPath(); g.arc(cx, cy, R * 0.85, 0, Math.PI * 2); g.stroke();
  g.fillStyle = shade(ad.color, -0.62);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const gs = glyph.length > 1 ? R * 0.9 : R * 1.16;
  g.font = `900 ${Math.round(gs)}px ${FONT_STACK}`;
  g.fillText(glyph, cx, cy + R * 0.05);
}
function drawArrow(g, x, y, s, dir) { // chevron '>' (dir=1) / '<' (dir=-1)
  g.beginPath();
  g.moveTo(x - s * 0.32 * dir, y - s * 0.62);
  g.lineTo(x + s * 0.32 * dir, y);
  g.lineTo(x - s * 0.32 * dir, y + s * 0.62);
  g.stroke();
}

/* 광고판 (1024 × 512) */
function makeBillboardCanvas(ad) {
  const W = 1024, H = 512;
  const cv = makeCanvas(W, H), g = cv.getContext('2d');
  const col = ad.color;
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, shade(col, -0.58));
  bg.addColorStop(0.5, col);
  bg.addColorStop(1, shade(col, 0.2));
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // 대각 하이라이트
  g.save(); g.globalAlpha = 0.1; g.fillStyle = '#ffffff';
  g.beginPath(); g.moveTo(W * 0.52, 0); g.lineTo(W * 0.8, 0); g.lineTo(W * 0.46, H); g.lineTo(W * 0.2, H); g.closePath(); g.fill();
  g.restore();
  // 비네트
  const vg = g.createRadialGradient(W * 0.24, H * 0.5, 60, W * 0.24, H * 0.5, W * 0.82);
  vg.addColorStop(0, 'rgba(255,255,255,.16)'); vg.addColorStop(1, 'rgba(0,0,0,.28)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  // 테두리
  g.lineWidth = 10; g.strokeStyle = 'rgba(255,255,255,.95)';
  g.beginPath(); g.roundRect(20, 20, W - 40, H - 40, 42); g.stroke();
  g.lineWidth = 4; g.strokeStyle = 'rgba(255,224,138,.95)';
  g.beginPath(); g.roundRect(38, 38, W - 76, H - 76, 30); g.stroke();
  // 배지
  drawBadge(g, 186, 256, 114, ad);
  // 텍스트 블록
  const tx = 338, maxW = W - tx - 64;
  const lay = layoutLabel(g, ad.label, 900, maxW, 2, 100, 56);
  const spx = fitSingle(g, ad.sub, 600, maxW, 38, 24);
  const lh = lay.px * 1.1;
  const totalH = lay.lines.length * lh + 24 + spx;
  const top = 258 - totalH / 2;
  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.save();
  g.shadowColor = 'rgba(0,0,0,.38)'; g.shadowBlur = 10; g.shadowOffsetY = 4;
  g.fillStyle = '#ffffff';
  lay.lines.forEach((ln, k) => {
    g.font = `900 ${lay.px}px ${FONT_STACK}`;
    g.fillText(ln, tx, top + lh * k + lh / 2);
  });
  g.fillStyle = 'rgba(255,245,220,.95)';
  g.font = `600 ${spx}px ${FONT_STACK}`;
  g.fillText(ad.sub, tx, top + lay.lines.length * lh + 24 + spx / 2);
  g.restore();
  return cv;
}

/* 세로 깃발 (512 × 1024) */
function makeFlagCanvas(ad) {
  const W = 512, H = 1024;
  const cv = makeCanvas(W, H), g = cv.getContext('2d');
  const col = ad.color;
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, shade(col, -0.5));
  bg.addColorStop(0.42, col);
  bg.addColorStop(1, shade(col, 0.16));
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // 대각 광택
  g.save(); g.globalAlpha = 0.1; g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(0, H * 0.28); g.lineTo(W, H * 0.14); g.lineTo(W, H * 0.32); g.lineTo(0, H * 0.46); g.closePath(); g.fill();
  g.restore();
  // 테두리
  g.lineWidth = 8; g.strokeStyle = 'rgba(255,255,255,.94)';
  g.beginPath(); g.roundRect(14, 14, W - 28, H - 28, 30); g.stroke();
  g.lineWidth = 3; g.strokeStyle = 'rgba(255,224,138,.9)';
  g.beginPath(); g.roundRect(28, 28, W - 56, H - 56, 22); g.stroke();
  // 배지
  drawBadge(g, 256, 186, 104, ad);
  // 라벨
  const maxW = 420;
  const lay = layoutLabel(g, ad.label, 900, maxW, 3, 96, 46);
  const lh = lay.px * 1.12;
  const blockTop = 352;
  const blockH = lay.lines.length * lh;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save();
  g.shadowColor = 'rgba(0,0,0,.38)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
  g.fillStyle = '#ffffff';
  lay.lines.forEach((ln, k) => {
    g.font = `900 ${lay.px}px ${FONT_STACK}`;
    g.fillText(ln, 256, blockTop + lh * k + lh / 2);
  });
  g.restore();
  // 서브
  const subPx = fitSingle(g, ad.sub, 600, maxW, 30, 20);
  g.fillStyle = 'rgba(255,246,224,.94)';
  g.font = `600 ${subPx}px ${FONT_STACK}`;
  g.fillText(ad.sub, 256, 892);
  // 아래 화살표 3개
  g.strokeStyle = 'rgba(255,255,255,.85)';
  g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let k = 0; k < 3; k++) drawArrow(g, 256, 950 - k * 26 + 18, 30, 1);
  g.save();
  g.translate(0, 0);
  g.restore();
  return cv;
}

/* 점프대 아치 배너 (2048 × 384) */
function makeArchCanvas(ad) {
  const W = 2048, H = 384;
  const cv = makeCanvas(W, H), g = cv.getContext('2d');
  const col = ad.color;
  const bg = g.createLinearGradient(0, 0, W, 0);
  bg.addColorStop(0, shade(col, -0.55));
  bg.addColorStop(0.45, col);
  bg.addColorStop(1, shade(col, 0.24));
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  g.save(); g.globalAlpha = 0.09; g.fillStyle = '#fff';
  g.beginPath(); g.moveTo(W * 0.45, 0); g.lineTo(W * 0.62, 0); g.lineTo(W * 0.44, H); g.lineTo(W * 0.27, H); g.closePath(); g.fill();
  g.restore();
  const vg = g.createRadialGradient(W * 0.16, H * 0.5, 40, W * 0.16, H * 0.5, W * 0.6);
  vg.addColorStop(0, 'rgba(255,255,255,.16)'); vg.addColorStop(1, 'rgba(0,0,0,.24)');
  g.fillStyle = vg; g.fillRect(0, 0, W, H);
  g.lineWidth = 12; g.strokeStyle = 'rgba(255,255,255,.95)';
  g.beginPath(); g.roundRect(16, 16, W - 32, H - 32, 46); g.stroke();
  g.lineWidth = 4; g.strokeStyle = 'rgba(255,224,138,.95)';
  g.beginPath(); g.roundRect(34, 34, W - 68, H - 68, 32); g.stroke();
  drawBadge(g, 152, 192, 104, ad);
  // 라벨 1줄
  const tx = 294, maxW = W - tx - 420;
  const px = fitSingle(g, ad.label, 900, maxW, 132, 72);
  const spx = fitSingle(g, ad.sub, 600, maxW, 48, 30);
  const totalH = px + 18 + spx;
  const top = 192 - totalH / 2;
  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.save();
  g.shadowColor = 'rgba(0,0,0,.38)'; g.shadowBlur = 12; g.shadowOffsetY = 5;
  g.fillStyle = '#ffffff';
  g.font = `900 ${px}px ${FONT_STACK}`;
  g.fillText(ad.label, tx, top + px / 2);
  g.fillStyle = 'rgba(255,246,224,.94)';
  g.font = `600 ${spx}px ${FONT_STACK}`;
  g.fillText(ad.sub, tx, top + px + 18 + spx / 2);
  g.restore();
  // 오른쪽 '바로가기' 알약 — 글자 실제 너비를 재서 알약 폭을 잡음(글자·화살표 겹침 방지)
  const btnText = '바로가기';
  g.font = `800 44px ${FONT_STACK}`;
  const btnTw = g.measureText(btnText).width;
  const bh = 96, padL = 28, padR = 26, arrowW = 40;
  const bw = Math.ceil(padL + btnTw + 14 + arrowW + padR);
  const bx = W - 50 - bw, by = 192 - bh / 2;
  g.fillStyle = 'rgba(255,255,255,.2)';
  g.beginPath(); g.roundRect(bx, by, bw, bh, bh / 2); g.fill();
  g.lineWidth = 3.5; g.strokeStyle = 'rgba(255,255,255,.78)';
  g.beginPath(); g.roundRect(bx, by, bw, bh, bh / 2); g.stroke();
  g.fillStyle = '#ffffff';
  g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText(btnText, bx + padL, 192);
  g.strokeStyle = '#ffffff'; g.lineWidth = 8; g.lineCap = 'round'; g.lineJoin = 'round';
  drawArrow(g, bx + padL + btnTw + 14 + arrowW / 2, 192, 25, 1);
  return cv;
}

/* 부스트 게이트 표지 (512 × 192) */
function makeGateSignCanvas() {
  const W = 512, H = 192;
  const cv = makeCanvas(W, H), g = cv.getContext('2d');
  g.clearRect(0, 0, W, H);
  g.fillStyle = 'rgba(6,32,60,.62)';
  g.beginPath(); g.roundRect(6, 26, W - 12, H - 52, 70); g.fill();
  g.lineWidth = 6; g.strokeStyle = '#8df6ff';
  g.beginPath(); g.roundRect(6, 26, W - 12, H - 52, 70); g.stroke();
  g.save();
  g.shadowColor = 'rgba(90,240,255,.95)'; g.shadowBlur = 18;
  g.fillStyle = '#eaffff';
  g.font = `800 66px ${FONT_STACK}`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('부스트 게이트', W / 2, H / 2 + 4);
  g.restore();
  return cv;
}

/* 결승선 배너 (2048 × 384) */
function makeFinishCanvas() {
  const W = 2048, H = 384;
  const cv = makeCanvas(W, H), g = cv.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#141b4e'); bg.addColorStop(0.55, '#2c2a6e'); bg.addColorStop(1, '#51307a');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // 체커 무늬 양끝
  const cell = 48;
  for (const x0 of [0, W - 6 * cell]) {
    for (let r = 0; r < H / cell; r++) for (let c = 0; c < 6; c++) {
      g.fillStyle = (r + c) % 2 === 0 ? '#f6f8ff' : '#141b4e';
      g.fillRect(x0 + c * cell, r * cell, cell, cell);
    }
  }
  // 가운데 골드 띠
  const stripe = g.createLinearGradient(0, 0, W, 0);
  stripe.addColorStop(0, 'rgba(255,200,70,0)'); stripe.addColorStop(0.5, 'rgba(255,200,70,.22)'); stripe.addColorStop(1, 'rgba(255,200,70,0)');
  g.fillStyle = stripe; g.fillRect(6 * cell, 0, W - 12 * cell, H);
  g.lineWidth = 12; g.strokeStyle = 'rgba(255,255,255,.95)';
  g.beginPath(); g.roundRect(16, 16, W - 32, H - 32, 40); g.stroke();
  // 텍스트
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.save();
  g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 16; g.shadowOffsetY = 6;
  const tg = g.createLinearGradient(0, 70, 0, 270);
  tg.addColorStop(0, '#fffbe6'); tg.addColorStop(0.5, '#ffd45c'); tg.addColorStop(1, '#ff9a2b');
  g.fillStyle = tg;
  g.font = `900 176px ${FONT_STACK}`;
  g.fillText('결승선', W / 2, 172);
  g.restore();
  g.fillStyle = 'rgba(255,255,255,.86)';
  g.font = `700 42px ${FONT_STACK}`;
  g.fillText('F I N I S H', W / 2, 312);
  return cv;
}

/* 점프대 화살표 무늬 (256 × 512, 투명 배경) — 네온 시안 글로우 + 흰 화살촉 */
function makeChevronCanvas() {
  const W = 256, H = 512;
  const cv = makeCanvas(W, H), g = cv.getContext('2d');
  g.clearRect(0, 0, W, H);
  g.lineCap = 'round'; g.lineJoin = 'round';
  for (let k = 0; k < 3; k++) {
    const y0 = 64 + k * 156;
    g.save();
    g.shadowColor = 'rgba(90,235,255,0.95)'; g.shadowBlur = 22;
    g.strokeStyle = 'rgba(120,240,255,0.9)'; g.lineWidth = 34;
    g.beginPath();
    g.moveTo(50, y0 + 86); g.lineTo(128, y0 + 8); g.lineTo(206, y0 + 86);
    g.stroke();
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.98)'; g.lineWidth = 18;
    g.beginPath();
    g.moveTo(50, y0 + 86); g.lineTo(128, y0 + 8); g.lineTo(206, y0 + 86);
    g.stroke();
  }
  return cv;
}

/* 해 글로우 스프라이트 */
function makeSunCanvas() {
  const S = 256;
  const cv = makeCanvas(S, S), g = cv.getContext('2d');
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,253,244,1)');
  gr.addColorStop(0.085, 'rgba(255,240,200,1)');
  gr.addColorStop(0.16, 'rgba(255,206,138,.72)');
  gr.addColorStop(0.3, 'rgba(255,160,102,.24)');
  gr.addColorStop(0.55, 'rgba(255,140,90,.06)');
  gr.addColorStop(1, 'rgba(255,140,90,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return cv;
}

/* 게이트 에너지 판 */
function makeGateDiscCanvas() {
  const W = 128, H = 128;
  const cv = makeCanvas(W, H), g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, H, 0, 0);
  gr.addColorStop(0, 'rgba(120,240,255,.55)');
  gr.addColorStop(0.55, 'rgba(90,210,255,.18)');
  gr.addColorStop(1, 'rgba(90,210,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  return cv;
}

/* 텍스처 목록 (초기화 시 생성) */
const TEX = {};
const MAT = {};

/* 프로시저럴 눈 노멀 맵 (코듀로이 압설 줄무늬 + 눈결 굴곡, 타일링) */
function makeSnowNormalMap() {
  const S = 256;
  const hgt = new Float32Array(S * S);
  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      let h = Math.cos(u * Math.PI * 2 * 8) * 0.40;               // 주름 8줄/타일
      h += Math.cos(u * Math.PI * 2 * 16 + 0.7) * 0.12;           // 잔줄
      h += Math.sin(u * Math.PI * 2 * 3 + Math.cos(v * Math.PI * 2 * 2) * 1.7) * 0.30;
      h += Math.sin(v * Math.PI * 2 * 2 + Math.sin(u * Math.PI * 2 * 5) * 1.2) * 0.20;
      h += Math.sin((u + v) * Math.PI * 2 * 5) * 0.08;
      h += Math.sin((u - v) * Math.PI * 2 * 11 + 1.3) * 0.05;
      hgt[y * S + x] = h;
    }
  }
  const data = new Uint8Array(S * S * 4);
  const str = 1.15;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const xl = (x - 1 + S) % S, xr = (x + 1) % S, yu = (y - 1 + S) % S, yd = (y + 1) % S;
      const dx = (hgt[y * S + xr] - hgt[y * S + xl]) * str;
      const dy = (hgt[yd * S + x] - hgt[yu * S + x]) * str;
      let nx = -dx, ny = -dy, nz = 1;
      const l = Math.hypot(nx, ny, nz);
      nx /= l; ny /= l; nz /= l;
      const k = (y * S + x) * 4;
      data[k] = Math.round((nx * 0.5 + 0.5) * 255);
      data[k + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[k + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[k + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

/* 구름 캔버스 (양떼구름 / 시러스) */
function makeCloudCanvas(seed, kind) {
  const W = 512, H = 256;
  const cv = makeCanvas(W, H), g = cv.getContext('2d');
  const rnd = mulberry32(seed);
  if (kind === 'cirrus') {
    g.lineCap = 'round';
    for (let i = 0; i < 24; i++) {
      const y0 = 70 + rnd() * 110;
      const x0 = 30 + rnd() * 300, len = 100 + rnd() * 180;
      const th = 3 + rnd() * 8;
      const grd = g.createLinearGradient(x0, y0, x0 + len, y0 - len * 0.2);
      grd.addColorStop(0, 'rgba(255,236,224,0)');
      grd.addColorStop(0.3 + rnd() * 0.25, `rgba(255,${226 + Math.floor(rnd() * 18)},${204 + Math.floor(rnd() * 26)},${0.22 + rnd() * 0.28})`);
      grd.addColorStop(1, 'rgba(255,214,196,0)');
      g.strokeStyle = grd; g.lineWidth = th;
      g.beginPath(); g.moveTo(x0, y0);
      g.quadraticCurveTo(x0 + len * 0.5, y0 - len * 0.1, x0 + len, y0 - len * 0.18);
      g.stroke();
    }
    return cv;
  }
  const blobs = 34;
  for (let i = 0; i < blobs; i++) {
    const t = i / (blobs - 1);
    const cx = 70 + t * 372 + (rnd() - 0.5) * 36;
    const dome = Math.sin(t * Math.PI);
    const r = 16 + dome * 40 + rnd() * 12;
    const cy = 194 - dome * 42 - rnd() * 16;
    const grd = g.createRadialGradient(cx - r * 0.2, cy - r * 0.3, r * 0.08, cx, cy, r);
    grd.addColorStop(0, 'rgba(255,247,238,0.95)');
    grd.addColorStop(0.5, 'rgba(255,228,208,0.7)');
    grd.addColorStop(1, 'rgba(255,206,182,0)');
    g.fillStyle = grd;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  }
  // 아래쪽 그늘(보랏빛)
  g.globalCompositeOperation = 'source-atop';
  const sh = g.createLinearGradient(0, 100, 0, H);
  sh.addColorStop(0, 'rgba(150,110,170,0)');
  sh.addColorStop(1, 'rgba(116,84,150,0.5)');
  g.fillStyle = sh; g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  return cv;
}

/* 램프 글로우 스프라이트 */
function makeGlowCanvas() {
  const S = 128;
  const cv = makeCanvas(S, S), g = cv.getContext('2d');
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, 'rgba(255,246,224,1)');
  gr.addColorStop(0.18, 'rgba(255,214,150,0.8)');
  gr.addColorStop(0.45, 'rgba(255,170,96,0.26)');
  gr.addColorStop(1, 'rgba(255,150,80,0)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  return cv;
}

function buildTextures() {
  maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  TEX.bill = ADS.map(ad => toTexture(makeBillboardCanvas(ad)));
  TEX.flag = ADS.map(ad => toTexture(makeFlagCanvas(ad)));
  TEX.arch = ADS.map(ad => toTexture(makeArchCanvas(ad)));
  TEX.gate = toTexture(makeGateSignCanvas());
  TEX.finish = toTexture(makeFinishCanvas());
  TEX.chev = toTexture(makeChevronCanvas());
  TEX.sun = toTexture(makeSunCanvas());
  TEX.disc = toTexture(makeGateDiscCanvas());
  TEX.snowNormal = makeSnowNormalMap();
  TEX.cloudA = toTexture(makeCloudCanvas(11, 'cumulus'));
  TEX.cloudB = toTexture(makeCloudCanvas(29, 'cumulus'));
  TEX.cirrus = toTexture(makeCloudCanvas(7, 'cirrus'));
  TEX.glow = toTexture(makeGlowCanvas());

  MAT.bill = TEX.bill.map(t => new THREE.MeshBasicMaterial({ map: t, toneMapped: false, side: THREE.DoubleSide }));
  MAT.flag = TEX.flag.map(t => new THREE.MeshBasicMaterial({ map: t, toneMapped: false, side: THREE.DoubleSide }));
  MAT.arch = TEX.arch.map(t => new THREE.MeshBasicMaterial({ map: t, toneMapped: false, side: THREE.DoubleSide }));
  MAT.gateSign = new THREE.MeshBasicMaterial({ map: TEX.gate, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  MAT.finish = new THREE.MeshBasicMaterial({ map: TEX.finish, toneMapped: false, side: THREE.DoubleSide });
  MAT.chev = new THREE.MeshBasicMaterial({ map: TEX.chev, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  MAT.gateDisc = new THREE.MeshBasicMaterial({ map: TEX.disc, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
}

/* ----------------------------------------------------------------------------
   8) 월드 구축 — 하늘 · 산 · 지형 · 인스턴싱 · 코스 구조물
---------------------------------------------------------------------------- */
const AD_SIGNS = []; // { type, idx, x, y, z }
const CULL = [];     // 거리 기반 표시 컬링 대상 { g, s }

let sky, sunSprite, mountains;
let cloudGroup = null;
const HAZE_COLOR = '#f0b091';

function buildSky() {
  const skyGeo = new THREE.SphereGeometry(520, 48, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: sunDir.clone() },
      uT: { value: 0 },
      cTop: { value: new THREE.Color('#070d33') },
      cMid: { value: new THREE.Color('#3d2a78') },
      cLow: { value: new THREE.Color('#c25a8c') },
      cHor: { value: new THREE.Color('#ffb073') },
      cSun: { value: new THREE.Color('#ffe6b8') },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSunDir;
      uniform vec3 cTop, cMid, cLow, cHor, cSun;
      uniform float uT;
      varying vec3 vDir;
      float hash13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(cHor, cLow, smoothstep(0.0, 0.10, h));
        col = mix(col, cMid, smoothstep(0.07, 0.30, h));
        col = mix(col, cTop, smoothstep(0.24, 0.70, h));
        col = mix(cHor, col, smoothstep(-0.08, 0.015, h));
        float s = max(dot(d, uSunDir), 0.0);
        // 노을 태양 헤일로 + 원반
        col += cSun * (pow(s, 5.0) * 0.16 + pow(s, 30.0) * 0.42 + pow(s, 200.0) * 0.85);
        col = mix(col, vec3(1.0, 0.965, 0.86), smoothstep(0.99960, 0.99982, s) * 0.92);
        // 지평선 황금 띠
        vec2 hd = normalize(vec2(d.x, d.z) + 1e-5);
        vec2 hs = normalize(vec2(uSunDir.x, uSunDir.z) + 1e-5);
        float toward = max(dot(hd, hs), 0.0);
        float band = exp(-abs(h) * 10.0) * (0.20 + 0.80 * toward);
        col += vec3(1.0, 0.44, 0.18) * 0.28 * band;
        // 반짝이는 별 (트와일라잇 상단)
        vec3 g = d * 82.0;
        vec3 cell = floor(g);
        float rnd = hash13(cell);
        float present = step(0.986, rnd);
        vec3 f = fract(g) - 0.5;
        vec3 off = (vec3(hash13(cell + 11.7), hash13(cell + 23.1), hash13(cell + 37.9)) - 0.5) * 0.66;
        float dist = length(f - off);
        float sz = 0.045 + 0.075 * hash13(cell + 5.3);
        float star = smoothstep(sz, 0.0, dist) + exp(-dist * dist * 70.0) * 0.22;
        float tw = 0.55 + 0.45 * sin(uT * (1.2 + rnd * 50.0) + rnd * 90.0);
        float fadeH = smoothstep(0.06, 0.30, h) * (1.0 - smoothstep(0.5, 0.9, pow(s, 0.22)));
        col += vec3(0.82, 0.88, 1.0) * star * present * tw * fadeH * 1.35;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  sky = new THREE.Mesh(skyGeo, skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);

  const sunMat = new THREE.SpriteMaterial({
    map: TEX.sun, color: 0xfff0d4, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false, toneMapped: false,
  });
  sunSprite = new THREE.Sprite(sunMat);
  sunSprite.scale.set(104, 104, 1);
  scene.add(sunSprite);

  buildClouds();
}

function buildClouds() {
  cloudGroup = new THREE.Group();
  const rnd = mulberry32(4242);
  const mk = (tex, op) => new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, depthTest: true, fog: false,
    opacity: op, toneMapped: false, color: 0xfff3e6,
  });
  const matA = mk(TEX.cloudA, 0.9), matB = mk(TEX.cloudB, 0.86), matC = mk(TEX.cirrus, 0.72);
  // 시러스(높고 얇은 구름) 6장
  for (let i = 0; i < 6; i++) {
    const a = -2.0 + (i / 5) * 4.0 + (rnd() - 0.5) * 0.25;
    const R = 440 + rnd() * 40;
    const sp = new THREE.Sprite(matC);
    sp.position.set(Math.sin(a) * R, 150 + rnd() * 70, -Math.cos(a) * R);
    sp.scale.set(300 + rnd() * 120, 96 + rnd() * 40, 1);
    sp.material.rotation = (rnd() - 0.5) * 0.12;
    cloudGroup.add(sp);
  }
  // 양떼구름 8장 — 해 근처엔 따뜻한 테두리
  for (let i = 0; i < 8; i++) {
    const a = -1.9 + (i / 7) * 3.8 + (rnd() - 0.5) * 0.2;
    const R = 420 + rnd() * 50;
    const sp = new THREE.Sprite(rnd() < 0.5 ? matA : matB);
    sp.position.set(Math.sin(a) * R, 46 + rnd() * 86, -Math.cos(a) * R);
    const s = 150 + rnd() * 110;
    sp.scale.set(s, s * 0.4, 1);
    cloudGroup.add(sp);
  }
  scene.add(cloudGroup);
}

/* 로우폴리 설산 봉우리 — 면별 색(햇빛 웜톤 / 그늘 블루 / 눈 / 지평선 안개) */
function makePeakGeometry(seed, pal) {
  const raw = new THREE.ConeGeometry(1, 1, 11, 6, false);
  raw.translate(0, 0.5, 0);
  const pos = raw.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const rr = Math.hypot(x, z);
    if (rr < 1e-4) continue;
    const ang = Math.atan2(z, x);
    const qa = Math.round(ang * 40) / 40, qy = Math.round(y * 20) / 20;
    const h1 = hash2(qa * 7.7 + seed, qy * 11.3);
    const h2 = hash2(qa * 3.1 + seed * 0.7, qy * 5.9 + 3.3);
    const k = 0.78 + 0.42 * h1;
    pos.setX(i, x * k + (h2 - 0.5) * 0.12);
    pos.setZ(i, z * k + (h1 - 0.5) * 0.12);
    if (y > 0.02 && y < 0.98) pos.setY(i, y + (h2 - 0.5) * 0.12 * (1 - y * 0.4));
  }
  const g = raw.toNonIndexed();
  raw.dispose();
  g.computeVertexNormals();
  const P = g.attributes.position, N = g.attributes.normal;
  const colors = new Float32Array(P.count * 3);
  const c = new THREE.Color(), rock = new THREE.Color(), snow = new THREE.Color();
  const snowLit = new THREE.Color(pal.snowLit), snowSh = new THREE.Color(pal.snowSh);
  const rockLit = new THREE.Color(pal.rockLit), rockSh = new THREE.Color(pal.rockSh);
  const haze = new THREE.Color(HAZE_COLOR);
  for (let f = 0; f < P.count; f += 3) {
    const cx = (P.getX(f) + P.getX(f + 1) + P.getX(f + 2)) / 3;
    const cy = (P.getY(f) + P.getY(f + 1) + P.getY(f + 2)) / 3;
    const cz = (P.getZ(f) + P.getZ(f + 1) + P.getZ(f + 2)) / 3;
    const nx = N.getX(f), ny = N.getY(f), nz = N.getZ(f);
    const snowNoise = (hash2(cx * 6.1 + seed, cz * 5.7 + 1.3) - 0.5) * 0.24;
    const snowT = smoothstep(pal.snowLine - 0.05, pal.snowLine + 0.09, cy + ny * 0.22 + snowNoise);    const lit = clamp(nx * sunDir.x + ny * sunDir.y + nz * sunDir.z, 0, 1);
    const litT = smoothstep(0.02, 0.62, lit);
    rock.copy(rockSh).lerp(rockLit, litT);
    snow.copy(snowSh).lerp(snowLit, litT);
    c.copy(rock).lerp(snow, snowT);
    const hz = clamp(pal.haze + (1 - pal.haze) * (1 - smoothstep(0.08, 0.62, cy)) * 0.9, 0, 0.94);
    c.lerp(haze, hz);
    for (let k = 0; k < 3; k++) {
      colors[(f + k) * 3] = c.r; colors[(f + k) * 3 + 1] = c.g; colors[(f + k) * 3 + 2] = c.b;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function buildMountains() {
  const rnd = mulberry32(555);
  mountains = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false });
  // 뒤→앞 3겹 설산: 멀수록 장밋빛 안개로 흐리고, 앞겹은 짙은 인디고 암반 + 따뜻한 눈
  const layers = [
    { R: 468, count: 26, w0: 88, w1: 132, h0: 104, h1: 168, base: -42, snowLine: 0.40, haze: 0.52,
      snowLit: '#ffe8d0', snowSh: '#cdb4cf', rockLit: '#d9958f', rockSh: '#9c7ea4' },
    { R: 372, count: 22, w0: 68, w1: 108, h0: 76, h1: 132, base: -36, snowLine: 0.42, haze: 0.30,
      snowLit: '#fff0dc', snowSh: '#b8c0ec', rockLit: '#d38980', rockSh: '#65609e' },
    { R: 292, count: 20, w0: 52, w1: 84, h0: 44, h1: 84, base: -30, snowLine: 0.44, haze: 0.13,
      snowLit: '#ffe6cc', snowSh: '#93a6e2', rockLit: '#b26f7f', rockSh: '#47458a' },
  ];
  const dummy = new THREE.Object3D();
  layers.forEach((L, li) => {
    const variants = [0, 1, 2].map((v) => makePeakGeometry(310 + li * 53 + v * 17, L));
    const buckets = [[], [], []];
    for (let i = 0; i < L.count; i++) buckets[Math.floor(rnd() * 3) % 3].push(i);
    buckets.forEach((items, v) => {
      if (!items.length) return;
      const im = new THREE.InstancedMesh(variants[v], mat, items.length);
      im.frustumCulled = false;
      items.forEach((i, k) => {
        const a = (i / L.count) * Math.PI * 2 + (rnd() - 0.5) * 0.14;
        const rad = L.R * (0.9 + rnd() * 0.2);
        const w = L.w0 + rnd() * (L.w1 - L.w0);
        const h = L.h0 + rnd() * (L.h1 - L.h0);
        dummy.position.set(Math.sin(a) * rad, L.base + rnd() * 8, -Math.cos(a) * rad);
        dummy.rotation.set(0, rnd() * 6.28, 0);
        dummy.scale.set(w, h, w * (0.82 + rnd() * 0.3));
        dummy.updateMatrix();
        im.setMatrixAt(k, dummy.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      mountains.add(im);
    });
  });
  scene.add(mountains);
}
function terrainColor(x, s, y, cx, hw, out) {
  const d = Math.abs(x - cx);
  out.set('#e6ecfb');
  if (d < hw) {
    // 활강로: 밝게 다져진 눈
    out.lerp(_cLite.set('#fbf7f4'), 1 - (d / hw) * 0.5);
    out.lerp(_cBlue.set('#a7b8ea'), (d / hw) * (d / hw) * 0.24);
  } else {
    // 설벽: 푸른 그늘 눈
    const o = Math.min(1, (d - hw) / 8);
    out.lerp(_cBlue.set('#9cb1e6'), o * 0.62);
  }
  // 해 받는 사면(노을 웜톤): 좌우 기울기
  const dhdx = (terrainHeight(x + 0.8, s) - terrainHeight(x - 0.8, s)) / 1.6;
  const w = clamp(dhdx * 2.8, 0, 1);
  out.lerp(_cWarm.set('#ffd9b8'), w * 0.5);
  // 미세 노이즈
  const n = hash2(x * 0.31, s * 0.27);
  out.multiplyScalar(0.955 + n * 0.08);
  return out;
}
const _cLite = new THREE.Color(), _cBlue = new THREE.Color(), _cWarm = new THREE.Color();

function buildTerrain() {
  const S0 = -48, S1 = 968, DS = 2.4, NX = 46, HALF = 52;
  const rows = Math.floor((S1 - S0) / DS) + 1, cols = NX + 1;
  const pos = new Float32Array(rows * cols * 3);
  const col = new Float32Array(rows * cols * 3);
  const uv = new Float32Array(rows * cols * 2);
  const tmp = new THREE.Color();
  for (let r = 0; r < rows; r++) {
    const s = S0 + r * DS;
    const cx = courseCenter(Math.max(0, s)), hw = courseHalf(Math.max(0, s));
    for (let c = 0; c < cols; c++) {
      const u = (c / NX) * 2 - 1;
      const x = cx + u * HALF;
      const y = terrainHeight(x, s);
      const k = (r * cols + c) * 3;
      pos[k] = x; pos[k + 1] = y; pos[k + 2] = -s;
      terrainColor(x, s, y, cx, hw, tmp);
      col[k] = tmp.r; col[k + 1] = tmp.g; col[k + 2] = tmp.b;
      const k2 = (r * cols + c) * 2;
      uv[k2] = x * 0.72; uv[k2 + 1] = s * 0.4;
    }
  }
  const idx = new Uint32Array((rows - 1) * NX * 6);
  let o = 0;
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < NX; c++) {
      const a = r * cols + c, b = a + 1, dd = a + cols, e = dd + 1;
      idx[o++] = a; idx[o++] = b; idx[o++] = dd;
      idx[o++] = b; idx[o++] = e; idx[o++] = dd;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.58, metalness: 0.03,
    normalMap: TEX.snowNormal, normalScale: new THREE.Vector2(0.85, 0.85),
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
}

/* ---- 반짝이는 눈 결정 글린트 (설원 위 트와일링 포인트) ---- */
let crystalMat = null;
function buildSnowCrystals() {
  const rnd = mulberry32(31337);
  const N = 1500;
  const pos = new Float32Array(N * 3), ph = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const s = 2 + rnd() * (FINISH + 20);
    const cx = courseCenter(s), hw = courseHalf(s);
    const x = cx + (rnd() * 2 - 1) * (hw + 4.5);
    pos[i * 3] = x;
    pos[i * 3 + 1] = terrainHeight(x, s) + 0.06;
    pos[i * 3 + 2] = -s;
    ph[i] = rnd();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  crystalMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true, fog: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uDpr: { value: renderer.getPixelRatio() } },
    vertexShader: /* glsl */`
      uniform float uT; uniform float uDpr;
      attribute float aPhase;
      varying float vI;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float tw = pow(max(0.0, sin(uT * (2.2 + aPhase * 4.5) + aPhase * 62.0)), 9.0);
        float dist = -mv.z;
        vI = tw * smoothstep(64.0, 22.0, dist) * smoothstep(1.5, 6.0, dist);
        gl_PointSize = vI > 0.01 ? (7.0 + 13.0 * tw) * uDpr * (13.0 / max(1.0, dist)) : 0.0;
      }`,
    fragmentShader: /* glsl */`
      varying float vI;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        float core = smoothstep(0.5, 0.0, d);
        float cross = max(0.0, 1.0 - abs(c.x) * 16.0) * max(0.0, 1.0 - abs(c.y) * 2.6)
                    + max(0.0, 1.0 - abs(c.y) * 16.0) * max(0.0, 1.0 - abs(c.x) * 2.6);
        float a = (core * core * 0.55 + cross * 0.55) * vI;
        if (a < 0.01) discard;
        gl_FragColor = vec4(1.0, 0.96, 0.9, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(geo, crystalMat);
  pts.frustumCulled = false;
  pts.renderOrder = 4;
  scene.add(pts);
}


/* 지오메트리 병합 헬퍼 (비인덱스 + 버텍스 컬러) */
function mergeColored(parts) {
  const prepared = [];
  let total = 0;
  for (const p of parts) {
    let g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    if (p.matrix) g.applyMatrix4(p.matrix);
    prepared.push({ g, colorFn: p.colorFn });
    total += g.attributes.position.count;
  }
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
  let o = 0;
  for (const { g, colorFn } of prepared) {
    const P = g.attributes.position, N = g.attributes.normal;
    const n = P.count;
    pos.set(P.array, o * 3);
    nor.set(N.array, o * 3);
    for (let i = 0; i < n; i++) {
      const c = colorFn(P.getX(i), P.getY(i), P.getZ(i));
      col[(o + i) * 3] = c.r; col[(o + i) * 3 + 1] = c.g; col[(o + i) * 3 + 2] = c.b;
    }
    o += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}

/* 면별 버텍스 컬러 지오메트리 빌더 (로우폴리 스타일) */
class GeoBuilder {
  constructor() { this.pos = []; this.nor = []; this.col = []; }
  add(geo, matrix, faceColorFn) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (matrix) g.applyMatrix4(matrix);
    g.computeVertexNormals();
    const P = g.attributes.position.array, N = g.attributes.normal.array;
    const c = new THREE.Color();
    for (let i = 0; i < P.length; i += 9) {
      const cx = (P[i] + P[i + 3] + P[i + 6]) / 3;
      const cy = (P[i + 1] + P[i + 4] + P[i + 7]) / 3;
      const cz = (P[i + 2] + P[i + 5] + P[i + 8]) / 3;
      faceColorFn(cx, cy, cz, N[i], N[i + 1], N[i + 2], c);
      for (let k = 0; k < 9; k++) this.pos.push(P[i + k]);
      for (let k = 0; k < 9; k++) this.nor.push(N[i + k]);
      this.col.push(c.r, c.g, c.b, c.r, c.g, c.b, c.r, c.g, c.b);
    }
    g.dispose();
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

/* 눈 이불을 뒤집어쓴 전나무 — 불규칙 처진 가지층 + 면별 눈/잎 색 */
function makePineGeometry(seed) {
  const rnd = mulberry32(seed);
  const B = new GeoBuilder();
  const m = new THREE.Matrix4();
  const cTrunkL = new THREE.Color('#5a3a24'), cTrunkD = new THREE.Color('#332015');
  m.makeRotationY(0).setPosition(0, 0.55, 0);
  B.add(new THREE.CylinderGeometry(0.13, 0.23, 1.1, 6), m, (x, y, z, nx, ny, nz, c) => c.copy(ny > 0.4 ? cTrunkL : cTrunkD));
  const tiers = 6;
  const greens = ['#1e5a3e', '#17493a', '#226245', '#154237'];
  const snowA = new THREE.Color('#f7fbff'), snowB = new THREE.Color('#dbe6ff');
  const gA = new THREE.Color(), gB = new THREE.Color();
  let y = 0.82;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const r = 1.30 * (1 - t * 0.76) + (rnd() - 0.5) * 0.1;
    const h = 1.12 * (1 - t * 0.3) + rnd() * 0.1;
    const cone = new THREE.ConeGeometry(r, h, 9, 2, false);
    const pos = cone.attributes.position;
    for (let vi = 0; vi < pos.count; vi++) {
      const px = pos.getX(vi), py = pos.getY(vi), pz = pos.getZ(vi);
      const rr = Math.hypot(px, pz);
      if (rr < 1e-4) continue;
      const ang = Math.atan2(pz, px);
      const hj = hash2(seed + i * 13.1, Math.round(ang * 30) * 0.13);
      const k = 0.84 + 0.32 * hj;
      pos.setX(vi, px * k); pos.setZ(vi, pz * k);
      if (py < -h * 0.5 + 0.02) pos.setY(vi, py - 0.06 - hj * 0.26);
    }
    cone.computeVertexNormals();
    const rot = rnd() * 6.28, ox = (rnd() - 0.5) * 0.16, oz = (rnd() - 0.5) * 0.16;
    m.makeRotationY(rot).setPosition(ox, y + h / 2 - 0.12, oz);
    gA.set(greens[i % greens.length]); gB.copy(gA).offsetHSL(0, 0.02, 0.035);
    B.add(cone, m, (cx, cy, cz, nx, ny, nz, c) => {
      const fy = clamp((cy - (y - 0.12)) / h, 0, 1);
      const ang = Math.atan2(cz, cx);
      const sect = Math.round(ang * 1.45);
      const n1 = hash2(sect * 1.37 + i * 7.3 + seed, i * 3.1 + 2.2);
      // 윗 띠는 거의 다 눈, 아래 띠는 불규칙하게 눈을 뒤집어쓴 가지
      const snowScore = fy * 0.9 + (n1 - 0.5) * 0.85 + 0.36;
      if (snowScore > 0.78) c.copy(snowA).lerp(snowB, clamp(0.45 - ny * 0.6, 0, 1));
      else c.copy(gA).lerp(gB, clamp(ny * 0.6 + 0.5, 0, 1));
    });
    y += h * 0.58;
  }
  return B.build();
}

function makeRockGeometry() {
  const rawRock = new THREE.IcosahedronGeometry(1, 1);
  const base = rawRock.index ? rawRock.toNonIndexed() : rawRock;
  const pos = base.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const n = 0.75 + 0.25 * Math.sin(x * 3.7 + y * 2.9) * Math.cos(z * 3.1 - y * 1.7);
    let ny = y * 0.82 * n;
    if (ny < -0.5) ny = -0.5;
    pos.setXYZ(i, x * n, ny, z * n);
  }
  base.computeVertexNormals();
  const n2 = base.attributes.normal;
  const slate = new THREE.Color('#5b6a92');
  const slate2 = new THREE.Color('#8794b8');
  const snowC = new THREE.Color('#eef3ff');
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), ny = n2.getY(i);
    const k = smoothstep(-0.05, 0.42, y + (ny > 0.35 ? 0.32 : 0));
    c.copy(slate).lerp(slate2, hash2(pos.getX(i) * 3.1, pos.getZ(i) * 2.7)).lerp(snowC, k);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  base.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return base;
}
const _cTmp = new THREE.Color();

function buildVegetation() {
  const vegMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.0 });
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  // 두 가지 수형(풍성/날림)을 섞어 인스턴싱
  const split = [[], []];
  PINES.forEach((t, i) => split[i % 2].push(t));
  const pineGeos = [makePineGeometry(4101), makePineGeometry(7717)];
  split.forEach((list, v) => {
    const mesh = new THREE.InstancedMesh(pineGeos[v], vegMat, list.length);
    list.forEach((t, i) => {
      const y = terrainHeight(t.x, t.s) - 0.18;
      dummy.position.set(t.x, y, -t.s);
      dummy.rotation.set(0, t.rot, 0);
      dummy.scale.set(t.sx, t.sy, t.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      col.setRGB(t.tint[0], t.tint[1], t.tint[2]);
      mesh.setColorAt(i, col);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    scene.add(mesh);
  });

  const rockMesh = new THREE.InstancedMesh(makeRockGeometry(), vegMat, ROCKS.length);
  ROCKS.forEach((t, i) => {
    const y = terrainHeight(t.x, t.s) - 0.12 * t.sy;
    dummy.position.set(t.x, y, -t.s);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.set(t.sx, t.sy, t.sz);
    dummy.updateMatrix();
    rockMesh.setMatrixAt(i, dummy.matrix);
    col.setRGB(t.tint[0], t.tint[1], t.tint[2]);
    rockMesh.setColorAt(i, col);
  });
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;
  rockMesh.frustumCulled = false;
  rockMesh.instanceMatrix.needsUpdate = true;
  if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
  scene.add(rockMesh);
}

const steelMat = new THREE.MeshStandardMaterial({ color: 0x39426e, roughness: 0.5, metalness: 0.35 });
const goldMat = new THREE.MeshStandardMaterial({ color: 0xffc94a, roughness: 0.36, metalness: 0.55, emissive: 0x5a2c00, emissiveIntensity: 0.5 });
const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a4526, roughness: 0.78, metalness: 0.02 });
const woodDarkMat = new THREE.MeshStandardMaterial({ color: 0x4f2b17, roughness: 0.84, metalness: 0.02 });
const snowPileMat = new THREE.MeshStandardMaterial({ color: 0xf3f8ff, roughness: 0.72, metalness: 0.0 });
const lampBrightMat = new THREE.MeshBasicMaterial({ color: 0xffe9b8, toneMapped: false });
const lampHoodMat = new THREE.MeshStandardMaterial({ color: 0x2a2233, roughness: 0.6, metalness: 0.4 });
const snowMoundGeo = new THREE.IcosahedronGeometry(1, 1);

function matTRS(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Matrix4();
  m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
  return m;
}

function mergeGeos(parts) {
  const prepared = [];
  let total = 0;
  for (const p of parts) {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    if (p.matrix) g.applyMatrix4(p.matrix);
    g.computeVertexNormals();
    prepared.push(g);
    total += g.attributes.position.count;
  }
  const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3);
  let o = 0;
  for (const g of prepared) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

function buildBillboards() {
  const boardGeo = new THREE.PlaneGeometry(8.4, 4.2);
  const frameMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.05 });
  // 공용 프레임 지오메트리 (목재 프레임·기둥·버팀대·금색 트림·눈 캡·기초 눈더미·램프 갓)
  const cWood = new THREE.Color('#7a4526'), cWoodD = new THREE.Color('#4f2b17');
  const cSnow = new THREE.Color('#f3f8ff'), cGold = new THREE.Color('#ffc94a'), cHood = new THREE.Color('#2a2233');
  const FB = new GeoBuilder();
  const pick = (c) => (x, y, z, nx, ny, nz, out) => out.copy(c);
  const beam = new THREE.BoxGeometry(9.1, 0.26, 0.34);
  FB.add(beam, matTRS(0, 7.08, -0.06), pick(cWood));
  FB.add(beam, matTRS(0, 2.92, -0.06), pick(cWood));
  const fSide = new THREE.BoxGeometry(0.26, 4.7, 0.34);
  FB.add(fSide, matTRS(-4.42, 5.0, -0.06), pick(cWood));
  FB.add(fSide, matTRS(4.42, 5.0, -0.06), pick(cWood));
  FB.add(new THREE.BoxGeometry(8.72, 0.14, 0.3), matTRS(0, 7.23, 0.02), pick(cGold));
  FB.add(new THREE.BoxGeometry(9.24, 0.2, 0.5), matTRS(0, 7.42, 0.04), pick(cSnow));
  const postG = new THREE.CylinderGeometry(0.15, 0.21, 3.6, 8);
  const braceG = new THREE.BoxGeometry(0.12, 2.0, 0.12);
  const moundG = new THREE.IcosahedronGeometry(1, 1);
  const hoodG = new THREE.BoxGeometry(0.62, 0.18, 0.5);
  for (const px of [-3.0, 3.0]) {
    FB.add(postG, matTRS(px, 1.5, -0.12), pick(cWoodD));
    FB.add(braceG, matTRS(px * 0.82, 2.45, -0.14, 0, 0, px > 0 ? 0.66 : -0.66), pick(cWood));
    FB.add(moundG, matTRS(px, 0.02, -0.12, 0, 0, 0, 0.8, 0.42, 0.66), (x, y, z, nx, ny, nz, out) => out.copy(cSnow).multiplyScalar(0.9 + 0.12 * ny));
    FB.add(hoodG, matTRS(px * 0.9, 7.62, 0.42, 0.35, 0, 0), pick(cHood));
  }
  const frameGeo = FB.build();
  const bulbsGeo = mergeGeos([
    { geo: new THREE.BoxGeometry(0.42, 0.08, 0.34), matrix: matTRS(-2.7, 7.55, 0.5, 0.35, 0, 0) },
    { geo: new THREE.BoxGeometry(0.42, 0.08, 0.34), matrix: matTRS(2.7, 7.55, 0.5, 0.35, 0, 0) },
  ]);
  const glowMatSmall = new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffd9a8, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const washMat = new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffcf98, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  BILL_S.forEach((s, i) => {
    const idx = i % ADS.length;
    const side = i % 2 === 0 ? 1 : -1;
    const cx = courseCenter(s), hw = courseHalf(s);
    const x = cx + side * (hw + 8.4);
    const baseY = terrainHeight(x, s);
    const g = new THREE.Group();
    g.position.set(x, baseY, -s);
    g.rotation.y = -side * 0.3;
    const board = new THREE.Mesh(boardGeo, MAT.bill[idx]);
    board.position.y = 5.0;
    board.castShadow = true;
    g.add(board);
    const frame = new THREE.Mesh(frameGeo, frameMat);
    frame.castShadow = true;
    g.add(frame);
    g.add(new THREE.Mesh(bulbsGeo, lampBrightMat));
    // 배너 위 스포트라이트 글로우 (갓 양쪽을 하나의 스프라이트로 슬쩍 비춤)
    const gl = new THREE.Sprite(glowMatSmall);
    gl.scale.set(6.4, 2.4, 1); gl.position.set(0, 7.46, 0.62); g.add(gl);
    const wash = new THREE.Sprite(washMat);
    wash.position.set(0, 5.2, 0.5); wash.scale.set(12.5, 7.0, 1); g.add(wash);
    scene.add(g);
    CULL.push({ g, s });
    AD_SIGNS.push({ type: 'billboard', idx, x, y: baseY + 5.0, z: -s });
  });
}

function buildFlags() {
  const flagGeo = new THREE.PlaneGeometry(1.5, 3.3);
  const flagPoleMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.08 });
  const cWood = new THREE.Color('#7a4526'), cSnow = new THREE.Color('#f3f8ff'), cGold = new THREE.Color('#ffc94a');
  const FB = new GeoBuilder();
  FB.add(new THREE.CylinderGeometry(0.05, 0.085, 5.2, 7), matTRS(0, 2.6, 0), (x, y, z, nx, ny, nz, out) => out.copy(cWood));
  FB.add(new THREE.IcosahedronGeometry(1, 1), matTRS(0, 0.02, 0, 0, 0, 0, 0.5, 0.26, 0.5), (x, y, z, nx, ny, nz, out) => out.copy(cSnow));
  FB.add(new THREE.SphereGeometry(0.1, 8, 6), matTRS(0, 5.24, 0), (x, y, z, nx, ny, nz, out) => out.copy(cGold));
  const poleGeo = FB.build();
  for (let i = 0; i < 42; i++) {
    const s = 9 + i * 21.2;
    if (s > FINISH - 6) break;
    const side = i % 2 === 0 ? -1 : 1;
    const cx = courseCenter(s), hw = courseHalf(s);
    const x = cx + side * (hw + 2.7);
    const baseY = terrainHeight(x, s);
    const idx = (i + 2) % ADS.length;
    const g = new THREE.Group();
    g.position.set(x, baseY, -s);
    g.rotation.y = -side * 0.22;
    const pole = new THREE.Mesh(poleGeo, flagPoleMat);
    pole.castShadow = true;
    g.add(pole);
    const flag = new THREE.Mesh(flagGeo, MAT.flag[idx]);
    flag.position.set(0, 3.15, 0.05);
    flag.castShadow = true;
    g.add(flag);
    scene.add(g);
    CULL.push({ g, s });
    AD_SIGNS.push({ type: 'flag', idx, x, y: baseY + 3.15, z: -s });
  }
}

function buildRamps() {
  const w = RAMP_W / 2, L = RAMP_L, H = RAMP_H;
  const v = [
    // 눈 윗면
    -w, 0, 0, w, 0, 0, w, H, -L, -w, 0, 0, w, H, -L, -w, H, -L,
    // 앞면(낙차)
    -w, H, -L, w, H, -L, w, -1.4, -L, -w, H, -L, w, -1.4, -L, -w, -1.4, -L,
  ];
  const wedgeGeo = new THREE.BufferGeometry();
  wedgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  wedgeGeo.computeVertexNormals();
  const wedgeMat = new THREE.MeshStandardMaterial({ color: 0xf4f8ff, roughness: 0.46, metalness: 0.02, side: THREE.DoubleSide });
  // 목재 측벽 (양옆 삼각 패널)
  const sidePos = [];
  for (const sx of [-w - 0.02, w + 0.02]) {
    sidePos.push(sx, 0, 0, sx, -1.4, 0, sx, -1.4, -L, sx, 0, 0, sx, -1.4, -L, sx, H, -L);
  }
  const sideGeo = new THREE.BufferGeometry();
  sideGeo.setAttribute('position', new THREE.Float32BufferAttribute(sidePos, 3));
  sideGeo.computeVertexNormals();
  const sideMat = new THREE.MeshStandardMaterial({ color: 0x7c4a2a, roughness: 0.8, side: THREE.DoubleSide });
  const decalGeo = new THREE.PlaneGeometry(RAMP_W - 0.5, Math.hypot(L, H) - 0.5);
  const decalRot = -Math.PI / 2 + Math.atan2(H, L);
  const corniceGeo = new THREE.CylinderGeometry(0.17, 0.17, RAMP_W + 0.1, 8);
  const neonGeo = new THREE.BoxGeometry(0.065, 0.065, Math.hypot(L, H));
  const neonMat = new THREE.MeshBasicMaterial({ color: 0x66efff, toneMapped: false });
  const pillarGeo = new THREE.CylinderGeometry(0.18, 0.22, 1, 8);
  const logGeo = new THREE.CylinderGeometry(0.2, 0.26, 1, 9);
  const bandGeo = new THREE.TorusGeometry(0.255, 0.045, 6, 14);
  const barGeo = new THREE.BoxGeometry(RAMP_W + 3.8, 0.3, 0.36);
  const barTrimGeo = new THREE.BoxGeometry(RAMP_W + 3.9, 0.1, 0.42);
  const bannerGeo = new THREE.PlaneGeometry(9.8, 1.84);
  const braceGeo = new THREE.BoxGeometry(0.11, 1.7, 0.11);
  const hoodGeo = new THREE.BoxGeometry(0.6, 0.18, 0.48);
  const bulbGeo = new THREE.BoxGeometry(0.4, 0.08, 0.32);
  const glowMat = new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffd9a8, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const washMat = new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffcf98, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });

  RAMPS.forEach((r, i) => {
    // 웨지
    const rg = new THREE.Group();
    rg.position.set(r.x, r.baseY, -r.s0);
    const wedge = new THREE.Mesh(wedgeGeo, wedgeMat);
    wedge.castShadow = true;
    wedge.receiveShadow = true;
    rg.add(wedge);
    const sides = new THREE.Mesh(sideGeo, sideMat);
    sides.castShadow = true;
    rg.add(sides);
    const decal = new THREE.Mesh(decalGeo, MAT.chev);
    decal.position.set(0, H / 2 + 0.035, -L / 2);
    decal.rotation.x = decalRot;
    decal.renderOrder = 1;
    rg.add(decal);
    // 상단 눈 코니스(말린 눈더미) + 네온 엣지 스트립
    const cornice = new THREE.Mesh(corniceGeo, snowPileMat);
    cornice.rotation.z = Math.PI / 2;
    cornice.position.set(0, H + 0.05, -L);
    rg.add(cornice);
    for (const sx of [-w - 0.045, w + 0.045]) {
      const strip = new THREE.Mesh(neonGeo, neonMat);
      strip.position.set(sx, H / 2 + 0.03, -L / 2);
      strip.rotation.x = Math.atan2(H, L);
      rg.add(strip);
    }
    // 받침 목재 기둥
    for (const px of [-w + 0.35, w - 0.35]) {
      const p = new THREE.Mesh(pillarGeo, woodDarkMat);
      p.scale.y = H + 1.4;
      p.position.set(px, (H - 1.4) / 2, -L + 0.45);
      rg.add(p);
    }
    scene.add(rg);
    CULL.push({ g: rg, s: r.s0 });

    // 아치 배너 (통나무 기둥 + 금속 밴드 + 대각 트러스 + 눈 기초 + 스포트라이트)
    const archS = r.s0 - 1.4;
    const gy = terrainHeight(r.x, archS);
    const span = RAMP_HALF + 1.25;
    const pillarH = 6.4;
    const ag = new THREE.Group();
    ag.position.set(r.x, 0, -archS);
    for (const px of [-span, span]) {
      const p = new THREE.Mesh(logGeo, woodMat);
      p.scale.y = pillarH;
      p.position.set(px, gy + pillarH / 2 - 1.0, 0);
      p.castShadow = true;
      ag.add(p);
      for (const by of [0.45, 4.6]) {
        const band = new THREE.Mesh(bandGeo, goldMat);
        band.rotation.x = Math.PI / 2;
        band.position.set(px, gy + by, 0);
        ag.add(band);
      }
      const mound = new THREE.Mesh(snowMoundGeo, snowPileMat);
      mound.position.set(px, gy - 0.92, 0);
      mound.scale.set(0.95, 0.55, 0.95);
      ag.add(mound);
      const brace = new THREE.Mesh(braceGeo, woodDarkMat);
      brace.position.set(px * 0.85, gy + 4.1, 0.0);
      brace.rotation.z = px > 0 ? 0.72 : -0.72;
      ag.add(brace);
    }
    const bar = new THREE.Mesh(barGeo, woodDarkMat);
    bar.position.set(0, gy + 5.56, 0);
    bar.castShadow = true;
    ag.add(bar);
    const barTrim = new THREE.Mesh(barTrimGeo, goldMat);
    barTrim.position.set(0, gy + 5.74, 0);
    ag.add(barTrim);
    const banner = new THREE.Mesh(bannerGeo, MAT.arch[(i + 1) % ADS.length]);
    // 배너는 기둥 앞쪽에 부착 — 기둥이 배너 글자(오른쪽 '바로가기' 알약)를 가리지 않도록
    banner.position.set(0, gy + 4.5, 0.24);
    ag.add(banner);
    for (const px of [-span + 0.25, span - 0.25]) {
      const hood = new THREE.Mesh(hoodGeo, lampHoodMat);
      hood.position.set(px, gy + 6.04, 0.34); hood.rotation.x = 0.4; ag.add(hood);
      const bulb = new THREE.Mesh(bulbGeo, lampBrightMat);
      bulb.position.set(px, gy + 5.97, 0.42); bulb.rotation.x = 0.4; ag.add(bulb);
      const gl = new THREE.Sprite(glowMat);
      gl.scale.set(2.2, 2.2, 1); gl.position.set(px, gy + 5.9, 0.56); ag.add(gl);
    }
    const wash = new THREE.Sprite(washMat);
    wash.position.set(0, gy + 4.5, 0.6); wash.scale.set(13, 5.2, 1); ag.add(wash);
    scene.add(ag);
    CULL.push({ g: ag, s: archS });
    AD_SIGNS.push({ type: 'arch', idx: (i + 1) % ADS.length, x: r.x, y: gy + 4.5, z: -archS });
  });
}


let gateMats = null;
function buildGates() {
  const ringGeo = new THREE.TorusGeometry(2.55, 0.09, 6, 30, Math.PI);
  const glowGeo = new THREE.TorusGeometry(2.55, 0.24, 6, 30, Math.PI);
  const signGeo = new THREE.PlaneGeometry(2.9, 1.09);
  const postGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.9, 6);
  const hangerGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.75, 5);
  gateMats = {
    core: new THREE.MeshBasicMaterial({ color: 0xb9faff, toneMapped: false }),
    glow: new THREE.MeshBasicMaterial({ color: 0x2bd4ff, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    post: new THREE.MeshBasicMaterial({ color: 0x57d8ff, toneMapped: false }),
  };
  for (const gt of GATES) {
    const gy = terrainHeight(gt.x, gt.s);
    const g = new THREE.Group();
    g.position.set(gt.x, gy, -gt.s);
    const core = new THREE.Mesh(ringGeo, gateMats.core);
    g.add(core);
    const glow = new THREE.Mesh(glowGeo, gateMats.glow);
    glow.position.z = -0.04;
    g.add(glow);
    for (const px of [-2.55, 2.55]) {
      const post = new THREE.Mesh(postGeo, gateMats.post);
      post.position.set(px, 0.3, 0);
      g.add(post);
    }
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(4.9, 2.5), MAT.gateDisc);
    disc.position.set(0, 1.25, -0.06);
    g.add(disc);
    const sign = new THREE.Mesh(signGeo, MAT.gateSign);
    sign.position.set(0, 3.78, 0.06);
    g.add(sign);
    for (const hx of [-0.85, 0.85]) {
      const hg = new THREE.Mesh(hangerGeo, gateMats.post);
      hg.position.set(hx, 2.9, 0.04);
      g.add(hg);
    }
    scene.add(g);
    CULL.push({ g, s: gt.s, behind: 2.0 });
  }
}

function buildFinishArch() {
  const fs = 897;
  const cx = courseCenter(fs), hw = courseHalf(fs);
  const gy = terrainHeight(cx, fs);
  const span = hw + 1.5;
  const g = new THREE.Group();
  g.position.set(0, 0, -fs);
  const logGeo = new THREE.CylinderGeometry(0.3, 0.36, 1, 10);
  const bandGeo = new THREE.TorusGeometry(0.355, 0.06, 6, 16);
  const glowMat = new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffd9a8, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  for (const px of [cx - span, cx + span]) {
    const p = new THREE.Mesh(logGeo, woodMat);
    p.scale.y = 8.6;
    p.position.set(px, gy + 3.3, 0);
    p.castShadow = true;
    g.add(p);
    for (const by of [0.9, 3.6, 6.4]) {
      const band = new THREE.Mesh(bandGeo, goldMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(px, gy + by, 0);
      g.add(band);
    }
    const mound = new THREE.Mesh(snowMoundGeo, snowPileMat);
    mound.position.set(px, gy - 0.1, 0);
    mound.scale.set(1.2, 0.7, 1.2);
    g.add(mound);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), goldMat);
    ball.position.set(px, gy + 7.8, 0);
    g.add(ball);
    const gl = new THREE.Sprite(glowMat);
    gl.scale.set(3.2, 3.2, 1); gl.position.set(px, gy + 7.8, 0.3);
    g.add(gl);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 0.9, 0.34, 0.55), woodDarkMat);
  bar.position.set(cx, gy + 7.42, 0);
  g.add(bar);
  const barTrim = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 1.0, 0.12, 0.6), goldMat);
  barTrim.position.set(cx, gy + 7.62, 0);
  g.add(barTrim);
  const snowBar = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 1.0, 0.16, 0.62), snowPileMat);
  snowBar.position.set(cx, gy + 7.76, 0);
  g.add(snowBar);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(17.6, 3.3), MAT.finish);
  banner.position.set(cx, gy + 5.58, 0.34);
  g.add(banner);
  scene.add(g);
  CULL.push({ g, s: fs });
}

let coinMesh = null, coinStarMesh = null;
function buildCoins() {
  // 베벨이 들어간 황금 링 (바깥 테두리 둥근 단면)
  const prof = [
    new THREE.Vector2(0.29, -0.055), new THREE.Vector2(0.42, -0.085), new THREE.Vector2(0.52, -0.055),
    new THREE.Vector2(0.56, 0.0), new THREE.Vector2(0.52, 0.055), new THREE.Vector2(0.42, 0.085),
    new THREE.Vector2(0.29, 0.055), new THREE.Vector2(0.275, 0.0), new THREE.Vector2(0.29, -0.055),
  ];
  const ringGeo = new THREE.LatheGeometry(prof, 24);
  ringGeo.rotateX(Math.PI / 2);
  // 가운데 5각 별 엠블럼
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 === 0 ? 0.24 : 0.105;
    const sx = Math.cos(a) * r, sy = Math.sin(a) * r;
    if (i === 0) star.moveTo(sx, sy); else star.lineTo(sx, sy);
  }
  star.closePath();
  const starGeo = new THREE.ExtrudeGeometry(star, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.022, bevelSize: 0.028, bevelSegments: 2, curveSegments: 1 });
  starGeo.translate(0, 0, -0.03);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffcf3f, emissive: 0xff9410, emissiveIntensity: 0.42,
    metalness: 0.85, roughness: 0.22,
  });
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xfff0a8, emissive: 0xffb020, emissiveIntensity: 0.62,
    metalness: 0.8, roughness: 0.2,
  });
  coinMesh = new THREE.InstancedMesh(ringGeo, mat, COINS.length);
  coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  coinMesh.frustumCulled = false;
  scene.add(coinMesh);
  coinStarMesh = new THREE.InstancedMesh(starGeo, starMat, COINS.length);
  coinStarMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  coinStarMesh.frustumCulled = false;
  scene.add(coinStarMesh);
}

/* ----------------------------------------------------------------------------
   8-b) 코스 옆 스트링 라이트 · 통나무 산장 · 눈사람 · 곤돌라
---------------------------------------------------------------------------- */
let bulbMat = null;
let gondolaCabins = [];

function buildStringLights() {
  const rnd = mulberry32(808);
  const step = 12.5;
  const postGeo = new THREE.CylinderGeometry(0.055, 0.078, 1.45, 6);
  postGeo.translate(0, 0.725, 0);
  const postMat = new THREE.MeshStandardMaterial({ color: 0x5e3a22, roughness: 0.85 });
  const capGeo = new THREE.SphereGeometry(0.085, 6, 5);
  const railGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 5);
  railGeo.rotateX(Math.PI / 2);
  const posts = [];
  for (const side of [-1, 1]) {
    const offset = side > 0 ? 0 : step * 0.5;
    for (let s = 6 + offset; s < FINISH - 2; s += step) {
      const cx = courseCenter(s), hw = courseHalf(s);
      const x = cx + side * (hw + 1.05);
      posts.push({ x, y: terrainHeight(x, s), s, side });
    }
  }
  const postMesh = new THREE.InstancedMesh(postGeo, postMat, posts.length);
  const capMesh = new THREE.InstancedMesh(capGeo, snowPileMat, posts.length);
  const dummy = new THREE.Object3D();
  posts.forEach((p, i) => {
    dummy.position.set(p.x, p.y - 0.1, -p.s);
    dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
    dummy.updateMatrix(); postMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p.x, p.y + 1.36, -p.s); dummy.scale.set(1, 0.55, 1);
    dummy.updateMatrix(); capMesh.setMatrixAt(i, dummy.matrix);
  });
  postMesh.castShadow = true; postMesh.frustumCulled = false; capMesh.frustumCulled = false;
  scene.add(postMesh); scene.add(capMesh);

  const rails = [];
  for (let i = 0; i < posts.length - 1; i++) {
    const a = posts[i], b = posts[i + 1];
    if (a.side === b.side) rails.push([a, b]);
  }
  const railMesh = new THREE.InstancedMesh(railGeo, postMat, rails.length);
  const zAxis = new THREE.Vector3(0, 0, 1);
  rails.forEach(([a, b], i) => {
    const p0 = new THREE.Vector3(a.x, a.y + 0.55, -a.s), p1 = new THREE.Vector3(b.x, b.y + 0.55, -b.s);
    const dir = p1.clone().sub(p0);
    const len = dir.length(); dir.normalize();
    dummy.position.copy(p0).add(p1).multiplyScalar(0.5);
    dummy.quaternion.setFromUnitVectors(zAxis, dir);
    dummy.scale.set(1, 1, len);
    dummy.updateMatrix();
    railMesh.setMatrixAt(i, dummy.matrix);
  });
  railMesh.castShadow = true; railMesh.frustumCulled = false;
  scene.add(railMesh);

  // 기둥 사이 처진 전선 + 따뜻한 전구 포인트
  const wirePos = [], bulbs = [];
  for (const [a, b] of rails) {
    const n = 8;
    let prev = null;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const x = a.x + (b.x - a.x) * t;
      const z = -(a.s + (b.s - a.s) * t);
      const y = a.y + (b.y - a.y) * t + 1.36 - Math.sin(t * Math.PI) * 0.42;
      if (prev) wirePos.push(prev[0], prev[1], prev[2], x, y, z);
      if (k > 0 && k < n) bulbs.push(x, y - 0.05, z);
      prev = [x, y, z];
    }
  }
  const wireGeo = new THREE.BufferGeometry();
  wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wirePos, 3));
  const wire = new THREE.LineSegments(wireGeo, new THREE.LineBasicMaterial({ color: 0x2e2018, transparent: true, opacity: 0.75 }));
  wire.frustumCulled = false;
  scene.add(wire);

  const bGeo = new THREE.BufferGeometry();
  bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bulbs, 3));
  const phase = new Float32Array(bulbs.length / 3);
  for (let i = 0; i < phase.length; i++) phase[i] = rnd();
  bGeo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  bulbMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true, fog: false, blending: THREE.AdditiveBlending,
    uniforms: { uT: { value: 0 }, uDpr: { value: renderer.getPixelRatio() } },
    vertexShader: /* glsl */`
      uniform float uT; uniform float uDpr;
      attribute float aPhase;
      varying float vA;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        float dist = -mv.z;
        float tw = 0.82 + 0.18 * sin(uT * 2.4 + aPhase * 40.0);
        vA = tw * smoothstep(130.0, 42.0, dist) * smoothstep(1.0, 3.0, dist);
        gl_PointSize = vA > 0.01 ? uDpr * clamp(250.0 / max(1.0, dist), 2.5, 46.0) : 0.0;
      }`,
    fragmentShader: /* glsl */`
      varying float vA;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float glow = smoothstep(0.5, 0.05, d);
        float core = smoothstep(0.17, 0.0, d);
        vec3 col = mix(vec3(1.0, 0.4, 0.08), vec3(1.0, 0.86, 0.52), core);
        gl_FragColor = vec4(col, (glow * 0.55 + core * 0.95) * vA);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const bPts = new THREE.Points(bGeo, bulbMat);
  bPts.frustumCulled = false;
  bPts.renderOrder = 3;
  scene.add(bPts);
}

/* 통나무 산장 (창문은 별도 발광 지오메트리) */
function makeLodgeGeometry() {
  const B = new GeoBuilder();
  const cStone = new THREE.Color('#6d7390'), cStoneD = new THREE.Color('#4e5470');
  const cWall = new THREE.Color('#8a5630'), cWallD = new THREE.Color('#6e4122'), cWallL = new THREE.Color('#a56b3d');
  const cRoof = new THREE.Color('#f6faff'), cRoofD = new THREE.Color('#c9d8f6');
  const cDoor = new THREE.Color('#3f2415');
  const cChim = new THREE.Color('#7c4a3e');
  // 기초석
  B.add(new THREE.BoxGeometry(4.7, 1.4, 3.9), matTRS(0, 0.1, 0), (x, y, z, nx, ny, nz, c) => c.copy(ny > 0.5 ? cStone : cStoneD));
  // 통나무 벽 5단
  const logR = 0.24;
  const wallFn = (x, y, z, nx, ny, nz, c) => c.copy(ny > 0.3 ? cWallL : (ny < -0.5 ? cWallD : cWall)).multiplyScalar(0.9 + 0.2 * hash2(x * 2.1 + y * 1.7, z * 3.3));
  const logX = new THREE.CylinderGeometry(logR, logR, 4.25, 8); logX.rotateZ(Math.PI / 2);
  const logZ = new THREE.CylinderGeometry(logR, logR, 3.35, 8); logZ.rotateX(Math.PI / 2);
  for (let k = 0; k < 5; k++) {
    const y = 0.95 + k * 0.42;
    B.add(logX, matTRS(0, y, 1.45), wallFn);
    B.add(logX, matTRS(0, y, -1.45), wallFn);
    B.add(logZ, matTRS(-2.0, y, 0), wallFn);
    B.add(logZ, matTRS(2.0, y, 0), wallFn);
  }
  // 박공 삼각벽
  const tri = new THREE.Shape();
  tri.moveTo(-2.15, 0); tri.lineTo(2.15, 0); tri.lineTo(0, 1.35); tri.closePath();
  const gable = new THREE.ExtrudeGeometry(tri, { depth: 3.0, bevelEnabled: false });
  gable.translate(0, 0, -1.5);
  B.add(gable, matTRS(0, 2.95, 0), (x, y, z, nx, ny, nz, c) => c.copy(cWallD));
  // 눈 덮인 지붕 경사판
  const roofFn = (x, y, z, nx, ny, nz, c) => c.copy(ny > 0.25 ? cRoof : cRoofD);
  const roofGeo = new THREE.BoxGeometry(5.1, 0.26, 2.85);
  B.add(roofGeo, matTRS(0, 3.68, 1.12, 0.54, 0, 0), roofFn);
  B.add(roofGeo, matTRS(0, 3.68, -1.12, -0.54, 0, 0), roofFn);
  const ridge = new THREE.CylinderGeometry(0.2, 0.2, 5.15, 8); ridge.rotateZ(Math.PI / 2);
  B.add(ridge, matTRS(0, 4.44, 0), (x, y, z, nx, ny, nz, c) => c.copy(cRoof));
  // 굴뚝 + 눈 모자
  B.add(new THREE.BoxGeometry(0.55, 1.5, 0.55), matTRS(1.15, 4.35, -0.55), (x, y, z, nx, ny, nz, c) => c.copy(cChim));
  B.add(new THREE.BoxGeometry(0.72, 0.16, 0.72), matTRS(1.15, 5.16, -0.55), (x, y, z, nx, ny, nz, c) => c.copy(cRoof));
  // 문
  B.add(new THREE.BoxGeometry(0.82, 1.35, 0.1), matTRS(-1.25, 1.45, 1.62), (x, y, z, nx, ny, nz, c) => c.copy(cDoor));
  return B.build();
}
function makeLodgeGlowGeometry() {
  const parts = [];
  parts.push({ geo: new THREE.BoxGeometry(0.78, 0.66, 0.08), matrix: matTRS(0.75, 1.85, 1.63) });
  parts.push({ geo: new THREE.BoxGeometry(0.62, 0.62, 0.08), matrix: matTRS(0, 2.5, 1.63) });
  parts.push({ geo: new THREE.BoxGeometry(0.08, 0.62, 0.72), matrix: matTRS(2.2, 1.85, 0.35) });
  parts.push({ geo: new THREE.BoxGeometry(0.08, 0.62, 0.72), matrix: matTRS(-2.2, 1.85, -0.35) });
  return mergeGeos(parts);
}

function makeSnowmanGeometry() {
  const B = new GeoBuilder();
  const cSnow = new THREE.Color('#f8fbff'), cSnowD = new THREE.Color('#dce7ff');
  const snowFn = (x, y, z, nx, ny, nz, c) => c.copy(cSnow).lerp(cSnowD, clamp(0.42 - ny * 0.5, 0, 1));
  const coal = new THREE.Color('#241c22');
  const coalFn = (x, y, z, nx, ny, nz, c) => c.copy(coal);
  B.add(new THREE.SphereGeometry(0.62, 10, 8), matTRS(0, 0.55, 0), snowFn);
  B.add(new THREE.SphereGeometry(0.45, 10, 8), matTRS(0, 1.32, 0), snowFn);
  B.add(new THREE.SphereGeometry(0.32, 10, 8), matTRS(0, 1.9, 0), snowFn);
  B.add(new THREE.ConeGeometry(0.07, 0.34, 6), matTRS(0, 1.9, 0.44, Math.PI / 2, 0, 0), (x, y, z, nx, ny, nz, c) => c.set('#f08a2a'));
  B.add(new THREE.SphereGeometry(0.04, 5, 4), matTRS(-0.11, 2.02, 0.27), coalFn);
  B.add(new THREE.SphereGeometry(0.04, 5, 4), matTRS(0.11, 2.02, 0.27), coalFn);
  B.add(new THREE.SphereGeometry(0.045, 5, 4), matTRS(0, 1.38, 0.42), coalFn);
  B.add(new THREE.SphereGeometry(0.045, 5, 4), matTRS(0, 1.13, 0.40), coalFn);
  B.add(new THREE.CylinderGeometry(0.2, 0.29, 0.32, 10), matTRS(0, 2.32, 0, 0.08, 0, 0), (x, y, z, nx, ny, nz, c) => c.set('#c0392b'));
  const twig = new THREE.CylinderGeometry(0.025, 0.035, 0.9, 5);
  B.add(twig, matTRS(-0.64, 1.56, 0, 0, 0, 1.06), (x, y, z, nx, ny, nz, c) => c.set('#4c3222'));
  B.add(twig, matTRS(0.64, 1.56, 0, 0, 0, -1.06), (x, y, z, nx, ny, nz, c) => c.set('#4c3222'));
  return B.build();
}

function buildScenery() {
  // --- 통나무 산장 ---
  const lodgeGeo = makeLodgeGeometry();
  const lodgeGlowGeo = makeLodgeGlowGeometry();
  const lodgeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffcf82, toneMapped: false });
  const spots = [
    { s: 26, side: -1, out: 13.5, sc: 0.95, rot: 0 },
    { s: 104, side: 1, out: 16, sc: 0.9, rot: 0 },
    { s: 186, side: -1, out: 15, sc: 1.08, rot: 0 },
    { s: 268, side: 1, out: 17, sc: 0.98, rot: 0 },
    { s: 352, side: -1, out: 14, sc: 0.92, rot: 0 },
    { s: 442, side: 1, out: 15, sc: 1.06, rot: 0 },
    { s: 530, side: -1, out: 16.5, sc: 0.94, rot: 0 },
    { s: 622, side: 1, out: 14.5, sc: 1.02, rot: 0 },
    { s: 710, side: -1, out: 15.5, sc: 0.96, rot: 0 },
    { s: 800, side: 1, out: 15, sc: 1.08, rot: 0 },
    { s: 866, side: -1, out: 14, sc: 0.92, rot: 0 },
  ];
  const dummy = new THREE.Object3D();
  const lodgeMesh = new THREE.InstancedMesh(lodgeGeo, lodgeMat, spots.length);
  const glowMesh = new THREE.InstancedMesh(lodgeGlowGeo, glowMat, spots.length);
  const haloMat = new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffc070, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false });
  const snowmanSpots = [];
  spots.forEach((sp, i) => {
    const cx = courseCenter(sp.s), hw = courseHalf(sp.s);
    const x = cx + sp.side * (hw + sp.out);
    const y = terrainHeight(x, sp.s) - 0.7;
    const ry = sp.side > 0 ? -Math.PI / 2 : Math.PI / 2;
    dummy.position.set(x, y, -sp.s);
    dummy.rotation.set(0, ry, 0);
    dummy.scale.set(sp.sc, sp.sc, sp.sc);
    dummy.updateMatrix();
    lodgeMesh.setMatrixAt(i, dummy.matrix);
    glowMesh.setMatrixAt(i, dummy.matrix);
    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(8 * sp.sc, 5.5 * sp.sc, 1);
    halo.position.set(x + Math.sin(ry) * 2.3 * sp.sc, y + 2.1 * sp.sc, -sp.s + Math.cos(ry) * 2.3 * sp.sc);
    scene.add(halo);
    // 산장 근처 눈사람 위치
    const sx = cx + sp.side * (hw + sp.out - 5.5);
    snowmanSpots.push({ x: sx, s: sp.s + 3, y: terrainHeight(sx, sp.s + 3) - 0.05, ry: ry + (i % 2 ? 0.4 : -0.3), sc: 0.85 + (i % 3) * 0.12 });
  });
  lodgeMesh.castShadow = true; lodgeMesh.receiveShadow = true; lodgeMesh.frustumCulled = false;
  glowMesh.frustumCulled = false;
  scene.add(lodgeMesh); scene.add(glowMesh);

  // --- 눈사람 ---
  const snowmanGeo = makeSnowmanGeometry();
  const snowmanMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.0 });
  const smMesh = new THREE.InstancedMesh(snowmanGeo, snowmanMat, snowmanSpots.length);
  snowmanSpots.forEach((p, i) => {
    dummy.position.set(p.x, p.y, -p.s);
    dummy.rotation.set(0, p.ry, 0);
    dummy.scale.set(p.sc, p.sc, p.sc);
    dummy.updateMatrix(); smMesh.setMatrixAt(i, dummy.matrix);
  });
  smMesh.castShadow = true; smMesh.frustumCulled = false;
  scene.add(smMesh);

  // --- 곤돌라 리프트 (왼쪽 설벽 위) ---
  const towerMat = new THREE.MeshStandardMaterial({ color: 0x64719b, roughness: 0.55, metalness: 0.45 });
  const towerGeo = mergeGeos([
    { geo: new THREE.CylinderGeometry(0.16, 0.28, 8.6, 8), matrix: matTRS(0, 4.3, 0) },
    { geo: new THREE.BoxGeometry(3.6, 0.22, 0.28), matrix: matTRS(0, 8.55, 0) },
    { geo: new THREE.TorusGeometry(0.28, 0.07, 6, 12), matrix: matTRS(-1.55, 8.86, 0, 0, Math.PI / 2, 0) },
    { geo: new THREE.TorusGeometry(0.28, 0.07, 6, 12), matrix: matTRS(1.55, 8.86, 0, 0, Math.PI / 2, 0) },
    { geo: new THREE.BoxGeometry(0.55, 0.55, 0.55), matrix: matTRS(0, 0.25, 0) },
  ]);
  const TS = [22, 122, 222, 322, 422, 522, 622, 722, 822];
  const towers = TS.map((s) => {
    const cx = courseCenter(s), hw = courseHalf(s);
    const x = cx - (hw + 24);
    return { s, x, y: terrainHeight(x, s) - 0.5 };
  });
  const towerMesh = new THREE.InstancedMesh(towerGeo, towerMat, towers.length);
  towers.forEach((t, i) => {
    dummy.position.set(t.x, t.y, -t.s); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1);
    dummy.updateMatrix(); towerMesh.setMatrixAt(i, dummy.matrix);
  });
  towerMesh.castShadow = true; towerMesh.frustumCulled = false;
  scene.add(towerMesh);
  const cabColors = [0xd4472f, 0x2d8f9c, 0xe0a52e];
  const cabinMats = cabColors.map(c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.15 }));
  const cabinWinMat = new THREE.MeshBasicMaterial({ color: 0xffd98e, toneMapped: false });
  const armGeo = mergeGeos([
    { geo: new THREE.CylinderGeometry(0.045, 0.045, 1.15, 5), matrix: matTRS(0, -0.57, 0) },
    { geo: new THREE.BoxGeometry(0.08, 0.08, 0.7), matrix: matTRS(0, -1.15, 0.08) },
    { geo: new THREE.BoxGeometry(1.12, 0.95, 0.9), matrix: matTRS(0, -1.62, 0.08) },
  ]);
  const winGeo = new THREE.BoxGeometry(1.18, 0.3, 0.96);
  const cablePos = [];
  gondolaCabins = [];
  for (let i = 0; i < towers.length - 1; i++) {
    const a = towers[i], b = towers[i + 1];
    const ax = a.x - 1.55, bx = b.x - 1.55;
    let prev = null;
    const ptAt = (tt) => [
      ax + (bx - ax) * tt,
      a.y + 9.0 + ((b.y - a.y) * tt) - Math.sin(tt * Math.PI) * 1.3,
      -(a.s + (b.s - a.s) * tt),
    ];
    for (let k = 0; k <= 6; k++) {
      const p = ptAt(k / 6);
      if (prev) cablePos.push(prev[0], prev[1], prev[2], p[0], p[1], p[2]);
      prev = p;
    }
    [0.3, 0.68].forEach((tt, j) => {
      const p = ptAt(tt);
      const grp = new THREE.Group();
      grp.position.set(p[0], p[1], p[2]);
      grp.add(new THREE.Mesh(armGeo, cabinMats[(i + j) % 3]));
      const win = new THREE.Mesh(winGeo, cabinWinMat);
      win.position.set(0, -1.55, 0.08);
      grp.add(win);
      scene.add(grp);
      CULL.push({ g: grp, s: a.s + (b.s - a.s) * tt });
      gondolaCabins.push({ g: grp, phase: i * 1.7 + tt * 5 });
    });
  }
  const cableGeo = new THREE.BufferGeometry();
  cableGeo.setAttribute('position', new THREE.Float32BufferAttribute(cablePos, 3));
  const cable = new THREE.LineSegments(cableGeo, new THREE.LineBasicMaterial({ color: 0x2e3554 }));
  cable.frustumCulled = false;
  scene.add(cable);
}


/* ----------------------------------------------------------------------------
   9) 플레이어 썰매 · 눈 파티클 · 리본 트레일
---------------------------------------------------------------------------- */
const player = new THREE.Group();
player.rotation.order = 'YXZ';
const RIDER_SC = 1.12;
let rider = null, scarfTails = [], pomMesh = null;
let landSquash = 0, airTuck = 0;

function buildPlayer() {
  const woodLight = new THREE.MeshStandardMaterial({ color: 0xc07840, roughness: 0.6, metalness: 0.02 });
  const woodMid = new THREE.MeshStandardMaterial({ color: 0x96562c, roughness: 0.66, metalness: 0.02 });
  const woodDeep = new THREE.MeshStandardMaterial({ color: 0x62361c, roughness: 0.74, metalness: 0.02 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xdde5f4, roughness: 0.22, metalness: 0.85 });
  const leather = new THREE.MeshStandardMaterial({ color: 0x6b3520, roughness: 0.8, metalness: 0.05 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xcaa468, roughness: 0.9 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.32, metalness: 0.75, emissive: 0x3a2200, emissiveIntensity: 0.4 });

  const addMesh = (parent, geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    parent.add(m);
    return m;
  };

  /* ---------- 1) 레트로 알파인 목재 썰매 ---------- */
  const sled = new THREE.Group();
  player.add(sled);

  // 나무 러너 + 금속 스케이트 날 + 앞쪽 말린 코
  for (const sx of [-0.52, 0.52]) {
    const runnerCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0.15, 1.32), new THREE.Vector3(sx, 0.065, 1.15),
      new THREE.Vector3(sx, 0.045, 0.7), new THREE.Vector3(sx, 0.045, 0.0),
      new THREE.Vector3(sx, 0.045, -0.72), new THREE.Vector3(sx, 0.09, -1.1),
      new THREE.Vector3(sx, 0.24, -1.38), new THREE.Vector3(sx, 0.5, -1.58),
      new THREE.Vector3(sx, 0.73, -1.62), new THREE.Vector3(sx, 0.82, -1.5),
    ]);
    const runner = new THREE.Mesh(new THREE.TubeGeometry(runnerCurve, 34, 0.05, 6, false), woodMid);
    runner.castShadow = true;
    sled.add(runner);
    const bladeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, -0.008, 0.92), new THREE.Vector3(sx, -0.008, 0.0),
      new THREE.Vector3(sx, -0.008, -0.72), new THREE.Vector3(sx, 0.038, -1.1),
      new THREE.Vector3(sx, 0.19, -1.39), new THREE.Vector3(sx, 0.45, -1.59),
      new THREE.Vector3(sx, 0.68, -1.64), new THREE.Vector3(sx, 0.8, -1.53),
    ]);
    const blade = new THREE.Mesh(new THREE.TubeGeometry(bladeCurve, 30, 0.022, 5, false), steel);
    sled.add(blade);
    addMesh(sled, new THREE.SphereGeometry(0.045, 8, 6), brass, sx, 0.83, -1.48);
    for (const sz of [0.78, -0.05, -0.82]) {
      addMesh(sled, new THREE.BoxGeometry(0.07, 0.17, 0.09), woodDeep, sx, 0.2, sz);
    }
  }

  // 나무 슬랫 데크 8장 (색 교차 + 미세한 기울기)
  const slatGeo = new THREE.BoxGeometry(1.14, 0.055, 0.19);
  for (let i = 0; i < 8; i++) {
    const z = 0.985 - i * 0.275;
    const slat = addMesh(sled, slatGeo, i % 2 ? woodLight : woodMid, 0, 0.317 + Math.sin(i * 1.3) * 0.006, z);
    slat.rotation.x = (hash2(i * 3.1, 7.7) - 0.5) * 0.05;
    slat.rotation.y = (hash2(i * 1.7, 2.3) - 0.5) * 0.02;
  }
  addMesh(sled, new THREE.BoxGeometry(0.085, 0.1, 2.1), woodDeep, -0.33, 0.235, 0.02);
  addMesh(sled, new THREE.BoxGeometry(0.085, 0.1, 2.1), woodDeep, 0.33, 0.235, 0.02);

  // 측면 손잡이 레일 (가죽 그립 + 놋쇠 끝캡) + 지지대
  for (const sx of [-0.65, 0.65]) {
    const rail = addMesh(sled, new THREE.CylinderGeometry(0.032, 0.032, 0.9, 7), leather, sx, 0.84, 0.18);
    rail.rotation.x = Math.PI / 2;
    addMesh(sled, new THREE.SphereGeometry(0.042, 7, 6), brass, sx, 0.84, 0.63);
    addMesh(sled, new THREE.SphereGeometry(0.042, 7, 6), brass, sx, 0.84, -0.27);
    for (const pz of [0.55, -0.18]) {
      addMesh(sled, new THREE.CylinderGeometry(0.026, 0.032, 0.56, 6), woodDeep, sx, 0.57, pz);
    }
  }
  // 뒤쪽 낙은 잡이 막대
  const backBar = addMesh(sled, new THREE.CylinderGeometry(0.04, 0.04, 1.12, 7), woodDeep, 0, 0.76, 0.99);
  backBar.rotation.z = Math.PI / 2;
  for (const sx of [-0.52, 0.52]) {
    addMesh(sled, new THREE.CylinderGeometry(0.034, 0.04, 0.46, 6), woodDeep, sx, 0.53, 0.99);
  }

  // 금속 볼트 (하나로 병합)
  const boltParts = [];
  const boltGeo = new THREE.SphereGeometry(0.03, 6, 5);
  for (let i = 0; i < 8; i++) {
    const z = 0.985 - i * 0.275;
    for (const bx of [-0.49, 0.49]) boltParts.push({ geo: boltGeo, matrix: matTRS(bx, 0.352, z) });
  }
  for (const sx of [-0.65, 0.65]) for (const pz of [0.55, -0.18]) boltParts.push({ geo: boltGeo, matrix: matTRS(sx, 0.865, pz) });
  sled.add(new THREE.Mesh(mergeGeos(boltParts), steel));

  // 고삐 줄: 앞 코 말림 → 데크 앞쪽으로 늘어진 밧줄 2줄 + 코 고리
  for (const sx of [-0.52, 0.52]) {
    const ropeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx, 0.76, -1.52), new THREE.Vector3(sx * 0.66, 0.52, -1.2),
      new THREE.Vector3(sx * 0.3, 0.4, -0.94), new THREE.Vector3(sx * 0.08, 0.345, -0.86),
    ]);
    sled.add(new THREE.Mesh(new THREE.TubeGeometry(ropeCurve, 16, 0.02, 5, false), ropeMat));
  }
  const tipRing = addMesh(sled, new THREE.TorusGeometry(0.07, 0.022, 6, 12), ropeMat, 0, 0.8, -1.58);
  tipRing.rotation.y = Math.PI / 2;

  // 앞쪽 랜턴 (따뜻한 불빛 + 글로우)
  addMesh(sled, new THREE.BoxGeometry(0.14, 0.18, 0.14), lampHoodMat, 0, 0.94, -1.5);
  addMesh(sled, new THREE.BoxGeometry(0.1, 0.11, 0.1), lampBrightMat, 0, 0.93, -1.5);
  const lanternGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TEX.glow, color: 0xffcf8a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false }));
  lanternGlow.scale.set(1.6, 1.6, 1);
  lanternGlow.position.set(0, 0.94, -1.52);
  sled.add(lanternGlow);

  /* ---------- 2) 탑승자 ---------- */
  const puffer = new THREE.MeshStandardMaterial({ color: 0xe2462f, roughness: 0.6, metalness: 0.02 });
  const pufferDk = new THREE.MeshStandardMaterial({ color: 0xb83322, roughness: 0.66, metalness: 0.02 });
  const scarfMat = new THREE.MeshStandardMaterial({ color: 0xffc83d, roughness: 0.78, side: THREE.DoubleSide });
  const scarfDk = new THREE.MeshStandardMaterial({ color: 0xe8a92a, roughness: 0.8, side: THREE.DoubleSide });
  const knit = new THREE.MeshStandardMaterial({ color: 0xf3ead8, roughness: 0.92 });
  const knitRed = new THREE.MeshStandardMaterial({ color: 0xd7362b, roughness: 0.88 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xffd3b0, roughness: 0.82 });
  const glove = new THREE.MeshStandardMaterial({ color: 0x3b2f3a, roughness: 0.7 });
  const boot = new THREE.MeshStandardMaterial({ color: 0x3d2c22, roughness: 0.72 });
  const cheek = new THREE.MeshStandardMaterial({ color: 0xffb09a, roughness: 0.85 });

  rider = new THREE.Group();
  rider.position.set(0, 0.33, 0.12);
  rider.rotation.x = -0.06;
  rider.scale.setScalar(RIDER_SC);
  player.add(rider);

  // 퀼팅 패딩 점퍼 몸통 — 라스 단면에 주름(굴곡) 넣기
  const torsoProfile = [
    [0.0, 0.0], [0.235, 0.0], [0.285, 0.045], [0.262, 0.095], [0.308, 0.155],
    [0.278, 0.225], [0.328, 0.29], [0.296, 0.365], [0.33, 0.425], [0.288, 0.495],
    [0.305, 0.55], [0.24, 0.605], [0.15, 0.638], [0.0, 0.645],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const torso = addMesh(rider, new THREE.LatheGeometry(torsoProfile, 18), puffer, 0, 0, 0);
  torso.scale.set(1.0, 1.0, 0.86);
  addMesh(rider, new THREE.BoxGeometry(0.16, 0.05, 0.03), pufferDk, 0, 0.36, 0.284);
  const hem = addMesh(rider, new THREE.TorusGeometry(0.235, 0.045, 7, 18), knit, 0, 0.02, 0);
  hem.rotation.x = Math.PI / 2;
  hem.scale.set(1, 0.86, 1);

  // 발 (데크 위 부츠 + 털 커프)
  for (const sx of [-0.155, 0.155]) {
    const b = addMesh(rider, new THREE.BoxGeometry(0.18, 0.15, 0.34), boot, sx, 0.075, -0.25);
    b.rotation.x = -0.08;
    addMesh(rider, new THREE.TorusGeometry(0.085, 0.032, 6, 12), knit, sx, 0.145, -0.11);
  }

  // 팔: 어깨 → 팔꿈치 → 손 (측면 레일을 잡음)
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const limb = (a, b, r, mat) => {
    const dir = new THREE.Vector3().subVectors(b, a);
    const len = dir.length();
    const geo = new THREE.CapsuleGeometry(r, Math.max(0.06, len - r * 0.8), 4, 9);
    const m = new THREE.Mesh(geo, mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    m.castShadow = true;
    rider.add(m);
    return m;
  };
  for (const s of [-1, 1]) {
    const shoulder = V3(s * 0.265, 0.5, -0.005);
    const elbow = V3(s * 0.46, 0.385, 0.02);
    const hand = V3(s * 0.578, 0.46, 0.065);
    limb(shoulder, elbow, 0.115, puffer);
    limb(elbow, hand, 0.1, puffer);
    limb(elbow.clone().lerp(hand, 0.84), elbow.clone().lerp(hand, 0.9), 0.085, knit);
    addMesh(rider, new THREE.SphereGeometry(0.088, 10, 8), glove, hand.x, hand.y, hand.z);
  }

  // 머리 + 방울 털모자
  const head = new THREE.Group();
  head.position.set(0, 0.6, -0.02);
  rider.add(head);
  addMesh(head, new THREE.SphereGeometry(0.21, 16, 12), skin, 0, 0.17, 0);
  addMesh(head, new THREE.SphereGeometry(0.035, 8, 6), skin, 0, 0.155, -0.205);
  for (const s of [-1, 1]) addMesh(head, new THREE.SphereGeometry(0.04, 7, 6), cheek, s * 0.115, 0.12, -0.165);
  const cap = addMesh(head, new THREE.SphereGeometry(0.24, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), knit, 0, 0.195, 0.005);
  cap.rotation.x = -0.08;
  const brim = addMesh(head, new THREE.CylinderGeometry(0.247, 0.255, 0.1, 18), knitRed, 0, 0.105, 0.005);
  brim.rotation.x = -0.06;
  for (const ty of [0.085, 0.125]) {
    const st = addMesh(head, new THREE.TorusGeometry(0.25, 0.011, 5, 18), knit, 0, ty, 0.006);
    st.rotation.x = Math.PI / 2 - 0.06;
  }
  pomMesh = addMesh(head, new THREE.SphereGeometry(0.085, 10, 8), knit, 0, 0.475, 0.02);

  // 목도리 (목 둘레 휘감김 2줄)
  const wrapA = addMesh(rider, new THREE.TorusGeometry(0.205, 0.078, 8, 18), scarfMat, 0, 0.615, -0.005);
  wrapA.rotation.x = Math.PI / 2 + 0.08;
  const wrapB = addMesh(rider, new THREE.TorusGeometry(0.185, 0.062, 7, 16), scarfDk, 0, 0.56, 0.005);
  wrapB.rotation.x = Math.PI / 2 - 0.06;

  // 목도리 자락 2가닥 — 속도·커브에 따라 펄럭이는 체인
  scarfTails = [];
  const segGeo = new THREE.BoxGeometry(0.15, 0.032, 0.175);
  const segGeo2 = new THREE.BoxGeometry(0.13, 0.03, 0.17);
  const tailDefs = [
    { x: 0.125, y: 0.6, z: 0.15, mat: scarfMat, phase: 0.0, geo: segGeo, yaw: 0.72 },
    { x: 0.02, y: 0.59, z: 0.17, mat: scarfDk, phase: 2.1, geo: segGeo2, yaw: 0.4 },
  ];
  tailDefs.forEach((d) => {
    const root = new THREE.Group();
    root.position.set(d.x, d.y, d.z);
    rider.add(root);
    const segs = [];
    let parent = root;
    for (let i = 0; i < 7; i++) {
      const seg = new THREE.Mesh(d.geo, d.mat);
      seg.position.z = i === 0 ? 0.06 : 0.165;
      seg.castShadow = true;
      parent.add(seg);
      segs.push(seg);
      parent = seg;
    }
    const tassel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.05), d.mat);
    tassel.position.set(0, 0, 0.2);
    parent.add(tassel);
    scarfTails.push({ root, segs, phase: d.phase, side: d.x, yaw: d.yaw });
  });

  scene.add(player);
}

/* ---- 흩날리는 눈 (GPU 포인트) ---- */
const SNOW_COUNT = 420;
let snowMat = null, snowGeo = null;
function buildSnowfall() {
  snowGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(SNOW_COUNT * 3);
  const seed = new Float32Array(SNOW_COUNT);
  for (let i = 0; i < SNOW_COUNT; i++) {
    pos[i * 3] = Math.random() * 56;
    pos[i * 3 + 1] = Math.random() * 26;
    pos[i * 3 + 2] = Math.random() * 64;
    seed[i] = Math.random();
  }
  snowGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  snowGeo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  snowMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true, fog: false,
    uniforms: {
      uT: { value: 0 },
      uCam: { value: new THREE.Vector3() },
      uDpr: { value: renderer.getPixelRatio() },
    },
    vertexShader: /* glsl */`
      uniform float uT;
      uniform vec3 uCam;
      uniform float uDpr;
      attribute float aSeed;
      varying float vA;
      void main() {
        vec3 box = vec3(56.0, 26.0, 64.0);
        vec3 p = position;
        p.y -= uT * (1.5 + aSeed * 2.2);
        p.x += uT * 1.4 + sin(uT * 0.7 + aSeed * 40.0) * 1.2;
        vec3 rel = mod(p - uCam + box * 0.5, box) - box * 0.5;
        vec4 mv = viewMatrix * vec4(uCam + rel, 1.0);
        gl_Position = projectionMatrix * mv;
        float sz = 1.0 + aSeed * 2.6;
        gl_PointSize = min(26.0, sz * uDpr * (110.0 / max(1.0, -mv.z)));
        vA = smoothstep(46.0, 7.0, -mv.z);
      }`,
    fragmentShader: /* glsl */`
      varying float vA;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.06, d) * vA * 0.9;
        gl_FragColor = vec4(1.0, 0.95, 0.9, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(snowGeo, snowMat);
  pts.frustumCulled = false;
  pts.renderOrder = 5;
  scene.add(pts);
}

/* ---- 눈보라 스프레이 파티클 (CPU 풀) ---- */
const SPRAY_MAX = 240;
const spray = {
  pos: new Float32Array(SPRAY_MAX * 3),
  vel: new Float32Array(SPRAY_MAX * 3),
  col: new Float32Array(SPRAY_MAX * 3),
  size: new Float32Array(SPRAY_MAX),
  alpha: new Float32Array(SPRAY_MAX),
  life: new Float32Array(SPRAY_MAX),
  max: new Float32Array(SPRAY_MAX),
  grav: new Float32Array(SPRAY_MAX),
  drag: new Float32Array(SPRAY_MAX),
  base: new Float32Array(SPRAY_MAX),
  cursor: 0,
};
let sprayGeo = null, sprayMat = null;
function buildSpray() {
  sprayGeo = new THREE.BufferGeometry();
  sprayGeo.setAttribute('position', new THREE.BufferAttribute(spray.pos, 3));
  sprayGeo.setAttribute('aColor', new THREE.BufferAttribute(spray.col, 3));
  sprayGeo.setAttribute('aSize', new THREE.BufferAttribute(spray.size, 1));
  sprayGeo.setAttribute('aAlpha', new THREE.BufferAttribute(spray.alpha, 1));
  sprayMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true, fog: false,
    uniforms: { uDpr: { value: renderer.getPixelRatio() } },
    vertexShader: /* glsl */`
      uniform float uDpr;
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aAlpha;
      varying vec3 vC;
      varying float vA;
      void main() {
        vC = aColor; vA = aAlpha;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = min(54.0, aSize * uDpr * 300.0 / max(1.0, -mv.z));
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vC;
      varying float vA;
      void main() {
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c);
        if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.08, d) * vA;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vC, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(sprayGeo, sprayMat);
  pts.frustumCulled = false;
  pts.renderOrder = 6;
  scene.add(pts);
}
function spawnSpray(x, y, z, vx, vy, vz, size, r, g, b, life, grav, drag) {
  const i = spray.cursor;
  spray.cursor = (i + 1) % SPRAY_MAX;
  const i3 = i * 3;
  spray.pos[i3] = x; spray.pos[i3 + 1] = y; spray.pos[i3 + 2] = z;
  spray.vel[i3] = vx; spray.vel[i3 + 1] = vy; spray.vel[i3 + 2] = vz;
  spray.col[i3] = r; spray.col[i3 + 1] = g; spray.col[i3 + 2] = b;
  spray.base[i] = size; spray.size[i] = size; spray.alpha[i] = 0.9;
  spray.life[i] = life; spray.max[i] = life; spray.grav[i] = grav; spray.drag[i] = drag;
}
function burstSnow(x, y, z, n, sp = 1) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, s = (1.2 + Math.random() * 3.4) * sp;
    spawnSpray(x + (Math.random() - 0.5) * 0.9, y + 0.18 + Math.random() * 0.3, z + (Math.random() - 0.5) * 0.6,
      Math.cos(a) * s, 2.0 + Math.random() * 2.8 * sp, Math.sin(a) * s * 0.8 + 0.5,
      0.42 + Math.random() * 0.42, 0.72, 0.84, 1.0, 0.24 + Math.random() * 0.26, 5.5, 0.94);
  }
}
function burstGold(x, y, z) {
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * 6.283, s = 0.9 + Math.random() * 2.8;
    const white = i % 4 === 0;
    spawnSpray(x, y, z, Math.cos(a) * s, 1.6 + Math.random() * 2.8, Math.sin(a) * s,
      white ? 0.22 + Math.random() * 0.16 : 0.14 + Math.random() * 0.16,
      1.0, white ? 0.95 : 0.82, white ? 0.72 : 0.26, 0.24 + Math.random() * 0.24, 4.5, 0.93);
  }
}
function burstCyan(x, y, z) {
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * 6.283, s = 1.2 + Math.random() * 2.8;
    spawnSpray(x + (Math.random() - 0.5) * 1.2, y + Math.random() * 0.6, z, Math.cos(a) * s, 1.4 + Math.random() * 2.6, Math.sin(a) * s,
      0.16 + Math.random() * 0.2, 0.45, 0.95, 1.0, 0.22 + Math.random() * 0.22, 3.5, 0.94);
  }
}
function spawnPowder() {
  const side = Math.random() < 0.5 ? -1 : 1;
  spawnSpray(P.x + side * 0.6, P.y + 0.3, -P.s + 0.4,
    -P.vx * 0.3 + side * 1.6, 1.6 + Math.random() * 2.2, 1.0 + Math.random() * 1.2,
    0.42 + Math.random() * 0.36, 0.74, 0.86, 1.0, 0.24 + Math.random() * 0.24, 5.0, 0.94);
}

/* ---- 리본 트레일 ---- */
class TrailRibbon {
  constructor(color, opacity) {
    this.cap = 128;
    this.count = 0;
    this.pos = new Float32Array(this.cap * 2 * 3);
    const idx = new Uint16Array((this.cap - 1) * 6);
    for (let i = 0; i < this.cap - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.set([a, c, b, b, c, d], i * 6);
    }
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.geo.setDrawRange(0, 0);
    this.mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
  }
  reset() {
    this.count = 0;
    this.geo.setDrawRange(0, 0);
  }
  add(xc, s, y) {
    const w = 0.065;
    if (this.count >= this.cap) {
      this.pos.copyWithin(0, 12 * 2 * 3, this.cap * 2 * 3);
      this.count -= 12;
    }
    const i = this.count * 6;
    this.pos[i] = xc - w; this.pos[i + 1] = y; this.pos[i + 2] = -s;
    this.pos[i + 3] = xc + w; this.pos[i + 4] = y; this.pos[i + 5] = -s;
    this.count++;
    this.geo.setDrawRange(0, Math.max(0, (this.count - 1) * 6));
    this.geo.attributes.position.needsUpdate = true;
  }
}
let trailL = null, trailR = null, trailOn = false, lastTrailS = -10;

/* ----------------------------------------------------------------------------
   10) 오디오 (Web Audio 합성 · 외부 파일 없음)
---------------------------------------------------------------------------- */
let actx = null, master = null, windGain = null, windFilter = null;
let muted = false;
function initAudio() {
  if (actx) { if (actx.state === 'suspended') actx.resume().catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  try {
    actx = new AC();
    master = actx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(actx.destination);
    const len = actx.sampleRate * 2;
    const buf = actx.createBuffer(1, len, actx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = last * 3.0;
    }
    const src = actx.createBufferSource();
    src.buffer = buf; src.loop = true;
    windFilter = actx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 420; windFilter.Q.value = 0.7;
    windGain = actx.createGain(); windGain.gain.value = 0.0;
    src.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
    src.start();
  } catch (e) { actx = null; }
}
function tone(f1, f2, dur, type, vol, delay = 0) {
  if (!actx || muted) return;
  try {
    const t = actx.currentTime + delay;
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f1, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.04);
  } catch (e) { /* ignore */ }
}
function noiseBurst(dur, vol, freq, delay = 0) {
  if (!actx || muted) return;
  try {
    const t = actx.currentTime + delay;
    const len = Math.max(1, Math.floor(actx.sampleRate * dur));
    const buf = actx.createBuffer(1, len, actx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = actx.createBufferSource(); src.buffer = buf;
    const bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 0.9;
    const g = actx.createGain(); g.gain.value = vol;
    src.connect(bp); bp.connect(g); g.connect(master); src.start(t);
  } catch (e) { /* ignore */ }
}
const sfx = {
  click() { tone(660, 900, 0.12, 'triangle', 0.18); },
  coin(n) {
    const f = 880 * Math.pow(1.0595, Math.min(n, 12));
    tone(f, f * 1.5, 0.14, 'sine', 0.15);
    tone(f * 2, f * 2, 0.08, 'triangle', 0.05, 0.04);
  },
  jump() { tone(300, 640, 0.22, 'sine', 0.1); },
  boost() { tone(220, 880, 0.38, 'sawtooth', 0.1); tone(440, 1320, 0.3, 'sine', 0.07, 0.05); },
  hit() { tone(150, 45, 0.3, 'square', 0.16); noiseBurst(0.25, 0.22, 700); },
  land(v) { tone(90, 50, 0.2, 'sine', 0.07 + 0.12 * v); noiseBurst(0.2, 0.08 + 0.12 * v, 900); },
  finish() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.26, 'triangle', 0.13, i * 0.11)); },
  crash() { tone(220, 60, 0.5, 'sawtooth', 0.14); noiseBurst(0.4, 0.2, 500); },
};

/* ----------------------------------------------------------------------------
   11) 게임 상태 · 입력
---------------------------------------------------------------------------- */
let state = 'title';      // 'title' | 'playing' | 'result'
let tGlobal = 0;
let best = 0;
try { best = parseInt(localStorage.getItem(BEST_KEY) || '0', 10) || 0; } catch (e) { best = 0; }
try { muted = localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { muted = false; }

const P = {
  s: 0, x: 0, y: 0, vx: 0, vy: 0, speed: 11,
  steer: 0, steerTarget: 0, grounded: true, airTime: 0,
  health: 3, coins: 0, invuln: 0, boost: 0, onRamp: null, jumps: 0, hits: 0,
  pitch: 0, roll: 0, yaw: 0,
};

let autoRun = false;
let coinCombo = 0, coinComboT = 0;
let sprayAcc = 0;
let camShake = 0;
let speedOn = false;

const camState = { x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: -10, fov: 59 };
const resCam = { cx: 0, cy: 0, cz: 0, ang: 0, r: 8.6, lx: 0, ly: 0, lz: 0 };

const finePointer = (() => { try { return window.matchMedia('(pointer: fine)').matches; } catch (e) { return false; } })();
const keys = { left: false, right: false };
const drag = { active: false, id: null, x0: 0, x: 0 };
const mouse = { x: null };

window.addEventListener('keydown', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') { keys.left = true; e.preventDefault(); }
  else if (e.code === 'ArrowRight' || e.code === 'KeyD') { keys.right = true; e.preventDefault(); }
  else if (e.code === 'KeyM') { toggleMute(); }
  else if ((e.code === 'Enter' || e.code === 'Space') && state !== 'playing') { e.preventDefault(); startRun(); }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
  else if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
});
window.addEventListener('blur', () => { keys.left = false; keys.right = false; drag.active = false; drag.id = null; });

const appEl = $('app');
appEl.addEventListener('pointerdown', (e) => {
  if (state !== 'playing') return;
  if (e.target && e.target.closest && e.target.closest('button,a')) return;
  drag.active = true; drag.id = e.pointerId;
  drag.x0 = e.clientX; drag.x = e.clientX;
  try { appEl.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
});
appEl.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') mouse.x = e.clientX;
  if (drag.active && e.pointerId === drag.id) drag.x = e.clientX;
});
const endDrag = (e) => { if (e.pointerId === drag.id) { drag.active = false; drag.id = null; } };
appEl.addEventListener('pointerup', endDrag);
appEl.addEventListener('pointercancel', endDrag);
document.addEventListener('mouseleave', () => { mouse.x = null; });

function steerInput() {
  if (autoRun) return autoSteer();
  if (keys.left && !keys.right) return -1;
  if (keys.right && !keys.left) return 1;
  if (drag.active) return clamp((drag.x - drag.x0) / (vw * 0.16), -1, 1);
  if (mouse.x !== null && finePointer) return clamp((mouse.x - vw * 0.5) / (vw * 0.26), -1, 1);
  return 0;
}

/* QA·데모용 자동 조종 (기본 꺼짐 — window.__sled.setAuto(true) 로만 켜짐) */
const autoHitStamp = new Int16Array(OBST.length).fill(-1);
function autoSteer() {
  const hw = courseHalf(P.s);
  const c0 = courseCenter(P.s);
  const lo = c0 - (hw - 1.2), hi = c0 + (hw - 1.2);
  // 1) 목표 차선 스코어링 (장애물 회피 · 게이트 · 점프대 · 코인)
  let goalX = c0, bestScore = -1e9;
  for (let c = lo; c <= hi + 0.001; c += 0.6) {
    let sc = -Math.abs(c - P.x) * 0.12;
    for (const o of OBST) {
      const ds = o.s - P.s;
      if (ds < -1 || ds > 42) continue;
      const w = 1 - ds / 42;
      const danger = (o.r + 1.15) - Math.abs(o.x - c);
      if (danger > 0) sc -= danger * w * 44;
    }
    for (const g of GATES) {
      const ds = g.s - P.s;
      if (ds < -1 || ds > 30) continue;
      if (Math.abs(g.x - c) < g.halfW - 0.55) sc += (1 - ds / 30) * 2.2;
    }
    for (const r of RAMPS) {
      const ds = r.s0 - 0.4 - P.s;
      if (ds < -1 || ds > 36) continue;
      if (Math.abs(r.x - c) < RAMP_HALF - 0.95) sc += (1 - ds / 36) * 3.0;
    }
    for (const co of COINS) {
      if (!co.active || co.arc) continue;
      const ds = co.s - P.s;
      if (ds < -1 || ds > 16) continue;
      if (Math.abs(co.x - c) < 1.0) sc += (1 - ds / 16) * 0.6;
    }
    if (sc > bestScore) { bestScore = sc; goalX = c; }
  }
  // 2) 짧은 전방 시뮬레이션으로 충돌 없는 실제 조향값 선택 (도달 불가능한 차선 방지)
  const v = Math.max(14, P.speed);
  const dt = 0.06, STEPS = 34;
  let bestU = 0, bestCost = 1e18;
  for (let ui = -5; ui <= 5; ui++) {
    const u = ui / 5;
    const stamp = ui + 7;
    let x = P.x, vx = P.vx, s = P.s, bad = 0, drift = 0;
    for (let k = 0; k < STEPS; k++) {
      vx += (u * 11.5 - vx) * (1 - Math.exp(-12 * dt));
      x += vx * dt;
      s += v * dt;
      const ck = courseCenter(s), hk = courseHalf(s) - 0.8;
      if (x < ck - hk) x = ck - hk;
      else if (x > ck + hk) x = ck + hk;
      for (let oi = 0; oi < OBST.length; oi++) {
        const o = OBST[oi];
        if (o.s < P.s - 0.5) continue;
        if (Math.abs(o.s - s) > 1.5) continue;
        if (Math.abs(o.x - x) < o.r + 0.9 && autoHitStamp[oi] !== stamp) {
          autoHitStamp[oi] = stamp;
          bad++;
        }
      }
      drift += Math.abs(x - ck);
    }
    const cost = bad * 60 + Math.abs(x - goalX) * 0.35 + drift * 0.004 + Math.abs(u) * 0.04;
    if (cost < bestCost) { bestCost = cost; bestU = u; }
  }
  return bestU;
}

/* ----------------------------------------------------------------------------
   12) UI · 상태 전환
---------------------------------------------------------------------------- */
let lastDistShown = -1, lastBestShown = -1;

function updateLives() {
  const blocks = hudLives.children;
  for (let i = 0; i < blocks.length; i++) blocks[i].classList.toggle('off', i >= P.health);
}
function syncHUD(force) {
  const d = Math.floor(P.s);
  if (force || d !== lastDistShown) { lastDistShown = d; hudDist.textContent = String(d); }
  const b = Math.floor(best);
  if (force || b !== lastBestShown) { lastBestShown = b; hudBest.textContent = String(b); }
}
function syncTitleBest() {
  if (best > 0) { titleBest.classList.remove('hidden'); titleBestVal.textContent = String(Math.floor(best)); }
  else titleBest.classList.add('hidden');
}
function syncMuteBtn() {
  muteBtn.classList.toggle('muted', muted);
  muteBtn.setAttribute('aria-pressed', String(muted));
}
function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  syncMuteBtn();
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch (e) { /* ignore */ }
}

function buildResultLinks() {
  ctaList.innerHTML = '';
  const arrowSvg = '<svg class="cta-arrow" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
  for (const item of RESULT_PRIMARY) {
    const ad = ADS[item.i];
    const a = document.createElement('a');
    a.className = 'cta-btn';
    a.href = ad.url;
    a.target = '_blank';
    a.rel = 'noopener';
    const ico = document.createElement('span');
    ico.className = 'cta-ico';
    ico.setAttribute('aria-hidden', 'true');
    ico.textContent = ad.glyph || [...ad.label][0];
    const txt = document.createElement('span');
    txt.className = 'cta-txt nowrap';
    txt.textContent = item.text || ad.label;
    a.appendChild(ico); a.appendChild(txt); a.insertAdjacentHTML('beforeend', arrowSvg);
    ctaList.appendChild(a);
  }
  ctaMore.innerHTML = '';
  RESULT_SMALL.forEach((idx, k) => {
    const ad = ADS[idx];
    if (!ad) return;
    if (k > 0) { const sep = document.createElement('span'); sep.textContent = '·'; ctaMore.appendChild(sep); }
    const a = document.createElement('a');
    a.href = ad.url; a.target = '_blank'; a.rel = 'noopener';
    a.textContent = ad.label;
    ctaMore.appendChild(a);
  });
}

function flashHit(kind) {
  hitFlash.classList.remove('on', 'boost');
  void hitFlash.offsetWidth;
  if (kind === 'boost') hitFlash.classList.add('boost');
  hitFlash.classList.add('on');
}

function resetRun(startS = 0) {
  P.s = startS;
  P.x = courseCenter(startS);
  P.y = groundAt(P.x, P.s).h;
  P.vx = 0; P.vy = 0; P.speed = 11.5;
  P.steer = 0; P.steerTarget = 0;
  P.grounded = true; P.airTime = 0;
  P.health = 3; P.coins = 0; P.invuln = 0; P.boost = 0; P.onRamp = null; P.jumps = 0; P.hits = 0;
  P.pitch = 0; P.roll = 0; P.yaw = 0;
  coinCombo = 0; coinComboT = 0; sprayAcc = 0; camShake = 0;
  landSquash = 0; airTuck = 0;
  for (const c of COINS) c.active = true;
  for (let i = 0; i < SPRAY_MAX; i++) { spray.life[i] = 0; spray.alpha[i] = 0; spray.size[i] = 0; }
  trailL.reset(); trailR.reset(); trailOn = false; lastTrailS = startS - 1;
  lastDistShown = -1; lastBestShown = -1;
  syncHUD(true);
  updateLives();
}

function snapChase() {
  const t = chaseTargets();
  camState.x = t.tx; camState.y = t.ty; camState.z = t.tz;
  camState.lx = t.lx; camState.ly = t.ly; camState.lz = t.lz;
  camState.fov = 59;
  camera.position.set(t.tx, t.ty, t.tz);
  camera.lookAt(t.lx, t.ly, t.lz);
  camera.fov = 59; camera.updateProjectionMatrix();
}

function startRun() {
  if (state === 'playing') return;
  initAudio();
  sfx.click();
  resetRun(0);
  state = 'playing';
  autoRun = false;
  snapChase();
  titleScreen.classList.add('hidden');
  resultScreen.classList.remove('show');
  resultScreen.setAttribute('aria-hidden', 'true');
  hud.classList.remove('hidden');
  syncHUD(true);
  updateLives();
}

function endRun(type) {
  if (state !== 'playing') return;
  state = 'result';
  autoRun = false;
  const dist = type === 'finish' ? FINISH : Math.floor(P.s);
  const isNew = dist > best;
  if (isNew) {
    best = dist;
    try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) { /* ignore */ }
  }
  // 결과 화면
  resEyebrow.textContent = type === 'finish' ? '결승선 통과!' : '아쉽게 멈췄어요';
  resEyebrow.classList.toggle('crash', type !== 'finish');
  resDist.textContent = String(dist);
  resSub.textContent = type === 'finish' ? '완주 거리' : '주행 거리';
  resBestChip.textContent = `최고 기록 ${Math.floor(best)} m`;
  resNew.classList.toggle('hidden', !isNew);
  resCoinChip.textContent = `코인 ${P.coins}개`;
  hud.classList.add('hidden');
  resultScreen.classList.add('show');
  resultScreen.setAttribute('aria-hidden', 'false');
  speedLines.classList.remove('on'); speedOn = false;
  // 결과 카메라 기준점
  resCam.cx = P.x; resCam.cy = P.y + 2.1; resCam.cz = -P.s;
  resCam.ang = Math.atan2(camera.position.x - resCam.cx, camera.position.z - resCam.cz);
  resCam.r = 9.0;
  resCam.lx = P.x; resCam.ly = P.y + 2.2; resCam.lz = -P.s + 0.5;
  if (type === 'finish') sfx.finish(); else sfx.crash();
}

/* ----------------------------------------------------------------------------
   13) 물리
---------------------------------------------------------------------------- */
function emitRunSpray(dt) {
  if (!P.grounded) { sprayAcc = 0; return; }
  const carve = Math.abs(P.steer);
  const boost = P.boost > 0;
  sprayAcc += dt * (14 + P.speed * 2.0 + carve * 70 + (boost ? 44 : 0));
  while (sprayAcc >= 1) {
    sprayAcc -= 1;
    // 커브 시 바깥쪽으로 크게 튀어 오르는 눈보라 로스터 테일
    const outer = P.steer !== 0 ? -Math.sign(P.steer) : (Math.random() < 0.5 ? -1 : 1);
    const side = Math.random() < 0.35 + carve * 0.55 ? outer : -outer;
    const x = P.x + side * 0.55 + (Math.random() - 0.5) * 0.25;
    const z = -P.s + 0.45 + Math.random() * 0.3;
    const y = P.y + 0.26 + Math.random() * 0.2;
    const big = carve > 0.3 && Math.random() < 0.55;
    spawnSpray(x, y, z,
      side * (1.6 + carve * 4.2) * (big ? 1.25 : 0.8) - P.vx * 0.2 + (Math.random() - 0.5) * 1.4,
      (big ? 2.4 : 1.3) + Math.random() * (1.8 + carve * 2.2) + (boost ? 1.4 : 0),
      0.9 + Math.random() * 1.6 + carve * 1.0,
      (big ? 0.52 : 0.3) + Math.random() * 0.26,
      boost ? 0.58 : 0.72, boost ? 0.93 : 0.84, 1.0,
      0.22 + Math.random() * 0.24, 5.0, 0.93);
    if (boost && Math.random() < 0.45) {
      spawnSpray(P.x + (Math.random() - 0.5) * 0.7, P.y + 0.4, -P.s + 0.6,
        (Math.random() - 0.5) * 2.2, 1.8 + Math.random() * 1.8, 1.6 + Math.random() * 1.6,
        0.12 + Math.random() * 0.12, 0.55, 0.95, 1.0, 0.22 + Math.random() * 0.2, 2.2, 0.94);
    }
  }
}

function emitTrail() {
  if (!P.grounded) {
    if (trailOn) { trailL.reset(); trailR.reset(); trailOn = false; }
    return;
  }
  if (!trailOn) { trailOn = true; lastTrailS = P.s - 1; }
  if (P.s - lastTrailS < 0.42) return;
  lastTrailS = P.s;
  trailL.add(P.x - 0.5, P.s, groundAt(P.x - 0.5, P.s).h + 0.045);
  trailR.add(P.x + 0.5, P.s, groundAt(P.x + 0.5, P.s).h + 0.045);
}

function passGate(gt) {
  P.boost = 2.6;
  sfx.boost();
  flashHit('boost');
  camShake = Math.min(1, camShake + 0.12);
  burstCyan(P.x, P.y + 0.8, -P.s + 0.4);
  burstCyan(gt.x - 1.6, groundAt(gt.x, gt.s).h + 1.4, -gt.s);
  burstCyan(gt.x + 1.6, groundAt(gt.x, gt.s).h + 1.4, -gt.s);
}

function onLand(impact) {
  burstSnow(P.x, P.y + 0.15, -P.s, Math.round(14 + impact * 20), 1 + impact * 1.5);
  // 좌우로 퍼지는 눈먼지 퍼프 링
  for (let i = 0; i < 8 + Math.round(impact * 8); i++) {
    const a = (i / 10) * 6.283 + Math.random() * 0.5;
    const s = 2.4 + Math.random() * 2.4;
    spawnSpray(P.x + Math.cos(a) * 0.4, P.y + 0.25, -P.s + Math.sin(a) * 0.4,
      Math.cos(a) * s * (0.7 + impact * 0.5), 1.5 + Math.random() * 1.6 * impact, Math.sin(a) * s * 0.7,
      0.46 + Math.random() * 0.38, 0.74, 0.86, 1.0, 0.26 + Math.random() * 0.26, 3.8, 0.93);
  }
  landSquash = Math.max(landSquash, 0.35 + impact * 0.65);
  camShake = Math.min(1, camShake + 0.3 * impact);
  sfx.land(impact);
}

function collectCoins() {
  for (let i = 0; i < COINS.length; i++) {
    const c = COINS[i];
    if (!c.active) continue;
    const ds = c.s - P.s;
    if (ds > 2 || ds < -2) continue;
    if (Math.abs(c.x - P.x) > 1.25) continue;
    if (Math.abs(c.y - (P.y + 0.95)) > 1.9) continue;
    c.active = false;
    P.coins++;
    coinCombo = coinComboT > 0 ? coinCombo + 1 : 0;
    coinComboT = 1.2;
    P.speed = Math.min(38, P.speed + 0.7);
    sfx.coin(coinCombo);
    burstGold(c.x, c.y, -c.s);
  }
}

function hitObstacle(o, dx) {
  P.health--;
  P.hits++;
  P.invuln = 1.7;
  P.speed *= 0.55;
  const dir = dx >= 0 ? -1 : 1;   // 장애물 반대쪽으로 밀어냄
  P.vx = dir * 4.5;
  P.x += dir * 0.5;
  camShake = Math.min(1, camShake + 0.8);
  flashHit('hit');
  burstSnow(P.x, P.y + 1.0, -P.s, 20, 1.5);
  sfx.hit();
  updateLives();
  if (P.health <= 0) endRun('crash');
}

function checkObstacles() {
  for (let i = 0; i < OBST.length; i++) {
    const o = OBST[i];
    const ds = o.s - P.s;
    if (ds > 4.5 || ds < -4.5) continue;
    const dx = o.x - P.x;
    const rr = o.r + 0.55;
    if (dx * dx + ds * ds >= rr * rr) continue;
    // 점프로 높이 넘어가면 통과
    if (P.y - o.baseY > o.h) continue;
    hitObstacle(o, dx);
    break;
  }
}

function stepPhysics(dt) {
  // --- 조향
  const target = steerInput();
  P.steer = damp(P.steer, target, 11, dt);

  // --- 좌우 이동
  const lat = P.steer * (P.grounded ? 11.5 : 8.0);
  P.vx = damp(P.vx, lat, 12, dt);
  P.x += P.vx * dt;

  const cx = courseCenter(P.s), hw = courseHalf(P.s);
  const lim = hw - 0.8;
  if (P.x < cx - lim) { P.x = cx - lim; if (P.vx < 0) P.vx *= -0.15; P.speed = Math.max(6.5, P.speed - 5.5 * dt); if (Math.random() < 0.5) spawnPowder(); }
  else if (P.x > cx + lim) { P.x = cx + lim; if (P.vx > 0) P.vx *= -0.15; P.speed = Math.max(6.5, P.speed - 5.5 * dt); if (Math.random() < 0.5) spawnPowder(); }

  // --- 속도
  const prevS = P.s;
  if (P.grounded) {
    const slopeDown = (terrainHeight(P.x, P.s) - terrainHeight(P.x, P.s + 2.0)) / 2.0;
    let a = slopeDown * 16.0 - 0.0034 * P.speed * P.speed - 0.22;
    if (P.boost > 0) a += 11.0;
    P.speed = clamp(P.speed + a * dt, 6.5, 38);
  } else {
    P.speed = Math.max(8, P.speed - 0.4 * dt);
  }
  P.s = Math.min(P.s + P.speed * dt, FINISH + 25);

  // --- 높이 · 램프 · 착지
  const g = groundAt(P.x, P.s);
  if (P.grounded) {
    if (P.onRamp && P.s > P.onRamp.s1) {
      // 점프대 끝 → 발사!
      P.vy = Math.min(10.5, P.speed * (RAMP_H / RAMP_L) * 1.18 + 1.4);
      P.grounded = false; P.airTime = 0; P.jumps++;
      P.onRamp = null;
      sfx.jump();
    } else {
      P.onRamp = g.ramp;
      P.y = g.h; P.vy = 0;
    }
  }
  if (!P.grounded) {
    P.vy -= GRAV * dt;
    P.y += P.vy * dt;
    P.airTime += dt;
    if (P.y <= g.h) {
      const impact = clamp(-P.vy / 12, 0.15, 1);
      P.y = g.h; P.grounded = true; P.vy = 0; P.onRamp = g.ramp || null; P.airTime = 0;
      P.speed *= (1 - 0.07 * impact);
      onLand(impact);
    }
  }

  // --- 타이머
  if (P.boost > 0) P.boost = Math.max(0, P.boost - dt);
  if (P.invuln > 0) P.invuln = Math.max(0, P.invuln - dt);
  if (coinComboT > 0) { coinComboT -= dt; if (coinComboT <= 0) coinCombo = 0; }

  // --- 부스트 게이트
  for (let i = 0; i < GATES.length; i++) {
    const gt = GATES[i];
    if (prevS < gt.s && P.s >= gt.s && Math.abs(P.x - gt.x) <= gt.halfW + 0.3) passGate(gt);
  }

  // --- 코인 · 장애물
  collectCoins();
  if (P.invuln <= 0) checkObstacles();
  if (state !== 'playing') return;

  // --- 결승
  if (P.s >= FINISH) { endRun('finish'); return; }

  // --- 트레일 · 눈보라
  emitTrail();
  emitRunSpray(dt);
}

/* ----------------------------------------------------------------------------
   14) 카메라
---------------------------------------------------------------------------- */
function chaseTargets() {
  const backS = Math.max(0, P.s - 8.4);
  const cxB = courseCenter(backS);
  const tx = P.x * 0.74 + cxB * 0.26;
  const tz = -(P.s - 8.4);
  const th = terrainHeight(tx, backS);
  const ty = Math.max(P.y + 3.75 + (P.grounded ? 0 : Math.min(1.6, P.airTime * 1.4)), th + 2.3);
  const laS = P.s + 13;
  const lx = P.x * 0.55 + courseCenter(laS) * 0.45;
  const ly = P.y + 1.35 + (P.grounded ? 0 : 0.5);
  const lz = -laS;
  return { tx, ty, tz, lx, ly, lz };
}
function updateChaseCamera(dt) {
  const t = chaseTargets();
  camState.x = damp(camState.x, t.tx, 6.5, dt);
  camState.y = damp(camState.y, t.ty, 4.5, dt);
  camState.z = t.tz;
  camState.lx = damp(camState.lx, t.lx, 8, dt);
  camState.ly = damp(camState.ly, t.ly, 5, dt);
  camState.lz = t.lz;
  camShake = damp(camShake, 0, 6, dt);
  const sh = camShake;
  const sx = (Math.random() * 2 - 1) * sh * 0.4, sy = (Math.random() * 2 - 1) * sh * 0.32;
  camera.position.set(camState.x + sx, camState.y + sy, camState.z);
  camera.lookAt(camState.lx + sx * 0.4, camState.ly + sy * 0.4, camState.lz);
  const fovT = 59 + clamp((P.speed - 12) / 26, 0, 1) * 9 + (P.boost > 0 ? 12 : 0);
  camState.fov = damp(camState.fov, fovT, 4.5, dt);
  if (Math.abs(camera.fov - camState.fov) > 0.02) { camera.fov = camState.fov; camera.updateProjectionMatrix(); }
}

function updateTitleCamera(t) {
  const bx = courseCenter(0);
  const h0 = terrainHeight(bx, 0);
  const px = bx + 2.2 + Math.sin(t * 0.28) * 0.9;
  const py = h0 + 3.7 + Math.sin(t * 0.35) * 0.18;
  const pz = 10.2 + Math.cos(t * 0.22) * 0.5;
  camera.position.set(px, py, pz);
  camera.lookAt(bx - 1.2 + Math.sin(t * 0.18) * 1.1, h0 + 1.5, -30);
  if (camera.fov !== 58) { camera.fov = 58; camera.updateProjectionMatrix(); }
}

function updateResultCamera(dt) {
  resCam.ang += dt * 0.22;
  const a = resCam.ang;
  camera.position.set(resCam.cx + Math.sin(a) * resCam.r, resCam.cy + 1.9 + Math.sin(a * 0.6) * 0.3, resCam.cz + Math.cos(a) * resCam.r);
  camera.lookAt(resCam.lx, resCam.ly, resCam.lz);
  if (camera.fov !== 58) { camera.fov = 58; camera.updateProjectionMatrix(); }
}

/* ----------------------------------------------------------------------------
   15) 매 프레임 FX (플레이어 · 코인 · 파티클 · 하늘)
---------------------------------------------------------------------------- */
const _dummy = new THREE.Object3D();

function updatePlayerVisual(dt, t) {
  let pitchT, rollT, yawT;
  if (state === 'playing') {
    if (P.grounded) {
      const hA = groundAt(P.x, P.s + 1.2).h, hB = groundAt(P.x, P.s - 1.2).h;
      pitchT = clamp(Math.atan2(hA - hB, 2.4) * 0.95, -0.6, 0.55);
    } else {
      pitchT = clamp(Math.atan2(P.vy, Math.max(8, P.speed)) * 0.8, -0.55, 0.6) + 0.04;
    }
    rollT = -P.steer * (P.grounded ? 0.46 : 0.24);
    yawT = -P.steer * 0.3;
  } else {
    pitchT = -0.05; rollT = 0; yawT = Math.sin(t * 0.9) * 0.04;
  }
  P.pitch = damp(P.pitch, pitchT, 9, dt);
  P.roll = damp(P.roll, rollT, 10, dt);
  P.yaw = damp(P.yaw, yawT, 10, dt);
  const bob = state === 'playing' ? 0 : Math.sin(t * 2.1) * 0.015;
  player.position.set(P.x, P.y + bob, -P.s);
  player.rotation.set(P.pitch, P.yaw, P.roll);
  player.visible = !(state === 'playing' && P.invuln > 0 && Math.floor(P.invuln * 16) % 2 === 0);

  // --- 탑승자 애니메이션: 점프 웅크리기 · 착지 스쿼시 · 팔랑거리는 목도리 ---
  if (rider) {
    const airborne = state === 'playing' && !P.grounded;
    airTuck = damp(airTuck, airborne ? 1 : 0, 11, dt);
    landSquash = damp(landSquash, 0, 8, dt);
    const sy = 1 - airTuck * 0.10 - landSquash * 0.16;
    rider.scale.set(RIDER_SC * (1 + airTuck * 0.05 + landSquash * 0.06), RIDER_SC * sy, RIDER_SC * (1 + airTuck * 0.04));
    rider.rotation.x = -0.06 - airTuck * 0.24 + landSquash * 0.06;
    rider.rotation.y = state === 'playing' ? P.steer * 0.22 : 0;
    rider.position.z = 0.12 - airTuck * 0.06;

    const speedN = state === 'playing' ? clamp((P.speed - 9) / 27, 0, 1) : 0.06;
    const steerN = state === 'playing' ? P.steer : Math.sin(t * 0.7) * 0.15;
    const baseDroop = (0.62 - speedN * 0.54) * 0.185;
    for (const tail of scarfTails) {
      tail.root.rotation.x = -0.1 - airTuck * 0.06;
      tail.root.rotation.y = tail.yaw + steerN * 0.24 + Math.sin(t * 1.3 + tail.phase) * 0.05;
      for (let i = 0; i < tail.segs.length; i++) {
        const seg = tail.segs[i];
        const amp = 0.045 + speedN * 0.15;
        const wave = Math.sin(t * (4.2 + speedN * 9.5) - i * 0.9 + tail.phase) * amp * (0.4 + i * 0.16);
        seg.rotation.x = baseDroop + wave + airTuck * 0.04;
        seg.rotation.y = Math.sin(t * (3.4 + speedN * 7.5) - i * 0.75 + tail.phase * 1.7) * (0.02 + speedN * 0.08) * (0.3 + i * 0.2);
      }
    }
    if (pomMesh) {
      pomMesh.position.y = 0.475 + Math.sin(t * (6 + speedN * 6)) * 0.012 * (0.4 + speedN) + airTuck * 0.02;
      pomMesh.position.x = -steerN * 0.02;
    }
  }
}

function updateCoins(t) {
  if (!coinMesh) return;
  for (let i = 0; i < COINS.length; i++) {
    const c = COINS[i];
    const off = !c.active || c.s < P.s - 30 || c.s > P.s + 150;
    if (off) {
      _dummy.position.set(0, -999, 0);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(0, 0, 0);
    } else {
      _dummy.position.set(c.x, c.y + Math.sin(t * 3 + i) * 0.1, -c.s);
      _dummy.rotation.set(0, t * 2.6 + i * 0.7, 0);
      _dummy.scale.set(1, 1, 1);
    }
    _dummy.updateMatrix();
    coinMesh.setMatrixAt(i, _dummy.matrix);
    if (coinStarMesh) coinStarMesh.setMatrixAt(i, _dummy.matrix);
  }
  coinMesh.instanceMatrix.needsUpdate = true;
  if (coinStarMesh) coinStarMesh.instanceMatrix.needsUpdate = true;
}

function updateSpray(dt) {
  let any = false;
  for (let i = 0; i < SPRAY_MAX; i++) {
    if (spray.life[i] <= 0) {
      if (spray.alpha[i] !== 0) { spray.alpha[i] = 0; spray.size[i] = 0; any = true; }
      continue;
    }
    spray.life[i] -= dt;
    if (spray.life[i] <= 0) { spray.alpha[i] = 0; spray.size[i] = 0; any = true; continue; }
    const i3 = i * 3;
    spray.vel[i3 + 1] -= spray.grav[i] * dt;
    const dr = Math.pow(spray.drag[i], dt * 60);
    spray.vel[i3] *= dr; spray.vel[i3 + 1] *= dr; spray.vel[i3 + 2] *= dr;
    spray.pos[i3] += spray.vel[i3] * dt;
    spray.pos[i3 + 1] += spray.vel[i3 + 1] * dt;
    spray.pos[i3 + 2] += spray.vel[i3 + 2] * dt;
    const k = spray.life[i] / spray.max[i];
    spray.alpha[i] = Math.min(1, k * 1.6) * 0.92;
    spray.size[i] = spray.base[i] * (0.75 + 0.45 * (1 - k));
    any = true;
  }
  if (any) {
    sprayGeo.attributes.position.needsUpdate = true;
    sprayGeo.attributes.aColor.needsUpdate = true;
    sprayGeo.attributes.aSize.needsUpdate = true;
    sprayGeo.attributes.aAlpha.needsUpdate = true;
  }
}

function updateFX(dt) {
  const t = tGlobal;
  sky.position.copy(camera.position);
  sky.material.uniforms.uT.value = t;
  if (cloudGroup) cloudGroup.position.copy(camera.position);
  sunSprite.position.copy(camera.position).addScaledVector(sunDir, 420);
  mountains.position.set(camera.position.x, camera.position.y - 14, camera.position.z);
  if (snowMat) {
    snowMat.uniforms.uT.value = t;
    snowMat.uniforms.uCam.value.copy(camera.position);
  }
  if (crystalMat) crystalMat.uniforms.uT.value = t;
  if (bulbMat) bulbMat.uniforms.uT.value = t;
  for (let i = 0; i < gondolaCabins.length; i++) {
    const c = gondolaCabins[i];
    if (c.g.visible) c.g.rotation.z = Math.sin(t * 0.85 + c.phase) * 0.045;
  }
  updatePlayerVisual(dt, t);
  updateCoins(t);
  updateSpray(dt);
  // 거리 컬링: 플레이어 뒤 45m ~ 앞 150m 바깥의 코스 구조물은 그리지 않음
  // (결과 화면에서는 카메라가 선수 주위를 돌기 때문에 등 뒤 구조물을 숨겨 배경을 깔끔하게)
  const behind = state === 'result' ? -1.0 : 45;
  for (let i = 0; i < CULL.length; i++) {
    const c = CULL[i];
    const bh = state === 'result' ? -1.0 : (c.behind !== undefined ? c.behind : behind);
    c.g.visible = c.s > P.s - bh && c.s < P.s + 150;
  }
  // 해 그림자 라이트가 플레이어를 따라감
  sunLight.position.set(P.x + sunDir.x * 85, P.y + sunDir.y * 85 + 10, -P.s + sunDir.z * 85);
  sunLight.target.position.set(P.x, P.y, -P.s);
  sunLight.target.updateMatrixWorld();
  // 속도선
  const fast = state === 'playing' && (P.boost > 0 || P.speed > 33);
  if (fast !== speedOn) { speedOn = fast; speedLines.classList.toggle('on', fast); }
  // HUD 거리
  if (state === 'playing') syncHUD(false);
  // 바람 소리
  if (actx && windGain) {
    const g = muted ? 0 : (state === 'playing' ? 0.045 + (P.speed / 38) * 0.09 + (P.boost > 0 ? 0.035 : 0) : 0.02);
    windGain.gain.setTargetAtTime(g, actx.currentTime, 0.2);
    if (windFilter) windFilter.frequency.setTargetAtTime(state === 'playing' ? 360 + P.speed * 14 : 380, actx.currentTime, 0.2);
  }
}

/* ----------------------------------------------------------------------------
   16) 메인 루프 · 리사이즈 · 화질 자동 조정
---------------------------------------------------------------------------- */
const qParams = new URLSearchParams(location.search);
const qLock = qParams.has('hq');
let qAccum = 0, qFrames = 0;

function adaptQuality(dt) {
  if (isSoftware || qLock) return;
  qAccum += dt; qFrames++;
  if (qAccum >= 1.5) {
    const avg = qAccum / qFrames;
    qAccum = 0; qFrames = 0;
    if (avg > 0.027 && renderer.getPixelRatio() > 1.01) {
      const pr = Math.max(1, renderer.getPixelRatio() - 0.25);
      renderer.setPixelRatio(pr);
      renderer.setSize(vw, vh);
      if (snowMat) snowMat.uniforms.uDpr.value = pr;
      if (sprayMat) sprayMat.uniforms.uDpr.value = pr;
      if (crystalMat) crystalMat.uniforms.uDpr.value = pr;
      if (bulbMat) bulbMat.uniforms.uDpr.value = pr;
    }
  }
}

function onResize() {
  vw = window.innerWidth; vh = window.innerHeight;
  camera.aspect = vw / vh;
  camera.updateProjectionMatrix();
  renderer.setSize(vw, vh);
}
window.addEventListener('resize', onResize);

let lastNow = 0;
let frozen = false; // QA용: rAF 물리 스텝을 멈추고 __sled.advance()로만 진행
function frame(now) {
  requestAnimationFrame(frame);
  const dt = lastNow ? Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000)) : 0.016;
  lastNow = now;
  if (frozen) { renderer.render(scene, camera); return; }
  tGlobal += dt;
  if (state === 'playing') {
    if (!frozen) {
      stepPhysics(dt);
      if (state === 'playing') updateChaseCamera(dt);
    }
  } else if (state === 'title') {
    updateTitleCamera(tGlobal);
  } else if (state === 'result') {
    updateResultCamera(dt);
  }
  updateFX(dt);
  renderer.render(scene, camera);
  adaptQuality(dt);
}

/* ----------------------------------------------------------------------------
   17) 초기화
---------------------------------------------------------------------------- */
async function loadFonts() {
  try {
    const sample = '겨울 썰매 질주 시작하기 최고 기록 다시 도전 0123456789';
    await Promise.all(['400 24px Pretendard', '600 24px Pretendard', '700 24px Pretendard', '800 24px Pretendard', '900 24px Pretendard']
      .map(f => document.fonts.load(f, sample)));
    await document.fonts.ready;
  } catch (e) { /* 폰트를 못 읽어도 시스템 글꼴로 계속 진행 */ }
}

/* 광고판·깃발·아치 중 지금 화면 안에 들어온 것 목록 (검증용) */
const _proj = new THREE.Vector3();
function adsOnScreen() {
  const out = [];
  for (const sg of AD_SIGNS) {
    const dist = Math.hypot(sg.x - camera.position.x, sg.z - camera.position.z);
    if (dist > 95) continue;
    _proj.set(sg.x, sg.y, sg.z).project(camera);
    if (_proj.z > -1 && _proj.z < 1 && Math.abs(_proj.x) < 0.95 && Math.abs(_proj.y) < 0.92) {
      out.push({ type: sg.type, ad: ADS[sg.idx].label, dist: Math.round(dist) });
    }
  }
  return out;
}

const api = {
  ready: false,
  getState() {
    return {
      state, s: +P.s.toFixed(2), x: +P.x.toFixed(2), y: +P.y.toFixed(2),
      speed: +P.speed.toFixed(2), health: P.health, coins: P.coins, boost: +P.boost.toFixed(2),
      grounded: P.grounded, jumps: P.jumps, hits: P.hits, best, auto: autoRun,
      ads: adsOnScreen(), drawCalls: renderer.info.render.calls, tris: renderer.info.render.triangles,
    };
  },
  advance(sec) {
    const dt = 1 / 60;
    const n = Math.round(sec / dt);
    for (let i = 0; i < n; i++) {
      tGlobal += dt;
      if (state === 'playing') {
        stepPhysics(dt);
        if (state === 'playing') updateChaseCamera(dt);
      } else if (state === 'result') {
        updateResultCamera(dt);
      } else if (state === 'title') {
        updateTitleCamera(tGlobal);
      }
      updateFX(dt);
    }
    renderer.render(scene, camera);
    return api.getState();
  },
  render() { updateFX(0.016); renderer.render(scene, camera); },
  view() {
    return {
      cam: camera.position.toArray().map(v => +v.toFixed(2)), fov: +camera.fov.toFixed(1),
      skyTop: '#' + sky.material.uniforms.cTop.value.getHexString(),
      mountainLayers: mountains.children.length,
      cullVisible: CULL.filter(c => c.g.visible).length, cullTotal: CULL.length,
    };
  },
  start() { startRun(); },
  setAuto(v) { autoRun = !!v; },
  freeze(v) { frozen = !!v; },
  warp(s) {
    if (state !== 'playing') startRun();
    const ss = clamp(+s || 0, 0, FINISH - 3);
    P.s = ss; P.x = courseCenter(ss); P.y = groundAt(P.x, ss).h;
    P.vx = 0; P.vy = 0; P.grounded = true; P.onRamp = null; P.airTime = 0;
    P.pitch = 0; P.roll = 0; P.yaw = 0;
    snapChase();
    return api.getState();
  },
  setMute(v) { if (!!v !== muted) toggleMute(); },
  again() { startRun(); },
  adsOnScreen,
  get sprayAlive() { let n = 0; for (let i = 0; i < SPRAY_MAX; i++) if (spray.life[i] > 0) n++; return n; },
  get player() { return P; },
};
window.__sled = api;

async function main() {
  await loadFonts();
  buildTextures();
  buildSky();
  buildMountains();
  buildTerrain();
  buildSnowCrystals();
  buildVegetation();
  buildStringLights();
  buildScenery();
  buildBillboards();
  buildFlags();
  buildRamps();
  buildGates();
  buildFinishArch();
  buildCoins();
  buildPlayer();
  buildSnowfall();
  buildSpray();
  trailL = new TrailRibbon(0x5f79b8, 0.5);
  trailR = new TrailRibbon(0x5f79b8, 0.5);
  buildResultLinks();
  syncMuteBtn();
  syncTitleBest();

  startBtn.addEventListener('click', startRun);
  againBtn.addEventListener('click', startRun);
  muteBtn.addEventListener('click', (e) => { e.stopPropagation(); initAudio(); toggleMute(); });

  resetRun(1.2);
  state = 'title';
  updateTitleCamera(0);
  updateFX(0.016);
  renderer.render(scene, camera);
  stageEl.classList.add('ready');
  api.ready = true;
  requestAnimationFrame(frame);
}

main().catch((err) => {
  console.error('[sled] init failed', err);
});
