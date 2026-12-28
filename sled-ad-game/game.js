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
renderer.toneMappingExposure = 1.18;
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
const FOG_COLOR = 0xecab93;
scene.fog = new THREE.FogExp2(FOG_COLOR, 0.0086);
scene.background = new THREE.Color(FOG_COLOR);

const camera = new THREE.PerspectiveCamera(59, vw / vh, 0.1, 1400);

const sunDir = new THREE.Vector3(-0.44, 0.19, -0.88).normalize();

const sunLight = new THREE.DirectionalLight(0xffb27a, 2.6);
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

const hemiLight = new THREE.HemisphereLight(0x9db6ff, 0xffc4a0, 1.15);
scene.add(hemiLight);

// 카메라 뒤쪽에서 비추는 보조광(눈·나무의 앞면이 죽지 않게)
const fillLight = new THREE.DirectionalLight(0xb9c4ff, 0.6);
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
  // 포인트 바
  g.fillStyle = '#ffd76a';
  g.beginPath(); g.roundRect(tx, top - 30, 86, 10, 5); g.fill();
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
  g.fillStyle = '#ffd76a';
  g.beginPath(); g.roundRect(256 - 44, blockTop - 30, 88, 9, 4.5); g.fill();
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
  g.fillStyle = '#ffd76a';
  g.beginPath(); g.roundRect(tx, top - 22, 96, 10, 5); g.fill();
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

/* 점프대 화살표 무늬 (256 × 512, 투명 배경) */
function makeChevronCanvas() {
  const W = 256, H = 512;
  const cv = makeCanvas(W, H), g = cv.getContext('2d');
  g.clearRect(0, 0, W, H);
  g.strokeStyle = 'rgba(255,255,255,.95)';
  g.lineWidth = 26; g.lineCap = 'round'; g.lineJoin = 'round';
  for (let k = 0; k < 3; k++) {
    const y0 = 64 + k * 156;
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

  MAT.bill = TEX.bill.map(t => new THREE.MeshBasicMaterial({ map: t, toneMapped: false, side: THREE.DoubleSide }));
  MAT.flag = TEX.flag.map(t => new THREE.MeshBasicMaterial({ map: t, toneMapped: false, side: THREE.DoubleSide }));
  MAT.arch = TEX.arch.map(t => new THREE.MeshBasicMaterial({ map: t, toneMapped: false, side: THREE.DoubleSide }));
  MAT.gateSign = new THREE.MeshBasicMaterial({ map: TEX.gate, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  MAT.finish = new THREE.MeshBasicMaterial({ map: TEX.finish, toneMapped: false, side: THREE.DoubleSide });
  MAT.chev = new THREE.MeshBasicMaterial({ map: TEX.chev, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  MAT.gateDisc = new THREE.MeshBasicMaterial({ map: TEX.disc, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
}

/* ----------------------------------------------------------------------------
   8) 월드 구축 — 하늘 · 산 · 지형 · 인스턴싱 · 코스 구조물
---------------------------------------------------------------------------- */
const AD_SIGNS = []; // { type, idx, x, y, z }
const CULL = [];     // 거리 기반 표시 컬링 대상 { g, s }

let sky, sunSprite, mountains;
const cloudGroup = null;

function buildSky() {
  const skyGeo = new THREE.SphereGeometry(520, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSunDir: { value: sunDir.clone() },
      cTop: { value: new THREE.Color('#08123c') },
      cMid: { value: new THREE.Color('#472a7c') },
      cHor: { value: new THREE.Color('#ffa374') },
      cSun: { value: new THREE.Color('#ffe3ae') },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSunDir;
      uniform vec3 cTop, cMid, cHor, cSun;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(cHor, cMid, smoothstep(0.0, 0.2, h));
        col = mix(col, cTop, smoothstep(0.1, 0.56, h));
        col = mix(cHor, col, smoothstep(-0.06, 0.012, h));
        float s = max(dot(d, uSunDir), 0.0);
        col += cSun * (pow(s, 8.0) * 0.2 + pow(s, 48.0) * 0.75 + pow(s, 600.0) * 2.4);
        vec2 hd = normalize(vec2(d.x, d.z) + 1e-5);
        vec2 hs = normalize(vec2(uSunDir.x, uSunDir.z) + 1e-5);
        float band = exp(-abs(h) * 14.0) * (0.3 + 0.7 * max(dot(hd, hs), 0.0));
        col += vec3(1.0, 0.42, 0.18) * 0.26 * band;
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
    map: TEX.sun, color: 0xffffff, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, fog: false,
  });
  sunSprite = new THREE.Sprite(sunMat);
  sunSprite.scale.set(88, 88, 1);
  scene.add(sunSprite);
}

function buildMountains() {
  const rnd = mulberry32(555);
  const geo = new THREE.ConeGeometry(1, 1, 5, 1);
  geo.translate(0, 0.5, 0);
  const N = 30;
  mountains = new THREE.Group();
  // 먼 능선(하늘에 가깝게 흐린 보랏빛)과 가까운 능선(짙은 남보라) 2겹
  const matFar = new THREE.MeshBasicMaterial({ color: 0x6b5a9c, fog: false });
  const matNear = new THREE.MeshBasicMaterial({ color: 0x464278, fog: false });
  const matSnowCap = new THREE.MeshBasicMaterial({ color: 0xf6bfa2, fog: false });
  const far = new THREE.InstancedMesh(geo, matFar, N);
  const near = new THREE.InstancedMesh(geo, matNear, N);
  const cap = new THREE.InstancedMesh(geo, matSnowCap, N);
  const d = new THREE.Object3D();
  for (let i = 0; i < N; i++) {
    // 먼 겹
    let a = (i / N) * Math.PI * 2 + (rnd() - 0.5) * 0.16;
    let rad = 340 + rnd() * 90;
    let w = 46 + rnd() * 40, h = 20 + rnd() * 24;
    let x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    d.position.set(x, -10, z); d.rotation.set(0, rnd() * 3, 0); d.scale.set(w, h, w); d.updateMatrix();
    far.setMatrixAt(i, d.matrix);
    // 가까운 겹 (사이 각도에 배치)
    a = ((i + 0.5) / N) * Math.PI * 2 + (rnd() - 0.5) * 0.16;
    rad = 250 + rnd() * 55;
    w = 34 + rnd() * 30; h = 9 + rnd() * 15;
    x = Math.cos(a) * rad; z = Math.sin(a) * rad;
    d.position.set(x, -10, z); d.rotation.set(0, rnd() * 3, 0); d.scale.set(w, h, w); d.updateMatrix();
    near.setMatrixAt(i, d.matrix);
    // 눈 얹힌 봉우리 (먼 겹 위에)
    const af = (i / N) * Math.PI * 2 + (rnd() - 0.5) * 0.1;
    const rf = 345 + rnd() * 80;
    const wf = 36 + rnd() * 26, hf = 20 + rnd() * 20;
    d.position.set(Math.cos(af) * rf, -10 + hf * 0.52, Math.sin(af) * rf);
    d.rotation.set(0, rnd() * 3, 0); d.scale.set(wf * 0.5, hf * 0.5, wf * 0.5); d.updateMatrix();
    cap.setMatrixAt(i, d.matrix);
  }
  far.frustumCulled = false; near.frustumCulled = false; cap.frustumCulled = false;
  mountains.add(far); mountains.add(near); mountains.add(cap);
  scene.add(mountains);
}
function terrainColor(x, s, y, cx, hw, out) {
  const d = Math.abs(x - cx);
  out.set('#dfe8fd');
  if (d < hw) {
    // 활강로: 밝게 다져진 눈
    out.lerp(_cLite.set('#f6f8ff'), 1 - (d / hw) * 0.55);
    out.lerp(_cBlue.set('#a9bce8'), (d / hw) * (d / hw) * 0.22);
  } else {
    // 설벽: 푸른 그늘 눈
    const o = Math.min(1, (d - hw) / 7);
    out.lerp(_cBlue.set('#9db3e4'), o * 0.6);
  }
  // 해 받는 사면(햇빛 웜톤)
  const dhdx = (terrainHeight(x + 0.8, s) - terrainHeight(x - 0.8, s)) / 1.6;
  const w = clamp(dhdx * 2.6, 0, 1);
  out.lerp(_cWarm.set('#ffe1c4'), w * 0.42);
  // 미세 노이즈
  const n = hash2(x * 0.31, s * 0.27);
  out.multiplyScalar(0.958 + n * 0.07);
  return out;
}
const _cLite = new THREE.Color(), _cBlue = new THREE.Color(), _cWarm = new THREE.Color();

function buildTerrain() {
  const S0 = -48, S1 = 968, DS = 2.4, NX = 36, HALF = 40;
  const rows = Math.floor((S1 - S0) / DS) + 1, cols = NX + 1;
  const pos = new Float32Array(rows * cols * 3);
  const col = new Float32Array(rows * cols * 3);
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
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0.0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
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

function makePineGeometry() {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.14, 0.21, 1.0, 6);
  trunk.translate(0, 0.5, 0);
  const cTrunk = new THREE.Color('#4a3427');
  parts.push({ geo: trunk, colorFn: () => cTrunk });
  const layers = [
    { r: 1.15, h: 1.75, y: 1.45, snow: 0.62 },
    { r: 0.9, h: 1.55, y: 2.5, snow: 0.7 },
    { r: 0.62, h: 1.35, y: 3.45, snow: 0.8 },
    { r: 0.34, h: 0.9, y: 4.2, snow: 1.0 },
  ];
  const green = new THREE.Color('#1b5446');
  const green2 = new THREE.Color('#154a58');
  const snowC = new THREE.Color('#f7faff');
  for (let li = 0; li < layers.length; li++) {
    const L = layers[li];
    const cone = new THREE.ConeGeometry(L.r, L.h, 7, 1, false);
    cone.translate(0, L.y + L.h / 2, 0);
    const gCol = li % 2 === 0 ? green : green2;
    parts.push({
      geo: cone,
      colorFn: (x, y) => {
        const t = clamp((y - L.y) / L.h, 0, 1);
        const k = smoothstep(1 - L.snow, 1.0, t);
        return _cTmp.copy(gCol).lerp(snowC, k);
      },
    });
  }
  return mergeColored(parts);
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
  const slate = new THREE.Color('#55648a');
  const slate2 = new THREE.Color('#7b88a8');
  const snowC = new THREE.Color('#e9efff');
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), ny = n2.getY(i);
    const k = smoothstep(0.05, 0.55, y + (ny > 0.45 ? 0.25 : 0));
    c.copy(slate).lerp(slate2, hash2(pos.getX(i) * 3.1, pos.getZ(i) * 2.7)).lerp(snowC, k);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  base.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return base;
}
const _cTmp = new THREE.Color();

function buildVegetation() {
  const vegMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0.0, flatShading: true });
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  const pineMesh = new THREE.InstancedMesh(makePineGeometry(), vegMat, PINES.length);
  PINES.forEach((t, i) => {
    const y = terrainHeight(t.x, t.s) - 0.18;
    dummy.position.set(t.x, y, -t.s);
    dummy.rotation.set(0, t.rot, 0);
    dummy.scale.set(t.sx, t.sy, t.sz);
    dummy.updateMatrix();
    pineMesh.setMatrixAt(i, dummy.matrix);
    col.setRGB(t.tint[0], t.tint[1], t.tint[2]);
    pineMesh.setColorAt(i, col);
  });
  pineMesh.castShadow = true;
  pineMesh.receiveShadow = true;
  pineMesh.frustumCulled = false;
  pineMesh.instanceMatrix.needsUpdate = true;
  if (pineMesh.instanceColor) pineMesh.instanceColor.needsUpdate = true;
  scene.add(pineMesh);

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

const steelMat = new THREE.MeshStandardMaterial({ color: 0x2c3463, roughness: 0.55, metalness: 0.3 });
const goldMat = new THREE.MeshStandardMaterial({ color: 0xffc94a, roughness: 0.4, metalness: 0.5, emissive: 0x5a2c00, emissiveIntensity: 0.5 });

function buildBillboards() {
  const boardGeo = new THREE.PlaneGeometry(8.4, 4.2);
  const postGeo = new THREE.BoxGeometry(0.26, 3.0, 0.26);
  const trimGeo = new THREE.BoxGeometry(8.72, 0.16, 0.3);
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
    for (const px of [-3.0, 3.0]) {
      const post = new THREE.Mesh(postGeo, steelMat);
      post.position.set(px, 1.35, -0.1);
      post.castShadow = true;
      g.add(post);
    }
    const trim = new THREE.Mesh(trimGeo, goldMat);
    trim.position.set(0, 7.2, -0.02);
    g.add(trim);
    scene.add(g);
    CULL.push({ g, s });
    AD_SIGNS.push({ type: 'billboard', idx, x, y: baseY + 5.0, z: -s });
  });
}

function buildFlags() {
  const poleGeo = new THREE.CylinderGeometry(0.05, 0.075, 5.2, 6);
  const flagGeo = new THREE.PlaneGeometry(1.5, 3.3);
  const capGeo = new THREE.SphereGeometry(0.09, 6, 5);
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
    const pole = new THREE.Mesh(poleGeo, steelMat);
    pole.position.y = 2.6;
    pole.castShadow = true;
    g.add(pole);
    const flag = new THREE.Mesh(flagGeo, MAT.flag[idx]);
    flag.position.set(0, 3.15, 0.05);
    flag.castShadow = true;
    g.add(flag);
    const cap = new THREE.Mesh(capGeo, goldMat);
    cap.position.y = 5.24;
    g.add(cap);
    scene.add(g);
    CULL.push({ g, s });
    AD_SIGNS.push({ type: 'flag', idx, x, y: baseY + 3.15, z: -s });
  }
}

function buildRamps() {
  const w = RAMP_W / 2, L = RAMP_L, H = RAMP_H;
  const v = [
    // 윗면
    -w, 0, 0, w, 0, 0, w, H, -L, -w, 0, 0, w, H, -L, -w, H, -L,
    // 앞면(낙차)
    -w, H, -L, w, H, -L, w, -1.4, -L, -w, H, -L, w, -1.4, -L, -w, -1.4, -L,
    // 왼쪽 옆면
    -w, 0, 0, -w, H, -L, -w, -1.4, -L, -w, 0, 0, -w, -1.4, -L, -w, -1.4, 0,
    // 오른쪽 옆면
    w, 0, 0, w, -1.4, 0, w, -1.4, -L, w, 0, 0, w, -1.4, -L, w, H, -L,
  ];
  const wedgeGeo = new THREE.BufferGeometry();
  wedgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  wedgeGeo.computeVertexNormals();
  const wedgeMat = new THREE.MeshStandardMaterial({ color: 0xcfe9ff, roughness: 0.32, metalness: 0.06, side: THREE.DoubleSide });
  const decalGeo = new THREE.PlaneGeometry(RAMP_W - 0.5, Math.hypot(L, H) - 0.5);
  const decalRot = -Math.PI / 2 + Math.atan2(H, L);

  const pillarGeo = new THREE.BoxGeometry(0.36, 1, 0.3);
  const barGeo = new THREE.BoxGeometry(RAMP_W + 2.6, 0.22, 0.32);
  const bannerGeo = new THREE.PlaneGeometry(9.8, 1.84);

  RAMPS.forEach((r, i) => {
    // 웨지
    const rg = new THREE.Group();
    rg.position.set(r.x, r.baseY, -r.s0);
    const wedge = new THREE.Mesh(wedgeGeo, wedgeMat);
    wedge.castShadow = true;
    wedge.receiveShadow = true;
    rg.add(wedge);
    const decal = new THREE.Mesh(decalGeo, MAT.chev);
    decal.position.set(0, H / 2 + 0.03, -L / 2);
    decal.rotation.x = decalRot;
    decal.renderOrder = 1;
    rg.add(decal);
    scene.add(rg);
    CULL.push({ g: rg, s: r.s0 });

    // 아치 배너
    const archS = r.s0 - 1.4;
    const gy = terrainHeight(r.x, archS);
    const span = RAMP_HALF + 1.25;
    const pillarH = 6.4;
    const ag = new THREE.Group();
    ag.position.set(r.x, 0, -archS);
    for (const px of [-span, span]) {
      const p = new THREE.Mesh(pillarGeo, steelMat);
      p.scale.y = pillarH;
      p.position.set(px, gy + pillarH / 2 - 1.0, 0);
      p.castShadow = true;
      ag.add(p);
    }
    const bar = new THREE.Mesh(barGeo, goldMat);
    bar.position.set(0, gy + 5.56, 0);
    ag.add(bar);
    const banner = new THREE.Mesh(bannerGeo, MAT.arch[(i + 1) % ADS.length]);
    // 배너는 기둥 앞쪽에 부착 — 기둥이 배너 글자(오른쪽 '바로가기' 알약)를 가리지 않도록
    banner.position.set(0, gy + 4.5, 0.24);
    ag.add(banner);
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
    sign.position.set(0, 3.26, 0.06);
    g.add(sign);
    scene.add(g);
    CULL.push({ g, s: gt.s });
  }
}

function buildFinishArch() {
  const fs = 897;
  const cx = courseCenter(fs), hw = courseHalf(fs);
  const gy = terrainHeight(cx, fs);
  const span = hw + 1.5;
  const g = new THREE.Group();
  g.position.set(0, 0, -fs);
  const pillarGeo = new THREE.BoxGeometry(0.52, 1, 0.52);
  for (const px of [cx - span, cx + span]) {
    const p = new THREE.Mesh(pillarGeo, steelMat);
    p.scale.y = 8.6;
    p.position.set(px, gy + 3.3, 0);
    p.castShadow = true;
    g.add(p);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), goldMat);
    ball.position.set(px, gy + 7.8, 0);
    g.add(ball);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(span * 2 + 0.9, 0.3, 0.5), goldMat);
  bar.position.set(cx, gy + 7.42, 0);
  g.add(bar);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(17.6, 3.3), MAT.finish);
  banner.position.set(cx, gy + 5.58, 0.34);
  g.add(banner);
  scene.add(g);
  CULL.push({ g, s: fs });
}

let coinMesh = null;
function buildCoins() {
  const geo = new THREE.TorusGeometry(0.5, 0.16, 8, 20);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffd24a, emissive: 0xff9a1f, emissiveIntensity: 0.55,
    metalness: 0.75, roughness: 0.25,
  });
  coinMesh = new THREE.InstancedMesh(geo, mat, COINS.length);
  coinMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  coinMesh.castShadow = true;
  coinMesh.frustumCulled = false;
  scene.add(coinMesh);
}

/* ----------------------------------------------------------------------------
   9) 플레이어 썰매 · 눈 파티클 · 리본 트레일
---------------------------------------------------------------------------- */
const player = new THREE.Group();
player.rotation.order = 'YXZ';
function buildPlayer() {
  const crimson = new THREE.MeshStandardMaterial({ color: 0xd7362b, roughness: 0.42, metalness: 0.1 });
  const runnerMat = new THREE.MeshStandardMaterial({ color: 0xd3dcef, roughness: 0.28, metalness: 0.75 });
  const parka = new THREE.MeshStandardMaterial({ color: 0xffc83d, roughness: 0.72, metalness: 0.0 });
  const scarf = new THREE.MeshStandardMaterial({ color: 0x1fc4b8, roughness: 0.75, metalness: 0.0 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xffd9b8, roughness: 0.82, metalness: 0.0 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a1a1a, roughness: 0.6, metalness: 0.1 });
  const white = new THREE.MeshStandardMaterial({ color: 0xf8faff, roughness: 0.85 });

  const add = (geo, mat, x, y, z, rx = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    m.castShadow = true;
    player.add(m);
    return m;
  };
  // 데크
  add(new THREE.BoxGeometry(1.1, 0.12, 2.25), crimson, 0, 0.33, 0);
  // 앞쪽 말린 코
  add(new THREE.BoxGeometry(1.02, 0.11, 0.72), crimson, 0, 0.5, -1.24, -0.55);
  // 날(러너) 2개
  add(new THREE.BoxGeometry(0.09, 0.1, 2.5), runnerMat, -0.5, 0.1, 0.05);
  add(new THREE.BoxGeometry(0.09, 0.1, 2.5), runnerMat, 0.5, 0.1, 0.05);
  add(new THREE.BoxGeometry(0.09, 0.1, 0.62), runnerMat, -0.5, 0.26, -1.4, -0.6);
  add(new THREE.BoxGeometry(0.09, 0.1, 0.62), runnerMat, 0.5, 0.26, -1.4, -0.6);
  // 손잡이
  add(new THREE.BoxGeometry(0.07, 0.55, 0.07), runnerMat, -0.46, 0.72, 0.95);
  add(new THREE.BoxGeometry(0.07, 0.55, 0.07), runnerMat, 0.46, 0.72, 0.95);
  add(new THREE.BoxGeometry(1.0, 0.08, 0.08), runnerMat, 0, 1.0, 0.95);
  // 탑승자: 파카 몸통
  const body = add(new THREE.CapsuleGeometry(0.27, 0.46, 4, 10), parka, 0, 0.9, 0.1, 0.32);
  body.castShadow = true;
  // 머리
  add(new THREE.SphereGeometry(0.205, 12, 10), skin, 0, 1.43, -0.02);
  // 빨간 비니
  const beanie = add(new THREE.SphereGeometry(0.225, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), crimson, 0, 1.46, 0.0);
  beanie.rotation.x = -0.1;
  // 방울
  add(new THREE.SphereGeometry(0.07, 8, 6), white, 0, 1.7, 0.02);
  // 목도리
  const sc = add(new THREE.TorusGeometry(0.2, 0.075, 8, 16), scarf, 0, 1.24, 0.02);
  sc.rotation.x = Math.PI / 2 - 0.15;
  // 목도리 자락
  add(new THREE.BoxGeometry(0.12, 0.4, 0.05), scarf, 0.2, 1.05, 0.28, 0.7);
  // 눈사람 같은 얼굴 점(눈 두 개)
  add(new THREE.SphereGeometry(0.026, 6, 5), dark, -0.075, 1.45, -0.2);
  add(new THREE.SphereGeometry(0.026, 6, 5), dark, 0.075, 1.45, -0.2);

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
const SPRAY_MAX = 170;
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
    spawnSpray(x + (Math.random() - 0.5) * 0.9, y + Math.random() * 0.3, z + (Math.random() - 0.5) * 0.6,
      Math.cos(a) * s, 1.2 + Math.random() * 3.0 * sp, Math.sin(a) * s * 0.8 + 0.5,
      0.2 + Math.random() * 0.3, 0.9, 0.95, 1.0, 0.45 + Math.random() * 0.5, 9, 0.962);
  }
}
function burstGold(x, y, z) {
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * 6.283, s = 0.8 + Math.random() * 2.2;
    spawnSpray(x, y, z, Math.cos(a) * s, 1.0 + Math.random() * 2.8, Math.sin(a) * s,
      0.11 + Math.random() * 0.12, 1.0, 0.82, 0.28, 0.4 + Math.random() * 0.2, 5, 0.95);
  }
}
function burstCyan(x, y, z) {
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * 6.283, s = 1.2 + Math.random() * 2.8;
    spawnSpray(x + (Math.random() - 0.5) * 1.2, y + Math.random() * 0.6, z, Math.cos(a) * s, 1.0 + Math.random() * 2.6, Math.sin(a) * s,
      0.14 + Math.random() * 0.18, 0.45, 0.95, 1.0, 0.35 + Math.random() * 0.3, 4, 0.95);
  }
}
function spawnPowder() {
  const side = Math.random() < 0.5 ? -1 : 1;
  spawnSpray(P.x + side * 0.6, P.y + 0.15, -P.s + 0.4,
    -P.vx * 0.3 + side * 1.2, 1.2 + Math.random() * 2.2, 1.0 + Math.random() * 1.5,
    0.2 + Math.random() * 0.24, 0.92, 0.96, 1.0, 0.35 + Math.random() * 0.3, 6.5, 0.955);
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
  resCam.cx = P.x; resCam.cy = P.y + 2.0; resCam.cz = -P.s;
  resCam.ang = Math.atan2(camera.position.x - resCam.cx, camera.position.z - resCam.cz);
  resCam.r = 8.6;
  resCam.lx = P.x; resCam.ly = P.y + 1.25; resCam.lz = -P.s + 1.0;
  if (type === 'finish') sfx.finish(); else sfx.crash();
}

/* ----------------------------------------------------------------------------
   13) 물리
---------------------------------------------------------------------------- */
function emitRunSpray(dt) {
  if (!P.grounded) { sprayAcc = 0; return; }
  sprayAcc += dt * (10 + P.speed * 1.6 + (P.boost > 0 ? 26 : 0));
  while (sprayAcc >= 1) {
    sprayAcc -= 1;
    const side = Math.random() < 0.5 ? -1 : 1;
    const x = P.x + side * 0.48 + (Math.random() - 0.5) * 0.25;
    const z = -P.s + 0.55 + Math.random() * 0.25;
    const y = P.y + 0.12;
    const boost = P.boost > 0;
    spawnSpray(x, y, z,
      (Math.random() - 0.5) * 1.6 - P.vx * 0.25, 0.7 + Math.random() * 2.0, 1.2 + Math.random() * 2.4,
      0.16 + Math.random() * 0.2,
      boost ? 0.62 : 0.86, boost ? 0.95 : 0.92, 1.0,
      0.3 + Math.random() * 0.35, 6.5, 0.955);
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
  burstSnow(P.x, P.y + 0.15, -P.s, Math.round(12 + impact * 16), 1 + impact * 1.4);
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
  const fovT = 59 + clamp((P.speed - 12) / 26, 0, 1) * 10 + (P.boost > 0 ? 8 : 0);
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
  camera.position.set(resCam.cx + Math.sin(a) * resCam.r, resCam.cy + 1.55 + Math.sin(a * 0.6) * 0.3, resCam.cz + Math.cos(a) * resCam.r);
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
    rollT = -P.steer * (P.grounded ? 0.44 : 0.22);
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
  }
  coinMesh.instanceMatrix.needsUpdate = true;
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
  sunSprite.position.copy(camera.position).addScaledVector(sunDir, 420);
  mountains.position.set(camera.position.x, camera.position.y - 6, camera.position.z);
  if (snowMat) {
    snowMat.uniforms.uT.value = t;
    snowMat.uniforms.uCam.value.copy(camera.position);
  }
  updatePlayerVisual(dt, t);
  updateCoins(t);
  updateSpray(dt);
  // 거리 컬링: 플레이어 뒤 45m ~ 앞 150m 바깥의 코스 구조물은 그리지 않음
  // (결과 화면에서는 카메라가 선수 주위를 돌기 때문에 등 뒤 구조물을 숨겨 배경을 깔끔하게)
  const behind = state === 'result' ? -1.0 : 45;
  for (let i = 0; i < CULL.length; i++) {
    const c = CULL[i];
    c.g.visible = c.s > P.s - behind && c.s < P.s + 150;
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
  setMute(v) { if (!!v !== muted) toggleMute(); },
  again() { startRun(); },
  adsOnScreen,
  get player() { return P; },
};
window.__sled = api;

async function main() {
  await loadFonts();
  buildTextures();
  buildSky();
  buildMountains();
  buildTerrain();
  buildVegetation();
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
