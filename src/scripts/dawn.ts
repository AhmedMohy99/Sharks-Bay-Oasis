// The sunrise opening (src/components/day/SunriseOpening.astro).
//
// Timeline (first visit, ~13.5 s). Progress p is driven through four deliberate stages, each
// with its own time window, joined by a smooth monotone curve (no jumps in speed):
//   0 – 3 s     Before dawn   p 0 → .12   night-graded photo, stars, a barely visible horizon;
//                                         the location fades in
//   3 – 6 s     First light   p .12 → .38 a glow opens under the horizon and widens along it;
//                                         the sky moves from navy into indigo and violet
//   6 – 10 s    Sunrise       p .38 → .80 coral, peach and gold; the sun's glow rises to its real
//                                         place and its light spreads across the sea and the resort;
//                                         the headline appears as daylight arrives (p .6, ~8 s)
//   10 – 13.5 s Morning       p .80 → 1   the photograph as taken (05:35); logo, text, calls to
//                                         action and the header arrive
// Returning visitors (seen in the last 30 days) get a 3.2 s version; a visitor coming back to the
// homepage in the same tab sees the final frame at once (set by the inline head script).
// Any wheel / touch / key / scroll / focus input fast-forwards; "Skip intro" ends it at once.
// Nothing is ever locked. Reduced motion: no timeline, final frame. Analytics: intro_start,
// intro_complete, intro_skip, hero_cta (through track(), so only with the visitor's consent).
import { track } from './analytics';

const FULL = 13500, QUICK = 3200, FF = 900;
// Stage keyframes as fractions of the duration → progress.
const KT = [0, 3 / 13.5, 6 / 13.5, 10 / 13.5, 1];
const KP = [0, 0.12, 0.38, 0.8, 1];
const TITLE_AT = 0.6;
const SEEN_KEY = 'sbo-dawn-seen';
const SUN_WIDE = [0.443, 0.1], SUN_TALL = [(0.443 - 0.2367) / 0.5333, 0.1];
const HZ = 0.122;
const CROP_TALL = [0.2367, 0, 0.5333, 1];

type Stage = 0 | 1 | 2 | 3;
const stageOf = (p: number): Stage => (p >= 0.8 ? 3 : p >= 0.38 ? 2 : p >= 0.12 ? 1 : 0);
const ease = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, x))); // sine in-out

// Monotone cubic (Fritsch–Carlson) through the stage keyframes, eased in at the start and out at the end.
const SLOPES = (() => {
  const n = KT.length, d = KT.slice(1).map((t, i) => (KP[i + 1] - KP[i]) / (t - KT[i]));
  const m = KT.map((_, i) => (i === 0 || i === n - 1 ? 0 : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])));
  return m;
})();
function timeline(x: number) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  let i = 0;
  while (x > KT[i + 1]) i++;
  const h = KT[i + 1] - KT[i], s = (x - KT[i]) / h, s2 = s * s, s3 = s2 * s;
  return (2 * s3 - 3 * s2 + 1) * KP[i] + (s3 - 2 * s2 + s) * h * SLOPES[i] + (-2 * s3 + 3 * s2) * KP[i + 1] + (s3 - s2) * h * SLOPES[i + 1];
}

export function initDawn() {
  const root = document.documentElement;
  const found = document.querySelector<HTMLElement>('[data-dawn]');
  if (!found) return;
  const sec: HTMLElement = found;
  const img = sec.querySelector<HTMLImageElement>('.dawn-media img')!;
  const canvas = sec.querySelector<HTMLCanvasElement>('.dawn-gl')!;
  const skipBtn = sec.querySelector<HTMLButtonElement>('[data-dawn-skip]');
  const lang = root.lang === 'ar' ? 'ar' : 'en';

  startClock(sec, lang);

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const playing = root.classList.contains('dawn-pre');
  // On a very slow load the CSS safety (8 s) has already shown the final frame: never take it away again.
  const late = performance.now() > 7800;
  if (reduce || !playing || late) { finishInstantly(); return; }

  let quick = root.classList.contains('dawn-quick');
  // This tab: no replay when the visitor comes back to the homepage. This browser: a short version for 30 days.
  try { sessionStorage.setItem('sbo-dawn', '1'); } catch { /* storage blocked */ }
  root.classList.remove('dawn-pre');
  root.classList.add('dawn-run');

  let p = 0, stage: Stage = 0, done = false, t0 = 0, dur = quick ? QUICK : FULL, titled = false;
  let ff: { from: number; at: number } | null = null;
  const gl = createGL(canvas, img, sec);
  // Touch devices draw the relight at ~30 fps (the CSS progress still updates every frame).
  const coarse = matchMedia('(pointer: coarse)').matches;
  let lastDraw = 0;

  // Centre the location block for the intro with transforms (see .dawn-meta in SunriseOpening.astro).
  const meta = sec.querySelector<HTMLElement>('.dawn-meta');
  const brand = sec.querySelector<HTMLElement>('.dawn-brand');
  const ui = sec.querySelector<HTMLElement>('.dawn-ui');
  const centreMeta = () => {
    if (!meta || !brand || !ui) return;
    const rows = [...meta.children] as HTMLElement[];
    sec.classList.add('dawn-measure');
    const m = meta.getBoundingClientRect(), b = brand.getBoundingClientRect(), u = ui.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(ui).rowGap) || 0;
    const rtl = root.dir === 'rtl';
    rows.forEach((r) => { const w = r.getBoundingClientRect().width; r.style.setProperty('--cx', `${((m.width - w) / 2) * (rtl ? -1 : 1)}px`); });
    meta.style.setProperty('--mx', `${u.left + u.width / 2 - (m.left + m.width / 2)}px`);
    meta.style.setProperty('--my', `${Math.max(0, (b.top - gap - m.top - m.height) / 2)}px`);
    sec.classList.remove('dawn-measure');
  };
  centreMeta();
  const onResize = () => { if (!done) centreMeta(); };
  addEventListener('resize', onResize);

  const set = (v: number) => {
    p = v;
    sec.style.setProperty('--p', v.toFixed(4));
    if (!titled && v >= TITLE_AT) { titled = true; sec.dataset.title = ''; }
    const s = stageOf(v);
    if (s !== stage) {
      stage = s;
      sec.dataset.stage = String(s);
      if (s === 3) root.classList.add('dawn-done');
    }
  };
  set(0);
  sec.dataset.stage = '0';
  track('intro_start', { item: quick ? 'quick' : 'full' });

  const frame = (now: number) => {
    if (!t0) t0 = now;
    let v: number;
    if (ff) v = ff.from + (1 - ff.from) * ease((now - ff.at) / FF);
    else v = timeline((now - t0) / dur);
    set(Math.min(1, v));
    if (!coarse || now - lastDraw > 30 || p >= 1) { lastDraw = now; gl?.draw(p, now / 1000); }
    if (p >= 1) return end();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  function end() {
    if (done) return;
    done = true;
    set(1);
    root.classList.remove('dawn-run');
    sec.style.removeProperty('--p');
    try { localStorage.setItem(SEEN_KEY, String(Date.now())); } catch { /* storage blocked */ }
    if (!ff) track('intro_complete', { item: quick ? 'quick' : 'full' });
    removeInputs();
    gl?.idle();
  }

  // Fast-forward on any intent to move on (never blocks the input itself).
  let reason = '';
  const forward = (why: string) => {
    if (done || ff) return;
    reason = why;
    ff = { from: p, at: performance.now() };
    track('intro_skip', { item: reason });
  };
  const onWheel = () => forward('scroll');
  const onTouch = () => forward('touch');
  const onKey = (e: KeyboardEvent) => { if (e.target === skipBtn) return; if (!e.metaKey && !e.ctrlKey && !e.altKey) forward('key'); };
  const onScroll = () => { if (scrollY > 8) forward('scroll'); };
  const onFocus = (e: FocusEvent) => { if (e.target !== skipBtn) forward('focus'); };
  addEventListener('wheel', onWheel, { passive: true });
  addEventListener('touchmove', onTouch, { passive: true });
  addEventListener('keydown', onKey);
  addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('focusin', onFocus);
  skipBtn?.addEventListener('click', () => {
    if (done) return;
    track('intro_skip', { item: 'button' });
    ff = { from: 1, at: performance.now() };
    set(1); gl?.draw(1, performance.now() / 1000); end();
    sec.querySelector<HTMLElement>('.dawn-ctas .btn')?.focus({ preventScroll: true });
  });
  function removeInputs() {
    removeEventListener('resize', onResize);
    removeEventListener('wheel', onWheel); removeEventListener('touchmove', onTouch); removeEventListener('keydown', onKey);
    removeEventListener('scroll', onScroll); document.removeEventListener('focusin', onFocus);
  }
  // A visitor arriving mid-page (anchor link, restored scroll) skips straight to the end.
  if (scrollY > innerHeight * 0.5 || location.hash) { quick = true; dur = 1; }

  function finishInstantly() {
    root.classList.remove('dawn-pre', 'dawn-run');
    root.classList.add('dawn-off', 'dawn-done');
    sec!.dataset.stage = '3';
    sec!.dataset.title = '';
    sec!.style.removeProperty('--p');
  }
}

/* ---------- Live local time in Sharm El Sheikh (Egypt time, Africa/Cairo incl. summer time) ---------- */
function startClock(sec: HTMLElement, lang: 'en' | 'ar') {
  const el = sec.querySelector<HTMLTimeElement>('[data-clock]');
  if (!el) return;
  let fmt: Intl.DateTimeFormat;
  try { fmt = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false }); }
  catch { el.closest('.dawn-clock')?.remove(); return; }
  const iso = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', minute: '2-digit', hour12: false });
  const tick = () => { const d = new Date(); el.textContent = fmt.format(d); el.dateTime = iso.format(d); };
  tick();
  setInterval(tick, 15_000);
}

/* ---------- WebGL relight of the real photograph ---------- */
const VERT = `attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}`;
const FRAG = `precision highp float;
varying vec2 v;
uniform sampler2D uImg,uMask;
uniform vec2 uRes,uImg2,uFocus,uSun;
uniform vec4 uCrop;
uniform float uP,uT,uHz,uMaskOk;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
vec2 cover(vec2 u){float ca=uRes.x/uRes.y,ia=uImg2.x/uImg2.y;vec2 s=ca>ia?vec2(1.,ia/ca):vec2(ca/ia,1.);return uFocus*(1.-s)+u*s;}
vec3 ramp3(float k,vec3 a,vec3 b,vec3 c,vec3 d){k=clamp(k,0.,1.)*3.;return k<1.?mix(a,b,k):k<2.?mix(b,c,k-1.):mix(c,d,k-2.);}
void main(){
  vec2 u=cover(v);
  vec4 m=uMaskOk>.5?texture2D(uMask,uCrop.xy+u*uCrop.zw):vec4(step(u.y,uHz),0.,0.,0.);
  float sky=m.r,sea=m.g,pool=m.b,p=uP,t=uT;
  vec2 w=vec2(n(u*vec2(38.,150.)+vec2(t*.12,t*.45))-.5,n(u*vec2(70.,95.)-vec2(t*.3,t*.2))-.5);
  vec2 uu=u+(pool*.0016+sea*.0009)*w;
  vec3 c=texture2D(uImg,uu).rgb;
  float asp=uImg2.x/uImg2.y;
  vec2 d=(u-uSun)*vec2(asp,1.);
  float dist=length(d*vec2(1.,1.7));
  // light front: from the sun across the sea, then down over the resort
  float front=p*2.05-.62-dist+(n(u*5.+3.)-.5)*.14;
  float lit=smoothstep(0.,.42,front);
  float amb=smoothstep(.1,.6,p);
  float lum=dot(c,vec3(.299,.587,.114));
  vec3 night=lum*vec3(.13,.18,.36)*.6+vec3(.006,.01,.026);
  vec3 blue=mix(night,c*vec3(.5,.56,.82)*.62,amb);
  vec3 col=mix(blue,c,lit);
  // sky through the dawn colours, handing back to the real sky
  float y=clamp(u.y/uHz,0.,1.);
  vec3 zen=ramp3(p/.8,vec3(.01,.016,.05),vec3(.03,.05,.14),vec3(.11,.09,.26),vec3(.36,.24,.42));
  vec3 hor=ramp3(p/.85,vec3(.04,.06,.16),vec3(.36,.2,.36),vec3(.96,.46,.36),vec3(1.,.74,.5));
  vec3 sk=mix(zen,hor,pow(y,1.5));
  float give=smoothstep(.66,.97,p);
  col=mix(col,mix(sk,c,give),sky);
  // stars, fading with first light
  vec2 g=floor(u*uRes/2.2);float st=step(.9965,h(g))*(1.-smoothstep(.12,.42,p))*(.6+.4*sin(t*2.+h(g+7.)*6.28));
  col+=sky*st*.9;
  // before dawn: a cool, barely visible horizon line that hands over to the warm one
  col+=vec3(.22,.3,.55)*exp(-pow(abs(u.y-uHz)*uImg2.y*.006,2.))*(.04+.12*smoothstep(0.,.12,p))*(1.-smoothstep(.2,.45,p));
  // the sun's glow rises from under the horizon to the sun's real place and opens up as it climbs
  float rise=smoothstep(.12,.75,p);
  vec2 ds=(u-uSun-vec2(0.,(1.-rise)*.05))*vec2(asp,1.);
  float ds2=dot(ds*vec2(1.,1.7),ds*vec2(1.,1.7));
  float bell=smoothstep(.12,.5,p)*(1.-smoothstep(.74,1.,p));
  vec3 warm=mix(vec3(1.,.42,.22),vec3(1.,.78,.5),smoothstep(.3,.8,p));
  col+=warm*exp(-ds2*mix(150.,30.,smoothstep(.12,.7,p)))*bell*.95;
  // atmospheric depth: a broad, faint warmth over the sky and sea around the sun
  col+=warm*exp(-ds2*5.)*bell*.16*(sky+sea*.7+.15);
  // the horizon band widens outward from the sun along the sea line
  float reach=.06+.85*smoothstep(.1,.62,p);
  col+=warm*exp(-pow(abs(u.y-uHz)*uImg2.y*.004,2.))*smoothstep(.1,.3,p)*(1.-smoothstep(.55,.9,p))*.45*(1.-smoothstep(reach*.3,reach,abs(u.x-uSun.x)*asp));
  float path=exp(-abs(d.x)*14.)*sea*(.55+.45*n(vec2(u.x*90.,u.y*400.-t*1.2)));
  col+=warm*path*(bell*.6+.06*smoothstep(.8,1.,p));
  col+=(h(v*uRes+fract(t))-.5)/255.*1.5;
  gl_FragColor=vec4(col,1.);
}`;

function createGL(canvas: HTMLCanvasElement, img: HTMLImageElement, sec: HTMLElement) {
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  if (saveData) return null;
  const ctx = canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, powerPreference: 'low-power' });
  if (!ctx) return null;
  const gl: WebGLRenderingContext = ctx;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const dpr = Math.min(devicePixelRatio || 1, coarse ? 1 : 1.25);
  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
  if (!vs || !fs) return null;
  const prog = gl.createProgram()!;
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = (n: string) => gl.getUniformLocation(prog, n);
  const tex = (unit: number) => { const tx = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return tx; };
  const tImg = tex(0), tMask = tex(1);
  gl.uniform1i(U('uImg'), 0); gl.uniform1i(U('uMask'), 1);

  let ready = false, maskOk = false, tall = false, lastP = 0, idleRaf = 0, visible = true;
  const resize = () => {
    const w = Math.max(1, Math.round(canvas.clientWidth * dpr)), h = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  };
  const upload = () => {
    tall = img.naturalWidth < img.naturalHeight;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tImg);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    const focus = tall ? [0.4, 0.5] : [0.44, 0];
    const sun = tall ? SUN_TALL : SUN_WIDE;
    gl.uniform2f(U('uImg2'), img.naturalWidth, img.naturalHeight);
    gl.uniform2f(U('uFocus'), focus[0], focus[1]);
    gl.uniform2f(U('uSun'), sun[0], sun[1]);
    gl.uniform4fv(U('uCrop'), tall ? CROP_TALL : [0, 0, 1, 1]);
    gl.uniform1f(U('uHz'), HZ);
    ready = true;
    resize();
    sec.classList.add('has-gl');
    draw(lastP, performance.now() / 1000);
  };
  // The photograph the <picture> chose (same file, so no extra download).
  const go = () => { if (img.complete && img.naturalWidth) upload(); else img.addEventListener('load', upload, { once: true }); };
  img.decode?.().then(go, go) ?? go();
  const mask = new Image();
  mask.decoding = 'async';
  mask.onload = () => { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tMask); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask); maskOk = true; };
  mask.src = '/dawn/mask.png';
  addEventListener('resize', () => { if (ready) { resize(); draw(lastP, performance.now() / 1000); } });

  function draw(p: number, t: number) {
    lastP = p;
    if (!ready) return;
    gl.uniform2f(U('uRes'), canvas.width, canvas.height);
    gl.uniform1f(U('uP'), p); gl.uniform1f(U('uT'), t); gl.uniform1f(U('uMaskOk'), maskOk ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  // After the intro: the water keeps moving while the opening is on screen (30 fps, desktop only).
  // On touch devices the final frame is the photograph itself, so the canvas steps aside.
  function idle() {
    if (coarse) { sec.classList.remove('has-gl'); return; }
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) loop(); }).observe(sec);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) loop(); });
    let last = 0;
    function loop() {
      cancelAnimationFrame(idleRaf);
      const f = (now: number) => {
        if (!visible || document.hidden) return;
        if (now - last > 33) { last = now; draw(1, now / 1000); }
        idleRaf = requestAnimationFrame(f);
      };
      idleRaf = requestAnimationFrame(f);
    }
    loop();
  }
  return { draw, idle };
}
