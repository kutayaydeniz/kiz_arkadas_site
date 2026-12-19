<script>
const A = { man1: "__man1__", man2: "__man2__", bg: "__bg__", hold: "__hold__", run: "__run__", crouch: "__crouch__", catch: "__catch__", ready: "__ready__", readyarm: "__readyarm__", dip: "__dip__" };
const TXT = [
  "Eskişehir'de kar yağıyordu. Mersin'de kar görmeyen sen, her taneye ilk kez görüyormuş gibi bakıyordun.",
  "Kartopunu yüzüme bastıracaktın; ben seni yakaladım. O an kar bile yağmayı unuttu."
];
// ---------------- painting & rig coordinates ----------------
const BGW = 1536, BGH = 1024, GY0 = 490;             // the snowy square in front of the bridge: y 500 to 850, seen from a little above
const GROUND = 815, HER_X = 600, HIM_X = 905, CS = 0.22, K = CS / 0.33;   // K: sizes of snow marks, puffs and throws scale with them
// the ticket booth on the left: its open window, and the seller inside, drawn from the waist up
const WIN = [296, 352, 390, 416.5], MAN_AT = [342, 416], MAN_PT = [560, 1000], MS = 0.06, MANW = 1122, MANH = 1402;
const IMW = 1086, IMH = 1448;
const JS = [350, 392], JE = [115, 385], JH = [200, 190], WR = [185, 240];   // shoulder, elbow, hand, wrist of his throwing arm (the 'ready' drawing)
const PW = [125, 1150], PBOX = [30, 1120, 195, 1326];   // his spare open hand, parked in the arm layer: its wrist, and the box it is moved by   // shoulder, elbow and hand of his throwing arm (the 'ready' drawing)                         // pose drawings, in their own pixels
// each drawing: where the body stands (x, ground y), the mouth (breath), which way the face looks, her hair
const POSE = {
  hold:   { feet: [530, 1400], mouth: [565, 300], dir: 1,  hair: [230, 40, 430, 640] },
  run:    { feet: [560, 1358], mouth: [695, 330], dir: 1,  hair: [120, 60, 440, 600] },
  crouch: { feet: [560, 1328], mouth: [322, 330], dir: -1 },
  catch:  { feet: [590, 1398], mouth: [520, 300], dir: -1 },
  ready:  { feet: [540, 1388], mouth: [600, 300], dir: -1 },
  dip:    { feet: [740, 1373], mouth: [652, 262], dir: -1, hair: [50, 170, 300, 720], her: [290, 1373], herMouth: [318, 318] }
};
const SCOOP = [573, 1300], BALL_HIM = [222, 192], SHOULDER = [330, 335], BALL_HER = [610, 370], HIT_HER = [640, 470], CRUMB = [455, 1362];
const MOON = [232, 75], LAMPS = [[175, 355], [1337, 352]];
const END_X = HIM_X - (POSE.dip.feet[0] - POSE.dip.her[0]) * CS;      // where she ends up in his arms
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = (a, b) => a + Math.random() * (b - a);

const cv = document.getElementById('gl');
const gl = cv.getContext('webgl', { premultipliedAlpha: true, alpha: false, antialias: true });
const fx = document.getElementById('fx'), g2 = fx.getContext('2d');
let W = 0, H = 0, DPR = 1, S = 1, S0 = 1, CL = 0, CT = 0;
// the camera: a centre in the painting and a zoom; it frames the whole place, then the booth, then the two of them
function resize() {
  DPR = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight;
  for (const c of [cv, fx]) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); }
  gl.viewport(0, 0, cv.width, cv.height);
  S0 = Math.max(H / BGH, W / BGW);
  if (zoomForView) {
    R.zoom.x = R.zoom.t = zoomForView();
    R.zoom.v = 0;
  }
}
// Use the snow extension below the painting to fit both actors on narrow displays.
let zoomForView;
const Zc = () => clamp(Math.min(W / S0 / (W < H ? 540 : 520), H / S0 / 420), H / S0 / 1340, 2.4);       // close on the two of them
const Zb = () => clamp(Math.min(W / S0 / 300, H / S0 / 210), 1, 3);         // close on the booth
function placeCam() { S = S0 * R.zoom.x; const vw = W / S, vh = H / S;
  CL = clamp(R.cx.x - vw / 2, 0, Math.max(0, BGW - vw)); CT = clamp(R.cy.x - vh / 2, 0, Math.max(0, BGH - vh)); }
function shot(cx, cy, z) { R.cx.t = cx; R.cy.t = cy; zoomForView = z; R.zoom.t = z(); }
const coupleShot = (z = 1, x) => shot(x === undefined ? (HER_X + HIM_X) / 2 : x, GROUND - 150, () => Math.max(H / S0 / 1340, Zc() * z));
const boothShot = () => shot(MAN_AT[0] + 10, MAN_AT[1] - 30, Zb);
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
function texParams() { for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
function loadTex(name) { const u = unit++; return new Promise(res => { const im = new Image(); im.onload = () => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); texParams();
  TEX[name] = { unit: u, w: im.width, h: im.height }; res(); }; im.src = A[name]; }); }
const NOISE = `float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }
vec2 rot(vec2 p, vec2 c, float a){ p -= c; float s = sin(a), k = cos(a); return c + vec2(k * p.x - s * p.y, s * p.x + k * p.y); }
float ss(float a, float b, float x){ x = clamp((x - a) / (b - a), 0.0, 1.0); return x * x * (3.0 - 2.0 * x); }`;

// ---------------- the snow you can touch: a little canvas laid over the plaza ----------------
// dents, footprints and scattered clumps are painted here, then laid over the painting by the GPU
const GSC = 0.5, gcv = document.createElement('canvas'); gcv.width = BGW * GSC; gcv.height = (BGH - GY0) * GSC;
const gg = gcv.getContext('2d'); let groundDirty = true; const marks = [];
function seeded(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
// a hollow pressed into snow, seen from eye level under moonlight from the upper left:
// the far inner wall faces us and catches light; the near wall is hidden; the left side of the hollow is in shadow;
// pushed-up snow makes a bright lip around it, with a faint blue cast shadow on its right
function paintDent(m) {
  const k = m.k; if (k <= 0.001) return;
  const x = m.x * GSC, y = (m.y - GY0) * GSC, rx = m.rx * GSC * (0.55 + 0.45 * k), ry = m.ry * GSC * (0.55 + 0.45 * k), r = seeded(m.seed);
  const g = gg; g.save(); g.translate(x, y);
  // cast shadow of the rim, to the lower right
  g.save(); g.scale(1, ry / rx); let gr = g.createRadialGradient(rx * 0.35, rx * 0.25, rx * 0.6, rx * 0.35, rx * 0.25, rx * 1.75);
  gr.addColorStop(0, `rgba(60,70,150,${0.22 * k * m.d})`); gr.addColorStop(1, 'rgba(60,70,150,0)'); g.fillStyle = gr; g.beginPath(); g.arc(rx * 0.35, rx * 0.25, rx * 1.75, 0, TAU); g.fill();
  // the raised lip
  gr = g.createRadialGradient(0, 0, rx * 0.82, 0, 0, rx * 1.55); gr.addColorStop(0, `rgba(250,251,255,${0.75 * k})`); gr.addColorStop(0.35, `rgba(240,243,255,${0.42 * k})`); gr.addColorStop(1, 'rgba(240,243,255,0)');
  g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx * 1.55, 0, TAU); g.fill();
  // inside the hollow: shadowed on the left, lit on the far right wall
  g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.clip();
  const lin = g.createLinearGradient(-rx, -rx * 0.6, rx, rx * 0.6);
  lin.addColorStop(0, `rgba(48,58,138,${0.72 * k * m.d})`); lin.addColorStop(0.45, `rgba(92,104,182,${0.55 * k * m.d})`); lin.addColorStop(1, `rgba(196,206,248,${0.4 * k})`);
  g.fillStyle = lin; g.fillRect(-rx, -rx, rx * 2, rx * 2);
  // the deepest point and the lit far wall
  gr = g.createRadialGradient(-rx * 0.15, rx * 0.25, 0, -rx * 0.15, rx * 0.25, rx * 0.7); gr.addColorStop(0, `rgba(34,40,112,${0.45 * k * m.d})`); gr.addColorStop(1, 'rgba(34,40,112,0)');
  g.fillStyle = gr; g.fillRect(-rx, -rx, rx * 2, rx * 2);
  gr = g.createRadialGradient(rx * 0.35, -rx * 0.55, 0, rx * 0.35, -rx * 0.55, rx * 0.75); gr.addColorStop(0, `rgba(228,234,255,${0.5 * k})`); gr.addColorStop(1, 'rgba(228,234,255,0)');
  g.fillStyle = gr; g.fillRect(-rx, -rx, rx * 2, rx * 2);
  g.restore();
  // the far edge: a crisp bright line where the lip breaks into the hollow; the near edge: a dark seam
  g.save(); g.scale(1, ry / rx); g.lineCap = 'round';
  g.strokeStyle = `rgba(255,255,255,${0.7 * k})`; g.lineWidth = Math.max(0.6, rx * 0.09); g.beginPath(); g.arc(0, 0, rx * 0.98, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
  g.strokeStyle = `rgba(40,48,125,${0.45 * k * m.d})`; g.lineWidth = Math.max(0.6, rx * 0.11); g.beginPath(); g.arc(0, 0, rx * 0.92, Math.PI * 0.12, Math.PI * 0.88); g.stroke();
  g.restore();
  // clumps thrown out around it
  for (let i = 0; i < m.clumps; i++) { const a = r() * TAU, d = rx * (1.15 + r() * 0.75), cx = Math.cos(a) * d, cy = Math.sin(a) * d * (ry / rx), s = Math.max(0.7, rx * (0.07 + r() * 0.11)) * k;
    g.fillStyle = `rgba(52,62,140,${0.35 * k})`; g.beginPath(); g.ellipse(cx + s * 0.5, cy + s * 0.35, s * 1.05, s * 0.6, 0, 0, TAU); g.fill();
    g.fillStyle = `rgba(250,251,255,${0.9 * k})`; g.beginPath(); g.ellipse(cx, cy, s, s * 0.72, 0, 0, TAU); g.fill(); }
  g.restore();
}
function repaintGround() { gg.clearRect(0, 0, gcv.width, gcv.height); for (const m of marks) paintDent(m); groundDirty = false; }
function addMark(x, y, rx, ry, opt = {}) { const m = Object.assign({ x, y, rx, ry, k: 0, kt: 1, d: 1, clumps: 0, seed: (Math.random() * 1e9) | 0 + 1, grow: 8 }, opt); marks.push(m); groundDirty = true; return m; }

// ---------------- shaders ----------------
const VS_BG = `attribute vec2 aP; uniform float uS, uCX, uOY; uniform vec2 uView; varying vec2 vPx;
void main(){ vec2 bg = aP * vec2(${BGW}.0, ${Math.round(BGH * 1.6)}.0); vPx = bg; vec2 s = vec2(bg.x * uS - uCX, bg.y * uS - uOY);
  gl_Position = vec4(s.x / uView.x * 2.0 - 1.0, 1.0 - s.y / uView.y * 2.0, 0.0, 1.0); }`;
const FS_BG = `precision highp float;
uniform sampler2D uPlate, uGround; uniform float uT, uFlash, uPar, uS; uniform vec2 uView;
varying vec2 vPx;
${NOISE}
const vec2 SZ = vec2(${BGW}.0, ${BGH}.0);
void main(){
  vec2 px = vPx;
  // the sky drifts a little slower than the ground under their feet
  vec2 q = px; q.x -= uPar * ss(320.0, 240.0, px.y);
  // Only extend the foreground below the playable snow. Keep the steps continuous.
  if (q.y > 850.0) q.y = 850.0 + (q.y - 850.0) * (SZ.y - 850.0) / (max(SZ.y, uView.y / uS) - 850.0);
  vec3 col = texture2D(uPlate, q / SZ).rgb;
  float lum = dot(col, vec3(0.3, 0.45, 0.25));
  // stars: small bright points much brighter than the sky around them; each one twinkles on its own
  if (q.y < 300.0) {
    vec3 around = (texture2D(uPlate, (q + vec2(5.0, 0.0)) / SZ).rgb + texture2D(uPlate, (q - vec2(5.0, 0.0)) / SZ).rgb
                 + texture2D(uPlate, (q + vec2(0.0, 5.0)) / SZ).rgb + texture2D(uPlate, (q - vec2(0.0, 5.0)) / SZ).rgb) * 0.25;
    float star = clamp((lum - dot(around, vec3(0.3, 0.45, 0.25)) - 0.12) * 4.0, 0.0, 1.0) * step(col.r, col.b * 1.15);
    float tw = vnoise(floor(q / 3.0) * 0.37 + vec2(uT * 1.7, uT * 0.9));
    col += col * star * (tw * tw * 1.6 - 0.35);
  }
  // the moon breathes a soft halo
  float dm = distance(q, vec2(${MOON[0]}.0, ${MOON[1]}.0));
  col += vec3(0.75, 0.78, 1.0) * exp(-dm / 120.0) * (0.10 + 0.04 * sin(uT * 0.7));
  // warm windows, lamps and the door: candle-like flicker, each window its own rhythm
  float warm = clamp((col.r - col.b) * 3.0 - 0.6, 0.0, 1.0) * step(col.r, 2.0) * ss(0.55, 0.8, col.r) * (1.0 - ss(470.0, 480.0, px.y));
  float fl = vnoise(floor(px / 14.0) * 1.7 + vec2(uT * 2.3, 0.0)) * 0.7 + vnoise(px * 0.02 + vec2(0.0, uT * 5.0)) * 0.3;
  col *= 1.0 + warm * (fl - 0.45) * 0.35;
  ${LAMPS.map(l => `col += vec3(1.0, 0.72, 0.35) * exp(-distance(px, vec2(${l[0]}.0, ${l[1]}.0)) / 70.0) * (0.13 + 0.05 * vnoise(vec2(uT * 3.0, ${l[0]}.0)));`).join('\n  ')}
  // the snow on the plaza: dents, footprints and clumps painted where you touch
  if (px.y > ${GY0}.0 && px.y < ${BGH}.0) { vec4 m = texture2D(uGround, vec2(px.x / SZ.x, (px.y - ${GY0}.0) / (SZ.y - ${GY0}.0))); col = col * (1.0 - m.a) + m.rgb; }
  col += vec3(0.85, 0.88, 1.0) * uFlash * 0.10;
  gl_FragColor = vec4(col, 1.0);
}`;
// ---- the two of them: painted drawings, mesh-deformed so they breathe, lean and their hair moves
const VS_PUP = `attribute vec2 aP;
uniform vec2 uFeet, uView; uniform vec3 uXf; uniform vec4 uHair, uHair2;
uniform float uT, uBreath, uLean, uDir, uDip, uSquash, uIsArm, uHide; uniform vec2 uBone;
varying vec2 vUV;
${NOISE}
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
void main(){
  vec2 o = aP * vec2(${IMW}.0, ${IMH}.0); vec2 p = o; vUV = aP;
  // breathing: the chest rises a touch
  float tor = ss(1000.0, 400.0, o.y) * ss(80.0, 300.0, o.y); p.y -= tor * uBreath * 3.0;
  // her hair: the loose ends sway in the cold air, more toward the tips
  for (int i = 0; i < 2; i++) {
    vec4 hb = i == 0 ? uHair : uHair2; if (hb.z <= hb.x) continue;
    float w = ss(hb.x - 10.0, hb.x + 60.0, o.x) * ss(hb.z + 10.0, hb.z - 60.0, o.x) * ss(hb.y, hb.y + 90.0, o.y) * ss(hb.w + 10.0, hb.w - 70.0, o.y);
    float tip = clamp((o.y - hb.y) / (hb.w - hb.y), 0.0, 1.0);
    p.x += w * tip * (sin(uT * 1.9 + o.y * 0.012) * 7.0 + sin(uT * 3.3 + o.y * 0.03) * 2.5);
    p.y += w * tip * sin(uT * 2.4 + o.x * 0.02) * 3.0;
  }
  // the dip: she leans further back in his arms, slowly, pivoting on her feet
  // his throwing arm (the drawing with the snowball): it turns at the shoulder, the hand with the ball travels furthest
  // his throwing arm is a layer of its own: the upper arm turns at the shoulder, the forearm and hand turn again at the elbow
  if (uIsArm > 0.5) {
    vec2 S = vec2(${JS[0]}.0, ${JS[1]}.0), E = vec2(${JE[0]}.0, ${JE[1]}.0), Hd = vec2(${JH[0]}.0, ${JH[1]}.0);
    // the spare open hand: carried to the wrist, turned to carry on from the forearm and hang a little toward the ground
    if (o.x > ${PBOX[0]}.0 && o.x < ${PBOX[2]}.0 && o.y > ${PBOX[1]}.0 && o.y < ${PBOX[3]}.0) { p = rot(o - vec2(${PW[0]}.0, ${PW[1]}.0) + vec2(${WR[0]}.0, ${WR[1]}.0), vec2(${WR[0]}.0, ${WR[1]}.0), -3.4589); }
    float fore = ss(-22.0, 22.0, seg(o, S, E) - seg(o, E, Hd));
    fore *= 1.0 - ss(235.0, 265.0, o.x) * ss(238.0, 262.0, o.y);   // the top of the upper arm near the shoulder belongs to the upper arm, not the forearm
    if (o.x > ${PBOX[0]}.0 && o.x < ${PBOX[2]}.0 && o.y > ${PBOX[1]}.0 && o.y < ${PBOX[3]}.0) fore = 1.0;
    vec2 up = rot(p, S, uBone.x), lo = rot(rot(p, E, uBone.y), S, uBone.x);
    p = mix(up, lo, fore);
  }
  vec2 rel = p - uFeet;
  rel.y *= 1.0 - uSquash; rel.x *= 1.0 + uSquash * 0.5;
  float s = sin(uLean), k = cos(uLean); rel = vec2(k * rel.x - s * rel.y, s * rel.x + k * rel.y);
  vec2 sc = uXf.xy + rel * uXf.z;
  gl_Position = vec4(sc.x / uView.x * 2.0 - 1.0, 1.0 - sc.y / uView.y * 2.0, 0.0, 1.0);
}`;
const FS_PUP = `precision highp float;
uniform sampler2D uTex; uniform vec2 uTexel; uniform float uAlpha, uFlash, uHide; uniform vec4 uNoRim; varying vec2 vUV;
void main(){
  vec4 c = texture2D(uTex, vUV);
  vec2 ip = vUV * vec2(${IMW}.0, ${IMH}.0);
  // once thrown, the hand that held the ball gives way to his open hand
  if (ip.x > ${PBOX[0]}.0 && ip.x < ${PBOX[2]}.0 && ip.y > ${PBOX[1]}.0 && ip.y < ${PBOX[3]}.0) c *= uHide;
  else { float hand = (1.0 - smoothstep(82.0, 96.0, distance(ip, vec2(${JH[0]}.0 + 15.0, 190.0)))) * smoothstep(256.0, 236.0, ip.y);
    vec3 un = c.rgb / max(c.a, 0.01); float skin = smoothstep(0.08, 0.2, un.r - un.b) * smoothstep(0.2, 0.35, un.r);   // any last sliver of skin near the old hand
    hand = max(hand, skin * (1.0 - smoothstep(110.0, 135.0, distance(ip, vec2(${JH[0]}.0 + 10.0, 200.0)))) * smoothstep(275.0, 255.0, ip.y));
    c *= 1.0 - uHide * hand; }
  // moonlight from the upper left: a cool rim on the edges facing it; the night cools their colours a little
  float a1 = texture2D(uTex, vUV + vec2(-6.0, -5.0) * uTexel).a, a2 = texture2D(uTex, vUV + vec2(-12.0, -10.0) * uTexel).a;
  float rim = c.a * (1.0 - min(a1, a2 + 0.3));
  rim *= 1.0 - step(uNoRim.x, ip.x) * step(ip.x, uNoRim.z) * step(uNoRim.y, ip.y) * step(ip.y, uNoRim.w);   // no moonlit rim along the cut between body and arm
  vec3 col = c.rgb * vec3(0.9, 0.93, 1.02) + vec3(0.62, 0.72, 1.0) * rim * 0.42 + vec3(0.9, 0.92, 1.0) * c.a * uFlash * 0.12;
  gl_FragColor = vec4(col, c.a) * uAlpha;
}`;
// ---------------- the ticket seller: a cut-out set into the booth window, clipped to the opening ----------------
const VS_MAN = `attribute vec2 aP; uniform vec2 uView, uImg, uPt, uAt; uniform float uS, uCL, uCT, uSc, uBreath, uNod, uClap, uMix, uT; varying vec2 vUV, vW;
${NOISE}
void main(){ vec2 o = aP * uImg; vUV = aP;
  float body = ss(1150.0, 350.0, o.y);
  o.y -= uBreath * 10.0 * body;                                    // breathing lifts the shoulders
  o = mix(o, rot(o, vec2(560.0, 560.0), uNod), ss(520.0, 380.0, o.y));   // the head turns and nods on the neck
  // laughing and clapping: the hands come together and part in front of the chest
  float hands = ss(560.0, 660.0, o.y) * ss(1100.0, 980.0, o.y) * ss(470.0, 560.0, o.x) * ss(900.0, 820.0, o.x);
  o.x += (690.0 - o.x) * 0.16 * uClap * hands;
  o.y -= uMix * sin(uT * 9.0) * 6.0 * ss(500.0, 200.0, o.y);       // shoulders shake with the laugh
  vec2 w = uAt + (o - uPt) * uSc; vW = w;
  vec2 s = (w - vec2(uCL, uCT)) * uS; gl_Position = vec4(s.x / uView.x * 2.0 - 1.0, 1.0 - s.y / uView.y * 2.0, 0.0, 1.0); }`;
const FS_MAN = `precision highp float; uniform sampler2D uA, uB; uniform float uMix, uFlicker; uniform vec4 uWin; varying vec2 vUV, vW;
${NOISE}
void main(){
  if (vW.x < uWin.x || vW.x > uWin.z || vW.y < uWin.y || vW.y > uWin.w) discard;
  vec4 c = mix(texture2D(uA, vUV), texture2D(uB, vUV), uMix);
  // inside a booth at night: warm lamplight from the left, deeper shade toward the right and the floor
  float lamp = mix(1.05, 0.62, vUV.x) * mix(1.0, 0.7, ss(0.45, 1.0, vUV.y)) * uFlicker;
  c.rgb *= vec3(1.06, 0.9, 0.72) * lamp;
  float edge = min(min(vW.x - uWin.x, uWin.z - vW.x), uWin.w - vW.y);   // the window frame casts a soft shadow on him
  c.rgb *= mix(0.55, 1.0, ss(0.0, 5.0, edge));
  gl_FragColor = c; }`;
const VS_BLOB = `attribute vec2 aP; uniform vec4 uR; uniform vec2 uView; varying vec2 vQ;
void main(){ vQ = aP * 2.0 - 1.0; vec2 s = uR.xy + vQ * uR.zw; gl_Position = vec4(s.x / uView.x * 2.0 - 1.0, 1.0 - s.y / uView.y * 2.0, 0.0, 1.0); }`;
const FS_BLOB = `precision highp float; uniform float uA; varying vec2 vQ;
void main(){ float d = length(vQ); float a = uA * (1.0 - smoothstep(0.1, 1.0, d)); gl_FragColor = vec4(vec3(0.16, 0.18, 0.42) * a, a); }`;
let P, M, GT;
function setupGL() {
  P = { man: program(VS_MAN, FS_MAN), bg: program(VS_BG, FS_BG), pup: program(VS_PUP, FS_PUP), blob: program(VS_BLOB, FS_BLOB) };
  M = { quad: grid(1, 1), big: grid(40, 60), man: grid(16, 20) };
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  GT = unit++; gl.activeTexture(gl.TEXTURE0 + GT); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); texParams();
}
function uploadGround() { gl.activeTexture(gl.TEXTURE0 + GT); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, gcv); }

// ---------------- state ----------------
class Spring { constructor(k = 60, d = 9, x = 0) { this.x = x; this.v = 0; this.t = x; this.k = k; this.d = d; }
  step(dt) { const a = this.k * (this.t - this.x) - this.d * this.v; this.v += a * dt; this.x += this.v * dt; } kick(v) { this.v += v; } }
const R = { cx: new Spring(3.0, 3.5, 768), cy: new Spring(3.0, 3.5, 360), zoom: new Spring(3.0, 3.5, 1), flash: new Spring(10, 7), shake: new Spring(260, 10), dip: new Spring(2.2, 3.0, 0), man: new Spring(26, 8, 0), nod: new Spring(40, 7, 0), snow: new Spring(1.5, 2.5, 1) };
function actor(x, pose) { return { x, from: pose, to: pose, mix: 1, mixDur: 0.3, a: 1, jump: new Spring(140, 10), lean: new Spring(70, 9), squash: new Spring(220, 12), bob: 0, breathT: rnd(0.5, 2) }; }
const her = actor(HER_X, 'hold'), him = actor(HIM_X, 'crouch');
const DIPA = { x: HIM_X, jump: { x: 0 }, bob: 0, lean: { x: 0 }, squash: { x: 0 }, a: 0 };
const st = { phase: 'intro', pt: 0, dipA: 0, ball: null, a1: 0, a2: 0, hide: 0, manT: 0, clap: 0, look: 0 };
let bubT = 0, btyping = 0;
function manReact(dur, say) { st.manT = Math.max(st.manT, dur); R.nod.kick(-1.2); if (say) sayMan(say, dur + 0.6); }
function sayMan(s, dur) { const b = document.getElementById('bubble'); b.classList.add('on'); bubT = dur; let i = 0; clearInterval(btyping);
  btyping = setInterval(() => { i++; b.innerHTML = s.slice(0, i) + (i < s.length ? '<i>|</i>' : ''); if (i >= s.length) clearInterval(btyping); }, 55); }
function manUpdate(t, dt) {
  st.manT = Math.max(0, st.manT - dt); R.man.t = st.manT > 0 ? 1 : 0;
  st.clap = st.manT > 0 ? Math.max(0, Math.sin(t * 13)) : 0;
  // he follows the game: his head turns a touch toward where the two of them are
  const cx = st.dipA > 0.5 ? (END_X + HIM_X) / 2 : (her.x + him.x) / 2; R.nod.t = clamp((cx - 700) / 900, -0.08, 0.1) + Math.sin(t * 0.7) * 0.02;
  const b = document.getElementById('bubble');
  if (bubT > 0) { bubT -= dt; if (bubT <= 0) b.classList.remove('on');
    const [x, y] = toScr(MAN_AT[0] + 4, WIN[1] - 2); b.style.left = clamp(x, b.offsetWidth / 2 + 8, W - b.offsetWidth / 2 - 8) + 'px'; b.style.top = Math.max(b.offsetHeight + 10, y) + 'px'; }
}
function drawMan(t) {
  if (toScr(WIN[2], 0)[0] < 0 || toScr(WIN[0], 0)[0] > W) return;
  gl.useProgram(P.man.p); bindGrid(M.man); const u = P.man.u, mx = sstep(0, 1, clamp(R.man.x));
  gl.uniform1i(u.uA, TEX.man1.unit); gl.uniform1i(u.uB, TEX.man2.unit); gl.uniform1f(u.uMix, mx);
  gl.uniform2f(u.uView, W, H); gl.uniform2f(u.uImg, MANW, MANH); gl.uniform2f(u.uPt, MAN_PT[0], MAN_PT[1]); gl.uniform2f(u.uAt, MAN_AT[0] + R.shake.x / S, MAN_AT[1]);
  gl.uniform1f(u.uS, S); gl.uniform1f(u.uCL, CL); gl.uniform1f(u.uCT, CT); gl.uniform1f(u.uSc, MS); gl.uniform1f(u.uT, t);
  gl.uniform1f(u.uBreath, 0.5 + 0.5 * Math.sin(t * TAU / 4.4)); gl.uniform1f(u.uNod, R.nod.x); gl.uniform1f(u.uClap, st.clap * mx);
  gl.uniform1f(u.uFlicker, 0.96 + 0.04 * Math.sin(t * 7.3) * Math.sin(t * 2.1)); gl.uniform4f(u.uWin, WIN[0], WIN[1], WIN[2], WIN[3]);
  gl.drawElements(gl.TRIANGLES, M.man.n, gl.UNSIGNED_SHORT, 0);
}
function setPhase(p) { st.phase = p; st.pt = 0; }
function show(a, pose, dur) { if (a.to === pose) return; a.from = a.to; a.to = pose; a.mix = 0; a.mixDur = dur; }

// ---------------- coordinates ----------------
function toScr(bx, by) { return [(bx - CL) * S + R.shake.x, (by - CT) * S]; }
function toBg(x, y) { return [(x - R.shake.x) / S + CL, y / S + CT]; }
// a point of a drawing, in the painting's coordinates, for actor a in pose n
function ptBg(a, n, p) { const f = POSE[n].feet; let rx = (p[0] - f[0]) * CS, ry = (p[1] - f[1]) * CS - a.jump.x;
  const s = Math.sin(a.lean.x), k = Math.cos(a.lean.x); return [a.x + k * rx - s * ry, GROUND + s * rx + k * ry - a.bob]; }
function rotP(p, c, a) { const s = Math.sin(a), k = Math.cos(a), x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + k * x - s * y, c[1] + s * x + k * y]; }
function handLocal() { return rotP(rotP(BALL_HIM, JE, st.a2), JS, st.a1); }
function handBg() { return ptBg(him, 'ready', handLocal()); }
function handScr() { const b = handBg(); return toScr(b[0], b[1]); }
function ptScr(a, n, p) { const b = ptBg(a, n, p); return toScr(b[0], b[1]); }

// ---------------- 2D life: falling snow, powder, breath, glints, hearts ----------------
const flakes = [], powder = [], puffs = [], hearts = [], rings = [], glints = [];
const LAYERS = [{ n: 130, r: [0.5, 1.0], v: [16, 26], a: 0.55 }, { n: 70, r: [1.1, 1.9], v: [32, 48], a: 0.75 }, { n: 16, r: [2.6, 4.2], v: [62, 90], a: 0.55 }];
LAYERS.forEach((L, li) => { for (let i = 0; i < L.n; i++) flakes.push({ l: li, x: Math.random(), y: Math.random(), r: rnd(L.r[0], L.r[1]), v: rnd(L.v[0], L.v[1]), ph: rnd(0, TAU), sw: rnd(0.4, 1.2), vx: 0, vy: 0 }); });
for (let i = 0; i < 90; i++) glints.push({ x: rnd(110, 1430), y: rnd(515, 845), ph: rnd(0, TAU), f: rnd(0.6, 1.6), s: rnd(0.6, 1.4) });
const flakeImg = document.createElement('canvas'); flakeImg.width = flakeImg.height = 32;
{ const g = flakeImg.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(240,244,255,.75)'); gr.addColorStop(1, 'rgba(230,236,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }
function heartPath(g, x, y, s) { g.beginPath(); g.moveTo(x, y + s * 0.3); g.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3);
  g.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s); g.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3);
  g.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3); g.fill(); }
function spawnHearts(x, y, n, big) { for (let i = 0; i < n; i++) hearts.push({ x, y, vx: rnd(-40, 40), vy: rnd(-110, -55), s: rnd(8, 14) * (big ? 1.4 : 1), life: 0, max: rnd(1.8, 2.8), sw: rnd(0, TAU) }); }
// powder lives in the painting's coordinates, so it stays put when the camera moves; it falls and settles on the plaza
function burst(bx, by, n, sp, up = 1) { for (let i = 0; i < n; i++) { const a = rnd(Math.PI * 1.05, Math.PI * 1.95), v = rnd(sp * 0.25, sp);
  powder.push({ x: bx + rnd(-4, 4), y: by + rnd(-3, 3), vx: Math.cos(a) * v * rnd(0.6, 1.2) + rnd(-20, 20), vy: Math.sin(a) * v * up, z: by, life: 0, max: rnd(0.7, 1.5), s: rnd(0.8, 2.4) }); } }
function breathe(a, n) { const P0 = POSE[n]; const m = n === 'dip' ? [P0.mouth, P0.herMouth] : [P0.mouth];
  for (const mp of m) { const [x, y] = ptBg(a, n, mp); const dir = mp === P0.herMouth ? 1 : P0.dir;
    for (let i = 0; i < 3; i++) puffs.push({ x: x + dir * 3, y, vx: dir * rnd(7, 12), vy: rnd(-5, -1.5), r: rnd(3, 5), life: -i * 0.09, max: rnd(1.4, 2.0) }); } }
function drawBall(g, x, y, r, rot) {   // a packed snowball: lit from the upper left, blue in its shadow, a few lumps
  let gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.05);
  gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.55, '#e3e8fb'); gr.addColorStop(1, '#8e98d2'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  g.fillStyle = 'rgba(255,255,255,.8)'; for (let i = 0; i < 4; i++) { const a = rot + i * 1.7; g.beginPath(); g.arc(x + Math.cos(a) * r * 0.55, y + Math.sin(a) * r * 0.5, r * 0.22, 0, TAU); g.fill(); }
}
const ptr = { x: -1e3, y: -1e3, vx: 0, vy: 0, t: -10 };
function drawFX(t, dt, rdt) {
  const g = g2; g.setTransform(DPR, 0, 0, DPR, 0, 0); g.clearRect(0, 0, W, H);
  // glints: the moon catches single crystals on the snow
  g.globalCompositeOperation = 'lighter';
  for (const s of glints) { const k = Math.pow(Math.max(0, Math.sin(t * s.f + s.ph)), 12); if (k < 0.05) continue; const [x, y] = toScr(s.x, s.y); if (x < -5 || x > W + 5) continue;
    const r = s.s * S * 1.6 * k; g.fillStyle = `rgba(235,240,255,${0.85 * k})`; g.fillRect(x - r, y - 0.5, r * 2, 1); g.fillRect(x - 0.5, y - r, 1, r * 2); }
  g.globalCompositeOperation = 'source-over';
  // breath in the cold
  for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.life += dt; if (p.life > p.max) { puffs.splice(i, 1); continue; } if (p.life < 0) continue;
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.985; const k = p.life / p.max, r = (p.r + k * 10) * S, [x, y] = toScr(p.x, p.y), a = 0.2 * Math.sin(Math.PI * Math.min(1, k * 1.4)) * (1 - k);
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(236,240,255,${a})`); gr.addColorStop(1, 'rgba(236,240,255,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); }
  // the swoosh of his arm
  if (st.trail && st.trail.length > 1) { g.lineCap = 'round'; for (let i = 1; i < st.trail.length; i++) { const a = i / st.trail.length;
    g.strokeStyle = `rgba(235,240,255,${0.45 * a})`; g.lineWidth = 6 * S * a; g.beginPath(); g.moveTo(st.trail[i - 1][0], st.trail[i - 1][1]); g.lineTo(st.trail[i][0], st.trail[i][1]); g.stroke(); } }
  // the thrown snowball, and snow stuck to her coat
  if (st.ball) { const b = st.ball, [x, y] = toScr(b.x, b.y);
    if (b.glow) { const k = (t * 0.9) % 1; g.strokeStyle = `rgba(235,240,255,${0.7 * (1 - k)})`; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 10 * S + k * 24, 0, TAU); g.stroke(); }
    if (b.fly) for (let i = 3; i >= 1; i--) { g.globalAlpha = 0.12 / i; drawBall(g, x - b.vx * S * 0.014 * i, y - b.vy * S * 0.014 * i, b.r * S, b.rot); } g.globalAlpha = 1;
    if (b.fly) drawBall(g, x, y, b.r * S, b.rot); }
  if (st.splat && st.splat.a > 0.01) { const sp = st.splat, [x, y] = ptScr(her, her.to, HIT_HER), r = 7 * S; g.globalAlpha = sp.a;
    g.fillStyle = 'rgba(246,248,255,.92)'; const rr = seeded(7); for (let i = 0; i < 9; i++) { const a = rr() * TAU, d = rr() * r * 1.2; g.beginPath(); g.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, r * (0.3 + rr() * 0.45), 0, TAU); g.fill(); }
    g.globalAlpha = 1; }
  // powder: flung up, slowed by the air, falling back onto the plaza
  for (let i = powder.length - 1; i >= 0; i--) { const p = powder[i]; p.life += dt; if (p.life > p.max) { powder.splice(i, 1); continue; }
    p.vy += 200 * dt; p.vx *= 1 - 2.2 * dt; p.vy *= 1 - 1.2 * dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.y > p.z + 6) { p.y = p.z + 6; p.vy *= -0.1; p.vx *= 0.5; }
    const [x, y] = toScr(p.x, p.y), k = p.life / p.max; g.fillStyle = `rgba(244,247,255,${0.9 * (1 - k * k)})`; g.beginPath(); g.arc(x, y, p.s * S * K * (1 + k * 0.6), 0, TAU); g.fill(); }
  for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.life += dt; const k = r.life / r.max; if (k > 1) { rings.splice(i, 1); continue; } if (k < 0) continue;
    g.strokeStyle = `rgba(${r.col},${(1 - k) * r.a})`; g.lineWidth = r.w * (1 - k) + 0.5; g.beginPath(); g.ellipse(r.x, r.y, r.r0 + k * r.r1, (r.r0 + k * r.r1) * r.fl, 0, 0, TAU); g.stroke(); }
  // falling snow: three depths; a finger stirs it into a swirl. It slows almost to a stop when he catches her
  const sp = R.snow.x, drift = Math.sin(t * 0.23) * 10 + 6;
  const pAge = t - ptr.t, stir = pAge < 1.2 ? (1 - pAge / 1.2) : 0;
  for (const f of flakes) { const L = LAYERS[f.l], z = 0.5 + f.l * 0.5;
    let X = f.x * W, Y = f.y * H;
    if (stir > 0) { const dx = X - ptr.x, dy = Y - ptr.y, d2 = dx * dx + dy * dy, R2 = 140 * 140;
      if (d2 < R2) { const d = Math.sqrt(d2) + 1, w = (1 - d / 140) * stir * z; f.vx += (-dy / d * 260 + dx / d * 60 + ptr.vx * 0.25) * w * rdt; f.vy += (dx / d * 260 + dy / d * 60 + ptr.vy * 0.25) * w * rdt; } }
    f.vx *= 1 - 1.6 * rdt; f.vy *= 1 - 1.6 * rdt;
    X += ((drift + Math.sin(t * f.sw + f.ph) * 14 * z) * sp + f.vx) * rdt; Y += (f.v * sp + f.vy) * rdt;
    f.x = X / W; f.y = Y / H; if (f.y > 1.03) { f.y = -0.03; f.x = Math.random(); f.vx = f.vy = 0; } if (f.y < -0.05) f.y = 1.02; if (f.x > 1.03) f.x -= 1.06; if (f.x < -0.03) f.x += 1.06;
    const r = f.r * Math.max(0.8, S); if (f.l === 2) g.globalAlpha = L.a; else g.globalAlpha = L.a * (0.75 + 0.25 * Math.sin(t * 2 + f.ph));
    g.drawImage(flakeImg, X - r * 1.6, Y - r * 1.6, r * 3.2, r * 3.2); }
  g.globalAlpha = 1;
  // a shooting star, once, over them
  if (st.meteor) { const m = st.meteor; m.life += rdt; const k = m.life / 1.1; if (k > 1) st.meteor = null; else {
    const [x0, y0] = toScr(m.x0, m.y0), [x1, y1] = toScr(m.x0 + 420, m.y0 + 150), hx = lerp(x0, x1, k), hy = lerp(y0, y1, k), tl = 0.22;
    const tx = lerp(x0, x1, Math.max(0, k - tl)), ty = lerp(y0, y1, Math.max(0, k - tl)), a = Math.sin(Math.PI * k);
    const gr = g.createLinearGradient(tx, ty, hx, hy); gr.addColorStop(0, 'rgba(220,230,255,0)'); gr.addColorStop(1, `rgba(255,255,255,${0.9 * a})`);
    g.strokeStyle = gr; g.lineWidth = 1.8; g.lineCap = 'round'; g.beginPath(); g.moveTo(tx, ty); g.lineTo(hx, hy); g.stroke(); } }
  for (let i = hearts.length - 1; i >= 0; i--) { const h = hearts[i]; h.life += dt; if (h.life > h.max) { hearts.splice(i, 1); continue; }
    h.vy += -8 * dt; h.x += (h.vx + Math.sin(h.life * 3 + h.sw) * 22) * dt; h.y += h.vy * dt; const k = h.life / h.max, a = Math.min(1, h.life * 4) * (1 - k * k);
    g.fillStyle = `rgba(224,62,80,${a})`; heartPath(g, h.x, h.y, h.s * (0.6 + 0.6 * Math.min(1, h.life * 3))); }
}

// ---------------- story ----------------
const card = document.getElementById('card'), page = document.getElementById('page'), txt = document.getElementById('txt'), pageH = document.getElementById('pageH'), hintEl = document.getElementById('hint');
function say(s) { hintEl.textContent = s || ''; hintEl.classList.toggle('on', !!s); }
let typing = null;
function typeText(h, s) { pageH.textContent = h; page.classList.add('on'); let i = 0; clearInterval(typing);
  typing = setInterval(() => { i++; txt.innerHTML = s.slice(0, i) + (i < s.length ? '<i>|</i>' : ''); if (i >= s.length) clearInterval(typing); }, 42); }
let scoopMark = null;
function update(t, dt) {
  st.pt += dt; const p = st.pt;
  for (const a of [her, him]) { a.mix = Math.min(1, a.mix + dt / (a.mixDur || 0.3)); a.jump.step(dt); a.lean.step(dt); a.squash.step(dt);
    a.breathT -= dt; if (a.breathT < 0 && st.phase !== 'run') { a.breathT = rnd(2.2, 3.4); if (a.a > 0.5) breathe(a, a.to); } }
  for (const m of marks) if (m.k < m.kt) { m.k = Math.min(m.kt, m.k + dt * m.grow); groundDirty = true; }
  switch (st.phase) {
    case 'intro':     // the whole place first; then the man in the ticket booth, tea in hand, watching; then the two of them
      if (p > 0.5 && !st.cardOn) { st.cardOn = 1; card.classList.add('on'); }
      if (p > 2.9 && !st.booth) { st.booth = 1; card.classList.remove('on'); boothShot(); }
      if (p > 5.6) { typeText('I · KAR', TXT[0]); setPhase('scoop'); coupleShot(); }
      break;
    case 'scoop':     // his hands close on the snow and lift it: a hollow is left behind
      if (p > 1.4 && !scoopMark) { const [x] = ptBg(him, 'crouch', [SCOOP[0], 0]);
        scoopMark = addMark(x + 3, GROUND + 2, 22, 7, { grow: 1.4, clumps: 9, d: 1 }); burst(x + 3, GROUND, 18, 65, 0.8); him.squash.kick(0.6); }
      if (p > 2.9 && !st.stood) { st.stood = 1; him.jump.t = 0; him.jump.kick(110); show(him, 'ready', 0.35); }
      if (p > 3.7) { setPhase('aim'); say('Kartopuna dokun ✦'); st.ball = { glow: 1, fly: 0, r: 3.1, rot: 0 }; }
      break;
    case 'aim': { const [x, y] = ptBg(him, 'ready', BALL_HIM); st.ball.x = x; st.ball.y = y;
      st.a1 = Math.sin(t * 2.2) * 0.04; st.a2 = Math.sin(t * 2.2 + 1) * 0.06; break; }      // he weighs the ball in his hand, waiting
    case 'throw': {   // overhand: he cocks the arm back, leans in, whips it over and lets go; the ball flies flat and fast
      const b = st.ball;
      if (p < 0.38) { const k = sstep(0, 0.38, p); st.a1 = lerp(st.a10, 0.3, k); st.a2 = lerp(st.a20, 0.4, k); him.lean.t = 0.07 * k; }   // cocks it back
      else if (p < 0.52) { const k = clamp((p - 0.38) / 0.14), e = k * k;   // the whip: shoulder leads, the forearm snaps over the top
        st.a1 = lerp(0.3, -0.95, e); st.a2 = lerp(0.4, -1.8, Math.min(1, e * 1.15)); him.lean.t = lerp(0.07, -0.11, k);
        if (!b.fly && st.a1 + st.a2 < -0.9) { const hp = handBg(); b.x0 = b.x = hp[0]; b.y0 = b.y = hp[1]; b.fly = 1; b.ft = 0; st.hide = 1; R.shake.kick(-50); }
      }
      else {   // follow-through: the throwing arm keeps going, down and across in front of him, the body bent forward over it;
               // the other arm stays loose at his side. Then he slowly straightens up, the arm settling low in front.
        const f = sstep(0.52, 0.72, p), r = sstep(0.9, 2.2, p);
        st.a1 = lerp(lerp(-0.95, -1.1, f), -0.85, r); st.a2 = lerp(lerp(-1.8, -1.75, f), -1.45, r);
        him.lean.t = lerp(lerp(-0.11, -0.17, f), -0.05, r); }
      if (p > 0.38 && p < 0.56) { st.trail.push(handScr()); if (st.trail.length > 9) st.trail.shift(); } else if (st.trail.length) st.trail.shift();
      if (!b.fly && !b.hit) { const hp = handBg(); b.x = hp[0]; b.y = hp[1]; break; }
      if (b.hit) { if (p > 2.6) { setPhase('revenge'); say('Ona dokun ✦'); } break; }
      b.ft += dt; const u = clamp(b.ft / 0.5), [tx, ty] = ptBg(her, 'hold', HIT_HER), px = b.x, py = b.y;
      b.x = lerp(b.x0, tx, u); b.y = lerp(b.y0, ty, u) - 26 * Math.sin(Math.PI * u); b.rot += dt * 14;
      b.vx = (b.x - px) / Math.max(dt, 1e-3); b.vy = (b.y - py) / Math.max(dt, 1e-3);
      if (u >= 1 && !b.hit) { b.hit = 1; b.fly = 0; burst(tx, ty, 34, 105, 1); st.splat = { a: 1 }; her.lean.kick(-1.6); her.jump.kick(40); manReact(2.6); R.shake.kick(-90);
        setTimeout(() => { const [x, y] = ptScr(her, 'hold', [520, 220]); spawnHearts(x, y, 3, false); }, 350); }
      break; }
    case 'revenge': break;
    case 'run': {     // she charges at him, snowball raised; each footfall leaves a print and kicks up a little snow
      const u = clamp(p / 1.05), e = 0.4 * u + 0.6 * u * u;
      her.x = lerp(st.runX0, END_X, e);
      const ph = p * 4.6 * TAU / 2;
      her.bob = Math.abs(Math.sin(ph)) * 7; her.lean.t = 0.06;
      const step = Math.floor(p * 4.6);
      if (step !== st.lastStep) { st.lastStep = step; const fx0 = her.x + 12 + (step % 2 ? 4 : -4), fy = GROUND + (step % 2 ? 3 : -1);
        addMark(fx0, fy, 7, 2.4, { grow: 14, clumps: 3, d: 0.85 }); burst(fx0 - 4, fy, 9, 50, 0.6); }
      R.cx.t = her.x + 70;
      if (u >= 1) { setPhase('dip'); }
      break; }
    case 'dip':       // he catches her; the world goes quiet; the snow nearly stops falling
      if (!st.caught) { st.caught = 1; her.bob = 0; her.lean.t = 0; st.dipA = 0; R.snow.t = 0.14; R.flash.x = 0.9; R.flash.t = 0; R.shake.kick(70);
        const [cx, cy] = ptBg(DIPA, 'dip', CRUMB); burst(cx, cy, 30, 80, 0.9); addMark(cx, GROUND + 2, 8, 2.6, { grow: 10, clumps: 5 });
        coupleShot(1.15, (END_X + HIM_X) / 2 - 10); }
      if (p > 3.4 && !st.clapShot) { st.clapShot = 1; boothShot(); manReact(2.6, 'Maşallah!'); }
      if (p > 7.0 && !st.backShot) { st.backShot = 1; coupleShot(0.95, (END_X + HIM_X) / 2 - 10); }
      st.dipA = Math.min(1, st.dipA + dt / 0.32);
      if (p > 0.9 && p < 6 && Math.random() < dt * 2.0) { const [x, y] = ptScr(DIPA, 'dip', [480, 170]); spawnHearts(x, y, 1, false); }
      if (p > 1.0 && Math.random() < dt * 0.35) breathe(DIPA, 'dip');
      if (p > 1.3 && !st.meteor && !st.metDone) { st.metDone = 1; const cc = toBg(W * 0.18, 0)[0]; st.meteor = { x0: cc, y0: Math.max(40, CT + 30), life: 0 }; }
      if (p > 1.6 && !st.page2) { st.page2 = 1; typeText('II · KARTOPU', TXT[1]); }
      if (p > 8.6 && !st.endHint) { st.endHint = 1;
        if (parent !== window) { st.canNext = 1; say('Devam etmek için dokun ✦'); } else say('Bölüm IV · Fethiye ✦'); }
      break;
  }
  if (st.splat) st.splat.a = clamp(st.splat.a - dt * (st.phase === 'run' || st.phase === 'dip' ? 2.5 : 0.08));
}
function onHim(x, y) { const [a, b] = ptScr(him, him.to, [IMW * 0.12, 60]), [c, d] = ptScr(him, him.to, [IMW * 0.9, 1400]); return x > Math.min(a, c) - 20 && x < Math.max(a, c) + 20 && y > b - 20 && y < d + 10; }
function onHer(x, y) { const [a, b] = ptScr(her, her.to, [200, 30]), [c, d] = ptScr(her, her.to, [760, 1400]); return x > a - 25 && x < c + 25 && y > b - 20 && y < d + 10; }
const TF = matchMedia('(pointer: coarse)').matches ? 1.5 : 1;   // a fingertip is less exact than a mouse: wider targets on touch screens
function tap(x, y) {
  if (st.canNext && parent !== window) { st.canNext = 0; say(''); parent.postMessage({ scene: 'next' }, '*'); return; }
  if (st.phase === 'aim') { const [bx, by] = toScr(st.ball.x, st.ball.y);
    if (Math.hypot(x - bx, y - by) < 70 * TF || onHim(x, y)) { say(''); const b = st.ball; b.glow = 0; b.fly = 0; b.hit = 0; st.a10 = st.a1; st.a20 = st.a2; st.trail = [];
      setPhase('throw'); coupleShot(1, (HER_X + HIM_X) / 2 + (W < H ? 15 : -15)); return; } }
  if (st.phase === 'revenge' && onHer(x, y)) { say(''); show(her, 'run', 0.12); show(him, 'catch', 0.35); him.lean.t = 0; st.runX0 = her.x; st.lastStep = -1; setPhase('run'); return; }
  if (st.phase !== 'run' && st.phase !== 'dip' && st.phase !== 'intro') {
    if (onHer(x, y)) { her.jump.kick(70); const [hx, hy] = ptScr(her, her.to, [520, 200]); spawnHearts(hx, hy, 3, false); return; }
    if (onHim(x, y)) { him.jump.kick(60); return; } }
  const [bx, by] = toBg(x, y);
  if (bx > WIN[0] - 10 && bx < WIN[2] + 10 && by > WIN[1] - 10 && by < WIN[3] + 5) { manReact(2.2); return; }   // the ticket seller
  if (by > 505 && by < 848 && bx > 70 && bx < 1460) {     // poke the snow: a little hollow and a puff of powder
    const s = K * (0.55 + (by - 505) / 420); addMark(bx, by, 13 * s, 4.4 * s, { grow: 12, clumps: 4 }); burst(bx, by, 12, 60, 0.7);
    rings.push({ x, y, r0: 3, r1: 26 * S, fl: 0.32, life: 0, max: 0.6, w: 1.5, a: 0.6, col: '235,240,255' }); return; }
}
addEventListener('pointerdown', e => { ptr.vx = 0; ptr.vy = 0; ptr.x = e.clientX; ptr.y = e.clientY; ptr.t = performance.now() / 1000; tap(e.clientX, e.clientY); });
// taps the book passes on (a phone browser can send a touch to the book instead of to this page), and touch for browsers without pointer events
addEventListener('message', e => { const m = e.data || {}; if (m.scene === 'tap') tap(m.x, m.y, performance.now() / 1000); });
for (const ev of ['touchend', 'click']) addEventListener(ev, () => { try { parent.unlockAudio && parent.unlockAudio(); } catch (e) {} }, true);   // a finished tap here may start the song
if (!window.PointerEvent) addEventListener('touchstart', e => { const t = e.changedTouches[0]; tap(t.clientX, t.clientY, performance.now() / 1000); }, { passive: true });
addEventListener('pointermove', e => { const now = performance.now() / 1000, dt = Math.max(0.008, now - ptr.t);
  if (e.buttons || e.pointerType === 'touch' || now - ptr.t < 0.3) { ptr.vx = (e.clientX - ptr.x) / dt; ptr.vy = (e.clientY - ptr.y) / dt; ptr.t = now; } ptr.x = e.clientX; ptr.y = e.clientY; });
addEventListener('resize', resize);

// ---------------- draw ----------------
function drawPose(a, n, alpha, t, extra = {}) {
  if (alpha <= 0.002) return;
  const u = P.pup.u, T = TEX[n], P0 = POSE[n];
  gl.uniform1i(u.uTex, T.unit); gl.uniform2f(u.uTexel, 1 / T.w, 1 / T.h);
  gl.uniform2f(u.uFeet, P0.feet[0], P0.feet[1]);
  const [x, y] = toScr(a.x, GROUND - a.jump.x - a.bob); gl.uniform3f(u.uXf, x, y, CS * S);
  const h = P0.hair || [0, 0, 0, 0]; gl.uniform4f(u.uHair, h[0], h[1], h[2], h[3]); gl.uniform4f(u.uHair2, 0, 0, 0, 0);
  gl.uniform1f(u.uLean, a.lean.x); gl.uniform1f(u.uSquash, a.squash.x * 0.04); gl.uniform1f(u.uDip, 0); gl.uniform1f(u.uIsArm, 0); gl.uniform1f(u.uHide, 0); if (n === 'ready') gl.uniform4f(u.uNoRim, 295, 268, 400, 570); else gl.uniform4f(u.uNoRim, 0, 0, 0, 0);
  gl.uniform1f(u.uAlpha, alpha * a.a);
  bindGrid(M.big); gl.drawElements(gl.TRIANGLES, M.big.n, gl.UNSIGNED_SHORT, 0);
  if (n === 'ready') {   // the throwing arm, drawn over the body
    const T2 = TEX.readyarm; gl.uniform1i(u.uTex, T2.unit); gl.uniform1f(u.uIsArm, 1); gl.uniform2f(u.uBone, st.a1, st.a2); gl.uniform4f(u.uNoRim, 0, 0, 2000, 2000); gl.uniform1f(u.uHide, st.hide);
    gl.drawElements(gl.TRIANGLES, M.big.n, gl.UNSIGNED_SHORT, 0); }
}
function drawActor(a, t) { const k = a.mix;
  if (k >= 1 || a.from === a.to) drawPose(a, a.to, 1, t);
  else { drawPose(a, a.from, 1 - sstep(0.45, 1, k), t); drawPose(a, a.to, sstep(0, 0.6, k), t); } }
function blob(x, y, rx, ry, a) { gl.useProgram(P.blob.p); bindGrid(M.quad); gl.uniform4f(P.blob.u.uR, x, y, rx, ry); gl.uniform2f(P.blob.u.uView, W, H); gl.uniform1f(P.blob.u.uA, a);
  gl.drawElements(gl.TRIANGLES, M.quad.n, gl.UNSIGNED_SHORT, 0); }
function shadow(x, w, lift) {   // moonlight from the upper left: soft blue shadows fall to the right, behind them
  const [sx, sy] = toScr(x, GROUND + 2), f = 1 - clamp(lift / 40) * 0.5;
  blob(sx + 18 * S, sy - 2 * S, w * 1.25 * S, 8 * S, 0.30 * f); blob(sx, sy, w * 0.8 * S, 3.5 * S, 0.5 * f);
}
let last = 0, fpsN = 0, fpsT = 0;
function frame(ms) {
  const t = ms / 1000, rdt = Math.min(0.05, last ? t - last : 0.016); last = t; const dt = rdt * (window.TS || 1);
  fpsN++; fpsT += rdt; if (fpsT > 1) { window.FPS = fpsN / fpsT; fpsN = 0; fpsT = 0; }
  for (const k in R) R[k].step(dt);
  update(t, dt); manUpdate(t, dt);
  placeCam();
  if (groundDirty) { repaintGround(); uploadGround(); }
  gl.clearColor(0.05, 0.06, 0.15, 1); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(P.bg.p); bindGrid(M.quad); const ub = P.bg.u;
  gl.uniform1i(ub.uPlate, TEX.bg.unit); gl.uniform1i(ub.uGround, GT);
  gl.uniform1f(ub.uS, S); gl.uniform1f(ub.uCX, CL * S - R.shake.x); gl.uniform1f(ub.uOY, CT * S); gl.uniform2f(ub.uView, W, H); gl.uniform1f(ub.uT, t);
  gl.uniform1f(ub.uFlash, clamp(R.flash.x)); gl.uniform1f(ub.uPar, (R.cx.x - 768) * 0.03);
  gl.drawElements(gl.TRIANGLES, M.quad.n, gl.UNSIGNED_SHORT, 0);
  drawMan(t);
  const da = st.dipA;
  if (da < 1) { shadow(her.x, 37, her.jump.x + her.bob); shadow(him.x, 47, him.jump.x); }
  if (da > 0) shadow((END_X + HIM_X) / 2, 80, 0);
  gl.useProgram(P.pup.p); const u = P.pup.u;
  gl.uniform2f(u.uView, W, H); gl.uniform1f(u.uT, t); gl.uniform1f(u.uBreath, 0.5 + 0.5 * Math.sin(t * TAU / 3.8)); gl.uniform1f(u.uFlash, clamp(R.flash.x));
  if (da < 1) { her.a = 1 - sstep(0.3, 1, da); him.a = her.a; drawActor(her, t); drawActor(him, t); }
  if (da > 0) { DIPA.a = sstep(0, 0.7, da); gl.useProgram(P.pup.p); drawPose(DIPA, 'dip', 1, t, { dip: R.dip.x }); }
  drawFX(t, dt, rdt);
  requestAnimationFrame(frame);
}
resize(); setupGL();
Promise.all(Object.keys(A).map(loadTex)).then(() => { window.READY = true;
  if (parent !== window) { addEventListener('message', e => { if ((e.data || {}).scene === 'start' && !window.STARTED) { window.STARTED = 1; requestAnimationFrame(frame); } }); parent.postMessage({ scene: 'ready' }, '*'); }
  else requestAnimationFrame(frame); });
window.dbg = { st, R, her, him, setPhase, toScr, ptScr, ptBg, marks, tap };
</script>
</body>
</html>
