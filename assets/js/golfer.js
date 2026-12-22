/* Taylor, the hero golfer: a small skinned-mesh renderer (plain WebGL 1, no libraries).
   He's drawn live on his own canvas, at the screen's full sharpness, from golfer-data.js (his model and
   one continuous baked move: address, swing, finish, back to address). tracer.js decides when he swings.
   Times (seconds) on that move: 0–0.17 sway at address, 1.05 top of the backswing, 1.25 impact,
   2.7 settled over the next ball, the same pose as 0. */
(() => {
"use strict";
const here = document.currentScript.src;
const beside = file => new URL(file, here).href;

/* The picture: metres around the ball, seen from 4.2 m behind it, 1.1 m up and 0.3 m to its right. */
const WIN = { l: -2.15, r: 1.25, b: -0.32, t: 2.75 }, CAM = { back: 4.2, up: 1.1, side: 0.3 };
const TURN = -14 * Math.PI / 180;                  // opened a little toward the camera
const MOVE = { sway: 0.17, top: 1.05, impact: 1.25, tee: 1.95, settled: 2.7, finish: 1.6 };

const COMMON = `precision highp float;
uniform mat4 uCam, uSun; varying vec3 vP, vN; varying vec4 vC; varying vec2 vUV;`;
const OUT = `vP = w; vN = n; gl_Position = (uPass > .5 ? uSun : uCam) * vec4(w, 1.);`;
const BODY_VS = `${COMMON}
attribute vec3 aP, aN; attribute vec2 aUV; attribute vec4 aJ, aW;
uniform vec4 uB[72]; uniform vec3 uMin, uSize; uniform float uPass;
void main(){
  vec4 p = vec4(uMin + aP * uSize, 1.), r0 = vec4(0.), r1 = vec4(0.), r2 = vec4(0.);
  for (int i = 0; i < 4; i++) { int j = int(aJ[i] + .5) * 3; float k = aW[i]; r0 += uB[j] * k; r1 += uB[j + 1] * k; r2 += uB[j + 2] * k; }
  vec3 w = vec3(dot(r0, p), dot(r1, p), dot(r2, p)), n = vec3(dot(r0.xyz, aN), dot(r1.xyz, aN), dot(r2.xyz, aN));
  vUV = aUV; vC = vec4(1., 1., 1., .28); ${OUT}
}`;
const PROP_VS = `${COMMON}
attribute vec3 aP, aN; attribute vec4 aC; uniform mat4 uM; uniform float uPass;
void main(){ vec3 w = (uM * vec4(aP * 2., 1.)).xyz, n = mat3(uM) * aN; vUV = vec2(0.); vC = aC; ${OUT} }`;
const GROUND_VS = `${COMMON}
attribute vec2 aQ; void main(){ vP = vec3(aQ.x, 0., aQ.y); vN = vec3(0., 1., 0.); vC = vec4(0.); vUV = vec2(0.); gl_Position = uCam * vec4(vP, 1.); }`;
const SHADOW = `uniform sampler2D uDepth;
float lit(vec2 uv, float z){ vec4 d = texture2D(uDepth, uv); return step(z, dot(d, vec4(1., 1./255., 1./65025., 1./16581375.))); }
float soft(vec2 uv, float z){ vec2 g = uv * 1024. - .5, i = floor(g), f = g - i; i = (i + .5) / 1024.; float e = 1./1024.;
  return mix(mix(lit(i, z), lit(i + vec2(e, 0.), z), f.x), mix(lit(i + vec2(0., e), z), lit(i + e, z), f.x), f.y); }`;
const LIT_FS = `${COMMON} ${SHADOW}
uniform sampler2D uTex; uniform float uTexOn, uAlpha; uniform vec3 uEye;
const vec3 KEY = vec3(-.583, .619, .528), RIM = vec3(.674, .505, -.539), RIM2 = vec3(.597, .398, .697);
vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
vec3 light(vec3 L, vec3 col, vec3 N, vec3 E, vec3 alb, float g){
  float nl = max(dot(N, L), 0.); vec3 h = normalize(L + E); float e = mix(6., 70., g);
  float s = pow(max(dot(N, h), 0.), e) * (e + 8.) / 8. * (.04 + .96 * pow(1. - max(dot(E, h), 0.), 5.));
  return col * nl * (alb + s * mix(.14, .6, smoothstep(.28, .5, g)));   // cloth and skin stay matte, the club shines
}
void main(){
  vec3 N = normalize(vN), E = normalize(uEye - vP);
  vec3 alb = uTexOn > .5 ? lin(texture2D(uTex, vUV).rgb) : vC.rgb;
  vec4 q = uSun * vec4(vP + N * .014, 1.); vec3 s = q.xyz * .5 + .5; float z = s.z - .0015, sh = 0.;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) sh += soft(s.xy + vec2(float(x), float(y)) * 1.6 / 1024., z);
  vec3 c = alb * mix(vec3(.025, .068, .037), vec3(.74, .82, .74), .5 + .5 * N.y) * .48;
  c += light(KEY, vec3(1., .87, .70) * .99, N, E, alb, vC.a) * sh / 9.;
  c += light(RIM, vec3(1., .75, .39) * 1.08, N, E, alb, vC.a) + light(RIM2, vec3(.52, .81, .62) * .51, N, E, alb, vC.a);
  gl_FragColor = vec4(pow(min(c, 1.), vec3(1. / 2.2)), 1.) * uAlpha;
}`;
const DEPTH_FS = `${COMMON}
void main(){ vec4 e = fract(gl_FragCoord.z * vec4(1., 255., 65025., 16581375.)); gl_FragColor = e - e.yzww * vec4(1./255., 1./255., 1./255., 0.); }`;
const GROUND_FS = `${COMMON} ${SHADOW} uniform float uEdge;
void main(){
  vec4 q = uSun * vec4(vP, 1.); vec3 s = q.xyz * .5 + .5; float z = s.z - .002, sh = 0.;
  for (int i = 0; i < 16; i++) { float a = float(i) * 2.4, r = sqrt((float(i) + .5) / 16.) * .02; sh += soft(s.xy + r * vec2(cos(a), sin(a)), z); }
  vec3 in3 = step(.03, s) * step(s, vec3(.97));                          // nothing beyond the light's reach
  gl_FragColor = vec4(0., 0., 0., (1. - sh / 16.) * .6 * smoothstep(uEdge, uEdge + .5, vP.z) * in3.x * in3.y * in3.z);
}`;

const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
const xform = (q, t, sy = 1) => { const [x, y, z, w] = q; return new Float32Array([
  1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w), 0,
  2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
  2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y), 0, t[0], t[1], t[2], 1]); };

function cameraMatrix(){                           // looks down +X; metres at the ball map straight to the window
  const { l, r, b, t } = WIN, D = CAM.back, n = 2, f = 8, W = r - l, H = t - b, B = -2 / (D * (1 / n - 1 / f)), A = 1 / D - B / f;
  const row = (span, eye, lo) => { const k = (2 * (eye - lo) / span - 1) / D; return [k, 2 / span, k * D - 2 * eye / span]; };
  const [xx, xz, xw] = row(W, CAM.side, l), [yx, yy, yw] = row(H, CAM.up, b);
  return new Float32Array([xx, yx, A, 1 / D, 0, yy, 0, 0, xz, 0, 0, 0, xw, yw, A * D + B, 1]);
}
function sunMatrix(){                              // orthographic, from the key light
  const L = [-.583, .619, .528], norm = v => { const k = Math.hypot(...v); return v.map(x => x / k); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const R = norm(cross([0, 1, 0], L)), U = cross(L, R), C = [0, .95, -.7], s = 1 / 1.75, d = 1 / 3, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return new Float32Array([R[0] * s, U[0] * s, -L[0] * d, 0, R[1] * s, U[1] * s, -L[1] * d, 0, R[2] * s, U[2] * s, -L[2] * d, 0, -dot(R, C) * s, -dot(U, C) * s, dot(L, C) * d, 1]);
}

function build(canvas, data, img){
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, depth: true, premultipliedAlpha: true, powerPreference: "low-power" });
  if (!gl) return null;
  const { meta } = data, NB = meta.bones, STRIDE = NB * 7 + 8;
  const program = (vs, fs, names) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    names.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name.replace("[0]", ""); u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  };
  const BA = ["aP", "aN", "aUV", "aJ", "aW"], PA = ["aP", "aN", "aC"];
  const body = program(BODY_VS, LIT_FS, BA), bodyD = program(BODY_VS, DEPTH_FS, BA), prop = program(PROP_VS, LIT_FS, PA), propD = program(PROP_VS, DEPTH_FS, PA), ground = program(GROUND_VS, GROUND_FS, ["aQ"]);

  const buffer = (d, type = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(type, b); gl.bufferData(type, d, gl.STATIC_DRAW); return b; };
  const vb = buffer(bytes(data.V)), cb = buffer(bytes(data.C)), qb = buffer(new Float32Array([-3, WIN.l - 1, 4, WIN.l - 1, -3, 3, 4, 3]));
  const ib = buffer(bytes(data.I), gl.ELEMENT_ARRAY_BUFFER), track = new Int16Array(bytes(data.T).buffer);

  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const depth = gl.createTexture(), fb = gl.createFramebuffer(), rb = gl.createRenderbuffer();
  gl.bindTexture(gl.TEXTURE_2D, depth); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1024, 1024, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, depth, 0);
  gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, 1024, 1024); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null;

  // The stage puts the ball at the origin and turns him about it.
  const c = Math.cos(TURN), s = Math.sin(TURN), [bx, , bz] = meta.tee;
  const STAGE = new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, -(c * bx + s * bz), 0, -(-s * bx + c * bz), 1]);
  const cam = cameraMatrix(), sun = sunMatrix(), rows = new Float32Array(NB * 12);

  /* One rigid part of the move at time t: rotation (slerp is overkill between frames 1/90 s apart) and position. */
  function part(k, t, extra){
    const x = Math.max(0, Math.min(meta.frames - 1.001, t * meta.fps)), i = Math.floor(x), a = x - i, o = i * STRIDE + k * 7, n = o + STRIDE;
    const v = j => track[o + j] + (track[n + j] - track[o + j]) * a, q = [v(0), v(1), v(2), v(3)], len = Math.hypot(...q);
    return { q: q.map(e => e / len), p: [v(4) / 8192, v(5) / 8192, v(6) / 8192], s: extra ? v(7) / 8192 : 1 };
  }
  function poseBody(t){
    for (let k = 0; k < NB; k++) {
      const { q, p } = part(k, t), b = meta.bind[k], m = xform(q, p);
      for (let r = 0; r < 3; r++) m[12 + r] -= m[r] * b[0] + m[4 + r] * b[1] + m[8 + r] * b[2];
      const w = mul(STAGE, m); for (let r = 0; r < 3; r++) for (let j = 0; j < 4; j++) rows[k * 12 + r * 4 + j] = w[j * 4 + r];
    }
  }
  const clubAt = t => { const { q, p, s } = part(NB, t, true); return mul(STAGE, xform(q, p, s)); };
  const attrib = (i, n, type, norm, stride, off) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, type, norm, stride, off); };
  const only = n => { for (let i = n; i < 5; i++) gl.disableVertexAttribArray(i); };
  function useProgram(P, pass){
    gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uCam, false, cam); gl.uniformMatrix4fv(P.u.uSun, false, sun); gl.uniform1f(P.u.uPass, pass);
    gl.uniform1i(P.u.uTex, 0); gl.uniform1i(P.u.uDepth, 1); gl.uniform1f(P.u.uAlpha, 1); gl.uniform3f(P.u.uEye, -CAM.back, CAM.up, CAM.side);
  }
  function drawBody(P, pass){
    useProgram(P, pass); gl.uniform1f(P.u.uTexOn, 1); gl.uniform4fv(P.u.uB, rows); gl.uniform3fv(P.u.uMin, meta.min); gl.uniform3fv(P.u.uSize, meta.max.map((v, i) => v - meta.min[i]));
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    attrib(0, 3, gl.UNSIGNED_SHORT, true, 24, 0); attrib(1, 3, gl.BYTE, true, 24, 12); attrib(2, 2, gl.UNSIGNED_SHORT, true, 24, 8); attrib(3, 4, gl.UNSIGNED_BYTE, false, 24, 16); attrib(4, 4, gl.UNSIGNED_BYTE, true, 24, 20);
    gl.drawElements(gl.TRIANGLES, meta.tris * 3, gl.UNSIGNED_SHORT, 0);
  }
  function startProps(P, pass){
    useProgram(P, pass); gl.uniform1f(P.u.uTexOn, 0); gl.bindBuffer(gl.ARRAY_BUFFER, cb); only(3);
    attrib(0, 3, gl.SHORT, true, 16, 0); attrib(1, 3, gl.BYTE, true, 16, 6); attrib(2, 4, gl.UNSIGNED_BYTE, true, 16, 9);
  }
  const drawProp = (P, m, first, count) => { gl.uniformMatrix4fv(P.u.uM, false, m); gl.drawArrays(gl.TRIANGLES, first, count); };
  const teed = k => { const [x, , z] = meta.tee; return mul(STAGE, new Float32Array([k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, x * (1 - k), 0, z * (1 - k), 1])); };
  const tip = m => [-m[4], -m[5], -m[6]];

  return {
    /* t: time on the move. ball: 0 (gone) to 1 (on the tee). blur: how much of the move the shutter sees, in seconds. */
    draw(t, ball, blur){
      if (gl.isContextLost()) return;
      poseBody(t);
      const club = clubAt(t), a = tip(club), b = tip(clubAt(Math.max(0, t - blur))), swept = Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b)))) * 57.3;
      const teeM = teed(Math.max(0.001, ball)), first = meta.clubVerts, count = meta.ballVerts + meta.teeVerts;
      gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.depthMask(true);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);

      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, 1024, 1024); gl.clearColor(1, 1, 1, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      drawBody(bodyD, 1); startProps(propD, 1);
      if (swept < 8) drawProp(propD, club, 0, meta.clubVerts);
      if (ball > 0) drawProp(propD, teeM, first, count);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depth); gl.activeTexture(gl.TEXTURE0);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.disable(gl.CULL_FACE);
      useProgram(ground, 0); gl.uniform1f(ground.u.uEdge, WIN.l + 0.1); gl.bindBuffer(gl.ARRAY_BUFFER, qb); only(1); attrib(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.enable(gl.CULL_FACE); gl.depthMask(true); gl.disable(gl.BLEND);
      drawBody(body, 0); startProps(prop, 0);
      if (ball > 0) drawProp(prop, teeM, first, count);
      if (swept < 3) drawProp(prop, club, 0, meta.clubVerts);
      else {                                       // a fast club smears into a fan, like a camera would see it
        const n = Math.min(28, Math.ceil(swept / 1.6)), solid = Math.max(0, 1 - (swept - 3) / 9), fan = Math.min(1, (swept - 3) / 6);
        gl.enable(gl.BLEND); gl.depthMask(false);
        for (let i = n; i >= 0; i--) { const k = i / n; gl.uniform1f(prop.u.uAlpha, Math.max(i ? 0 : solid, fan * Math.min(0.5, 2.6 / n) * (1 - 0.75 * k))); drawProp(prop, clubAt(Math.max(0, t - blur * k)), 0, meta.clubVerts); }
        gl.depthMask(true); gl.disable(gl.BLEND);
      }
    }
  };
}

window.PARTEE_GOLFER = {
  MOVE, CAM,
  /* Size his canvas (CSS pixels): ppm = pixels per metre, x/y = where the ball sits inside the hero. */
  place(canvas, ppm, x, y){
    const k = Math.min(devicePixelRatio || 1, 3), w = Math.round((WIN.r - WIN.l) * ppm * k), h = Math.round((WIN.t - WIN.b) * ppm * k);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    // land on whole device pixels, or the browser resamples him soft
    canvas.style.width = w / k + "px"; canvas.style.height = h / k + "px";
    canvas.style.left = Math.round((x + WIN.l * ppm) * k) / k + "px"; canvas.style.top = Math.round((y - WIN.t * ppm) * k) / k + "px";
  },
  load(canvas, done, fail){
    const img = new Image(), script = document.createElement("script");
    let left = 2; const go = () => { if (--left) return; let g = null; try { g = build(canvas, window.PARTEE_GOLFER_DATA, img); } catch (err) { console.warn("golfer:", err); } delete window.PARTEE_GOLFER_DATA; g ? done(g) : fail(); };
    let failed = false; const bad = () => { if (!failed) { failed = true; fail(); } };
    img.onload = script.onload = go; img.onerror = script.onerror = bad;
    canvas.addEventListener("webglcontextlost", bad);
    img.src = beside("../golfer.webp"); script.src = beside("golfer-data.js"); document.head.append(script);
  }
};
})();
