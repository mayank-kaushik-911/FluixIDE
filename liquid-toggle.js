const NimbusToggleIcons = {
  sun: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>`,
  moon: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
};

function mountLiquidToggle(container, options = {}) {
  if (!container) return { setTone() {}, setChecked() {} };

  let checked = Boolean(options.checked);
  let tone = options.tone || "dark";
  const height = options.size || 24;
  const width = Math.round(height * 1.9);
  const knobSize = height - 6;
  const icons = options.icons || {};

  function playClick() {
    if (!options.sound) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(checked ? 620 : 480, ctx.currentTime);
      gain.gain.setValueAtTime(0.03, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.045);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.05);
    } catch {}
  }

  const btn = document.createElement("button");
  btn.type = "button";
  btn.setAttribute("role", "switch");
  btn.setAttribute("aria-label", "Toggle theme");
  btn.style.cssText = `
    position: relative;
    width: ${width}px;
    height: ${height}px;
    border-radius: 999px;
    border: 1px solid var(--border-color);
    background: var(--bg-elevated);
    cursor: pointer;
    padding: 0;
    display: inline-flex;
    align-items: center;
    transition: background 0.25s ease, border-color 0.25s ease;
    outline: none;
    flex-shrink: 0;
  `;

  const knob = document.createElement("span");
  knob.style.cssText = `
    position: absolute;
    top: 2px;
    left: 2px;
    width: ${knobSize}px;
    height: ${knobSize}px;
    border-radius: 50%;
    background: var(--accent);
    color: var(--btn-primary-fg);
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
    transition: transform 0.28s cubic-bezier(0.34, 1.56, 0.64, 1), background 0.25s ease;
  `;

  btn.appendChild(knob);
  container.innerHTML = "";
  container.appendChild(btn);

  function render() {
    const travel = width - knobSize - 6;
    btn.setAttribute("aria-checked", String(checked));
    knob.style.transform = `translateX(${checked ? travel : 0}px)`;
    knob.innerHTML = checked ? icons.on || "" : icons.off || "";
    btn.style.borderColor = tone === "dark" ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.16)";
  }

  btn.addEventListener("click", () => {
    checked = !checked;
    render();
    playClick();
    if (typeof options.onCheckedChange === "function") {
      options.onCheckedChange(checked);
    }
  });

  render();

  return {
    setTone(nextTone) {
      tone = nextTone;
      render();
    },
    setChecked(nextChecked) {
      checked = Boolean(nextChecked);
      render();
    },
  };
}
