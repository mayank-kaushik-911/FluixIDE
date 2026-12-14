(function () {
  try { if (sessionStorage.getItem('fluix_notice_closed') === '1') return; } catch (e) {}

  var style = document.createElement('style');
  style.textContent = `
#notice-popup{position:fixed;inset:0;z-index:200;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.5);opacity:0;visibility:hidden;transition:opacity .25s,visibility .25s}
#notice-popup.on{opacity:1;visibility:visible}
.notice-card{position:relative;max-width:440px;width:100%;padding:28px 24px 22px;border:1px solid var(--line);border-radius:18px;background:#fff;color:var(--fg);font:400 15px/1.6 var(--sans);box-shadow:0 20px 60px rgba(0,0,0,.35);transform:translateY(10px) scale(.98);transition:transform .3s cubic-bezier(.2,.8,.2,1)}
#notice-popup.on .notice-card{transform:none}
@media(prefers-color-scheme:dark){:root:not([data-theme="light"]) .notice-card{background:#111}}
:root[data-theme="dark"] .notice-card{background:#111}
.notice-badge{display:inline-block;padding:3px 10px;border:1px solid var(--line);border-radius:999px;font:500 11px/1.6 var(--mono);letter-spacing:.06em;text-transform:uppercase;color:var(--mut)}
.notice-card h2{margin:14px 40px 8px 0;font:500 20px/1.3 var(--sans)}
.notice-card p{margin:0 0 10px;color:var(--mut)}
.notice-card .notice-sub{margin-bottom:0}
.notice-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:20px}
.notice-btn{flex:1 1 140px;padding:10px 16px;border:1px solid var(--line);border-radius:10px;background:transparent;color:var(--fg);font:500 14px/1.2 var(--sans);cursor:pointer}
.notice-btn:hover{background:var(--glow)}
.notice-btn.primary{background:var(--fg);color:var(--bg);border-color:var(--fg)}
.notice-btn.primary:hover{opacity:.88;background:var(--fg)}
.notice-x{position:absolute;top:10px;right:10px;width:36px;height:36px;border:0;border-radius:10px;background:transparent;color:var(--mut);font-size:24px;line-height:1;cursor:pointer}
.notice-x:hover{background:var(--glow);color:var(--fg)}
@media (prefers-reduced-motion:reduce){#notice-popup,.notice-card{transition:none}}
`;
  document.head.appendChild(style);

  var box = document.createElement('div');
  box.id = 'notice-popup';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-labelledby', 'notice-title');
  box.innerHTML = `
  <div class="notice-card">
    <button type="button" class="notice-x" id="notice-close" aria-label="Close">&times;</button>
    <span class="notice-badge">Early preview</span>
    <h2 id="notice-title">FluixIDE is still growing</h2>
    <p>Some features are still upcoming, and we are working hard to improve the UI. You may run into a few rough edges while we polish things.</p>
    <p class="notice-sub">Spotted a bug or have an idea? We would love to hear it.</p>
    <div class="notice-actions">
      <button type="button" class="notice-btn primary" id="notice-ok">Got it</button>
      <button type="button" class="notice-btn" id="notice-fb">Send feedback</button>
    </div>
  </div>`;
  document.body.appendChild(box);

  var x = document.getElementById('notice-close');
  var ok = document.getElementById('notice-ok');
  var fb = document.getElementById('notice-fb');

  function onKey(e) { if (e.key === 'Escape') close(); }
  function close() {
    box.classList.remove('on');
    document.removeEventListener('keydown', onKey);
    try { sessionStorage.setItem('fluix_notice_closed', '1'); } catch (e) {}
  }
  x.addEventListener('click', close);
  ok.addEventListener('click', close);
  fb.addEventListener('click', function () {
    var link = document.getElementById('fb-link');
    if (link) link.click();
    close();
  });
  box.addEventListener('click', function (e) { if (e.target === box) close(); });
  document.addEventListener('keydown', onKey);
  setTimeout(function () { box.classList.add('on'); ok.focus(); }, 600);
})();