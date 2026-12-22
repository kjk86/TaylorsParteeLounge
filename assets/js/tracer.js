/* Taylor's Partee Lounge: hero effect.
   A night fairway in perspective (mowing stripes fading into the dark), drifting gold dust,
   and broadcast-style shot tracers arcing toward the horizon. Taylor stands on the tee and hits
   every one of them (sprite frames rendered from his 3D model, see golfer.js); if his frames
   can't load, the shots fly without him. Plain WebGL 1, no libraries.
   Falls back to the CSS gradient without WebGL; draws one still frame for reduced motion;
   pauses when the hero is off screen or the tab is hidden. */
(() => {
"use strict";

const canvas = document.getElementById("heroFx");
if (!canvas) return;
const gl = canvas.getContext("webgl", { antialias: true, alpha: false, depth: false, powerPreference: "low-power" });
if (!gl) return;

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const GOLD = [0.93, 0.78, 0.5];
let CAM_H = 1.7;                       // eye height above the fairway, metres

/* ── Shaders ─────────────────────────────────────────────────────────── */
const BG_VS = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
const BG_FS = `precision highp float;
uniform vec2 uRes; uniform float uTime; uniform vec2 uPtr; uniform float uPtrOn;
uniform vec2 uVP; uniform float uF; uniform float uCamH;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 4; i++){ v += a*noise(p); p *= 2.03; a *= .5; } return v; }
void main(){
  vec2 px = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 uv = px / uRes;
  vec3 ink = vec3(.027,.063,.051), forest = vec3(.063,.153,.098), fairway = vec3(.106,.27,.196), gold = vec3(.8,.64,.38);

  // Night sky: a soft spotlight over the horizon, slow velvet haze.
  float dvp = length((px - uVP) / uRes.y);
  vec3 col = mix(forest * 1.15, ink, smoothstep(0., .95, dvp));
  col += (fbm(uv * vec2(3., 2.) + vec2(uTime * .02, -uTime * .012)) - .5) * .04;

  // Fairway in perspective: ground depth from screen row, mowing stripes along the line of play.
  float below = px.y - uVP.y;
  if (below > .5) {
    float Z = uCamH * uF / below;
    float X = (px.x - uVP.x) * Z / uF;
    float stripe = .5 + .5 * sin(X * 3.14159 / 3.);
    float detail = 1. / (1. + Z * .035);
    vec3 grass = mix(forest, fairway, .28 + .42 * stripe * detail);
    grass *= .92 + .16 * fbm(vec2(X * .35, Z * .08));
    grass = mix(grass, grass * .55, smoothstep(15., 26., abs(X)));   // rough beyond the fairway
    float fog = exp(-Z * .011);
    col = mix(col, grass, smoothstep(0., 1., fog) * .92);
  }

  // A thin warm glow on the horizon, and the visitor's own light.
  col += gold * .07 * exp(-abs(px.y - uVP.y) / (uRes.y * .018)) * smoothstep(.85, 0., abs(px.x - uVP.x) / uRes.x);
  float dp = length((px - uPtr) / uRes.y);
  col += gold * .08 * uPtrOn * exp(-dp * dp * 16.);

  col *= mix(.5, 1., smoothstep(1.3, .3, length((uv - vec2(.58, .45)) * vec2(1., .95))));
  col += (hash(px + fract(uTime)) - .5) / 255.;                       // dither away banding
  gl_FragColor = vec4(col, 1.);
}`;

const DUST_VS = `attribute vec4 a; uniform float uTime; uniform vec2 uPtrN; uniform float uDpr; varying float vA;
void main(){
  float d = a.z, s = a.w;
  float y = fract(a.y - uTime * .006 * (.35 + d));
  float x = a.x + .012 * sin(uTime * .18 + s * 6.283) - uPtrN.x * .035 * d;
  y -= uPtrN.y * .025 * d;
  gl_Position = vec4(x * 2. - 1., 1. - y * 2., 0., 1.);
  gl_PointSize = (1. + 3.2 * d * d) * uDpr;
  vA = (.2 + .8 * d) * (.55 + .45 * sin(uTime * (.6 + s * 1.4) + s * 40.)) * smoothstep(0., .12, y) * smoothstep(1., .8, y);
}`;
const DUST_FS = `precision mediump float; uniform vec3 uGold; varying float vA;
void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(uGold * smoothstep(.5, 0., d) * vA * .55, 1.); }`;

const RIBBON_VS = `attribute vec4 a; varying vec2 v; void main(){ v = a.zw; gl_Position = vec4(a.xy, 0., 1.); }`;
const RIBBON_FS = `precision mediump float; uniform vec3 uGold; uniform float uAlpha; varying vec2 v;
void main(){
  float core = exp(-v.y * v.y * 6.), halo = exp(-v.y * v.y * 1.3) * .22;
  float along = .2 + .8 * pow(v.x, 1.5);
  vec3 c = mix(uGold, vec3(1., .97, .9), core * .8);
  gl_FragColor = vec4(c * (core + halo) * along * uAlpha, 1.);
}`;

const GLOW_VS = `attribute vec2 a; uniform float uSize; void main(){ gl_PointSize = uSize; gl_Position = vec4(a, 0., 1.); }`;
const GLOW_FS = `precision mediump float; uniform vec3 uGold; uniform float uAlpha; uniform float uRing;
void main(){ float d = length(gl_PointCoord - .5) * 2.;
  float g = mix(exp(-d * d * 5.) * .7 + exp(-d * d * 60.), exp(-pow((d - .7) * 11., 2.)), uRing);
  gl_FragColor = vec4(mix(uGold, vec3(1.), exp(-d * d * 60.)) * g * uAlpha, 1.); }`;

const SPRITE_VS = `attribute vec4 a; varying vec2 v; void main(){ v = a.zw; gl_Position = vec4(a.xy, 0., 1.); }`;
const SPRITE_FS = `precision mediump float; uniform sampler2D uTex; uniform float uAlpha; varying vec2 v;
void main(){ gl_FragColor = texture2D(uTex, v) * uAlpha; }`;

function program(vs, fs){
  const make = (type, src) => {
    const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
    return sh;
  };
  const p = gl.createProgram();
  gl.attachShader(p, make(gl.VERTEX_SHADER, vs)); gl.attachShader(p, make(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
  return { p, u, a: gl.getAttribLocation(p, "a") >= 0 ? gl.getAttribLocation(p, "a") : gl.getAttribLocation(p, "p") };
}

let bg, dust, ribbon, glow, sprite;
try {
  bg = program(BG_VS, BG_FS); dust = program(DUST_VS, DUST_FS);
  ribbon = program(RIBBON_VS, RIBBON_FS); glow = program(GLOW_VS, GLOW_FS); sprite = program(SPRITE_VS, SPRITE_FS);
} catch (err) { return; }   // keep the CSS gradient

/* ── Buffers ─────────────────────────────────────────────────────────── */
const quad = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, quad);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

const small = matchMedia("(max-width: 700px)").matches;
const DUST_N = small ? 110 : 240;
const dustData = new Float32Array(DUST_N * 4);
for (let i = 0; i < DUST_N; i++) dustData.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
const dustBuf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, dustBuf);
gl.bufferData(gl.ARRAY_BUFFER, dustData, gl.STATIC_DRAW);

const SEG = 96;                                    // points along each tracer
const ribbonData = new Float32Array(SEG * 2 * 4);
const ribbonBuf = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, ribbonBuf);
gl.bufferData(gl.ARRAY_BUFFER, ribbonData.byteLength, gl.DYNAMIC_DRAW);
const glowBuf = gl.createBuffer(), spriteBuf = gl.createBuffer();

/* ── Scene geometry (pixels, y down) ─────────────────────────────────── */
let W = 1, H = 1, dpr = 1, vp = [0, 0], f = 1;
const hero = canvas.closest(".hero");
const hud = document.getElementById("hud");
let G = hero && window.PARTEE_GOLFER || null;      // the golfer, or null to let shots fly on their own
const TEE = { x: -0.3, z: 4.2, eye: 1.1, ppm: 1, px: 0, py: 0 };   // the camera his frames were rendered with
if (G) hero.classList.add("has-golfer");           // makes room for him in the layout

/* Stand him on the line above the stats, in the space the copy leaves, then set the camera so the
   fairway's perspective agrees with his frames. Offsets ignore the entrance animations. */
function placeGolfer(wide){
  const box = el => { if (!el || !el.offsetWidth) return null; let x = 0, y = 0;
    for (let e = el; e && e !== hero; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
    return { l: x, t: y, r: x + el.offsetWidth, b: y + el.offsetHeight }; };
  const copy = box(hero.querySelector(".hero-copy")), stats = box(hero.querySelector(".stats")),
        grid = box(hero.querySelector(".hero-grid")), panel = box(hud);
  const left = wide ? copy.r : 0, right = wide ? grid.r : hero.offsetWidth;
  const top = Math.max(panel ? panel.b : 0, wide ? 0 : copy.b), ground = stats.t - (wide ? 26 : 34);
  const tall = Math.max(120, Math.min(430, (ground - top) * 0.92, (right - left) * 0.95));
  TEE.ppm = tall / 1.72 * dpr;
  TEE.px = (left + right) / 2 * dpr + 0.5 * TEE.ppm; TEE.py = ground * dpr;
  CAM_H = TEE.eye;
  vp = [TEE.px - TEE.x * TEE.ppm, TEE.py - CAM_H * TEE.ppm];
  f = TEE.z * TEE.ppm;
}
function resize(){
  dpr = Math.min(devicePixelRatio || 1, small ? 1.25 : 1.6);
  const r = canvas.getBoundingClientRect();
  W = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr));
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  const wide = r.width > 900;
  if (G) placeGolfer(wide);
  else { CAM_H = 1.7; vp = [W * (wide ? 0.7 : 0.55), H * (wide ? 0.64 : 0.62)]; f = H * 0.95; }
  gl.viewport(0, 0, W, H);
  if (!running) draw(stillTime);
}

const project = (X, Y, Z) => [vp[0] + f * X / Z, vp[1] - f * (Y - CAM_H) / Z];

/* A shot: launches near the camera, flies down the fairway with a gentle draw or fade. */
/* The readout beside the hero copy follows each shot (decorative). */
function announce(sh){
  if (!hud) return;
  const carry = Math.round(sh.yards || sh.D * 1.094), apex = Math.round(sh.yards ? sh.yards * 0.33 : sh.H * 3.281);
  const shape = Math.abs(sh.shape ?? sh.curve) < 5 ? "Straight" : (sh.shape ?? sh.curve) < 0 ? "Draw" : "Fade";
  const set = (k, v) => { const el = hud.querySelector(`[data-k="${k}"]`); if (el) el.textContent = v; };
  set("shape", shape);
  set("label", sh.mine ? "Your shot" : "Shot tracer");
  hud.classList.toggle("mine", !!sh.mine);
  if (reduceMotion) { set("carry", carry); set("apex", apex); return; }
  const t0 = performance.now();
  (function tick(now){
    const k = Math.min(1, (now - t0) / (sh.T * 1000)), e = 1 - Math.pow(1 - k, 3);
    set("carry", Math.round(carry * e)); set("apex", Math.round(apex * Math.min(1, e * 1.6)));
    if (k < 1) requestAnimationFrame(tick);
  })(t0);
}

function newShot(t0){
  if (G) {                                                               // off his tee, fanned out either side
    const D = 160 + Math.random() * 70, curve = (Math.random() - 0.5) * 36;
    const land = (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 20);
    return { t0, T: 3.2 + Math.random() * 0.8, X0: TEE.x, Z0: TEE.z, D, H: 12 + Math.random() * 7, aim: (land - TEE.x - curve) / D, curve };
  }
  const Z0 = Math.max(5, f * CAM_H / Math.max(40, H * 0.9 - vp[1]));    // tee near the bottom of the frame
  const right = Math.random() < 0.6;                                     // fan the shots out, never straight up
  const X0 = (right ? 1 : -1) * (1.1 + Math.random() * (right ? 2.3 : 1.2)) * (Z0 / 6);
  const D = 160 + Math.random() * 70;
  return {
    t0, T: 3.2 + Math.random() * 0.8, X0, Z0, D,
    H: 16 + Math.random() * 10,
    aim: (-X0 * 0.75 + (Math.random() - 0.5) * 10) / D,               // aim back toward the middle
    curve: (Math.random() - 0.5) * 36                                  // draw or fade
  };
}
/* Click or tap the hero: hit one toward that spot. Below the horizon it lands there;
   in the sky, the click sets how high it flies. */
function aimedShot(t, px, py){
  const sh = newShot(t);
  sh.mine = true;
  sh.curve *= 0.5;
  if (G && py > vp[1] + 4) {
    // From his tee the picture is all short grass, so land the ball on the click and let the
    // readout scale with how far up the fairway that is: driver numbers, not chip shots.
    const down = Math.min(0.94, (py - vp[1]) / (TEE.py - vp[1]));
    sh.D = Math.min(230, TEE.z / down - TEE.z);
    sh.yards = 265 - 190 * Math.pow(down, 1.5);
  } else if (py > vp[1] + 4) sh.D = Math.max(55, Math.min(260, CAM_H * f / (py - vp[1]) - sh.Z0));
  const landZ = sh.Z0 + sh.D, shape = sh.curve;
  if (sh.yards) sh.curve *= Math.min(1, landZ / 200);                    // same bend on screen, near or far
  if (py < vp[1] || sh.yards) {
    const crest = Math.max(py < vp[1] ? py : vp[1] - 1.1 * TEE.ppm, H * 0.08);
    // Highest point on screen rises with H: search for the H whose peak meets the click.
    const peak = h => { let m = Infinity; for (let i = 1; i < 40; i++) { const s = i / 40;
      m = Math.min(m, vp[1] - f * (h * Math.sin(Math.PI * Math.pow(s, 0.82)) - CAM_H) / (sh.Z0 + sh.D * s)); } return m; };
    let lo = G ? 0.5 : 6, hi = 60;
    for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (peak(mid) > crest) lo = mid; else hi = mid; }
    sh.H = lo;
  } else sh.H = Math.min(sh.H, 4 + sh.D * 0.12);
  sh.shape = shape;
  sh.aim = ((px - vp[0]) * landZ / f - sh.X0 - sh.curve) / sh.D;
  sh.T = sh.yards ? 1.6 + sh.yards / 160 : 1.7 + sh.D / 85;
  return sh;
}
const SKIP = "a,button,input,select,textarea,label,h1,.lede,.eyebrow,.stats,.hud";
if (hero && !reduceMotion) hero.addEventListener("click", e => {
  if (!running || e.target.closest(SKIP) || String(getSelection && getSelection())) return;
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * dpr, y = (e.clientY - r.top) * dpr, sh = aimedShot(clock, x, y);
  if (G) { mark = { x, y, t: clock }; swing(sh); } else launch(sh);
  nextShot = Math.max(nextShot, clock + 5);
});

function launch(sh){
  sh.t0 = clock; shots.push(sh); if (shots.length > 4) shots.shift();
  announce(sh);
}

/* ── The golfer ──────────────────────────────────────────────────────── */
/* Address → backswing → downswing → (the ball leaves here) → through → hold → back to address. */
const SECS = { back: 0.62, down: 0.19, thru: 0.3, hold: 1.25, ret: 0.55 };
const NEXT = { back: "down", down: "thru", thru: "hold", hold: "ret", ret: "idle" };
let sheet = null, tex = null, pose = "idle", poseT = 0, shotNow = null, shotNext = null, mark = null;

/* Before impact a new shot replaces the one he's about to hit; after it, he hits it next. */
function swing(sh){
  if (pose === "idle") { shotNow = sh; if (tex) { pose = "back"; poseT = 0; } }
  else if (pose === "back" || pose === "down") shotNow = sh;
  else shotNext = sh;
}
function stepGolfer(dt){
  if (!tex) return;
  if (pose === "idle" && (shotNow || shotNext)) { shotNow = shotNow || shotNext; shotNext = null; pose = "back"; poseT = 0; return; }
  poseT += dt;
  while (pose !== "idle") {
    const secs = pose === "hold" && shotNext ? 0.35 : SECS[pose];         // don't dawdle if one is waiting
    if (poseT < secs) break;
    poseT = pose === "hold" ? 0 : poseT - secs;
    if (pose === "down" && shotNow) { launch(shotNow); shotNow = null; }
    pose = NEXT[pose];
  }
}
function drawFrame(n, alpha){
  const [x, y, w, h, l, t] = sheet.frames[n], k = TEE.ppm / sheet.ppm;
  const x0 = (TEE.px + l * k) / W * 2 - 1, x1 = (TEE.px + (l + w) * k) / W * 2 - 1;
  const y0 = 1 - (TEE.py + t * k) / H * 2, y1 = 1 - (TEE.py + (t + h) * k) / H * 2;
  const u0 = x / sheet.w, u1 = (x + w) / sheet.w, v0 = y / sheet.h, v1 = (y + h) / sheet.h;
  gl.uniform1f(sprite.u.uAlpha, alpha);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([x0, y0, u0, v0, x1, y0, u1, v0, x0, y1, u0, v1, x1, y1, u1, v1]), gl.DYNAMIC_DRAW);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
}
function drawGolfer(still){
  if (!tex) return;
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(sprite.p);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.bindBuffer(gl.ARRAY_BUFFER, spriteBuf);
  gl.enableVertexAttribArray(sprite.a);
  gl.vertexAttribPointer(sprite.a, 4, gl.FLOAT, false, 0, 0);
  const name = still ? "hold" : pose, [first, count] = G.seg[name];
  let n, mix = 0;
  if (still) n = first + count - 1;
  else if (name === "idle") {                                             // a slow sway over the ball
    const p = (0.5 - 0.5 * Math.cos(poseT * 1.5)) * (count - 1); n = first + Math.min(count - 2, Math.floor(p)); mix = p - (n - first);
  } else n = first + Math.min(count - 1, Math.floor(poseT / (name === "hold" ? 0.3 : SECS[name]) * count));
  drawFrame(n, 1);
  if (mix > 0.01) drawFrame(n + 1, mix);
  if (G.balls[n]) drawFrame(sheet.frames.length - 1, G.balls[n]);
  gl.blendFunc(gl.ONE, gl.ONE);
}
/* A gold ring where the visitor asked for the ball, until it's struck. */
function drawMark(t){
  if (!mark) return;
  const age = t - mark.t, k = Math.min(1, age / 1.1);
  if (k >= 1) { mark = null; return; }
  gl.useProgram(glow.p);
  gl.uniform3fv(glow.u.uGold, GOLD); gl.uniform1f(glow.u.uRing, 1);
  gl.uniform1f(glow.u.uAlpha, 0.8 * (1 - k)); gl.uniform1f(glow.u.uSize, (18 + 26 * (1 - Math.pow(1 - k, 3))) * dpr);
  gl.bindBuffer(gl.ARRAY_BUFFER, glowBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([mark.x / W * 2 - 1, 1 - mark.y / H * 2]), gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(glow.a); gl.vertexAttribPointer(glow.a, 2, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.POINTS, 0, 1);
}
function noGolfer(){
  G = null; tex = null; pose = "idle"; if (shotNow) launch(shotNow); shotNow = shotNext = null;
  hero.classList.remove("has-golfer"); resize();
}
/* His frames load after everything else on the page has. */
function loadGolfer(){
  const max = gl.getParameter(gl.MAX_TEXTURE_SIZE), save = navigator.connection && navigator.connection.saveData;
  sheet = !save && !small && TEE.ppm > 150 && max >= Math.max(G.lg.w, G.lg.h) ? G.lg : G.sm;
  const img = new Image();
  img.onerror = noGolfer;
  img.onload = () => {
    if (gl.isContextLost()) return;
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    tex = t; poseT = 0; nextShot = clock + 1.2;
    if (!running) draw(stillTime);
  };
  img.src = sheet.src;
}

function shotPoint(s, sh){
  return [sh.X0 + sh.aim * sh.D * s + sh.curve * s * s, sh.H * Math.sin(Math.PI * Math.pow(s, 0.82)), sh.Z0 + sh.D * s];
}

function drawShot(sh, t){
  const u = (t - sh.t0) / sh.T;
  if (u <= 0) return;
  const sHead = Math.min(1, 1 - Math.pow(1 - Math.min(u, 1), 1.7));   // ball slows as it flies
  const fade = u < 1.25 ? 1 : Math.max(0, 1 - (u - 1.25) / 0.45);
  if (fade <= 0) return;

  const pts = [];
  for (let i = 0; i < SEG; i++) {
    const s = sHead * i / (SEG - 1), w = shotPoint(s, sh);
    pts.push({ p: project(w[0], w[1], w[2]), z: w[2] });
  }
  for (let i = 0; i < SEG; i++) {
    const a = pts[Math.max(0, i - 1)].p, b = pts[Math.min(SEG - 1, i + 1)].p;
    let tx = b[0] - a[0], ty = b[1] - a[1]; const len = Math.hypot(tx, ty) || 1; tx /= len; ty /= len;
    const half = Math.min(6 * dpr, Math.max(1.3 * dpr, f * 0.3 / pts[i].z)) / 2;
    const [x, y] = pts[i].p, along = i / (SEG - 1);
    for (const side of [-1, 1]) {
      const k = (i * 2 + (side + 1) / 2) * 4;
      ribbonData[k] = ((x - ty * half * side * 2.2) / W) * 2 - 1;     // widen for the soft falloff
      ribbonData[k + 1] = 1 - ((y + tx * half * side * 2.2) / H) * 2;
      ribbonData[k + 2] = along;
      ribbonData[k + 3] = side * 2.2;
    }
  }
  gl.useProgram(ribbon.p);
  gl.uniform3fv(ribbon.u.uGold, GOLD);
  gl.uniform1f(ribbon.u.uAlpha, fade * 0.9);
  gl.bindBuffer(gl.ARRAY_BUFFER, ribbonBuf);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, ribbonData);
  gl.enableVertexAttribArray(ribbon.a);
  gl.vertexAttribPointer(ribbon.a, 4, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, SEG * 2);

  // The ball itself while in flight, then a soft flare where it lands.
  const head = pts[SEG - 1];
  const inFlight = u < 1;
  const flare = inFlight ? 1 : Math.max(0, 1 - (u - 1) / 0.5);
  const size = (inFlight ? Math.min(44, Math.max(12, f * 1.6 / head.z)) : 22 + 36 * (1 - flare)) * dpr;
  gl.useProgram(glow.p);
  gl.uniform3fv(glow.u.uGold, GOLD);
  gl.uniform1f(glow.u.uRing, 0);
  gl.uniform1f(glow.u.uAlpha, (inFlight ? 0.95 : flare * 0.7) * fade);
  gl.uniform1f(glow.u.uSize, size);
  gl.bindBuffer(gl.ARRAY_BUFFER, glowBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([head.p[0] / W * 2 - 1, 1 - head.p[1] / H * 2]), gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(glow.a);
  gl.vertexAttribPointer(glow.a, 2, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.POINTS, 0, 1);
}

/* ── Pointer ─────────────────────────────────────────────────────────── */
const ptr = { x: 0, y: 0, tx: 0, ty: 0, on: 0, ton: 0 };
addEventListener("pointermove", e => {
  const r = canvas.getBoundingClientRect();
  ptr.tx = (e.clientX - r.left) * dpr; ptr.ty = (e.clientY - r.top) * dpr;
  ptr.ton = e.clientY < r.bottom ? 1 : 0;
}, { passive: true });
document.addEventListener("pointerleave", () => { ptr.ton = 0; });

/* ── Frame ───────────────────────────────────────────────────────────── */
let shots = [], nextShot = 0.6, running = false, visible = true, prevNow = 0, clock = 0;
const stillTime = 30;
const stillShot = { t0: 30 - 3.5 * 0.95, T: 3.5, X0: -2, Z0: 6, D: 200, H: 22, aim: 0.008, curve: 14 };

function draw(t){
  ptr.x += (ptr.tx - ptr.x) * 0.08; ptr.y += (ptr.ty - ptr.y) * 0.08; ptr.on += (ptr.ton - ptr.on) * 0.05;

  gl.disable(gl.BLEND);
  gl.useProgram(bg.p);
  gl.uniform2f(bg.u.uRes, W, H); gl.uniform1f(bg.u.uTime, t);
  gl.uniform2f(bg.u.uPtr, ptr.x, ptr.y); gl.uniform1f(bg.u.uPtrOn, ptr.on);
  gl.uniform2f(bg.u.uVP, vp[0], vp[1]); gl.uniform1f(bg.u.uF, f); gl.uniform1f(bg.u.uCamH, CAM_H);
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.enableVertexAttribArray(bg.a);
  gl.vertexAttribPointer(bg.a, 2, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);                    // light adds up, like a real tracer

  gl.useProgram(dust.p);
  gl.uniform1f(dust.u.uTime, t); gl.uniform1f(dust.u.uDpr, dpr); gl.uniform3fv(dust.u.uGold, GOLD);
  gl.uniform2f(dust.u.uPtrN, ptr.x / W - 0.5, ptr.y / H - 0.5);
  gl.bindBuffer(gl.ARRAY_BUFFER, dustBuf);
  gl.enableVertexAttribArray(dust.a);
  gl.vertexAttribPointer(dust.a, 4, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.POINTS, 0, DUST_N);

  if (!running) { drawShot(G ? { ...stillShot, X0: TEE.x, Z0: TEE.z } : stillShot, t); if (G) drawGolfer(true); return; }
  if (t > nextShot) {
    if (!G) { launch(newShot(t)); nextShot = t + 3.8 + Math.random() * 1.8; }
    else if (tex && pose === "idle") { swing(newShot(t)); nextShot = t + 5.2 + Math.random() * 1.8; }
  }
  shots = shots.filter(s => (t - s.t0) / s.T < 1.75);
  drawMark(t);
  shots.forEach(s => drawShot(s, t));
  if (G) drawGolfer(false);                        // he's nearer than the ball in flight
}

function loop(now){
  if (!running) return;
  const dt = prevNow ? Math.min(0.05, (now - prevNow) / 1000) : 1 / 60;  // a pause doesn't skip time
  clock += dt; prevNow = now;
  if (G) stepGolfer(dt);
  draw(clock);
  requestAnimationFrame(loop);
}
function setRunning(on){
  on = on && !reduceMotion && visible && !document.hidden;
  if (on === running) return;
  running = on;
  if (on) { prevNow = 0; requestAnimationFrame(loop); }
}

const sizes = new ResizeObserver(resize);
[canvas, ...(G ? hero.querySelectorAll(".hero-copy,.stats") : [])].forEach(el => sizes.observe(el));
new IntersectionObserver(([e]) => { visible = e.isIntersecting; setRunning(true); }).observe(canvas);
document.addEventListener("visibilitychange", () => setRunning(true));
canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); running = false; canvas.classList.remove("ready"); if (hero) hero.classList.remove("fx-on"); });

resize();
if (G) { if (document.readyState === "complete") loadGolfer(); else addEventListener("load", loadGolfer, { once: true }); }
if (reduceMotion) { draw(stillTime); announce(stillShot); } else setRunning(true);
requestAnimationFrame(() => { canvas.classList.add("ready"); if (hero) hero.classList.add("fx-on"); });
})();
