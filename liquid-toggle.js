(function () {
  const NT_CSS = `
.nimbus-toggle{--t-tint:rgba(255,255,255,.18);--t-rim:rgba(255,255,255,.8);--t-ico-off:#E89A12;--t-ico-on:#0B132B;
  position:relative;display:inline-block;flex:none;padding:0;margin:0;border:0;background:none;border-radius:999px;cursor:pointer;isolation:isolate;
  vertical-align:middle;touch-action:pan-y;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;outline:none}
.nimbus-toggle[data-tone="dark"]{--t-tint:rgba(10,18,40,.32);--t-rim:rgba(255,255,255,.3);--t-ico-off:#FFC24A;--t-ico-on:#EAF4FF}
.nimbus-toggle:focus-visible{outline:2px solid #00A2FF;outline-offset:3px}
.nimbus-toggle:disabled{opacity:.45;cursor:not-allowed}
.nt-glass{position:absolute;inset:0;border-radius:inherit;z-index:-2;overflow:hidden;background:var(--t-tint);
  -webkit-backdrop-filter:blur(10px) saturate(1.2) brightness(1.06);backdrop-filter:blur(10px) saturate(1.2) brightness(1.06);
  box-shadow:inset 0 2px 5px rgba(0,40,90,.16),inset 0 -1px 1px var(--t-rim),inset 0 0 0 1px rgba(255,255,255,.24),0 1px 0 rgba(255,255,255,.45),0 10px 24px -14px rgba(0,40,90,.5)}
.nimbus-toggle[data-tone="dark"] .nt-glass{box-shadow:inset 0 2px 6px rgba(0,0,0,.35),inset 0 -1px 1px var(--t-rim),inset 0 0 0 1px rgba(255,255,255,.12),0 10px 24px -14px rgba(0,0,0,.7)}
.nt-water{position:absolute;z-index:-1;pointer-events:none}
.nimbus-toggle[data-gl="off"] .nt-water{display:none}
.nt-fill,.nt-knob{display:none;position:absolute;pointer-events:none;border-radius:999px;will-change:transform,width}
.nimbus-toggle[data-gl="off"] .nt-fill,.nimbus-toggle[data-gl="off"] .nt-knob{display:block}
.nt-fill{z-index:-1;left:2px;top:2px;bottom:2px;background:linear-gradient(180deg,#7EE8FF,#00A2FF);opacity:.85}
.nt-knob{z-index:0;left:0;background:radial-gradient(120% 140% at 30% 0%,rgba(255,255,255,.95),rgba(255,255,255,0) 60%),rgba(240,250,255,.82);
  box-shadow:inset 0 1px 1px #fff,inset 0 -2px 6px rgba(0,162,255,.25),inset 0 0 0 1px rgba(255,255,255,.6),0 4px 10px -3px rgba(0,60,130,.45)}
.nimbus-toggle[data-tone="dark"] .nt-knob{background:radial-gradient(120% 140% at 30% 0%,rgba(255,255,255,.55),rgba(255,255,255,0) 60%),rgba(120,180,240,.5);
  box-shadow:inset 0 1px 1px rgba(255,255,255,.7),inset 0 0 0 1px rgba(255,255,255,.35),0 4px 10px -3px rgba(0,0,0,.6)}
.nimbus-toggle[data-tone="dark"] .nt-fill{background:linear-gradient(180deg,#2EB8FF,#0060CC)}
.nt-icon{position:absolute;left:0;top:0;z-index:1;pointer-events:none;will-change:transform}
.nt-icon>span{position:absolute;inset:0;display:block}
.nt-icon>span:first-child{color:var(--t-ico-off)}
.nt-icon>span:last-child{color:var(--t-ico-on)}
`;

  const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;
  const FRAG = `precision highp float;
uniform vec2 uRes;uniform float uDpr;uniform float uS;uniform float uTime;uniform vec4 uPill;uniform vec4 uFill;
uniform vec4 uBlob[6];uniform float uSy[6];uniform vec4 uRip[6];uniform vec3 uMouse;uniform float uDark;uniform float uAmb;uniform float uK;
float sdRB(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float sdCap(vec2 p,vec4 B,float sy){p-=B.xy;p.y/=sy;p.x=max(abs(p.x)-B.z,0.);return(length(p)-B.w)*min(1.,sy);}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float dropD(vec2 p){float d=1e4;for(int i=0;i<6;i++){if(uBlob[i].w>.5){d=smin(d,sdCap(p,uBlob[i],uSy[i]),uK);}}return d;}
float pillD(vec2 p){vec2 h=uPill.zw*.5;return sdRB(p-uPill.xy-h,h,h.y);}
float fillD(vec2 p){float w=(sin(p.y*.3+uTime*5.)+.6*sin(p.y*.17-uTime*3.3))*uFill.y;float f=smin(p.x-uFill.x-w,dropD(p)+3.+(1.-uFill.z)*60.,9.);return max(pillD(p)+2.,f);}
float lens(float d,float w){float t=clamp(-d/w,0.,1.);return sqrt(1.-(1.-t)*(1.-t));}
float waves(vec2 p){float w=0.;
 for(int i=0;i<6;i++){vec4 R=uRip[i];if(R.w>0.){float x=length(p-R.xy)-R.z*240.;w+=R.w*exp(-R.z*1.7)*sin(x*.3)*exp(-x*x/700.);}}
 vec2 m=p-uMouse.xy;w+=uMouse.z*3.6*exp(-dot(m,m)/1000.);
 w+=uAmb*(sin(p.x*.05+uTime*1.2)*.45+sin(p.x*.13-uTime*.85+p.y*.2)*.25);return w;}
float H(vec2 p){float dp=pillD(p);return lens(dp,uPill.w*.36)*2.4+lens(fillD(p),9.)*2.2+lens(dropD(p),11.)*7.5+waves(p)*smoothstep(0.,7.,-dp);}
float caus(vec2 p,float t){vec2 q=p;float c=0.;for(int i=0;i<3;i++){q+=vec2(sin(q.y*1.1+t),cos(q.x*1.3-t*.7))*.6;c+=1./(1.+16.*abs(sin(q.x)*sin(q.y)));}return c/3.;}
void main(){
 vec2 p=vec2(gl_FragCoord.x,uRes.y*uDpr-gl_FragCoord.y)/uDpr/uS;
 float dp=pillD(p);float dd=dropD(p);float fd=fillD(p);
 float h0=H(p);vec3 n=normalize(vec3(h0-H(p+vec2(1.,0.)),h0-H(p+vec2(0.,1.)),1.));
 vec3 V=vec3(0.,0.,1.);
 float spec=pow(max(dot(reflect(-normalize(vec3(-.45,-.8,.85)),n),V),0.),70.);
 float spec2=pow(max(dot(reflect(-normalize(vec3(.6,.75,.7)),n),V),0.),22.)*.3;
 float fres=clamp((1.-n.z)*4.,0.,1.);
 vec3 irid=.5+.5*cos(6.2831*(vec3(0.,.33,.67)+fres*.85+p.x*.0028+uTime*.035));
 float pm=smoothstep(1.,-1.,dp);float dm=smoothstep(1.,-1.,dd)*smoothstep(1.,-2.,dp);
 float fm=smoothstep(1.,-1.,fd)*pm;
 float depth=clamp((p.y-uPill.y)/uPill.w,0.,1.);
 vec3 wc=mix(mix(vec3(.50,.93,1.),vec3(0.,.62,1.),depth),mix(vec3(.18,.72,1.),vec3(0.,.36,.80),depth),uDark);
 float cw=caus((p+n.xy*8.)*.09,uTime*.8);
 wc+=vec3(.75,.95,1.)*smoothstep(.55,1.,cw)*.32;
 wc=mix(wc,vec3(1.),fm*(1.-smoothstep(0.,2.5,-fd))*.7);
 float wa=fm*(.78+.1*uDark);
 vec3 c=wc*wa;float a=wa;
 float sh=smoothstep(9.,-9.,dropD(p-vec2(0.,5.)))*(1.-dm)*pm*(.2+.1*uDark);
 c=vec3(0.,.14,.36)*sh+c*(1.-sh);a=sh+a*(1.-sh);
 float pa=clamp(pm*(fres*.5+spec*.9+spec2),0.,1.);
 c=mix(vec3(1.),irid,.5*fres)*pa+c*(1.-pa);a=pa+a*(1.-pa);
 float th=lens(dd,11.);
 float cs=caus((p+n.xy*th*18.)*.085,uTime*.9);
 vec3 tint=mix(vec3(.86,.96,1.),vec3(.80,.92,1.),uDark);
 float rim=dm*(1.-smoothstep(0.,8.,-dd));
 float cres=dm*smoothstep(.12,.55,dot(n.xy,normalize(vec2(.55,.85))))*smoothstep(0.,3.,-dd);
 float body=.5+.5*clamp(-n.y*3.,-1.,1.);
 float da=dm*(mix(.62,.76,uDark)+.18*body);vec3 dc=mix(tint,vec3(1.),body*.6);
 float la=rim*.3;vec3 lc=mix(vec3(0.,.42,.78),vec3(.1,.55,.95),uDark);dc=lc*la+dc*da*(1.-la);da=la+da*(1.-la);
 la=clamp(cres*.7+smoothstep(.6,1.,cs)*.28*th*dm,0.,1.);dc=vec3(1.)*la+dc*(1.-la);da=la+da*(1.-la);
 la=clamp(dm*(spec*1.2+spec2*.5),0.,1.);dc=vec3(1.)*la+dc*(1.-la);da=la+da*(1.-la);
 la=dm*smoothstep(-2.,0.,dd)*.4;dc=mix(vec3(1.),irid,.35)*la+dc*(1.-la);da=la+da*(1.-la);
 c=dc+c*(1.-da);a=da+a*(1.-da);
 gl_FragColor=vec4(c,a);
}`;

  const SUN_SVG = `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2.1M12 19.1v2.1M2.8 12h2.1M19.1 12h2.1M5.5 5.5 7 7M17 17l1.5 1.5M5.5 18.5 7 17M17 7l1.5-1.5"/></svg>`;
  const MOON_SVG = `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.6A8.3 8.3 0 1 1 9.4 4a6.6 6.6 0 0 0 10.6 10.6Z"/></svg>`;

  function geometry(size) {
    const h = Math.max(20, Math.round(size));
    const w = Math.round(h * 2.1);
    const pad = h * 0.1;
    const r = h / 2 - pad;
    const PAD = Math.round(h * 0.45);
    return { w, h, pad, r, PAD, xOff: PAD + pad + r, xOn: PAD + w - pad - r, cy: PAD + h / 2, S: r / 21 };
  }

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
    const p = gl.createProgram();
    if (!vs || !fs || !p) return null;
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
    gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = {};
    for (const n of ["uRes", "uDpr", "uS", "uTime", "uPill", "uFill", "uBlob", "uSy", "uRip", "uMouse", "uDark", "uAmb", "uK"]) {
      u[n] = gl.getUniformLocation(p, n);
    }
    return { gl, u };
  }

  function mountLiquidToggle(slot, opts = {}) {
    if (!slot) return null;

    if (!document.getElementById("nimbus-toggle-style")) {
      const styleTag = document.createElement("style");
      styleTag.id = "nimbus-toggle-style";
      styleTag.textContent = NT_CSS;
      document.head.appendChild(styleTag);
    }

    const size = opts.size || 28;
    const sound = opts.sound !== false;
    let dark = opts.checked !== undefined ? !!opts.checked : document.documentElement.getAttribute("data-theme") !== "light";

    const G = geometry(size);
    const s = {
      a: { x: dark ? G.xOn : G.xOff, v: 0 },
      b: { x: dark ? G.xOn : G.xOff, v: 0 },
      lead: 0,
      lagUntil: 0,
      sy: { s: 1, v: 0 },
      q: 0,
      qT: 0,
      sats: [],
      rips: [],
      fill: { x: dark ? G.PAD + G.w + 6 : G.PAD - 6, v: 0 },
      on: dark,
      g: G,
      mouse: { x: 0, y: 0, s: 0, on: false },
      drag: { id: -1, startX: 0, grab: 0, moved: false, x: 0 },
      suppressClick: false,
      moving: false,
      split: false,
      visible: true,
      reduce: !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
      raf: 0,
      last: 0,
      time: 0,
      glc: null,
      audio: null,
    };

    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("role", "switch");
    btn.setAttribute("aria-checked", String(dark));
    btn.setAttribute("aria-label", opts.label || "Switch light and dark theme");
    btn.className = "nimbus-toggle";
    btn.dataset.tone = dark ? "dark" : "light";
    btn.dataset.gl = "on";
    btn.dataset.state = dark ? "on" : "off";
    btn.style.width = `${G.w}px`;
    btn.style.height = `${G.h}px`;

    const glass = document.createElement("span");
    glass.className = "nt-glass";
    glass.setAttribute("aria-hidden", "true");

    const canvas = document.createElement("canvas");
    canvas.className = "nt-water";
    canvas.setAttribute("aria-hidden", "true");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = G.w + G.PAD * 2;
    const Hh = G.h + G.PAD * 2;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(Hh * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${Hh}px`;
    canvas.style.left = canvas.style.top = `${-G.PAD}px`;

    const fillEl = document.createElement("span");
    fillEl.className = "nt-fill";
    fillEl.setAttribute("aria-hidden", "true");

    const knobEl = document.createElement("span");
    knobEl.className = "nt-knob";
    knobEl.setAttribute("aria-hidden", "true");

    const iconEl = document.createElement("span");
    iconEl.className = "nt-icon";
    iconEl.setAttribute("aria-hidden", "true");
    iconEl.innerHTML = `<span>${SUN_SVG}</span><span>${MOON_SVG}</span>`;

    btn.append(glass, canvas, fillEl, knobEl, iconEl);
    slot.innerHTML = "";
    slot.appendChild(btn);

    s.glc = initGL(canvas);
    if (!s.glc) btn.dataset.gl = "off";

    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      s.glc = null;
      btn.dataset.gl = "off";
    });

    function draw() {
      const head = s.lead === 0 ? s.a : s.b;
      const tail = s.lead === 0 ? s.b : s.a;
      const sep = Math.abs(head.x - tail.x);
      const thin = Math.min(sep / (1.7 * G.r), 1);

      if (s.glc) {
        const { gl: c, u } = s.glc;
        const S = G.S;
        const curDpr = Math.min(window.devicePixelRatio || 1, 2);
        c.viewport(0, 0, c.drawingBufferWidth, c.drawingBufferHeight);
        c.uniform2f(u.uRes, G.w + G.PAD * 2, G.h + G.PAD * 2);
        c.uniform1f(u.uDpr, curDpr);
        c.uniform1f(u.uS, S);
        c.uniform1f(u.uTime, s.time);
        c.uniform4f(u.uPill, G.PAD / S, G.PAD / S, G.w / S, G.h / S);
        const amp = s.reduce ? 0 : Math.min((Math.abs(s.fill.v) / S) * 0.004, 2.6) + 0.35;
        const fz = Math.max(0, Math.min(1, (s.fill.x - G.PAD) / G.w));
        c.uniform4f(u.uFill, s.fill.x / S, amp, fz, 0);
        const blobs = new Float32Array(24);
        const sy = new Float32Array(6).fill(1);
        blobs.set(
          [
            head.x / S,
            G.cy / S,
            (s.q * (1 - 0.25 * thin)) / S,
            (G.r * (1 - 0.12 * thin)) / S,
            tail.x / S,
            G.cy / S,
            (s.q * (1 - 0.8 * thin)) / S,
            (G.r * (1 - 0.55 * thin)) / S,
          ],
          0
        );
        sy[0] = sy[1] = s.sy.s;
        s.sats.slice(0, 4).forEach((d, i) => blobs.set([d.x / S, d.y / S, 0, d.r / S], 8 + i * 4));
        c.uniform4fv(u.uBlob, blobs);
        c.uniform1fv(u.uSy, sy);
        const rips = new Float32Array(24);
        s.rips.slice(-6).forEach((p, i) => rips.set([p.x / S, p.y / S, p.age, p.amp], i * 4));
        c.uniform4fv(u.uRip, rips);
        c.uniform3f(u.uMouse, s.mouse.x / S, s.mouse.y / S, s.mouse.s);
        c.uniform1f(u.uDark, s.on ? 1 : 0);
        c.uniform1f(u.uAmb, s.reduce ? 0 : 1);
        c.uniform1f(u.uK, 10);
        c.clearColor(0, 0, 0, 0);
        c.clear(c.COLOR_BUFFER_BIT);
        c.drawArrays(c.TRIANGLES, 0, 3);
      } else {
        const left = Math.min(head.x, tail.x) - s.q - G.r - G.PAD;
        knobEl.style.width = `${sep + 2 * (s.q + G.r)}px`;
        knobEl.style.top = `${G.pad}px`;
        knobEl.style.height = `${G.r * 2}px`;
        knobEl.style.transform = `translateX(${left}px) scaleY(${s.sy.s})`;
        fillEl.style.width = `${Math.max(0, Math.min(G.w - 4, s.fill.x - G.PAD - 2))}px`;
      }

      const cx = head.x * 0.7 + tail.x * 0.3;
      const t = Math.max(0, Math.min(1, (cx - G.xOff) / (G.xOn - G.xOff)));
      const box = G.r * 1.05;
      iconEl.style.width = iconEl.style.height = `${box}px`;
      const roll = (x) => (s.reduce ? 0 : ((cx - x) / G.r) * 57.3);
      iconEl.style.transform = `translate(${cx - G.PAD - box / 2}px,${G.cy - G.PAD - box / 2}px) scale(${s.sy.s * (1 + (s.q / G.r) * 0.25)},${1 / s.sy.s})`;
      const [off, on] = iconEl.children;
      const a = 1 - Math.max(0, Math.min(1, (t - 0.25) / 0.3));
      const b = Math.max(0, Math.min(1, (t - 0.5) / 0.3));
      if (off) {
        off.style.opacity = String(a);
        off.style.transform = `rotate(${roll(G.xOff)}deg) scale(${0.4 + 0.6 * a})`;
      }
      if (on) {
        on.style.opacity = String(b);
        on.style.transform = `rotate(${roll(G.xOn)}deg) scale(${0.4 + 0.6 * b})`;
      }
    }

    function step(dt, now) {
      const S = G.S;
      s.time += dt;
      s.q += (s.qT - s.q) * Math.min(1, dt * 14);
      const home = s.on ? G.xOn : G.xOff;
      const dragging = s.drag.id !== -1 && s.drag.moved;
      const hT = dragging ? s.drag.x : home;
      const bodies = [s.a, s.b];
      const fillT = s.on ? G.PAD + G.w + 6 : G.PAD - 6;
      let still = true;

      if (s.reduce) {
        s.a.x = s.b.x = hT;
        s.a.v = s.b.v = 0;
        s.sy.s = 1;
        s.sy.v = 0;
        s.sats = [];
        s.fill.x = fillT;
        s.fill.v = 0;
      } else {
        bodies.forEach((B, i) => {
          const lead = i === s.lead;
          const T = lead ? hT : dragging ? home + (hT - home) * 0.06 : home;
          const k = lead ? 260 : dragging ? 150 : 72;
          const c = lead ? 28 : 13;
          const f = !lead && now < s.lagUntil ? 0.06 : 1;
          B.v += (k * (T - B.x) - c * B.v) * dt * f;
          B.x += B.v * dt;
          const lo = G.xOff + s.q - 2;
          const hi = G.xOn - s.q + 2;
          if (B.x < lo || B.x > hi) {
            s.sy.v -= Math.min(Math.abs(B.v) / S, 900) * 0.0018;
            B.x = Math.max(lo, Math.min(hi, B.x));
            B.v *= -0.25;
          }
          if (Math.abs(T - B.x) > 0.3 || Math.abs(B.v) > 3) still = false;
        });

        const L = bodies[s.lead];
        const syT = 1 - 0.18 * Math.min(Math.abs(L.v) / S / 1500, 1);
        s.sy.v += (280 * (syT - s.sy.s) - 9 * s.sy.v) * dt;
        s.sy.s += s.sy.v * dt;
        if (Math.abs(s.sy.s - 1) > 0.002 || Math.abs(s.sy.v) > 0.02) still = false;

        const sep = Math.abs(s.a.x - s.b.x);
        if (!s.split && (s.moving || dragging) && sep > G.r * 1.6) {
          s.split = true;
          const lo = bodies[1 - s.lead];
          const hi = bodies[s.lead];
          [0.38, 0.62].forEach((t, j) => {
            s.sats.push({
              x: lo.x + (hi.x - lo.x) * t,
              y: G.cy + (Math.random() - 0.5) * G.r * 0.4,
              vx: (lo.v + hi.v) * 0.4,
              vy: (Math.random() - 0.5) * 50 * S,
              r: G.r * (0.36 - j * 0.06),
              k: 60 + Math.random() * 70,
            });
          });
        }

        const sink = bodies[s.lead].x;
        s.sats = s.sats.filter((d) => {
          d.vx += (d.k * (sink - d.x) - 9 * d.vx) * dt;
          d.vy += (90 * (G.cy - d.y) - 7 * d.vy) * dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.x = Math.max(G.xOff - G.r + d.r, Math.min(G.xOn + G.r - d.r, d.x));
          d.y = Math.max(G.cy - G.r + d.r, Math.min(G.cy + G.r - d.r, d.y));
          if (Math.abs(sink - d.x) < G.r * 0.55) d.r -= dt * 30 * S;
          return d.r > 0.6 * S;
        });
        if (s.sats.length) still = false;

        s.fill.v += (70 * (fillT - s.fill.x) - 12 * s.fill.v) * dt;
        s.fill.x += s.fill.v * dt;
        if (Math.abs(fillT - s.fill.x) > 0.3 || Math.abs(s.fill.v) > 2) still = false;
      }

      if (dragging) still = false;
      if (s.moving && still) {
        s.moving = false;
        if (!s.reduce) s.rips.push({ x: home, y: G.cy, age: 0, amp: s.split ? 1.1 : 0.6 });
      }
      s.rips.forEach((p) => (p.age += dt));
      s.rips = s.rips.filter((p) => p.age < 2.4);
      s.mouse.s += ((s.mouse.on ? 1 : 0) - s.mouse.s) * Math.min(1, dt * 7);
    }

    function loop() {
      if (s.raf) return;
      s.last = performance.now();
      const tick = (now) => {
        const dt = Math.min((now - s.last) / 1000, 1 / 30);
        s.last = now;
        step(dt, now);
        draw();
        const busy = s.moving || s.drag.id !== -1 || s.rips.length || s.sats.length || s.mouse.s > 0.01;
        if (s.visible && (!s.reduce || busy)) s.raf = requestAnimationFrame(tick);
        else s.raf = 0;
      };
      s.raf = requestAnimationFrame(tick);
    }

    function plip(up) {
      if (!sound) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        const ctx = (s.audio ||= new AC());
        const t = ctx.currentTime;
        const o = ctx.createOscillator();
        const gn = ctx.createGain();
        o.type = "sine";
        o.frequency.setValueAtTime(up ? 460 : 620, t);
        o.frequency.exponentialRampToValueAtTime(up ? 1500 : 380, t + 0.08);
        gn.gain.setValueAtTime(0.0001, t);
        gn.gain.exponentialRampToValueAtTime(0.15, t + 0.008);
        gn.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
        o.connect(gn).connect(ctx.destination);
        o.start(t);
        o.stop(t + 0.18);
      } catch (_) {}
    }

    function goTo(on, lag = true) {
      if (s.on === on) return;
      s.on = on;
      const target = on ? G.xOn : G.xOff;
      s.lead = Math.abs(target - s.a.x) >= Math.abs(target - s.b.x) ? 0 : 1;
      if (lag) s.lagUntil = performance.now() + 90;
      s.moving = true;
      s.split = false;
      btn.setAttribute("aria-checked", String(on));
      btn.dataset.tone = on ? "dark" : "light";
      btn.dataset.state = on ? "on" : "off";
      loop();
    }

    function commit(on) {
      if (s.on === on) return;
      goTo(on, s.drag.id === -1);
      plip(on);
      try {
        if (navigator.vibrate && s.drag.id !== -1) navigator.vibrate(8);
      } catch (_) {}
      if (typeof opts.onCheckedChange === "function") {
        opts.onCheckedChange(on);
      }
    }

    const localX = (clientX) => clientX - (btn.getBoundingClientRect().left ?? 0) + G.PAD;

    btn.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const x = localX(e.clientX);
      const head = s.lead === 0 ? s.a : s.b;
      s.drag = { id: e.pointerId, startX: x, grab: x - head.x, moved: false, x: head.x };
      s.suppressClick = false;
      s.qT = G.r * 0.32;
      if (!s.reduce) {
        s.sy.v -= 1.2;
        const r = btn.getBoundingClientRect();
        s.rips.push({ x, y: e.clientY - r.top + G.PAD, age: 0, amp: 0.7 });
      }
      try {
        btn.setPointerCapture(e.pointerId);
      } catch (_) {}
      loop();
    });

    btn.addEventListener("pointermove", (e) => {
      const r = btn.getBoundingClientRect();
      if (e.pointerType === "mouse") {
        s.mouse.x = e.clientX - r.left + G.PAD;
        s.mouse.y = e.clientY - r.top + G.PAD;
        s.mouse.on = true;
      }
      if (s.drag.id === e.pointerId) {
        const x = localX(e.clientX);
        if (!s.drag.moved && Math.abs(x - s.drag.startX) > 4) {
          s.drag.moved = true;
          s.suppressClick = true;
          s.lead = Math.abs(x - s.a.x) <= Math.abs(x - s.b.x) ? 0 : 1;
          s.lagUntil = 0;
          s.split = false;
          s.moving = true;
        }
        if (s.drag.moved) {
          s.drag.x = Math.max(G.xOff - G.r * 0.3, Math.min(G.xOn + G.r * 0.3, x - s.drag.grab));
          const t = (s.drag.x - G.xOff) / (G.xOn - G.xOff);
          if (!s.on && t > 0.68) {
            s.split = false;
            commit(true);
            s.rips.push({ x: G.xOn, y: G.cy, age: 0, amp: 0.9 });
          } else if (s.on && t < 0.32) {
            s.split = false;
            commit(false);
            s.rips.push({ x: G.xOff, y: G.cy, age: 0, amp: 0.9 });
          }
        }
      }
      loop();
    });

    const endDrag = (e) => {
      if (s.drag.id !== e.pointerId) return;
      s.drag.id = -1;
      s.qT = 0;
      s.moving = true;
      loop();
    };
    btn.addEventListener("pointerup", endDrag);
    btn.addEventListener("pointercancel", endDrag);
    btn.addEventListener("pointerleave", () => {
      s.mouse.on = false;
      loop();
    });

    btn.addEventListener("click", () => {
      if (s.suppressClick) {
        s.suppressClick = false;
        return;
      }
      commit(!s.on);
    });

    btn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        commit(e.key === "ArrowRight");
      }
    });

    const io = new IntersectionObserver(([entry]) => {
      s.visible = entry.isIntersecting;
      if (s.visible) loop();
    });
    io.observe(btn);

    draw();
    loop();

    return { setChecked: (val) => goTo(!!val) };
  }

  window.mountLiquidToggle = mountLiquidToggle;
  window.LiquidToggle = { mount: mountLiquidToggle };

  document.addEventListener("DOMContentLoaded", () => {
    const slot = document.getElementById("theme-toggle-slot");
    if (slot && !slot.hasChildNodes()) {
      let saved = null;
      try {
        saved = localStorage.getItem("fluix_theme") || localStorage.getItem("fluix-theme");
      } catch (_) {}
      const attr = document.documentElement.getAttribute("data-theme");
      const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;
      const isDark = saved ? saved === "dark" : attr ? attr === "dark" : !!prefersDark;

      document.documentElement.setAttribute("data-theme", isDark ? "dark" : "light");
      mountLiquidToggle(slot, {
        checked: isDark,
        size: 28,
        sound: true,
        onCheckedChange: (checked) => {
          const theme = checked ? "dark" : "light";
          document.documentElement.setAttribute("data-theme", theme);
          try {
            localStorage.setItem("fluix_theme", theme);
            localStorage.setItem("fluix-theme", theme);
          } catch (_) {}
          if (window.monaco?.editor) {
            window.monaco.editor.setTheme(checked ? "vs-dark" : "vs");
          }
        },
      });
    }
  });
})();