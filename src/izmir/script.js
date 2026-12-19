<script>
const A = { bgfg: "__bgfg__", plate: "__plate__", flag: "__flag__", p1: "__p1__", p2: "__p2__", p3: "__p3__", arrow: "__arrow__" };
const TXT = [
  "Çeşme Kalesi'nin tepesindeydik. Güneş denize inerken rüzgâr saçlarını savuruyordu; seni biraz daha yanıma çektim.",
  "Nereden geldiğini hâlâ bilmiyorum. Bildiğim tek şey, sana ulaşamadığıydı."
];
const LINE = "Hanımefendi, size atılan her ok önce benden izin almak zorunda.";
// ---------------- painting & rig coordinates ----------------
const BGW = 1536, BGH = 1024;
const GROUND = 962, COUPLE_X = 822, CS = 0.39;      // where the two of them stand, background px per pose px
const PBOX = [70, 10, 920, 1500];                    // the pose images, cropped (x, y, w, h in pose px)
const FEET = [455, 1500];
const SHOULDER = [610, 265], PALM = [185, 135];      // his swatting arm in the second drawing
const HEAD_G = { 1: [385, 380], 2: [350, 470], 3: [385, 380] }, HEAD_B = [520, 250];   // neck pivots
const SUN = [987, 437];
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);

const cv = document.getElementById('gl');
const gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: false, antialias: true });
const fx = document.getElementById('fx'), g2 = fx.getContext('2d');
let W = 0, H = 0, DPR = 1, S = 1, OY = 0, OYT = 0, camMaxX = 0;
function resize() {
  DPR = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
  for (const c of [cv, fx]) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); }
  gl.viewport(0, 0, cv.width, cv.height);
  S = Math.max(H / BGH, W / (BGW * 0.92)); camMaxX = Math.max(0, BGW * S - W);
  const spare = Math.max(0, BGH * S - H);                       // wide screens: crop the sky, never their feet
  OYT = Math.min(spare, Math.max(spare * 0.45, (GROUND + 48) * S - H));   // wide screens open on the sky and the flag, then tilt down to them
}
// ---------------- GL helpers ----------------
function shader(t, src) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
function program(vs, fs) { const p = gl.createProgram(); gl.attachShader(p, shader(gl.VERTEX_SHADER, vs)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs)); gl.bindAttribLocation(p, 0, 'aP'); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(p, i).name; u[nm] = gl.getUniformLocation(p, nm); } return { p, u }; }
function grid(nx, ny) { const v = [], ix = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) v.push(i / nx, j / ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; ix.push(a, b, c, b, d, c); }
  const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); return { vb, ib, n: ix.length }; }
function bindGrid(m) { gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); }
const TEX = {}; let unit = 0;
const RAW = { bgfg: 1, plate: 1 };     // these carry masks in alpha: keep colour and alpha apart
function loadTex(name) { const u = unit++; return new Promise(res => { const im = new Image(); im.onload = () => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !RAW[name]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  TEX[name] = { unit: u, w: im.width, h: im.height }; res(); }; im.src = A[name]; }); }
const NOISE = `float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }
vec2 rot(vec2 p, vec2 c, float a){ p -= c; float s = sin(a), k = cos(a); return c + vec2(k * p.x - s * p.y, s * p.x + k * p.y); }
float ss(float a, float b, float x){ x = clamp((x - a) / (b - a), 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }
float boxw(vec2 p, vec4 b, float f){ return ss(b.x - f, b.x + f, p.x) * ss(b.z + f, b.z - f, p.x) * ss(b.y - f, b.y + f, p.y) * ss(b.w + f, b.w - f, p.y); }`;

// ---- background: sky, sea and town far away (parallax); wall, pole and the waving flag up close
const VS_BG = `attribute vec2 aP; uniform float uS, uCX, uOY; uniform vec2 uView; varying vec2 vPx;
void main(){ vec2 bg = aP * vec2(${BGW}.0, ${BGH}.0); vPx = bg; vec2 s = vec2(bg.x * uS - uCX, bg.y * uS - uOY);
  gl_Position = vec4(s.x / uView.x * 2.0 - 1.0, 1.0 - s.y / uView.y * 2.0, 0.0, 1.0); }`;
const FS_BG = `precision highp float;
uniform sampler2D uPlate, uFg, uFlag; uniform float uT, uPar, uWind, uFlash, uSun;
varying vec2 vPx;
${NOISE}
const vec2 SZ = vec2(${BGW}.0, ${BGH}.0);
vec2 rock(vec2 q, vec4 b, vec2 keel, float ph, float amp){ return mix(q, rot(q, keel, sin(uT * 1.1 + ph) * amp), boxw(q, b, 3.0)); }
void main(){
  vec2 px = vPx;
  // far things move slower than the wall: the sky slowest
  vec2 q = px; q.x -= uPar * mix(0.65, 1.0, ss(470.0, 280.0, px.y));
  // clouds drift and billow
  float sky = ss(452.0, 425.0, q.y);
  q += (vec2(vnoise(q * 0.006 + vec2(uT * 0.05, 0.0)), vnoise(q * 0.006 + vec2(3.7, uT * 0.035))) - 0.5) * vec2(9.0, 4.0) * sky;
  // the sea ripples; little boats rock
  float sea = texture2D(uPlate, q / SZ).a;
  q.y += sea * (sin(q.x * 0.09 + uT * 1.6 + sin(q.y * 0.35 + uT) * 1.5) * 0.55 + sin(q.x * 0.031 - uT * 0.9) * 0.4) * ss(452.0, 480.0, q.y);
  q.x += sea * sin(q.y * 0.45 + uT * 1.2) * 0.6;
  q = rock(q, vec4(355.0, 500.0, 410.0, 572.0), vec2(382.0, 566.0), 0.0, 0.05);
  q = rock(q, vec4(586.0, 464.0, 604.0, 489.0), vec2(595.0, 487.0), 1.9, 0.07);
  q = rock(q, vec4(803.0, 482.0, 829.0, 515.0), vec2(816.0, 512.0), 3.3, 0.07);
  vec3 col = texture2D(uPlate, q / SZ).rgb;
  // the sun breathes; its path on the water glitters
  float d = distance(q, vec2(${SUN[0]}.0, ${SUN[1]}.0));
  col += vec3(1.0, 0.62, 0.28) * exp(-d / 95.0) * (0.16 + 0.05 * sin(uT * 0.8)) * uSun;
  col += vec3(1.0, 0.9, 0.7) * (1.0 - ss(30.0, 36.0, d)) * 0.06 * sin(uT * 2.0);
  float path = sea * ss(150.0, 40.0, abs(q.x - 987.0) - (q.y - 450.0) * 0.35);
  float gl1 = pow(vnoise(vec2(q.x * 0.11, q.y * 0.75) + vec2(uT * 0.25, -uT * 1.7)), 7.0);
  float gl2 = pow(vnoise(vec2(q.x * 0.05, q.y * 0.4) + vec2(-uT * 0.2, uT * 0.9) + 9.0), 9.0);
  col += vec3(1.0, 0.88, 0.62) * (gl1 * 0.55 + gl2 * 0.4) * path;
  col += vec3(1.0, 0.8, 0.6) * pow(vnoise(q * vec2(0.09, 0.6) + vec2(uT * 0.3, uT * 0.8)), 10.0) * sea * 0.25;
  // the flag waves from the pole: folds travel outward, light catches the ridges
  vec2 fl = px - vec2(98.0, 50.0);
  float u = clamp((fl.x - 4.0) / 360.0, 0.0, 1.0);
  float sp = 4.2 + uWind * 3.0, ph = uT * sp - fl.x * 0.034;
  float amp = (5.0 + uWind * 7.0) * u;
  vec2 fd = vec2(-u * u * (3.0 + uWind * 4.0) * (0.5 + 0.5 * sin(uT * 1.3)), sin(ph) * amp + sin(ph * 1.7 + 1.3) * amp * 0.35);
  vec2 fuv = (fl - fd) / vec2(372.0, 270.0);
  if (fuv.x > 0.0 && fuv.y > 0.0 && fuv.x < 1.0 && fuv.y < 1.0) {
    vec4 f = texture2D(uFlag, fuv);
    float shade = 1.0 + cos(ph) * u * (0.16 + uWind * 0.08) - sin(ph * 1.7 + 1.3) * u * 0.05;
    col = col * (1.0 - f.a) + f.rgb * shade;
  }
  // the wall, the floor and the pole: up close, no parallax
  vec4 w = texture2D(uFg, px / SZ);
  col = mix(col, w.rgb, w.a);
  col += vec3(1.0, 0.85, 0.6) * uFlash * 0.12;
  gl_FragColor = vec4(col, 1.0);
}`;

// ---- the two of them (three drawings of one moment, mesh-deformed so they breathe and the wind moves her hair)
const VS_PUP = `attribute vec2 aP;
uniform vec4 uBox; uniform vec2 uFeet; uniform vec3 uXf; uniform vec2 uView;
uniform float uPose, uT, uWind, uBreath, uArm, uTiltG, uTiltB, uJump;
uniform vec2 uHeadG, uHeadB;
varying vec2 vUV;
${NOISE}
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
void main(){
  vec2 o = uBox.xy + aP * uBox.zw; vec2 p = o; vUV = aP;
  // breathing
  float tor = ss(820.0, 300.0, o.y); p.y -= tor * uBreath * 2.6;
  // heads
  float hg = (1.0 - ss(95.0, 140.0, distance(o, uHeadG + vec2(0.0, -110.0)))) * ss(uHeadG.y + 40.0, uHeadG.y - 10.0, o.y);
  p = mix(p, rot(p, uHeadG, uTiltG), hg);
  float hb = (1.0 - ss(95.0, 140.0, distance(o, uHeadB + vec2(0.0, -85.0)))) * ss(uHeadB.y + 30.0, uHeadB.y - 10.0, o.y);
  p = mix(p, rot(p, uHeadB, uTiltB), hb);
  // her long hair streams in the wind: the tips move most
  float k = clamp((o.x - 640.0) / 340.0, 0.0, 1.0);
  float hair = ss(640.0, 760.0, o.x) * ss(180.0, 240.0, o.y) * (1.0 - ss(500.0, 560.0, o.y));
  float w1 = sin(uT * (5.0 + uWind * 3.0) - o.x * 0.035 + o.y * 0.01), w2 = sin(uT * 8.3 - o.x * 0.06 + 1.7);
  p.y += hair * k * k * (w1 * (6.0 + uWind * 9.0) + w2 * 2.5);
  p.x += hair * k * k * (sin(uT * 3.1 + o.y * 0.03) * 3.0 + uWind * 6.0);
  float lh = (1.0 - ss(170.0, 230.0, o.x)) * ss(200.0, 260.0, o.y) * (1.0 - ss(520.0, 600.0, o.y));   // and on her left side, gently
  p.x += lh * (sin(uT * 2.3 - o.y * 0.02) * 2.0 + uWind * 2.5);
  // the skirt flutters
  float sk = ss(1050.0, 1260.0, o.y) * (1.0 - ss(1270.0, 1300.0, o.y)) * (1.0 - ss(420.0, 470.0, o.x));
  p.x += sk * (sin(uT * 2.2 + o.y * 0.02) * 2.0 + uWind * 3.0);
  // the swat: the arm whips up from the shoulder
  if (uPose > 1.5 && uPose < 2.5) {
    float arm = max(1.0 - ss(30.0, 46.0, min(seg(o, vec2(600.0, 266.0), vec2(420.0, 262.0)), seg(o, vec2(420.0, 262.0), vec2(245.0, 200.0)))),
                    1.0 - ss(70.0, 95.0, distance(o, vec2(190.0, 110.0))));
    arm *= ss(560.0, 470.0, o.x);
    p = mix(p, rot(p, vec2(${SHOULDER[0]}.0, ${SHOULDER[1]}.0), uArm), arm);
  }
  vec2 rel = p - uFeet; rel.y -= uJump;
  vec2 s = uXf.xy + rel * uXf.z;
  gl_Position = vec4(s.x / uView.x * 2.0 - 1.0, 1.0 - s.y / uView.y * 2.0, 0.0, 1.0);
}`;
const FS_PUP = `precision highp float;
uniform sampler2D uTex; uniform vec2 uTexel; uniform float uAlpha, uRim, uFlash; varying vec2 vUV;
void main(){
  vec4 c = texture2D(uTex, vUV);
  // the low sun sits ahead of them, a little to the right: warm light on the edges that face it
  float a1 = texture2D(uTex, vUV + vec2(7.0, -4.0) * uTexel).a, a2 = texture2D(uTex, vUV + vec2(14.0, -8.0) * uTexel).a;
  float rim = c.a * (1.0 - min(a1, a2 + 0.3));
  vec3 col = c.rgb * vec3(0.97, 0.9, 0.9) + vec3(1.0, 0.62, 0.3) * rim * uRim + vec3(1.0, 0.85, 0.6) * c.a * uFlash * 0.15;
  gl_FragColor = vec4(col, c.a) * uAlpha;
}`;
const VS_BLOB = `attribute vec2 aP; uniform vec4 uR; uniform vec2 uView; varying vec2 vQ;
void main(){ vQ = aP * 2.0 - 1.0; vec2 s = uR.xy + vQ * uR.zw; gl_Position = vec4(s.x / uView.x * 2.0 - 1.0, 1.0 - s.y / uView.y * 2.0, 0.0, 1.0); }`;
const FS_BLOB = `precision highp float; uniform float uA; varying vec2 vQ;
void main(){ float d = length(vQ); float a = uA * (1.0 - smoothstep(0.15, 1.0, d)); gl_FragColor = vec4(vec3(0.12, 0.04, 0.06) * a, a); }`;

// ---- a sprite: the arrow, placed by an anchor, turned and scaled in screen px
const VS_SPR = `attribute vec2 aP; uniform vec2 uView, uPos, uSize, uAnchor; uniform float uRot; varying vec2 vUV;
void main(){ vUV = aP; vec2 l = (aP - uAnchor) * uSize; float s = sin(uRot), k = cos(uRot); vec2 p = uPos + vec2(k * l.x - s * l.y, s * l.x + k * l.y);
  gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0); }`;
const FS_SPR = `precision highp float; uniform sampler2D uTex, uFg; uniform float uAlpha, uWarm, uBehind, uS, uDPR; uniform vec2 uCam, uView; varying vec2 vUV;
void main(){ vec4 c = texture2D(uTex, vUV);
  vec2 bg = (vec2(gl_FragCoord.x, uView.y * uDPR - gl_FragCoord.y) / uDPR + uCam) / uS;      // far away, the wall hides it
  c *= 1.0 - texture2D(uFg, bg / vec2(${BGW}.0, ${BGH}.0)).a * uBehind; c.rgb = mix(c.rgb, c.rgb * vec3(1.0, 0.82, 0.7) + vec3(0.08, 0.03, 0.0) * c.a, uWarm); gl_FragColor = c * uAlpha; }`;
let P, M;
function setupGL() {
  P = { bg: program(VS_BG, FS_BG), pup: program(VS_PUP, FS_PUP), blob: program(VS_BLOB, FS_BLOB), spr: program(VS_SPR, FS_SPR) };
  M = { quad: grid(1, 1), big: grid(30, 64) };
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
}

// ---------------- state ----------------
class Spring { constructor(k = 60, d = 9, x = 0) { this.x = x; this.v = 0; this.t = x; this.k = k; this.d = d; }
  step(dt) { const a = this.k * (this.t - this.x) - this.d * this.v; this.v += a * dt; this.x += this.v * dt; } kick(v) { this.v += v; } }
const R = {
  cam: new Spring(2.2, 3.0, 330), tilt: new Spring(3.2, 3.6, 0), arm: new Spring(320, 20, 0), tiltG: new Spring(26, 6), tiltB: new Spring(26, 6), jump: new Spring(120, 9),
  wind: new Spring(1.6, 2.4, 0.4), flash: new Spring(10, 7), shake: new Spring(260, 9)
};
const st = { phase: 'intro', pt: 0, from: 1, to: 1, mix: 1, arrow: null, gustT: 3, bubble: 0 };
function setPhase(p) { st.phase = p; st.pt = 0; }
function show(pose, dur) { st.from = st.to; st.to = pose; st.mix = 0; st.mixDur = dur; }

// ---------------- coordinates ----------------
// Keep room for the arrow shaft left of the couple. Drawing and touch tests share its length.
function arrowLength() { return Math.min(205, W / S * 0.26); }
function camX() { return clamp(R.cam.x * S - W / 2, 0, camMaxX) + R.shake.x; }
function camCenterBg() { return (camX() + W / 2) / S; }
function toScr(bx, by) { return [bx * S - camX(), by * S - OY]; }
function toBg(x, y) { return [(x + camX()) / S, (y + OY) / S]; }
function poseBg(p) { return [COUPLE_X + (p[0] - FEET[0]) * CS, GROUND + (p[1] - FEET[1]) * CS - R.jump.x * CS]; }
function poseScr(p) { const b = poseBg(p); return toScr(b[0], b[1]); }
function rot2(p, c, a) { const s = Math.sin(a), k = Math.cos(a), x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + k * x - s * y, c[1] + s * x + k * y]; }
function palmBg() { return poseBg(rot2(PALM, SHOULDER, R.arm.x)); }

// ---------------- 2D life: wind, gulls, dust, the arrow ----------------
const streaks = [], gulls = [], motes = [], sparks = [], hearts = [], rings = [];
for (let i = 0; i < 22; i++) streaks.push({ x: Math.random(), y: rnd(0.08, 0.92), l: rnd(40, 130), v: rnd(0.25, 0.6), a: rnd(0.06, 0.18), ph: rnd(0, TAU) });
for (let i = 0; i < 3; i++) gulls.push({ x: rnd(200, 1300), y: rnd(150, 330), v: rnd(14, 26) * (i % 2 ? 1 : -1), s: rnd(0.8, 1.2), ph: rnd(0, TAU) });
for (let i = 0; i < 26; i++) motes.push({ x: Math.random(), y: rnd(0.15, 0.95), z: Math.random(), ph: rnd(0, TAU) });
function heartPath(g, x, y, s) { g.beginPath(); g.moveTo(x, y + s * 0.3); g.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3);
  g.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s); g.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3);
  g.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3); g.fill(); }
function spawnHearts(x, y, n, big) { for (let i = 0; i < n; i++) hearts.push({ x, y, vx: rnd(-40, 60), vy: rnd(-120, -60), s: rnd(8, 15) * (big ? 1.4 : 1), life: 0, max: rnd(1.6, 2.6), sw: rnd(0, TAU) }); }
function spawnSparks(x, y, n, col, sp = 140) { for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = rnd(30, sp); sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - 30, life: 0, max: rnd(0.4, 1.1), s: rnd(1, 2.4), col }); } }

function drawArrow(g, A, t) {   // the painted arrow, drawn by its tip; ghosts behind it while it is fast
  // in flight it is held by its tip; once knocked away it turns about its middle, like a real arrow
  const z = A.z || 1, L = arrowLength() * S * z, sc = L / 1662, [x, y] = toScr(A.x, A.y), ox = A.free ? 831 : 1649;
  const draw = (gx, gy, al) => { g.save(); g.globalAlpha = al; g.translate(gx, gy); g.rotate(A.rot); g.fillStyle = 'rgba(255,226,180,1)'; g.fillRect(-ox * sc, -6 * sc, 1662 * sc, 12 * sc); g.restore(); };   // speed ghosts
  if (A.glow > 0.01) {
    const k = (t * 0.85) % 1; g.strokeStyle = `rgba(255,228,170,${0.6 * A.glow * (1 - k)})`; g.lineWidth = 1.6;
    const [cx, cy] = [x - Math.cos(A.rot) * L * 0.45, y - Math.sin(A.rot) * L * 0.45];
    g.beginPath(); g.ellipse(cx, cy, L * 0.55 + k * 30, 26 + k * 26, A.rot, 0, TAU); g.stroke();
    const gr = g.createRadialGradient(x, y, 0, x, y, 46); gr.addColorStop(0, `rgba(255,236,190,${0.5 * A.glow})`); gr.addColorStop(1, 'rgba(255,200,120,0)');
    g.globalCompositeOperation = 'lighter'; g.fillStyle = gr; g.fillRect(x - 46, y - 46, 92, 92); g.globalCompositeOperation = 'source-over';
  }
  const sp = Math.hypot(A.vx || 0, A.vy || 0) * S;
  if (!A.behind) for (let i = 3; i >= 1; i--) if (sp > 120) draw(x - (A.vx * S) * 0.012 * i, y - (A.vy * S) * 0.012 * i, A.a * 0.22 / i);
}
function drawGull(g, x, y, s, f) {
  const w = 9 * s * S, lift = Math.sin(f) * 4 * s * S;
  g.beginPath(); g.moveTo(x - w, y - lift); g.quadraticCurveTo(x - w * 0.45, y - w * 0.5 - lift * 0.4, x, y);
  g.quadraticCurveTo(x + w * 0.45, y - w * 0.5 - lift * 0.4, x + w, y - lift); g.stroke();
}
function drawFX(t, dt) {
  const g = g2; g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, W, H);
  const wind = R.wind.x;
  // gulls glide far away (they live in the sky, so they drift with it)
  g.strokeStyle = 'rgba(70,32,56,.62)'; g.lineWidth = Math.max(1, 1.3 * S); g.lineCap = 'round';
  const par = (camCenterBg() - 850) * 0.018;
  for (const b of gulls) { b.x += (b.v + wind * 10) * dt; b.y += Math.sin(t * 0.5 + b.ph) * 4 * dt; if (b.x > 1650) b.x = -100; if (b.x < -120) b.x = 1640;
    const [x, y] = toScr(b.x - par, b.y); drawGull(g, x, y, b.s, t * 7 + b.ph + Math.sin(t * 0.7 + b.ph) * 2); }
  // gusts: thin bright strokes of wind
  g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  for (const s of streaks) { s.x += s.v * dt * (0.4 + wind * 1.4) * (420 / Math.max(300, W)); if (s.x > 1.25) { s.x = -0.25; s.y = rnd(0.08, 0.92); }
    const X = s.x * W, Y = s.y * H + Math.sin(t * 2 + s.ph) * 6, L = s.l * (0.5 + wind);
    const a = s.a * clamp(wind * 1.4 - 0.15);
    if (a < 0.01) continue;
    const gr = g.createLinearGradient(X - L, Y, X, Y); gr.addColorStop(0, 'rgba(255,236,210,0)'); gr.addColorStop(1, `rgba(255,236,210,${a})`);
    g.strokeStyle = gr; g.lineWidth = 1.1; g.beginPath(); g.moveTo(X - L, Y + Math.sin(s.ph) * 3); g.quadraticCurveTo(X - L * 0.5, Y - 5, X, Y); g.stroke(); }
  // warm dust riding the wind
  for (const m of motes) { m.x += (0.012 + wind * 0.05) * dt * (0.5 + m.z); m.y += Math.sin(t * 0.8 + m.ph) * 0.004 * dt; if (m.x > 1.05) { m.x = -0.05; m.y = rnd(0.15, 0.95); }
    const bl = 0.5 + 0.5 * Math.sin(t * (0.9 + m.z) + m.ph * 3), r = 0.5 + m.z * 1.1, X = m.x * W, Y = m.y * H;
    const gr = g.createRadialGradient(X, Y, 0, X, Y, r * 5); gr.addColorStop(0, `rgba(255,222,170,${0.55 * bl})`); gr.addColorStop(1, 'rgba(255,180,110,0)'); g.fillStyle = gr; g.fillRect(X - r * 5, Y - r * 5, r * 10, r * 10); }
  for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.life += dt; if (s.life > s.max) { sparks.splice(i, 1); continue; }
    s.vy += 70 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.97; const a = 1 - s.life / s.max; g.fillStyle = `rgba(${s.col},${a})`; g.beginPath(); g.arc(s.x, s.y, s.s * (0.5 + a), 0, TAU); g.fill(); }
  // the swoosh of his hand
  if (st.swoosh) { const w = st.swoosh; w.life += dt; const k = w.life / 0.35; if (k > 1) st.swoosh = null; else {
    g.lineWidth = 10 * S * (1 - k); g.strokeStyle = `rgba(255,238,200,${0.55 * (1 - k)})`; g.beginPath();
    for (let i = 0; i <= 14; i++) { const a = lerp(0.75, -0.08, i / 14); const p = poseScr(rot2(PALM, SHOULDER, a)); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); } g.stroke(); } }
  for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.life += dt; const k = r.life / r.max; if (k > 1) { rings.splice(i, 1); continue; } if (k < 0) continue;
    g.strokeStyle = `rgba(${r.col},${(1 - k) * r.a})`; g.lineWidth = r.w * (1 - k) + 0.5; g.beginPath(); g.ellipse(r.x, r.y, r.r0 + k * r.r1, (r.r0 + k * r.r1) * r.fl, 0, 0, TAU); g.stroke(); }
  g.globalCompositeOperation = 'source-over';
  if (st.arrow && st.arrow.a > 0.01) drawArrow(g, st.arrow, t);
  for (let i = hearts.length - 1; i >= 0; i--) { const h = hearts[i]; h.life += dt; if (h.life > h.max) { hearts.splice(i, 1); continue; }
    h.vy += -10 * dt; h.x += (h.vx + Math.sin(h.life * 3 + h.sw) * 25 + wind * 30) * dt; h.y += h.vy * dt; const k = h.life / h.max, a = Math.min(1, h.life * 4) * (1 - k * k);
    g.fillStyle = `rgba(224,62,80,${a})`; heartPath(g, h.x, h.y, h.s * (0.6 + 0.6 * Math.min(1, h.life * 3))); }
}

// ---------------- story ----------------
const card = document.getElementById('card'), page = document.getElementById('page'), txt = document.getElementById('txt'), pageH = document.getElementById('pageH'), hintEl = document.getElementById('hint'), bub = document.getElementById('bubble');
function say(s) { hintEl.textContent = s || ''; hintEl.classList.toggle('on', !!s); }
let typing = null, btyping = null;
function typeText(h, s) { pageH.textContent = h; page.classList.add('on'); let i = 0; clearInterval(typing);
  typing = setInterval(() => { i++; txt.innerHTML = s.slice(0, i) + (i < s.length ? '<i>|</i>' : ''); if (i >= s.length) clearInterval(typing); }, 42); }
function sayLine(s) { bub.classList.add('on'); let i = 0; clearInterval(btyping);
  btyping = setInterval(() => { i++; bub.innerHTML = s.slice(0, i) + (i < s.length ? '<i>|</i>' : ''); if (i >= s.length) clearInterval(btyping); }, 48); }
function placeBubble() {
  if (!bub.classList.contains('on')) return;
  const [hx, hy] = poseScr([540, 40]); const bw = bub.offsetWidth, bh = bub.offsetHeight;
  const pb = page.classList.contains('on') ? page.getBoundingClientRect().bottom + 10 : 0;
  let x = clamp(hx + 30, bw / 2 + 10, W - bw / 2 - 10), y = Math.max(bh + 12, hy - 8);
  if (y - bh < pb) { x = Math.min(W - bw / 2 - 10, hx + 70 * S + bw / 2); y = Math.max(pb + bh, hy + 30 * S); }   // no room above his head: beside it
bub.style.left = x + 'px'; bub.style.top = y + 'px'; bub.style.setProperty('--tail', clamp(hx - (x - bw / 2), 18, bw - 30) + 'px');
}
function gust(power) { R.wind.t = power; st.gustT = rnd(1.2, 2.2); }
function arrowStart() {     // high on the left, out of view, flying toward the spot his palm will be
  const pb = palmBg(); const tgt = poseBg(rot2(PALM, SHOULDER, 0));
  const dir = [Math.cos(0.17), Math.sin(0.17)], [lx] = toBg(-40, 0);
  return { x: lx - 120, y: tgt[1] - (tgt[0] - lx + 120) * Math.tan(0.17), tx: tgt[0], ty: tgt[1], dir, rot: 0.17, a: 1, glow: 0, vx: 0, vy: 0 };
}
function update(t, dt) {
  st.pt += dt; const p = st.pt;
  st.mix = Math.min(1, st.mix + dt / (st.mixDur || 0.5));
  // the wind: a steady breeze with gusts
  st.gustT -= dt; if (st.gustT < 0) { const strong = Math.random() < 0.35; R.wind.t = strong ? rnd(0.85, 1) : rnd(0.3, 0.55); st.gustT = rnd(2.2, 4.5); }
  switch (st.phase) {
    case 'intro':     // we open on the flag, then the camera finds the two of them
      if (p > 0.5 && !st.cardOn) { st.cardOn = 1; card.classList.add('on'); }
      if (p > 2.4) { R.cam.t = W < H ? COUPLE_X : 860; R.tilt.t = 1; }
      if (p > 4.8) { card.classList.remove('on'); typeText('I · RÜZGÂR', TXT[0]); setPhase('wind'); }
      break;
    case 'wind':
      if (p > 6.5) { setPhase('arrow'); st.arrow = arrowStart(); R.cam.t = 800; gust(0.9); }
      break;
    case 'arrow': {   // slow motion: it races in, then nearly stops, a hand's width from them
      R.cam.t = Math.min(800, st.arrow.tx - 72 - arrowLength() + W / S * 0.46);
      const A = st.arrow, e = 1 - Math.pow(1 - clamp(p / 1.7), 3);
      const back = 62 + 10 * Math.sin(t * 1.4) - Math.min(14, Math.max(0, p - 1.7) * 1.2);
      const sx = A.tx - A.dir[0] * (back + (1 - e) * 900), sy = A.ty - A.dir[1] * (back + (1 - e) * 900);
      A.vx = (sx - A.x) / dt; A.vy = (sy - A.y) / dt; A.x = sx; A.y = sy;
      A.rot = 0.17 + Math.sin(t * 9) * 0.012 * (p > 1.7 ? 1 : 0);
      if (p > 1.2) A.glow = Math.min(1, A.glow + dt * 1.5);
      if (p > 1.5 && !st.hinted) { st.hinted = 1; say('Oka dokun ✦'); }
      break; }
    case 'swat': {
      const A = st.arrow;
      if (!A.hit) {        // the last few centimetres, fast again; the palm meets the tip
        const pb = palmBg(); A.x = lerp(A.x, pb[0] - A.dir[0] * 6, clamp(dt * 22)); A.y = lerp(A.y, pb[1] - A.dir[1] * 6, clamp(dt * 22));
        if (p > 0.11) { A.hit = 1; A.glow = 0; st.slow = 0; A.free = 1; A.ht = 0;
          A.x -= Math.cos(A.rot) * arrowLength() / 2; A.y -= Math.sin(A.rot) * arrowLength() / 2;       // from now on (x, y) is the arrow's middle
          A.x0 = A.x; A.y0 = A.y; A.rot0 = A.rot;
          const [x, y] = toScr(pb[0], pb[1]); spawnSparks(x, y, 26, '255,232,180', 220); spawnSparks(x, y, 10, '255,255,255', 120);
          rings.push({ x, y, r0: 6, r1: 70, fl: 1, life: 0, max: 0.45, w: 4, a: 0.9, col: '255,236,200' });
          R.shake.kick(-260); R.flash.x = 1; R.flash.t = 0; R.tiltG.kick(-1.6); gust(1); }
      } else {             // knocked away, spinning off into the sunset
        // knocked up over their heads: it tumbles end over end, shrinks into the distance and drops into the sea, in the sun's path
        A.ht += dt; const u = clamp(A.ht / 1.7), px = A.x, py = A.y;
        A.x = lerp(A.x0, 948, u) + 30 * Math.sin(u * Math.PI);
        A.y = lerp(A.y0, 650, u * u) - 215 * Math.sin(Math.PI * u) * (1 - u * 0.35); A.behind = u > 0.3;
        A.z = lerp(1, 0.3, Math.pow(u, 0.7));
        const e = 1 - Math.pow(1 - u, 1.6);
        A.rot = lerp(A.rot0 - 1.0, TAU + 1.35, e);       // flipped up off the palm, end over end over their heads, nose-down into the sun's path
        A.vx = (A.x - px) / Math.max(dt, 1e-3); A.vy = (A.y - py) / Math.max(dt, 1e-3);
        if (u < 0.9 && Math.random() < dt * 24) { const [x, y] = toScr(A.x, A.y); sparks.push({ x, y, vx: rnd(-15, 15), vy: rnd(-15, 15), life: 0, max: 0.45, s: 1.1, col: '255,226,170' }); }
        if (u >= 1 && !A.splash) { A.splash = 1; const [x, y] = toScr(A.x + 6, A.y + 14);
          rings.push({ x, y, r0: 2, r1: 30 * S, fl: 0.3, life: 0, max: 1.3, w: 2, a: 0.8, col: '255,236,205' });
          rings.push({ x, y, r0: 1, r1: 18 * S, fl: 0.3, life: -0.2, max: 1.1, w: 1.5, a: 0.7, col: '255,236,205' });
          for (let i = 0; i < 12; i++) sparks.push({ x, y, vx: rnd(-35, 35), vy: rnd(-110, -40), life: 0, max: rnd(0.4, 0.8), s: rnd(0.8, 1.6), col: '255,240,220' }); }
        if (u >= 1) A.a = clamp(A.a - dt * 6);
      }
      if (p > 2.4) { setPhase('line'); show(3, 0.5); R.cam.t = W < H ? COUPLE_X : 860; }
      break; }
    case 'line':
      if (p > 0.9 && !st.bubble) { st.bubble = 1; sayLine(LINE); }
      if (p > 1.4 && !st.page2) { st.page2 = 1; typeText('II · OK', TXT[1]); }
      if (p > 1.0 && p < 4.5 && Math.random() < dt * 2.2) { const [x, y] = poseScr([400, 230]); spawnHearts(x, y, 1, false); }
      if (p > 1.0 && !st.laughed) { st.laughed = 1; R.jump.kick(40); }
      if (p > 6.5 && !st.endHint) { st.endHint = 1; if (parent !== window) { st.canNext = 1; say('Devam etmek için dokun ✦'); } else say('Bölüm III · Eskişehir · yakında ✦'); }
      break;
  }
}
const TF = matchMedia('(pointer: coarse)').matches ? 1.5 : 1;   // a fingertip is less exact than a mouse: wider targets on touch screens
function tap(x, y) {
  if (st.canNext && parent !== window) { st.canNext = 0; say(''); parent.postMessage({ scene: 'next' }, '*'); return; }
  if (st.phase === 'intro') return;
  if (st.phase === 'arrow' && st.arrow) {
    const A = st.arrow, L = arrowLength() * S, [tx, ty] = toScr(A.x, A.y);
    for (let i = 0; i <= 4; i++) { const px = tx - Math.cos(A.rot) * L * i / 4, py = ty - Math.sin(A.rot) * L * i / 4;
      if (Math.hypot(x - px, y - py) < 52 * TF) { say(''); setPhase('swat'); show(2, 0.08); R.arm.x = 0.75; R.arm.v = 0; R.arm.t = -0.06; setTimeout(() => R.arm.t = 0, 160);
        st.swoosh = { life: 0 }; return; } }
  }
  const g = poseScr(HEAD_G[st.to] ? [HEAD_G[st.to][0], HEAD_G[st.to][1] - 100] : [390, 270]), b = poseScr([HEAD_B[0], HEAD_B[1] - 80]);
  if (Math.hypot(x - g[0], y - g[1]) < 60 * S) { R.tiltG.kick(0.9); spawnHearts(g[0], g[1] - 30, 5, false); return; }
  if (Math.hypot(x - b[0], y - b[1]) < 55 * S) { R.tiltB.kick(-0.8); spawnHearts(b[0], b[1] - 30, 4, false); return; }
  const [bx, by] = toBg(x, y);
  if (bx > 90 && bx < 470 && by > 40 && by < 330) { gust(1); spawnSparks(x, y, 8, '255,220,170'); return; }      // the flag
  if (by > 455 && by < 700) { rings.push({ x, y, r0: 4, r1: 46, fl: 0.32, life: 0, max: 1.4, w: 2, a: 0.7, col: '255,226,180' }); rings.push({ x, y, r0: 2, r1: 26, fl: 0.32, life: -0.25, max: 1.3, w: 1.5, a: 0.6, col: '255,236,200' }); spawnSparks(x, y, 6, '255,236,200', 60); return; }
  spawnSparks(x, y, 8, '255,220,170');
}
addEventListener('pointerdown', e => tap(e.clientX, e.clientY));
// taps the book passes on (a phone browser can send a touch to the book instead of to this page), and touch for browsers without pointer events
addEventListener('message', e => { const m = e.data || {}; if (m.scene === 'tap') tap(m.x, m.y, performance.now() / 1000); });
for (const ev of ['touchend', 'click']) addEventListener(ev, () => { try { parent.unlockAudio && parent.unlockAudio(); } catch (e) {} }, true);   // a finished tap here may start the song
if (!window.PointerEvent) addEventListener('touchstart', e => { const t = e.changedTouches[0]; tap(t.clientX, t.clientY, performance.now() / 1000); }, { passive: true });
addEventListener('resize', resize);

// ---------------- draw ----------------
function drawPose(n, alpha, t) {
  if (alpha <= 0.002) return;
  const u = P.pup.u, T = TEX['p' + n];
  gl.uniform1i(u.uTex, T.unit); gl.uniform2f(u.uTexel, 1 / T.w, 1 / T.h);
  gl.uniform4f(u.uBox, PBOX[0], PBOX[1], PBOX[2], PBOX[3]); gl.uniform2f(u.uFeet, FEET[0], FEET[1]);
  const [x, y] = toScr(COUPLE_X, GROUND); gl.uniform3f(u.uXf, x, y, CS * S);
  gl.uniform1f(u.uPose, n); gl.uniform2f(u.uHeadG, HEAD_G[n][0], HEAD_G[n][1]); gl.uniform2f(u.uHeadB, HEAD_B[0], HEAD_B[1]);
  gl.uniform1f(u.uAlpha, alpha);
  bindGrid(M.big); gl.drawElements(gl.TRIANGLES, M.big.n, gl.UNSIGNED_SHORT, 0);
}
function drawArrowGL() {
  const A = st.arrow; if (!A || A.a < 0.01) return;
  const z = A.z || 1, L = arrowLength() * S * z, [x, y] = toScr(A.x, A.y), u = P.spr.u, T = TEX.arrow;
  gl.useProgram(P.spr.p); bindGrid(M.quad); gl.uniform2f(u.uView, W, H); gl.uniform1i(u.uTex, T.unit);
  gl.uniform2f(u.uPos, x, y); gl.uniform2f(u.uSize, L, L * 192 / 1662); gl.uniform2f(u.uAnchor, A.free ? 0.5 : 1649 / 1662, 0.5); gl.uniform1f(u.uRot, A.rot);
  gl.uniform1f(u.uAlpha, A.a); gl.uniform1f(u.uWarm, 1 - z);
  gl.uniform1i(u.uFg, TEX.bgfg.unit); gl.uniform1f(u.uBehind, A.behind ? 1 : 0); gl.uniform1f(u.uS, S); gl.uniform1f(u.uDPR, DPR); gl.uniform2f(u.uCam, camX(), OY);
  gl.drawElements(gl.TRIANGLES, M.quad.n, gl.UNSIGNED_SHORT, 0);
}
function blob(x, y, rx, ry, a) { gl.useProgram(P.blob.p); bindGrid(M.quad); gl.uniform4f(P.blob.u.uR, x, y, rx, ry); gl.uniform2f(P.blob.u.uView, W, H); gl.uniform1f(P.blob.u.uA, a);
  gl.drawElements(gl.TRIANGLES, M.quad.n, gl.UNSIGNED_SHORT, 0); }
let last = 0, fpsN = 0, fpsT = 0;
function frame(ms) {
  const t = ms / 1000, rdt = Math.min(0.05, last ? t - last : 0.016); last = t;
  if (st.slow !== undefined && st.slow < 1.2) st.slow += rdt;
  const ts = st.slow === undefined ? 1 : st.slow < 0.1 ? 0.12 : lerp(0.12, 1, sstep(0.1, 1.0, st.slow));
  const dt = rdt * ts;
  fpsN++; fpsT += rdt; if (fpsT > 1) { window.FPS = fpsN / fpsT; fpsN = 0; fpsT = 0; }
  for (const k in R) R[k].step(dt);
  update(t, dt);
  OY = OYT * clamp(R.tilt.x, 0, 1.02);
  gl.clearColor(0.1, 0.05, 0.08, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(P.bg.p); bindGrid(M.quad); const ub = P.bg.u;
  gl.uniform1i(ub.uPlate, TEX.plate.unit); gl.uniform1i(ub.uFg, TEX.bgfg.unit); gl.uniform1i(ub.uFlag, TEX.flag.unit);
  gl.uniform1f(ub.uS, S); gl.uniform1f(ub.uCX, camX()); gl.uniform1f(ub.uOY, OY); gl.uniform2f(ub.uView, W, H); gl.uniform1f(ub.uT, t);
  gl.uniform1f(ub.uPar, (camCenterBg() - 850) * 0.018); gl.uniform1f(ub.uWind, R.wind.x); gl.uniform1f(ub.uFlash, clamp(R.flash.x)); gl.uniform1f(ub.uSun, 1);
  gl.drawElements(gl.TRIANGLES, M.quad.n, gl.UNSIGNED_SHORT, 0);
  // their shadows fall toward us: the sun is low, beyond them
  const [fx0, fy0] = toScr(COUPLE_X - 18, GROUND + 4);
  blob(fx0, fy0 + 14 * S, 125 * S, 26 * S, 0.38 * (1 - clamp(R.jump.x / 40) * 0.4));
  blob(fx0 - 10 * S, fy0 + 2 * S, 105 * S, 9 * S, 0.5);
  if (st.arrow && st.arrow.behind) drawArrowGL();
  gl.useProgram(P.pup.p); const u = P.pup.u;
  gl.uniform2f(u.uView, W, H); gl.uniform1f(u.uT, t); gl.uniform1f(u.uWind, R.wind.x); gl.uniform1f(u.uBreath, 0.5 + 0.5 * Math.sin(t * TAU / 4.6));
  gl.uniform1f(u.uArm, R.arm.x); gl.uniform1f(u.uTiltG, R.tiltG.x * 0.1 + Math.sin(t * 0.5) * 0.01); gl.uniform1f(u.uTiltB, R.tiltB.x * 0.1 + Math.sin(t * 0.4 + 1) * 0.008);
  gl.uniform1f(u.uJump, R.jump.x); gl.uniform1f(u.uRim, 0.38); gl.uniform1f(u.uFlash, clamp(R.flash.x));
  const k = st.mix;
  if (k >= 1 || st.from === st.to) drawPose(st.to, 1, t);
  else { drawPose(st.from, 1 - sstep(0.5, 1, k), t); drawPose(st.to, sstep(0, 0.55, k), t); }
  if (st.arrow && !st.arrow.behind) drawArrowGL();
  drawFX(t, dt);
  placeBubble();
  requestAnimationFrame(frame);
}
resize(); setupGL();
Promise.all(Object.keys(A).map(loadTex)).then(() => { window.READY = true;
  // inside the book: wait for the page to be turned to us; on its own: start at once
  if (parent !== window) { addEventListener('message', e => { if ((e.data || {}).scene === 'start' && !window.STARTED) { window.STARTED = 1; requestAnimationFrame(frame); } }); parent.postMessage({ scene: 'ready' }, '*'); }
  else requestAnimationFrame(frame); });
window.dbg = { st, R, setPhase, toScr, poseScr, palmBg };
</script>
</body>
</html>
