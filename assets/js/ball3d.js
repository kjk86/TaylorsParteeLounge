/* Taylor's Partee Lounge: the logo ball in "The bag", in 3D.
   One full-canvas pass ray-traces a sphere. Dimples are baked once into a height texture
   (Fibonacci-spaced cups), the ParTee logo is printed on the front, studio lighting with a
   warm gold rim. Drag to spin; it drifts on its own otherwise. Plain WebGL 1.
   Falls back to the flat image without WebGL; holds still for reduced motion. */
(() => {
"use strict";

const canvas = document.getElementById("ball3d");
if (!canvas) return;
const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false });
if (!gl) return;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const PREC = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;
const VS = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;

/* Dimple height map, equirectangular. Each texel finds its nearest dimple centre. */
const BAKE_FS = PREC + `uniform vec2 uSize;
void main(){
  vec2 uv = gl_FragCoord.xy / uSize;
  float lon = (uv.x - .5) * 6.2831853, lat = (uv.y - .5) * 3.1415927;
  vec3 d = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
  float best = -1.;
  for (int i = 0; i < 380; i++) {
    float fi = float(i), y = 1. - (fi + .5) / 380. * 2., r = sqrt(1. - y * y), ph = fi * 2.3999632;
    best = max(best, dot(d, vec3(cos(ph) * r, y, sin(ph) * r)));
  }
  float x = acos(clamp(best, -1., 1.)) / .084;
  gl_FragColor = vec4(x < 1. ? 1. - x * x : 0., 0., 0., 1.);
}`;

const BALL_FS = PREC + `uniform vec2 uRes; uniform mat3 uM; uniform sampler2D uH; uniform sampler2D uLogo; uniform float uLogoOn;
const float R = .8;                                   // ball radius, as a share of half the canvas height
float depthAt(vec3 o){
  vec2 uv = vec2(atan(o.z, o.x) / 6.2831853 + .5, asin(clamp(o.y, -1., 1.)) / 3.1415927 + .5);
  return texture2D(uH, uv).r;
}
void main(){
  vec2 q = (gl_FragCoord.xy - .5 * uRes) / (.5 * uRes.y);
  vec2 p = q / R;
  float r2 = dot(p, p), px = 2. / (R * uRes.y);

  // Contact shadow on the "table" below the ball.
  vec2 s = vec2(q.x / .62, (q.y + .9) / .075);
  float shadow = exp(-dot(s, s) * 1.3) * .55;

  if (r2 > 1. + px * 3.) { gl_FragColor = vec4(0., 0., 0., shadow); return; }
  vec3 n = vec3(p, sqrt(max(0., 1. - r2)));
  vec3 o = uM * n;                                    // view → ball space

  // Dimples: bend the normal into each cup.
  float e = .008, h0 = depthAt(o);
  vec3 t1 = normalize(cross(abs(o.y) > .99 ? vec3(1, 0, 0) : vec3(0, 1, 0), o)), t2 = cross(o, t1);
  float k = .011 / e;
  vec3 no = normalize(o + k * ((depthAt(normalize(o + t1 * e)) - h0) * t1 + (depthAt(normalize(o + t2 * e)) - h0) * t2));
  vec3 nv = vec3(dot(uM[0], no), dot(uM[1], no), dot(uM[2], no)); // ball → view

  // Base: warm white, a touch darker in the cups.
  vec3 col = vec3(.965, .96, .945) * (1. - h0 * .12);

  // The logo, printed on the front.
  if (uLogoOn > .5 && o.z > 0.) {
    vec4 L = texture2D(uLogo, vec2(o.x, -o.y) / 1.32 + .5);
    float a = L.a * smoothstep(.25, .55, o.z) * (1. - h0 * .25);
    col = mix(col, L.rgb, a);
  }

  // Studio light: soft key from the upper left, cool fill, gold rim from behind.
  vec3 V = vec3(0, 0, 1), key = normalize(vec3(-.55, .65, .55)), fill = normalize(vec3(.7, -.15, .5));
  float dif = max(dot(nv, key), 0.) * .78 + max(dot(nv, fill), 0.) * .18;
  vec3 amb = mix(vec3(.26, .29, .27), vec3(.44, .43, .41), nv.y * .5 + .5);
  vec3 c = col * (amb + dif * vec3(1., .97, .92));
  c += pow(max(dot(nv, normalize(key + V)), 0.), 70.) * .55;
  c += pow(max(dot(nv, normalize(fill + V)), 0.), 40.) * .08;
  c += vec3(.95, .76, .45) * pow(1. - max(nv.z, 0.), 3.) * .45 * smoothstep(-.4, .6, nv.x * .6 - nv.y * .2 + .3);

  float a = smoothstep(1. + px, 1. - px, sqrt(r2));
  gl_FragColor = vec4(c * a, a) + vec4(0., 0., 0., shadow) * (1. - a);
}`;

function program(fs){
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}
let bake, ball;
try { bake = program(BAKE_FS); ball = program(BALL_FS); } catch (err) { return; }

const quad = gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER, quad);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
function fullscreen(p){
  const a = gl.getAttribLocation(p, "p");
  gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
function texture(w, h, data){
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  if (data) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, data);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, data ? gl.CLAMP_TO_EDGE : gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

/* Bake the dimples once. */
const HW = 1024, HH = 512;
const heightTex = texture(HW, HH);
const fb = gl.createFramebuffer();
gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, heightTex, 0);
gl.viewport(0, 0, HW, HH);
gl.useProgram(bake);
gl.uniform2f(gl.getUniformLocation(bake, "uSize"), HW, HH);
fullscreen(bake);
gl.bindFramebuffer(gl.FRAMEBUFFER, null);

/* The logo decal (same origin, so it can be used as a texture). */
let logoTex = null;
const logo = new Image();
logo.onload = () => { try { logoTex = texture(0, 0, logo); request(); } catch (err) { logoTex = null; } };
logo.src = canvas.dataset.logo || "assets/ball-decal.webp";

const U = n => gl.getUniformLocation(ball, n);
const uRes = U("uRes"), uM = U("uM"), uH = U("uH"), uLogo = U("uLogo"), uLogoOn = U("uLogoOn");

/* Size */
let W = 1, H = 1;
function resize(){
  const r = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
  W = Math.max(1, Math.round(r.width * dpr)); H = Math.max(1, Math.round(r.height * dpr));
  if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  request();
}

/* Spin: drifts on its own, follows a drag, coasts back to the drift. */
const DRIFT = reduceMotion ? 0 : 0.45;
let yaw = -0.35, pitch = 0.12, vYaw = DRIFT, vPitch = 0, dragging = false, lastX = 0, lastY = 0, lastT = 0;
canvas.addEventListener("pointerdown", e => {
  dragging = true; lastX = e.clientX; lastY = e.clientY; lastT = performance.now();
  canvas.setPointerCapture(e.pointerId); canvas.classList.add("grabbing"); request();
});
canvas.addEventListener("pointermove", e => {
  if (!dragging) return;
  const now = performance.now(), dt = Math.max(8, now - lastT) / 1000;
  const dx = (e.clientX - lastX) * 0.012, dy = (e.clientY - lastY) * 0.012;
  yaw += dx; pitch = Math.max(-0.9, Math.min(0.9, pitch + dy));
  vYaw = dx / dt; vPitch = dy / dt;
  lastX = e.clientX; lastY = e.clientY; lastT = now; request();
});
const release = () => { dragging = false; canvas.classList.remove("grabbing"); request(); };
canvas.addEventListener("pointerup", release);
canvas.addEventListener("pointercancel", release);
canvas.addEventListener("keydown", e => {        // arrow keys spin it too
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") { vYaw += e.key === "ArrowLeft" ? -3 : 3; e.preventDefault(); request(); }
});

function matrix(){
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch);
  // R = Rx(pitch) · Ry(yaw), row-major. Uploaded as-is, GLSL reads it as Rᵀ: view → ball space.
  return new Float32Array([
    cy,            0,   sy,
    sx * sy,       cx, -sx * cy,
    -cx * sy,      sx,  cx * cy
  ]);
}

function draw(){
  gl.viewport(0, 0, W, H);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.useProgram(ball);
  gl.uniform2f(uRes, W, H);
  gl.uniformMatrix3fv(uM, false, matrix());
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, heightTex); gl.uniform1i(uH, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, logoTex || heightTex); gl.uniform1i(uLogo, 1);
  gl.uniform1f(uLogoOn, logoTex ? 1 : 0);
  fullscreen(ball);
}

let visible = true, pending = false, prev = 0;
function frame(now){
  pending = false;
  const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 1 / 60; prev = now;
  if (!dragging) {
    vYaw += (DRIFT - vYaw) * Math.min(1, dt * 1.6);
    vPitch *= Math.pow(0.04, dt);
    yaw += vYaw * dt;
    pitch += vPitch * dt;
    pitch += (0.12 - pitch) * Math.min(1, dt * 1.2);
    pitch = Math.max(-0.9, Math.min(0.9, pitch));
  }
  draw();
  const settling = Math.abs(vYaw - DRIFT) > 0.01 || Math.abs(vPitch) > 0.01 || Math.abs(pitch - 0.12) > 0.005;
  if (visible && !document.hidden && (dragging || DRIFT || settling)) request(); else prev = 0;
}
function request(){ if (!pending) { pending = true; requestAnimationFrame(frame); } }

new ResizeObserver(resize).observe(canvas);
new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) request(); }).observe(canvas);
document.addEventListener("visibilitychange", () => { if (!document.hidden) request(); });
canvas.addEventListener("webglcontextlost", e => { e.preventDefault(); canvas.closest(".bag")?.classList.remove("ball-on"); });

resize();
canvas.closest(".bag")?.classList.add("ball-on");
})();
