const NimbusIcons = {
  html: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#e34c26" stroke-width="2"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`,
  css: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#38bdf8" stroke-width="2"><path d="M4 3h16l-1.5 16.5L12 21l-6.5-1.5L4 3z"/></svg>`,
  js: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#facc15" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M10 9v6a2 2 0 0 1-2 2"/><path d="M14 15c.5.7 1.2 1 2 1 1.1 0 2-.7 2-1.7 0-2.3-4-1.3-4-3.6 0-1 .9-1.7 2-1.7.8 0 1.4.3 1.8.8"/></svg>`,
  md: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#a78bfa" stroke-width="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 15V9l2.5 3L12 9v6"/><path d="M16 9v6m-2-2 2 2 2-2"/></svg>`,
  file: `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`,
};

function mountLiquidNavbar(container, options = {}) {
  if (!container) return { setTone() {}, setItems() {}, setActive() {} };

  let items = Array.isArray(options.items) ? options.items : [];
  let activeIndex = options.defaultActive || 0;
  let tone = options.tone || "dark";

  const nav = document.createElement("div");
  nav.style.cssText = `
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 3px;
    border-radius: 10px;
    background: var(--bg-elevated);
    border: 1px solid var(--border-color);
  `;

  const indicator = document.createElement("div");
  indicator.style.cssText = `
    position: absolute;
    top: 3px;
    bottom: 3px;
    left: 3px;
    border-radius: 7px;
    background: var(--bg-main);
    border: 1px solid var(--border-color);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.22);
    transition: transform 0.26s cubic-bezier(0.34, 1.4, 0.64, 1), width 0.26s ease;
    pointer-events: none;
  `;

  container.innerHTML = "";
  container.appendChild(nav);

  function moveIndicator() {
    const buttons = nav.querySelectorAll(".liquid-nav-item");
    const target = buttons[activeIndex];
    if (!target) {
      indicator.style.opacity = "0";
      return;
    }
    indicator.style.opacity = "1";
    indicator.style.width = `${target.offsetWidth}px`;
    indicator.style.transform = `translateX(${target.offsetLeft - 3}px)`;
  }

  function render() {
    nav.innerHTML = "";
    nav.appendChild(indicator);

    items.forEach((item, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "liquid-nav-item";
      const isActive = idx === activeIndex;
      btn.style.cssText = `
        position: relative;
        z-index: 1;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        padding: 5px 11px;
        border: none;
        border-radius: 7px;
        background: transparent;
        color: ${isActive ? "var(--text-primary)" : "var(--text-muted)"};
        font-size: 12px;
        font-weight: ${isActive ? "600" : "500"};
        cursor: pointer;
        white-space: nowrap;
        transition: color 0.18s ease;
      `;
      btn.innerHTML = `${item.icon || ""}<span>${item.label}</span>`;
      btn.onclick = () => {
        activeIndex = idx;
        render();
        if (typeof options.onChange === "function") {
          options.onChange(idx, item);
        }
      };
      nav.appendChild(btn);
    });

    requestAnimationFrame(moveIndicator);
  }

  render();

  return {
    setTone(nextTone) {
      tone = nextTone;
      render();
    },
    setItems(nextItems, nextActive = 0) {
      items = Array.isArray(nextItems) ? nextItems : [];
      activeIndex = Math.max(0, Math.min(nextActive, items.length - 1));
      render();
    },
    setActive(nextIndex, silent = false) {
      activeIndex = Math.max(0, Math.min(nextIndex, items.length - 1));
      render();
      if (!silent && typeof options.onChange === "function" && items[activeIndex]) {
        options.onChange(activeIndex, items[activeIndex]);
      }
    },
  };
}
