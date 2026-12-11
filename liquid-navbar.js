(function () {
  const PAD = 14;

  const NIMBUS_CSS = `
.nimbus-nav{--n-tint:rgba(255,255,255,.14);--n-fg:#0B132B;--n-fg-soft:rgba(11,19,43,.65);--n-rim:rgba(255,255,255,.7);
  position:relative;display:inline-flex;align-items:center;gap:2px;padding:3px 4px;border-radius:999px;isolation:isolate;
  font-family:ui-sans-serif,-apple-system,"SF Pro Text","Segoe UI",system-ui,sans-serif;-webkit-font-smoothing:antialiased;user-select:none;-webkit-tap-highlight-color:transparent;max-width:100%}
.nimbus-nav[data-tone="dark"]{--n-tint:rgba(10,18,40,.42);--n-fg:#F1F7FF;--n-fg-soft:rgba(241,247,255,.68);--n-rim:rgba(255,255,255,.32)}
.nimbus-glass{position:absolute;inset:0;border-radius:inherit;z-index:-2;overflow:hidden;background:var(--n-tint);
  -webkit-backdrop-filter:blur(10px) saturate(1.2) brightness(1.08);backdrop-filter:blur(10px) saturate(1.2) brightness(1.08);
  box-shadow:inset 0 1px 1px var(--n-rim),inset 0 0 0 1px rgba(255,255,255,.2),0 8px 20px -10px rgba(0,40,90,.45),0 2px 6px rgba(0,40,90,.1)}
.nimbus-nav[data-refract="on"] .nimbus-glass{-webkit-backdrop-filter:url(#nimbus-refract) blur(2px) saturate(1.2) brightness(1.08);backdrop-filter:url(#nimbus-refract) blur(2px) saturate(1.2) brightness(1.08)}
.nimbus-water{position:absolute;left:${-PAD}px;top:${-PAD}px;z-index:-1;pointer-events:none}
.nimbus-nav[data-gl="off"] .nimbus-water{display:none}
.nimbus-drop{display:none;position:absolute;top:3px;bottom:3px;left:0;border-radius:999px;z-index:-1;pointer-events:none;will-change:transform,width;
  background:radial-gradient(120% 140% at 30% 0%,rgba(255,255,255,.75),rgba(255,255,255,0) 55%),rgba(255,255,255,.38);
  box-shadow:inset 0 1px 1px rgba(255,255,255,.95),inset 0 -2px 6px rgba(0,162,255,.22),inset 0 0 0 1px rgba(255,255,255,.55),0 6px 16px -6px rgba(0,70,140,.45)}
.nimbus-nav[data-gl="off"] .nimbus-drop{display:block}
.nimbus-item{position:relative;z-index:1;display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 11px;border:0;border-radius:999px;background:none;color:var(--n-fg-soft);
  font-family:inherit;font-weight:500;font-size:12.5px;line-height:1;letter-spacing:-.01em;text-decoration:none;cursor:pointer;transition:color .25s;white-space:nowrap}
.nimbus-item:hover,.nimbus-item[aria-current="page"]{color:var(--n-fg)}
.nimbus-item:focus-visible{outline:2px solid #00A2FF;outline-offset:2px}
.nv-ico{position:relative;display:inline-flex;flex:none;align-items:center}
.nv-ico svg,.nv-ico i{transition:transform .45s cubic-bezier(.3,1.6,.5,1);font-size:13px}
.nimbus-item[aria-current="page"] .nv-ico svg,.nimbus-item[aria-current="page"] .nv-ico i{transform:translateY(-1px) scale(1.08)}
.nv-ico[data-fx="pop"] svg,.nv-ico[data-fx="pop"] i{animation:nvPop .5s cubic-bezier(.3,1.6,.5,1) both}
@keyframes nvPop{0%{transform:scale(.72)}60%{transform:scale(1.2)}100%{transform:translateY(-1px) scale(1.08)}}
.nimbus-close{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;margin-left:2px;border-radius:999px;opacity:.6;font-size:13px;line-height:1;transition:opacity .15s,background .15s}
.nimbus-close:hover{opacity:1;background:rgba(255,255,255,.18)}
@media (prefers-reduced-motion:reduce){.nv-ico svg,.nv-ico i{animation:none!important;transition:none}}
`;

  const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
  const FRAG = `precision highp float;
uniform vec2 uRes;uniform float uDpr;uniform float uTime;uniform vec4 uPill;
uniform vec4 uBlob[6];uniform float uSy[6];uniform vec4 uRip[6];uniform vec3 uMouse;uniform float uDark;uniform float uAmb;
float sdRB(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float sdCap(vec2 p,vec4 B,float sy){p-=B.xy;p.y/=sy;p.x=max(abs(p.x)-B.z,0.);return(length(p)-B.w)*min(1.,sy);}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float dropD(vec2 p){float d=1e4;for(int i=0;i<6;i++){if(uBlob[i].w>.5){d=smin(d,sdCap(p,uBlob[i],uSy[i]),13.);}}return d;}
float pillD(vec2 p){vec2 h=uPill.zw*.5;return sdRB(p-uPill.xy-h,h,h.y);}
float lens(float d,float w){float t=clamp(-d/w,0.,1.);return sqrt(1.-(1.-t)*(1.-t));}
float waves(vec2 p){float w=0.;
 for(int i=0;i<6;i++){vec4 R=uRip[i];if(R.w>0.){float x=length(p-R.xy)-R.z*240.;w+=R.w*exp(-R.z*1.7)*sin(x*.3)*exp(-x*x/700.);}}
 vec2 m=p-uMouse.xy;w+=uMouse.z*3.6*exp(-dot(m,m)/1000.);
 w+=uAmb*(sin(p.x*.05+uTime*1.2)*.45+sin(p.x*.13-uTime*.85+p.y*.2)*.25);return w;}
float H(vec2 p){float dp=pillD(p);return lens(dp,uPill.w*.36)*2.4+lens(dropD(p),11.)*7.5+waves(p)*smoothstep(0.,7.,-dp);}
float caus(vec2 p,float t){vec2 q=p;float c=0.;for(int i=0;i<3;i++){q+=vec2(sin(q.y*1.1+t),cos(q.x*1.3-t*.7))*.6;c+=1./(1.+16.*abs(sin(q.x)*sin(q.y)));}return c/3.;}
void main(){
 vec2 p=vec2(gl_FragCoord.x,uRes.y*uDpr-gl_FragCoord.y)/uDpr;
 float dp=pillD(p);float dd=dropD(p);
 float h0=H(p);vec3 n=normalize(vec3(h0-H(p+vec2(1.,0.)),h0-H(p+vec2(0.,1.)),1.));
 vec3 V=vec3(0.,0.,1.);
 float spec=pow(max(dot(reflect(-normalize(vec3(-.45,-.8,.85)),n),V),0.),70.);
 float spec2=pow(max(dot(reflect(-normalize(vec3(.6,.75,.7)),n),V),0.),22.)*.3;
 float fres=clamp((1.-n.z)*4.,0.,1.);
 vec3 irid=.5+.5*cos(6.2831*(vec3(0.,.33,.67)+fres*.85+p.x*.0028+uTime*.035));
 float pm=smoothstep(1.,-1.,dp);float dm=smoothstep(1.,-1.,dd)*smoothstep(1.,-2.,dp);
 float sh=smoothstep(9.,-9.,dropD(p-vec2(0.,5.)))*(1.-dm)*pm*(.11+.07*uDark);
 vec3 c=vec3(0.,.14,.36)*sh;float a=sh;
 float pa=clamp(pm*(fres*.5+spec*.9+spec2),0.,1.);
 c=mix(vec3(1.),irid,.5*fres)*pa+c*(1.-pa);a=pa+a*(1.-pa);
 float th=lens(dd,11.);
 float cs=caus((p+n.xy*th*18.)*.085,uTime*.9);
 vec3 tint=mix(vec3(.80,.95,1.),vec3(.55,.82,1.),uDark);
 float rim=dm*(1.-smoothstep(0.,8.,-dd));
 float cres=dm*smoothstep(.12,.55,dot(n.xy,normalize(vec2(.55,.85))))*smoothstep(0.,3.,-dd);
 float body=.5+.5*clamp(-n.y*3.,-1.,1.);
 float da=dm*(.26+.14*body)*(1.-.35*uDark);vec3 dc=mix(tint,vec3(1.),body*.6);
 float la=rim*.22;vec3 lc=mix(vec3(0.,.42,.78),vec3(.1,.55,.95),uDark);dc=lc*la+dc*da*(1.-la);da=la+da*(1.-la);
 la=clamp(cres*.7+smoothstep(.6,1.,cs)*.28*th*dm,0.,1.);dc=vec3(1.)*la+dc*(1.-la);da=la+da*(1.-la);
 la=clamp(dm*(spec*1.2+spec2*.5),0.,1.);dc=vec3(1.)*la+dc*(1.-la);da=la+da*(1.-la);
 la=dm*smoothstep(-2.,0.,dd)*.4;dc=mix(vec3(1.),irid,.35)*la+dc*(1.-la);da=la+da*(1.-la);
 c=dc+c*(1.-da);a=da+a*(1.-da);
 gl_FragColor=vec4(c,a);
}`;

  function initGL(canvas) {
    const gl = canvas.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) return null;
    const sh = (type, src) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const vs = sh(gl.VERTEX_SHADER, VERT);
    const fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return null;
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    gl.useProgram(p);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = {};
    for (const n of ["uRes", "uDpr", "uTime", "uPill", "uBlob", "uSy", "uRip", "uMouse", "uDark", "uAmb"]) {
      u[n] = gl.getUniformLocation(p, n);
    }
    return { gl, u };
  }

  function supportsRefraction() {
    if (typeof window === "undefined" || typeof CSS === "undefined") return false;
    const ua = navigator.userAgent;
    return /Chrome\/|Chromium\/|Edg\//.test(ua) && !/Firefox\//.test(ua) && !!CSS.supports?.("backdrop-filter", "url(#a)");
  }

  function fileIconSvg(name) {
    const ext = (name.split(".").pop() || "").toLowerCase();
    const color =
      ext === "py" ? "#3572A5" :
      ext === "js" || ext === "ts" ? "#f1e05a" :
      ext === "html" ? "#e34c26" :
      ext === "css" ? "#563d7c" :
      ext === "json" ? "#cbcb41" : "#7ee8ff";
    return `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5"/></svg>`;
  }

  function mountLiquidNavbar(container, opts = {}) {
    if (!container) return null;

    if (!document.getElementById("nimbus-nav-style")) {
      const styleTag = document.createElement("style");
      styleTag.id = "nimbus-nav-style";
      styleTag.textContent = NIMBUS_CSS;
      document.head.appendChild(styleTag);
    }

    if (!document.getElementById("nimbus-refract-svg")) {
      const svgWrap = document.createElement("div");
      svgWrap.id = "nimbus-refract-svg";
      svgWrap.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="nimbus-refract" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.006 0.02" numOctaves="2" seed="7" result="noise"/><feGaussianBlur in="noise" stdDeviation="2" result="soft"/><feDisplacementMap in="SourceGraphic" in2="soft" scale="60" xChannelSelector="R" yChannelSelector="G"/></filter></svg>`;
      document.body.appendChild(svgWrap);
    }

    let items = opts.items || [];
    let current = Math.max(0, opts.active ?? opts.defaultActive ?? 0);
    let tone = opts.tone || (document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark");
    const sound = opts.sound !== false;
    let onChange = opts.onChange || null;
    let onClose = opts.onClose || null;

    const s = {
      a: { x: 0, v: 0 },
      b: { x: 0, v: 0 },
      sy: { s: 1, v: 0 },
      lead: 0,
      lagFrom: 0,
      sats: [],
      rips: [],
      t: { x: 0, cy: 0, q: 0, r: 14 },
      q: 0,
      mouse: { x: 0, y: 0, s: 0, on: false },
      moving: false,
      split: false,
      ready: false,
      w: 0,
      h: 0,
      visible: true,
      reduce: !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
      raf: 0,
      last: 0,
      time: 0,
      glc: null,
      audio: null,
    };

    const nav = document.createElement("nav");
    nav.className = "nimbus-nav";
    nav.dataset.tone = tone;
    nav.dataset.gl = "on";
    nav.dataset.refract = supportsRefraction() ? "on" : "off";
    nav.setAttribute("aria-label", "Open files");

    const glass = document.createElement("span");
    glass.className = "nimbus-glass";
    glass.setAttribute("aria-hidden", "true");

    const canvas = document.createElement("canvas");
    canvas.className = "nimbus-water";
    canvas.setAttribute("aria-hidden", "true");

    const drop = document.createElement("span");
    drop.className = "nimbus-drop";
    drop.setAttribute("aria-hidden", "true");

    nav.append(glass, canvas, drop);
    container.innerHTML = "";
    container.appendChild(nav);

    s.glc = initGL(canvas);
    if (!s.glc) nav.dataset.gl = "off";

    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      s.glc = null;
      nav.dataset.gl = "off";
    });

    let itemEls = [];
    let iconEls = [];

    function draw() {
      const T = s.t;
      const sep = Math.abs(s.a.x - s.b.x);
      const thin = Math.min(sep / (2 * (s.q + T.r) || 1), 1);
      const r = T.r * (1 - 0.3 * thin);

      if (s.glc) {
        const { gl: g, u } = s.glc;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        g.viewport(0, 0, g.drawingBufferWidth, g.drawingBufferHeight);
        g.uniform2f(u.uRes, s.w + PAD * 2, s.h + PAD * 2);
        g.uniform1f(u.uDpr, dpr);
        g.uniform1f(u.uTime, s.time);
        g.uniform4f(u.uPill, PAD, PAD, s.w, s.h);
        const blobs = new Float32Array(24);
        const sy = new Float32Array(6).fill(1);
        const head = s.lead === 0 ? s.a : s.b;
        const tail = s.lead === 0 ? s.b : s.a;
        blobs.set(
          [
            head.x,
            T.cy,
            s.q * (1 - 0.25 * thin),
            T.r * (1 - 0.12 * thin),
            tail.x,
            T.cy,
            s.q * (1 - 0.8 * thin),
            T.r * (1 - 0.55 * thin),
          ],
          0
        );
        sy[0] = sy[1] = s.sy.s;
        s.sats.slice(0, 4).forEach((d, i) => blobs.set([d.x, d.y, 0, d.r], 8 + i * 4));
        g.uniform4fv(u.uBlob, blobs);
        g.uniform1fv(u.uSy, sy);
        const rips = new Float32Array(24);
        s.rips.slice(-6).forEach((p, i) => rips.set([p.x, p.y, p.age, p.amp], i * 4));
        g.uniform4fv(u.uRip, rips);
        g.uniform3f(u.uMouse, s.mouse.x, s.mouse.y, s.mouse.s);
        g.uniform1f(u.uDark, tone === "dark" ? 1 : 0);
        g.uniform1f(u.uAmb, s.reduce ? 0 : 1);
        g.clearColor(0, 0, 0, 0);
        g.clear(g.COLOR_BUFFER_BIT);
        g.drawArrays(g.TRIANGLES, 0, 3);
      } else {
        const left = Math.min(s.a.x, s.b.x) - s.q - r - PAD;
        const width = sep + 2 * (s.q + r);
        drop.style.width = `${width}px`;
        drop.style.transform = `translateX(${left}px) scaleY(${s.sy.s})`;
      }
    }

    function step(dt, now) {
      const T = s.t;
      s.time += dt;
      s.q += (T.q - s.q) * Math.min(1, dt * 12);
      const bodies = [s.a, s.b];
      let still = true;

      if (s.reduce) {
        s.a.x = s.b.x = T.x;
        s.a.v = s.b.v = 0;
        s.sy.s = 1;
        s.sats = [];
      } else {
        bodies.forEach((B, i) => {
          const lead = i === s.lead;
          const k = lead ? 210 : 72;
          const c = lead ? 25 : 13;
          const f = !lead && now < s.lagFrom ? 0.08 : 1;
          B.v += (k * (T.x - B.x) - c * B.v) * dt * f;
          B.x += B.v * dt;
          const lo = PAD + 3 + s.q + T.r - 3;
          const hi = PAD + s.w - 3 - s.q - T.r + 3;
          if (B.x < lo || B.x > hi) {
            s.sy.v -= Math.min(Math.abs(B.v), 900) * 0.0016;
            B.x = Math.max(lo, Math.min(hi, B.x));
            B.v *= -0.25;
          }
          if (Math.abs(T.x - B.x) > 0.3 || Math.abs(B.v) > 3) still = false;
        });

        const L = bodies[s.lead];
        const syT = 1 - 0.2 * Math.min(Math.abs(L.v) / 1500, 1);
        s.sy.v += (280 * (syT - s.sy.s) - 9 * s.sy.v) * dt;
        s.sy.s += s.sy.v * dt;
        if (Math.abs(s.sy.s - 1) > 0.002 || Math.abs(s.sy.v) > 0.02) still = false;

        const sep = Math.abs(s.a.x - s.b.x);
        const r = T.r * (1 - 0.3 * Math.min(sep / (2 * (T.q + T.r) || 1), 1));
        if (!s.split && s.moving && sep - 2 * T.q - 2 * r > -6) {
          s.split = true;
          const lo = bodies[1 - s.lead];
          const hi = bodies[s.lead];
          [0.3, 0.5, 0.72].forEach((t, j) => {
            s.sats.push({
              x: lo.x + (hi.x - lo.x) * t + (Math.random() - 0.5) * 6,
              y: T.cy + (Math.random() - 0.5) * 8,
              vx: (lo.v + hi.v) * 0.45,
              vy: (Math.random() - 0.5) * 50,
              r: 4 + Math.random() * 2.5 - j * 0.4,
              k: 70 + Math.random() * 90,
            });
          });
        }

        s.sats = s.sats.filter((d) => {
          d.vx += (d.k * (T.x - d.x) - 9 * d.vx) * dt;
          d.vy += (90 * (T.cy - d.y) - 7 * d.vy) * dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.x = Math.max(PAD + 6 + d.r, Math.min(PAD + s.w - 6 - d.r, d.x));
          d.y = Math.max(T.cy - T.r + d.r, Math.min(T.cy + T.r - d.r, d.y));
          if (Math.abs(T.x - d.x) < T.q + T.r * 0.5) d.r -= dt * 26;
          return d.r > 0.6;
        });
        if (s.sats.length) still = false;
      }

      if (s.moving && still) {
        s.moving = false;
        if (s.split || !s.reduce) s.rips.push({ x: T.x, y: T.cy, age: 0, amp: s.split ? 1.2 : 0.7 });
      }
      s.rips.forEach((p) => (p.age += dt));
      s.rips = s.rips.filter((p) => p.age < 2.4);
      const target = s.mouse.on ? 1 : 0;
      s.mouse.s += (target - s.mouse.s) * Math.min(1, dt * 7);
    }

    function loop() {
      if (s.raf) return;
      s.last = performance.now();
      const tick = (now) => {
        const dt = Math.min((now - s.last) / 1000, 1 / 30);
        s.last = now;
        step(dt, now);
        draw();
        const busy = s.moving || s.rips.length || s.sats.length || s.mouse.s > 0.01;
        if (s.visible && (!s.reduce || busy)) s.raf = requestAnimationFrame(tick);
        else s.raf = 0;
      };
      s.raf = requestAnimationFrame(tick);
    }

    function measure() {
      const el = itemEls[current];
      if (!nav || !el) return;
      s.w = nav.offsetWidth;
      s.h = nav.offsetHeight;
      const T = s.t;
      T.r = el.offsetHeight / 2;
      T.q = Math.max(0, el.offsetWidth / 2 - T.r);
      T.cy = PAD + el.offsetTop + el.offsetHeight / 2;
      const nx = PAD + el.offsetLeft + el.offsetWidth / 2;

      if (!s.ready) {
        s.a.x = s.b.x = nx;
        s.q = T.q;
        s.ready = true;
      } else if (Math.abs(nx - T.x) > 0.5) {
        s.lead = Math.abs(nx - s.a.x) <= Math.abs(nx - s.b.x) ? 0 : 1;
        s.lagFrom = performance.now() + 70;
        s.moving = true;
        s.split = false;
      }
      T.x = nx;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = s.w + PAD * 2;
      const Hh = s.h + PAD * 2;
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(Hh * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(Hh * dpr);
        canvas.style.width = `${W}px`;
        canvas.style.height = `${Hh}px`;
      }
      loop();
    }

    function plip() {
      if (!sound) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        const ctx = (s.audio ||= new AC());
        const t = ctx.currentTime;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(420 + Math.random() * 80, t);
        o.frequency.exponentialRampToValueAtTime(1500, t + 0.07);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.16, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        o.connect(g).connect(ctx.destination);
        o.start(t);
        o.stop(t + 0.18);
      } catch (_) {}
    }

    function local(clientX, clientY) {
      const r = nav.getBoundingClientRect();
      return { x: clientX - r.left + PAD, y: clientY - r.top + PAD };
    }

    function ripple(x, y, amp) {
      if (s.reduce) return;
      s.rips.push({ x, y, age: 0, amp });
      loop();
    }

    function select(i) {
      if (i < 0 || i >= items.length) return;
      plip();
      const prev = current;
      current = i;
      itemEls.forEach((el, idx) => {
        if (idx === current) el.setAttribute("aria-current", "page");
        else el.removeAttribute("aria-current");
      });
      const ico = iconEls[i];
      if (ico) {
        ico.dataset.fx = items[i]?.fx || "pop";
        setTimeout(() => {
          if (ico) delete ico.dataset.fx;
        }, 550);
      }
      measure();
      if (i !== prev && typeof onChange === "function") {
        onChange(i, items[i]);
      }
    }

    function renderItems(nextItems, nextActive) {
      items = (nextItems || []).map((it) =>
        typeof it === "string" ? { label: it, fx: "pop" } : { fx: "pop", ...it }
      );
      if (typeof nextActive === "number") {
        current = Math.max(0, Math.min(items.length - 1, nextActive));
      } else {
        current = Math.max(0, Math.min(items.length - 1, current));
      }

      itemEls.forEach((el) => el.remove());
      itemEls = [];
      iconEls = [];

      items.forEach((it, i) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "nimbus-item";
        btn.setAttribute("aria-label", it.label);
        if (i === current) btn.setAttribute("aria-current", "page");

        const ico = document.createElement("span");
        ico.className = "nv-ico";
        ico.innerHTML = it.icon || fileIconSvg(it.label);

        const lbl = document.createElement("span");
        lbl.className = "nimbus-label";
        lbl.textContent = it.label;

        btn.append(ico, lbl);

        if (it.closable !== false && typeof onClose === "function") {
          const closeBtn = document.createElement("span");
          closeBtn.className = "nimbus-close";
          closeBtn.title = `Close ${it.label}`;
          closeBtn.textContent = "×";
          closeBtn.addEventListener("click", (ev) => {
            ev.stopPropagation();
            onClose(i, it);
          });
          btn.appendChild(closeBtn);
        }

        btn.addEventListener("click", () => select(i));
        nav.appendChild(btn);
        itemEls.push(btn);
        iconEls.push(ico);
      });

      requestAnimationFrame(() => measure());
    }

    nav.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      if (!items.length) return;
      const n = (current + (e.key === "ArrowRight" ? 1 : -1) + items.length) % items.length;
      select(n);
      itemEls[n]?.focus();
    });

    nav.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return;
      const p = local(e.clientX, e.clientY);
      s.mouse.x = p.x;
      s.mouse.y = p.y;
      s.mouse.on = true;
      loop();
    });

    nav.addEventListener("pointerleave", () => {
      s.mouse.on = false;
      loop();
    });

    nav.addEventListener("pointerdown", (e) => {
      const p = local(e.clientX, e.clientY);
      ripple(p.x, p.y, 0.8);
    });

    let lastW = -1;
    const ro = new ResizeObserver(() => {
      const w = nav.offsetWidth || 0;
      if (w !== lastW) {
        lastW = w;
        s.ready = false;
        measure();
      }
    });
    ro.observe(nav);

    const io = new IntersectionObserver(([e]) => {
      s.visible = e.isIntersecting;
      if (s.visible) loop();
    });
    io.observe(nav);

    const mo = new MutationObserver(() => {
      const nextTone = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
      if (nextTone !== tone) {
        tone = nextTone;
        nav.dataset.tone = tone;
        loop();
      }
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });

    renderItems(items, current);

    return {
      update: (nextItems, nextActive, nextOpts = {}) => {
        if (nextOpts.onChange) onChange = nextOpts.onChange;
        if (nextOpts.onClose) onClose = nextOpts.onClose;
        renderItems(nextItems, nextActive);
      },
      setActive: (idx) => select(idx),
      setTone: (nextTone) => {
        tone = nextTone === "light" ? "light" : "dark";
        nav.dataset.tone = tone;
        loop();
      },
    };
  }

  window.mountLiquidNavbar = mountLiquidNavbar;
  window.LiquidNavbar = { mount: mountLiquidNavbar };
})();