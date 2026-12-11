const AI_PROXY_URL = "https://fluix-ai-proxy.mayankaushik911.workers.dev";

let workspaceFiles = {};
let activeFile = null;
let editor = null;
let ideToggle = null;
let fileLiquidNav = null;
let currentSyncCode = new URLSearchParams(window.location.search).get("code") || FluixCloud.generateSyncCode();
let dirtyFiles = new Set();
let gitCommits = [];
let gitStaged = new Set();
let activeSidebarTab = "explorer";

const isPhoneViewport = () => window.innerWidth <= 768;
const isTabletViewport = () => window.innerWidth <= 1024;

function scheduleEditorLayout() {
  if (!editor) return;
  requestAnimationFrame(() => editor.layout());
}

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("fluix_theme", theme);
  if (ideToggle) ideToggle.setTone(theme);
  if (fileLiquidNav) fileLiquidNav.setTone(theme);
  if (window.monaco && editor) {
    monaco.editor.setTheme(theme === "dark" ? "vs-dark" : "vs");
  }
}

const initialSavedTheme = localStorage.getItem("fluix_theme") || "dark";
applyTheme(initialSavedTheme);

ideToggle = mountLiquidToggle(document.getElementById("theme-toggle-slot"), {
  checked: initialSavedTheme === "dark",
  tone: initialSavedTheme,
  size: 24,
  sound: true,
  icons: { off: NimbusToggleIcons.sun, on: NimbusToggleIcons.moon },
  onCheckedChange: (isDark) => applyTheme(isDark ? "dark" : "light"),
});

const EXTENSION_LANG_MAP = {
  html: "html",
  htm: "html",
  css: "css",
  scss: "scss",
  sass: "scss",
  less: "less",
  js: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "javascript",
  ts: "typescript",
  tsx: "typescript",
  json: "json",
  jsonc: "json",
  py: "python",
  pyw: "python",
  java: "java",
  c: "c",
  h: "c",
  cpp: "cpp",
  cc: "cpp",
  cxx: "cpp",
  hpp: "cpp",
  hh: "cpp",
  cs: "csharp",
  go: "go",
  rs: "rust",
  rb: "ruby",
  php: "php",
  swift: "swift",
  kt: "kotlin",
  kts: "kotlin",
  dart: "dart",
  lua: "lua",
  r: "r",
  sql: "sql",
  sh: "shell",
  bash: "shell",
  zsh: "shell",
  ps1: "powershell",
  bat: "bat",
  cmd: "bat",
  yaml: "yaml",
  yml: "yaml",
  toml: "ini",
  ini: "ini",
  conf: "ini",
  env: "ini",
  xml: "xml",
  svg: "xml",
  md: "markdown",
  mdx: "markdown",
  graphql: "graphql",
  gql: "graphql",
  sol: "solidity",
  proto: "protobuf",
  pl: "perl",
  pm: "perl",
  m: "objective-c",
  mm: "objective-c",
  scala: "scala",
  clj: "clojure",
  cljs: "clojure",
  ex: "elixir",
  exs: "elixir",
  hs: "haskell",
  fs: "fsharp",
  fsx: "fsharp",
  vb: "vb",
  pas: "pascal",
  asm: "asm",
  s: "asm",
  vue: "html",
  svelte: "html",
  astro: "html",
};

const DEFAULT_FILENAME_BY_LANG = {
  html: "index.html",
  css: "style.css",
  scss: "style.scss",
  js: "app.js",
  javascript: "app.js",
  jsx: "App.jsx",
  ts: "app.ts",
  typescript: "app.ts",
  tsx: "App.tsx",
  py: "main.py",
  python: "main.py",
  java: "Main.java",
  c: "main.c",
  cpp: "main.cpp",
  csharp: "Program.cs",
  cs: "Program.cs",
  go: "main.go",
  rust: "main.rs",
  rs: "main.rs",
  ruby: "main.rb",
  rb: "main.rb",
  php: "index.php",
  swift: "main.swift",
  kotlin: "Main.kt",
  kt: "Main.kt",
  dart: "main.dart",
  sql: "query.sql",
  sh: "script.sh",
  bash: "script.sh",
  json: "data.json",
  yaml: "config.yaml",
  yml: "config.yml",
  md: "README.md",
  markdown: "README.md",
};

function detectLanguage(filename) {
  if (!filename) return "plaintext";
  const base = filename.split("/").pop();
  const lower = base.toLowerCase();
  if (lower === "dockerfile") return "dockerfile";
  if (lower === "makefile") return "makefile";

  const ext = lower.includes(".") ? lower.split(".").pop() : "";
  if (EXTENSION_LANG_MAP[ext]) return EXTENSION_LANG_MAP[ext];

  if (window.monaco && monaco.languages) {
    const registered = monaco.languages.getLanguages();
    const match = registered.find(
      (lang) =>
        (Array.isArray(lang.extensions) && lang.extensions.includes(`.${ext}`)) ||
        (Array.isArray(lang.filenames) && lang.filenames.some((fn) => fn.toLowerCase() === lower))
    );
    if (match) return match.id;
  }
  return "plaintext";
}

function getFileNavMeta(filename) {
  const ext = filename.split(".").pop().toLowerCase();
  if (ext === "html" || ext === "htm" || ext === "vue" || ext === "svelte") return { icon: NimbusIcons.html, fx: "glow" };
  if (ext === "css" || ext === "scss" || ext === "less") return { icon: NimbusIcons.css, fx: "drop" };
  if (ext === "js" || ext === "jsx" || ext === "ts" || ext === "tsx") return { icon: NimbusIcons.js, fx: "spin" };
  if (ext === "md" || ext === "mdx") return { icon: NimbusIcons.md, fx: "pop" };
  return { icon: NimbusIcons.file, fx: "pop" };
}

function getVisibleFiles() {
  return Object.keys(workspaceFiles).filter((f) => !f.endsWith("/.keep"));
}

function buildNavItems() {
  return getVisibleFiles().map((filename) => {
    const meta = getFileNavMeta(filename);
    return { label: filename, icon: meta.icon, fx: meta.fx };
  });
}

function syncEditorVisibility() {
  const emptyState = document.getElementById("empty-workspace-state");
  const editorEl = document.getElementById("editor-container");
  const navHost = document.getElementById("liquid-file-navbar");
  const emptyHint = document.getElementById("empty-tabs-hint");
  const langBtn = document.getElementById("active-lang-status");

  const hasFiles = getVisibleFiles().length > 0 && activeFile && workspaceFiles[activeFile] !== undefined;

  if (hasFiles) {
    emptyState.classList.add("hidden");
    editorEl.classList.remove("hidden");
    navHost.classList.remove("hidden");
    emptyHint.classList.add("hidden");
    scheduleEditorLayout();
  } else {
    emptyState.classList.remove("hidden");
    editorEl.classList.add("hidden");
    navHost.classList.add("hidden");
    emptyHint.classList.remove("hidden");
    langBtn.textContent = "NO FILE";
  }
}

function renderSCM() {
  const countEl = document.getElementById("scm-changes-count");
  const changesList = document.getElementById("scm-changes-list");
  const historyList = document.getElementById("scm-history-list");
  if (!changesList || !historyList) return;

  const changed = Array.from(dirtyFiles);
  countEl.textContent = String(changed.length);
  changesList.innerHTML = "";

  if (changed.length === 0) {
    changesList.innerHTML = `<li class="file-item" style="cursor:default;"><span>No uncommitted changes</span></li>`;
  } else {
    changed.forEach((filename) => {
      const exists = workspaceFiles[filename] !== undefined;
      const li = document.createElement("li");
      li.className = "file-item";
      li.innerHTML = `<i class="codicon ${exists ? "codicon-diff-modified" : "codicon-diff-removed"}"></i> <span class="file-item-name">${filename}${exists ? "" : " (deleted)"}</span>`;
      if (exists) li.onclick = () => openFile(filename);
      changesList.appendChild(li);
    });
  }

  historyList.innerHTML = "";
  if (gitCommits.length === 0) {
    historyList.innerHTML = `<li class="file-item" style="cursor:default;"><span>No commits yet</span></li>`;
  } else {
    gitCommits.forEach((c) => {
      const li = document.createElement("li");
      li.className = "scm-commit-item";
      li.innerHTML = `<strong>${c.msg}</strong><span class="scm-commit-meta">${c.hash} •${c.time}</span>`;
      historyList.appendChild(li);
    });
  }
}

function renderExplorerAndTabs(rebuildNavbar = true) {
  const fileList = document.getElementById("file-list");
  fileList.innerHTML = "";

  const filenames = getVisibleFiles();
  if (filenames.length === 0) {
    fileList.innerHTML = `<li class="explorer-empty-note">No files yet. Tap <b>+</b> above or ask Fluix AI to create files.</li>`;
    syncEditorVisibility();
    renderSCM();
    return;
  }

  filenames.forEach((filename) => {
    const li = document.createElement("li");
    li.className = `file-item ${filename === activeFile ? "active" : ""}`;  const icon = document.createElement("i"); icon.className = "codicon codicon-file";  const nameSpan = document.createElement("span"); nameSpan.className = "file-item-name"; nameSpan.textContent = filename;  const delBtn = document.createElement("button"); delBtn.className = "file-row-del"; delBtn.title = `Delete ${filename}`;
    delBtn.innerHTML = `<i class="codicon codicon-trash"></i>`;
    delBtn.onclick = (e) => {
      e.stopPropagation();
      deleteFileFromWorkspace(filename);
    };

    li.appendChild(icon);
    li.appendChild(nameSpan);
    li.appendChild(delBtn);
    li.onclick = () => openFile(filename);
    fileList.appendChild(li);
  });

  syncEditorVisibility();

  const activeIndex = Math.max(0, filenames.indexOf(activeFile));
  const currentTone = document.documentElement.getAttribute("data-theme") || "dark";

  if (!fileLiquidNav) {
    fileLiquidNav = mountLiquidNavbar(document.getElementById("liquid-file-navbar"), {
      items: buildNavItems(),
      defaultActive: activeIndex,
      tone: currentTone,
      sound: true,
      onChange: (index, item) => {
        if (item && item.label !== activeFile) {
          openFile(item.label, false);
        }
      },
    });
  } else if (rebuildNavbar) {
    fileLiquidNav.setItems(buildNavItems(), activeIndex);
  } else {
    fileLiquidNav.setActive(activeIndex, true);
  }

  renderSCM();
  schedulePreviewRefresh();
}

function openFile(filename, syncNavbar = true) {
  if (!Object.prototype.hasOwnProperty.call(workspaceFiles, filename)) return;
  if (editor && activeFile && workspaceFiles[activeFile] !== undefined && activeFile !== filename) {
    workspaceFiles[activeFile] = editor.getValue();
  }
  activeFile = filename;
  const lang = detectLanguage(filename);
  document.getElementById("active-lang-status").textContent = lang.toUpperCase();

  if (editor) {
    const model = monaco.editor.createModel(workspaceFiles[filename], lang);
    editor.setModel(model);
  }
  renderExplorerAndTabs(false);
  if (syncNavbar && fileLiquidNav) {
    const idx = getVisibleFiles().indexOf(filename);
    if (idx !== -1) fileLiquidNav.setActive(idx, true);
  }
  if (isPhoneViewport()) {
    closeAllDrawers();
  }
}

function deleteFileFromWorkspace(filename, skipConfirm = false) {
  if (!Object.prototype.hasOwnProperty.call(workspaceFiles, filename)) return false;
  if (!skipConfirm && !confirm(`Delete ${filename}?`)) return false;  delete workspaceFiles[filename]; dirtyFiles.add(filename);  const remaining = getVisibleFiles(); if (remaining.length === 0) { activeFile = null; if (editor) { editor.setModel(monaco.editor.createModel("", "plaintext")); } renderExplorerAndTabs(true); } else if (activeFile === filename) { activeFile = remaining[0]; openFile(activeFile, false); renderExplorerAndTabs(true); } else { renderExplorerAndTabs(true); } return true; }  require.config({ paths: { vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.58.0/min/vs" } });  require(["vs/editor/editor.main"], async function () { const loaded = await FluixCloud.loadProject(currentSyncCode); if (loaded && typeof loaded === "object") { workspaceFiles = loaded; const files = getVisibleFiles(); activeFile = files.length > 0 ? files[0] : null; }  document.getElementById("sync-code-display").textContent = currentSyncCode; document.getElementById("modal-sync-code").textContent = currentSyncCode; document.getElementById("workspace-title").textContent = `FluixIDE [Codespaces: ${currentSyncCode}]`;
  updatePromptPath();

  const initialTheme = document.documentElement.getAttribute("data-theme") === "light" ? "vs" : "vs-dark";
  const editorEl = document.getElementById("editor-container");
  const startLang = activeFile ? detectLanguage(activeFile) : "plaintext";
  document.getElementById("active-lang-status").textContent = activeFile ? startLang.toUpperCase() : "NO FILE";

  editor = monaco.editor.create(editorEl, {
    value: activeFile ? workspaceFiles[activeFile] || "" : "",
    language: startLang,
    theme: initialTheme,
    automaticLayout: true,
    fontSize: isPhoneViewport() ? 13 : 14,
    minimap: { enabled: window.innerWidth > 900 },
  });

  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => editor.layout());
    ro.observe(editorEl);
  }

  editor.onDidChangeModelContent(() => {
    if (!activeFile || workspaceFiles[activeFile] === undefined) return;
    workspaceFiles[activeFile] = editor.getValue();
    dirtyFiles.add(activeFile);
    renderSCM();
  });

  renderExplorerAndTabs(true);
});

document.getElementById("active-lang-status").onclick = () => {
  if (!activeFile || !editor || !window.monaco) return;
  const available = monaco.languages.getLanguages().map((l) => l.id);
  const currentLang = editor.getModel()?.getLanguageId() || "plaintext";
  const chosen = prompt(
    `Current language: ${currentLang}\nEnter any language ID (e.g. python, cpp, java, rust, go, html, css, javascript, typescript, sql, php, swift, kotlin, ruby, csharp):`,
    currentLang
  );
  if (!chosen) return;
  const normalized = chosen.trim().toLowerCase();
  if (!available.includes(normalized)) {
    return alert(`Unknown language "${normalized}". Available examples: ${available.slice(0, 25).join(", ")}`);
  }
  monaco.editor.setModelLanguage(editor.getModel(), normalized);
  document.getElementById("active-lang-status").textContent = normalized.toUpperCase();
};

const explorerSidebar = document.getElementById("explorer-sidebar");
const scmSidebar = document.getElementById("scm-sidebar");
const aiSidebar = document.getElementById("ai-sidebar");
const mobileBackdrop = document.getElementById("mobile-backdrop");
const navExplorerBtn = document.getElementById("nav-explorer-btn");
const navScmBtn = document.getElementById("nav-scm-btn");
const bottomPanel = document.getElementById("bottom-panel");
const panelResizeHandle = document.getElementById("panel-resize-handle");
const aiResizeHandle = document.getElementById("ai-resize-handle");

const PANEL_HEIGHT_KEY = "fluix_panel_height";
const AI_WIDTH_KEY = "fluix_ai_width";

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function restorePanelSizes() {
  if (isPhoneViewport() || isTabletViewport()) {
    bottomPanel.style.removeProperty("height");
    aiSidebar.style.removeProperty("width");
    return;
  }

  const savedPanelHeight = Number.parseInt(localStorage.getItem(PANEL_HEIGHT_KEY), 10);
  const savedAiWidth = Number.parseInt(localStorage.getItem(AI_WIDTH_KEY), 10);

  if (Number.isFinite(savedPanelHeight)) {
    bottomPanel.style.height = `${clamp(savedPanelHeight, 120, window.innerHeight * 0.65)}px`;
  }
  if (Number.isFinite(savedAiWidth)) {
    aiSidebar.style.width = `${clamp(savedAiWidth, 240, window.innerWidth * 0.55)}px`;
  }
}

function setupResizeHandle(handle, axis, element, storageKey, options) {
  let startPosition = 0;
  let startSize = 0;

  const updateSize = (position) => {
    const delta = axis === "horizontal" ? startPosition - position : position - startPosition;
    const nextSize = clamp(startSize + delta, options.min, options.max());
    element.style[options.property] = `${nextSize}px`;
    handle.setAttribute("aria-valuenow", String(Math.round(nextSize)));
    scheduleEditorLayout();
  };

  handle.addEventListener("pointerdown", (event) => {
    if (isPhoneViewport() || isTabletViewport()) return;
    event.preventDefault();
    startPosition = axis === "horizontal" ? event.clientX : event.clientY;
    startSize = element.getBoundingClientRect()[options.measure];
    handle.setPointerCapture(event.pointerId);
    handle.classList.add("resizing");
    document.body.classList.add("is-resizing-panels");

    const onMove = (moveEvent) => {
      updateSize(axis === "horizontal" ? moveEvent.clientX : moveEvent.clientY);
    };
    const onUp = () => {
      handle.removeEventListener("pointermove", onMove);
      handle.removeEventListener("pointerup", onUp);
      handle.removeEventListener("pointercancel", onUp);
      handle.classList.remove("resizing");
      document.body.classList.remove("is-resizing-panels");
      localStorage.setItem(storageKey, String(parseFloat(element.style[options.property])));
      scheduleEditorLayout();
    };

    handle.addEventListener("pointermove", onMove);
    handle.addEventListener("pointerup", onUp);
    handle.addEventListener("pointercancel", onUp);
  });

  handle.addEventListener("keydown", (event) => {
    if (isPhoneViewport() || isTabletViewport()) return;
    const decreaseKey = axis === "horizontal" ? "ArrowLeft" : "ArrowDown";
    const increaseKey = axis === "horizontal" ? "ArrowRight" : "ArrowUp";
    if (event.key !== decreaseKey && event.key !== increaseKey) return;

    event.preventDefault();
    const currentSize = element.getBoundingClientRect()[options.measure];
    const direction = event.key === increaseKey ? 1 : -1;
    const nextSize = clamp(currentSize + direction * 10, options.min, options.max());
    element.style[options.property] = `${nextSize}px`;
    handle.setAttribute("aria-valuenow", String(Math.round(nextSize)));
    localStorage.setItem(storageKey, String(nextSize));
    scheduleEditorLayout();
  });
}

restorePanelSizes();

setupResizeHandle(panelResizeHandle, "vertical", bottomPanel, PANEL_HEIGHT_KEY, {
  property: "height",
  measure: "height",
  min: 120,
  max: () => Math.max(120, window.innerHeight - 180),
});

setupResizeHandle(aiResizeHandle, "horizontal", aiSidebar, AI_WIDTH_KEY, {
  property: "width",
  measure: "width",
  min: 240,
  max: () => Math.max(240, window.innerWidth * 0.55),
});

panelResizeHandle.setAttribute("aria-valuemin", "120");
panelResizeHandle.setAttribute("aria-valuemax", String(Math.round(window.innerHeight - 180)));
panelResizeHandle.setAttribute("aria-valuenow", String(Math.round(bottomPanel.getBoundingClientRect().height)));
aiResizeHandle.setAttribute("aria-valuemin", "240");
aiResizeHandle.setAttribute("aria-valuemax", String(Math.round(window.innerWidth * 0.55)));
aiResizeHandle.setAttribute("aria-valuenow", String(Math.round(aiSidebar.getBoundingClientRect().width)));

function syncBackdrop() {
  if (!mobileBackdrop) return;
  const leftOpen = !explorerSidebar.classList.contains("hidden") || !scmSidebar.classList.contains("hidden");
  const rightOpen = !aiSidebar.classList.contains("hidden");
  const show = (isPhoneViewport() && (leftOpen || rightOpen)) || (!isPhoneViewport() && isTabletViewport() && rightOpen);
  mobileBackdrop.classList.toggle("hidden", !show);
}

function closeAllDrawers() {
  explorerSidebar.classList.add("hidden");
  scmSidebar.classList.add("hidden");
  aiSidebar.classList.add("hidden");
  navExplorerBtn.classList.remove("active");
  navScmBtn.classList.remove("active");
  syncBackdrop();
  scheduleEditorLayout();
}

function initResponsiveDrawers() {
  if (isPhoneViewport()) {
    closeAllDrawers();
  } else if (isTabletViewport()) {
    aiSidebar.classList.add("hidden");
    syncBackdrop();
  }
}

initResponsiveDrawers();

if (mobileBackdrop) {
  mobileBackdrop.onclick = closeAllDrawers;
}

window.addEventListener("resize", () => {
  restorePanelSizes();
  syncBackdrop();
  if (editor) {
    editor.updateOptions({
      fontSize: isPhoneViewport() ? 13 : 14,
      minimap: { enabled: window.innerWidth > 900 },
    });
    scheduleEditorLayout();
  }
});

function switchSidebar(tab) {
  if (tab === "explorer") {
    if (activeSidebarTab === "explorer" && !explorerSidebar.classList.contains("hidden")) {
      explorerSidebar.classList.add("hidden");
      navExplorerBtn.classList.remove("active");
      syncBackdrop();
      scheduleEditorLayout();
      return;
    }
    activeSidebarTab = "explorer";
    explorerSidebar.classList.remove("hidden");
    scmSidebar.classList.add("hidden");
    navExplorerBtn.classList.add("active");
    navScmBtn.classList.remove("active");
    if (isPhoneViewport()) aiSidebar.classList.add("hidden");
  } else if (tab === "scm") {
    if (activeSidebarTab === "scm" && !scmSidebar.classList.contains("hidden")) {
      scmSidebar.classList.add("hidden");
      navScmBtn.classList.remove("active");
      syncBackdrop();
      scheduleEditorLayout();
      return;
    }
    activeSidebarTab = "scm";
    scmSidebar.classList.remove("hidden");
    explorerSidebar.classList.add("hidden");
    navScmBtn.classList.add("active");
    navExplorerBtn.classList.remove("active");
    if (isPhoneViewport()) aiSidebar.classList.add("hidden");
    renderSCM();
  }
  syncBackdrop();
  scheduleEditorLayout();
}

navExplorerBtn.onclick = () => switchSidebar("explorer");
navScmBtn.onclick = () => switchSidebar("scm");

document.getElementById("toggle-sidebar-btn").onclick = () => {
  const currentSidebar = activeSidebarTab === "scm" ? scmSidebar : explorerSidebar;
  const willOpen = currentSidebar.classList.contains("hidden");
  currentSidebar.classList.toggle("hidden");
  if (willOpen) {
    if (activeSidebarTab === "scm") navScmBtn.classList.add("active");
    else navExplorerBtn.classList.add("active");
    if (isPhoneViewport()) aiSidebar.classList.add("hidden");
  } else {
    navExplorerBtn.classList.remove("active");
    navScmBtn.classList.remove("active");
  }
  syncBackdrop();
  scheduleEditorLayout();
};

async function commitAndSyncChanges(customMessage) {
  if (editor && activeFile && workspaceFiles[activeFile] !== undefined) {
    workspaceFiles[activeFile] = editor.getValue();
  }
  const inputEl = document.getElementById("scm-commit-input");
  const msg = customMessage || (inputEl ? inputEl.value.trim() : "") || "Update workspace";
  const hash = Math.random().toString(16).slice(2, 9);
  const time = new Date().toLocaleTimeString();

  gitCommits.unshift({ hash, msg, time });
  dirtyFiles.clear();
  gitStaged.clear();
  if (inputEl && !customMessage) inputEl.value = "";

  const status = await FluixCloud.saveProject(currentSyncCode, workspaceFiles);
  document.getElementById("cloud-status-text").innerHTML = `<i class="codicon codicon-cloud"></i> ${status}`;
  logOutput(`Committed [${hash}] "${msg}" & synced (${currentSyncCode}).`); renderSCM(); return { hash, msg, status }; }  document.getElementById("scm-commit-btn").onclick = async () => { const { hash, msg, status } = await commitAndSyncChanges(); appendTerm(`✔ [main ${hash}] ${msg} (${status})`, "success");
};

document.getElementById("scm-commit-input").addEventListener("keydown", async (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
    e.preventDefault();
    const { hash, msg, status } = await commitAndSyncChanges();
    appendTerm(`✔ [main ${hash}]${msg} (${status})`, "success"); } });  document.getElementById("scm-refresh-btn").onclick = () => renderSCM();  function promptCreateNewFile() { const name = prompt("Enter file name with extension (e.g. index.html, main.py, app.cpp, Main.java, script.js):"); if (!name) return; const cleanName = name.replace(/^\/+/, "").trim(); if (!cleanName) return; if (workspaceFiles[cleanName] !== undefined) { openFile(cleanName, true); return; } workspaceFiles[cleanName] = ""; dirtyFiles.add(cleanName); openFile(cleanName, false); renderExplorerAndTabs(true); }  document.getElementById("new-file-btn").onclick = promptCreateNewFile; document.getElementById("empty-new-file-btn").onclick = promptCreateNewFile;  document.getElementById("empty-open-ai-btn").onclick = () => { aiSidebar.classList.remove("hidden"); syncBackdrop(); scheduleEditorLayout(); aiPrompt.focus(); };  document.getElementById("delete-file-btn").onclick = () => { if (!activeFile) return alert("No active file selected to delete."); deleteFileFromWorkspace(activeFile); };  document.getElementById("toggle-panel-btn").onclick = () => { document.getElementById("bottom-panel").classList.toggle("hidden"); scheduleEditorLayout(); };  document.getElementById("close-panel-btn").onclick = () => { document.getElementById("bottom-panel").classList.add("hidden"); scheduleEditorLayout(); };  document.getElementById("toggle-ai-btn").onclick = () => { const willOpen = aiSidebar.classList.contains("hidden"); aiSidebar.classList.toggle("hidden"); if (willOpen && isPhoneViewport()) { explorerSidebar.classList.add("hidden"); scmSidebar.classList.add("hidden"); navExplorerBtn.classList.remove("active"); navScmBtn.classList.remove("active"); } syncBackdrop(); scheduleEditorLayout(); };  document.getElementById("close-ai-btn").onclick = () => { aiSidebar.classList.add("hidden"); syncBackdrop(); scheduleEditorLayout(); };  const terminalBody = document.getElementById("terminal-body"); const termInput = document.getElementById("terminal-input"); const termOutput = document.getElementById("terminal-output");     const termPathEl = document.getElementById("term-path") || document.querySelector(".term-path");  let currentDir = ""; let commandHistory = []; let historyIndex = -1;     let outputLogs = ["[FluixIDE] Workspace initialized."]; let livePreviewUrl = null; let lastRuntimeError = ""; let previewRefreshTimer = null;  function logOutput(msg) { outputLogs.push(`[${new Date().toLocaleTimeString()}] ${msg}`); }  function updatePromptPath() { const rootPath = `/workspaces/${currentSyncCode}`;
  const displayPath = currentDir ? `${rootPath}/${currentDir}` : rootPath;
  if (termPathEl) termPathEl.textContent = `➜ ${displayPath} (main)$`;
}

updatePromptPath();

function resolvePath(target) {
  const rootPath = `/workspaces/${currentSyncCode}`; if (!target || target === ".") return currentDir; if (target === "/" || target === "~" || target === rootPath) return ""; const baseParts = currentDir ? currentDir.split("/") : []; const raw = target.startsWith(`${rootPath}/`)
    ? target.slice(rootPath.length + 1)
    : target.replace(/^\/+/, "");
  const parts = target.startsWith("/") ? [] : baseParts;

  for (const part of raw.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return parts.join("/");
}

function appendTerm(text, type = "default") {
  const div = document.createElement("div");
  div.className = `term-line term-${type}`;
  div.textContent = text;
  termOutput.appendChild(div);
  terminalBody.scrollTop = terminalBody.scrollHeight;
}

function appendTermHTML(html) {
  const div = document.createElement("div");
  div.className = "term-line";
  div.innerHTML = html;
  termOutput.appendChild(div);
  terminalBody.scrollTop = terminalBody.scrollHeight;
}

function parseArgs(str) {
  const tokens = [];
  let current = "";
  let quote = null;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (quote) {
      if (ch === quote) quote = null;
      else current += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch)) {
      if (current) {
        tokens.push(current);
        current = "";
      }
    } else {
      current += ch;
    }
  }
  if (current) tokens.push(current);
  return tokens;
}

function buildLivePreview(entryHtml = "index.html") {
  if (editor && activeFile && workspaceFiles[activeFile] !== undefined) {
    workspaceFiles[activeFile] = editor.getValue();
  }
  const htmlFile = workspaceFiles[entryHtml] !== undefined ? entryHtml : getVisibleFiles().find((f) => f.endsWith(".html"));
  if (!htmlFile) return null;

  let html = workspaceFiles[htmlFile];
  html = html.replace(/<link[^>]+href=["']([^"']+\.css)["'][^>]*>/gi, (match, href) => {
    const clean = href.replace(/^\.?\//, "");
    return workspaceFiles[clean] !== undefined ? `<style>\n${workspaceFiles[clean]}\n</style>` : match; }); html = html.replace(/<script[^>]+src=["']([^"']+\.js)["'][^>]*><\/script>/gi, (match, src) => { const clean = src.replace(/^\.?\//, ""); return workspaceFiles[clean] !== undefined ? `<script>\n${workspaceFiles[clean]}\n<\/script>` : match;
  });

  if (livePreviewUrl) URL.revokeObjectURL(livePreviewUrl);
  const blob = new Blob([html], { type: "text/html" });
  livePreviewUrl = URL.createObjectURL(blob);
  return livePreviewUrl;
}

function getPreviewEntry() {
  if (activeFile && /\.(html?|htm)$/i.test(activeFile)) return activeFile;
  if (workspaceFiles["index.html"] !== undefined) return "index.html";
  return getVisibleFiles().find((filename) => /\.(html?|htm)$/i.test(filename)) || null;
}

function refreshPreview() {
  const frame = document.getElementById("preview-frame");
  const empty = document.getElementById("preview-empty");
  const entryLabel = document.getElementById("preview-entry");
  const entry = getPreviewEntry();

  if (!entry) {
    frame.removeAttribute("src");
    frame.classList.add("hidden");
    empty.classList.remove("hidden");
    entryLabel.textContent = "No HTML app selected";
    return;
  }

  const url = buildLivePreview(entry);
  if (!url) return;
  empty.classList.add("hidden");
  frame.classList.remove("hidden");
  frame.src = url;
  entryLabel.textContent = entry;
}

function schedulePreviewRefresh() {
  if (document.getElementById("preview-panel").classList.contains("hidden")) return;
  clearTimeout(previewRefreshTimer);
  previewRefreshTimer = setTimeout(refreshPreview, 350);
}

function executeJSFile(filename) {
  if (editor && activeFile && workspaceFiles[activeFile] !== undefined) {
    workspaceFiles[activeFile] = editor.getValue();
  }
  const code = workspaceFiles[filename];
  if (code === undefined) {
    appendTerm(`node: cannot open '${filename}': No such file`, "error");
    return;
  }

  const formatVal = (v) => {
    if (typeof v === "object" && v !== null) {
      try {
        return JSON.stringify(v);
      } catch {
        return String(v);
      }
    }
    return String(v);
  };

  const sandboxConsole = {
    log: (...args) => appendTerm(args.map(formatVal).join(" ")),
    info: (...args) => appendTerm(args.map(formatVal).join(" "), "info"),
    warn: (...args) => appendTerm(args.map(formatVal).join(" "), "warn"),
    error: (...args) => appendTerm(args.map(formatVal).join(" "), "error"),
    clear: () => (termOutput.innerHTML = ""),
  };

  try {
    const fn = new Function("console", code);
    const result = fn(sandboxConsole);
    lastRuntimeError = "";
    if (result !== undefined) appendTerm(formatVal(result), "muted");
  } catch (err) {
    lastRuntimeError = `Error in ${filename}:${err.name}: ${err.message}`; appendTerm(`${err.name}: ${err.message} (type 'fix' to auto-repair with AI)`, "error"); } }  async function runTerminalCommand(rawLine) { const rootPath = `/workspaces/${currentSyncCode}`;
  const promptPrefix = currentDir ? `${rootPath}/${currentDir}` : rootPath;
  appendTermHTML(
    `<span class="term-prompt">@user <span class="term-path">➜ ${promptPrefix} (main) $</span></span>${rawLine
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")}`
  );

  if (rawLine.trim() === "fix") {
    const markers = window.monaco ? monaco.editor.getModelMarkers({}) : [];
    const syntaxErrors = markers
      .filter((m) => m.severity === monaco.MarkerSeverity.Error)
      .map((m) => `Line ${m.startLineNumber}:${m.message}`)
      .join("; ");

    const issue = lastRuntimeError || (syntaxErrors && activeFile ? `Syntax errors in ${activeFile}: ${syntaxErrors}` : ""); if (!issue) { appendTerm("✔ No runtime or syntax errors detected to fix.", "success"); return; } appendTerm(`Fixing: ${issue}`, "info");
    aiPrompt.value = `Fix this error completely and return the full corrected file(s):\n${issue}`; await handleAISend(); return; }  const redirectMatch = rawLine.match(/^echo\s+(.+?)\s*(>>?)\s*(\S+)$/); if (redirectMatch) { let text = redirectMatch[1].trim();     if ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'"))) { text = text.slice(1, -1); } const mode = redirectMatch[2]; const targetPath = resolvePath(redirectMatch[3]); if (!targetPath) return appendTerm("bash: invalid file target", "error");  if (mode === ">>" && workspaceFiles[targetPath] !== undefined) { workspaceFiles[targetPath] += (workspaceFiles[targetPath].endsWith("\n") ? "" : "\n") + text + "\n"; } else { workspaceFiles[targetPath] = text + "\n"; } dirtyFiles.add(targetPath); if (!activeFile) activeFile = targetPath; if (activeFile === targetPath && editor) { const model = monaco.editor.createModel(workspaceFiles[targetPath], detectLanguage(targetPath)); editor.setModel(model); } renderExplorerAndTabs(true); return; }  const args = parseArgs(rawLine); const cmd = args[0]; if (!cmd) return;  switch (cmd) { case "help": appendTerm("File & Dir:   ls [-la], pwd, cd <dir>, mkdir <dir>, touch <file>, cat <file>, rm <file>, mv <src> <dst>, cp <src> <dst>", "info"); appendTerm("Search/Text:  echo <text> [> file], grep <word> [file], wc <file>, open <file>", "info"); appendTerm("Run & Build:  node <file.js>, run [file.js], preview [file.html], fix", "info");     appendTerm("Cloud & Git:  sync, load <CODE>, git <status|add|commit|push|log>, ai <prompt>, clear, whoami, date", "info"); break;  case "clear": termOutput.innerHTML = ""; break;  case "pwd": appendTerm(promptPrefix); break;  case "whoami": appendTerm(`fluix-dev (${currentSyncCode})`);
      break;

    case "date":
      appendTerm(new Date().toString());
      break;

    case "ls": {
      const longMode = args.includes("-l") || args.includes("-la") || args.includes("-al");
      const targetArg = args.slice(1).find((a) => !a.startsWith("-"));
      const dirPath = targetArg ? resolvePath(targetArg) : currentDir;
      const prefix = dirPath ? dirPath + "/" : "";

      const entries = new Map();
      Object.keys(workspaceFiles).forEach((fullPath) => {
        if (!fullPath.startsWith(prefix)) return;
        const rest = fullPath.slice(prefix.length);
        if (!rest) return;
        const slashIdx = rest.indexOf("/");
        if (slashIdx === -1) {
          if (rest !== ".keep") entries.set(rest, { type: "file", size: workspaceFiles[fullPath].length });
        } else {
          const folderName = rest.slice(0, slashIdx) + "/";
          entries.set(folderName, { type: "dir", size: 4096 });
        }
      });

      if (entries.size === 0) {
        if (targetArg && workspaceFiles[dirPath] !== undefined) {
          appendTerm(dirPath);
        } else if (targetArg) {
          appendTerm(`ls: cannot access '${targetArg}': No such file or directory`, "error");
        }
        break;
      }

      if (longMode) {
        appendTerm(`total ${entries.size}`, "muted");
        entries.forEach((meta, name) => {
          const perms = meta.type === "dir" ? "drwxr-xr-x" : "-rw-r--r--";
          const sizeStr = String(meta.size).padStart(6, " ");
          appendTerm(`${perms}  1 fluix dev${sizeStr}  ${name}`, meta.type === "dir" ? "info" : "default"); }); } else { appendTerm(Array.from(entries.keys()).join("   ")); } break; }            case "cd": { const target = args[1] || ""; const nextDir = resolvePath(target); if (!nextDir) { currentDir = ""; updatePromptPath(); break; } const hasDir = Object.keys(workspaceFiles).some((f) => f.startsWith(nextDir + "/")); if (!hasDir) { appendTerm(`bash: cd: ${args[1]}: No such directory`, "error");
      } else {
        currentDir = nextDir;
        updatePromptPath();
      }
      break;
    }

    case "mkdir": {
      if (!args[1]) return appendTerm("mkdir: missing operand", "error");
      const dirPath = resolvePath(args[1]);
      workspaceFiles[`${dirPath}/.keep`] = "";
      appendTerm(`Created directory ${dirPath}/`, "muted"); break; }  case "touch": { if (!args[1]) return appendTerm("touch: missing file operand", "error"); const filePath = resolvePath(args[1]); if (workspaceFiles[filePath] === undefined) workspaceFiles[filePath] = ""; dirtyFiles.add(filePath); openFile(filePath, false); renderExplorerAndTabs(true); break; }  case "open": { if (!args[1]) return appendTerm("open: specify a file name", "error"); const filePath = resolvePath(args[1]); if (workspaceFiles[filePath] === undefined) { return appendTerm(`open: '${args[1]}': No such file`, "error");
      }
      openFile(filePath, true);
      appendTerm(`Opened ${filePath} in editor`, "muted");
      break;
    }

    case "cat": {
      if (!args[1]) return appendTerm("cat: missing file operand", "error");
      const filePath = resolvePath(args[1]);
      if (workspaceFiles[filePath] === undefined) {
        return appendTerm(`cat: ${args[1]}: No such file`, "error");
      }
      if (editor && activeFile === filePath) workspaceFiles[filePath] = editor.getValue();
      appendTerm(workspaceFiles[filePath] || "(empty file)");
      break;
    }

    case "rm": {
      const targetArg = args.slice(1).find((a) => !a.startsWith("-"));
      if (!targetArg) return appendTerm("rm: missing operand", "error");
      const targetPath = resolvePath(targetArg);
      const matchingKeys = Object.keys(workspaceFiles).filter(
        (k) => k === targetPath || k.startsWith(targetPath + "/")
      );
      if (matchingKeys.length === 0) {
        return appendTerm(`rm: cannot remove '${targetArg}': No such file or directory`, "error");
      }
      matchingKeys.forEach((k) => deleteFileFromWorkspace(k, true));
      appendTerm(`Removed ${targetArg}`, "muted");
      break;
    }

    case "mv": {
      if (!args[1] || !args[2]) return appendTerm("mv: missing source or destination", "error");
      const src = resolvePath(args[1]);
      const dst = resolvePath(args[2]);
      if (workspaceFiles[src] === undefined) {
        return appendTerm(`mv: cannot stat '${args[1]}': No such file`, "error");
      }
      workspaceFiles[dst] = workspaceFiles[src];
      delete workspaceFiles[src];
      dirtyFiles.add(src);
      dirtyFiles.add(dst);
      if (activeFile === src) activeFile = dst;
      openFile(activeFile, false);
      renderExplorerAndTabs(true);
      break;
    }

    case "cp": {
      if (!args[1] || !args[2]) return appendTerm("cp: missing source or destination", "error");
      const src = resolvePath(args[1]);
      const dst = resolvePath(args[2]);
      if (workspaceFiles[src] === undefined) {
        return appendTerm(`cp: cannot stat '${args[1]}': No such file`, "error");
      }
      workspaceFiles[dst] = workspaceFiles[src];
      dirtyFiles.add(dst);
      renderExplorerAndTabs(true);
      break;
    }

    case "grep": {
      const term = args[1];
      if (!term) return appendTerm("grep: missing search pattern", "error");
      const targets = args[2] ? [resolvePath(args[2])] : getVisibleFiles();
      let hits = 0;
      targets.forEach((file) => {
        const content = workspaceFiles[file];
        if (content === undefined) return;
        content.split("\n").forEach((line, idx) => {
          if (line.includes(term)) {
            appendTerm(`${file}:${idx + 1}:${line}`);
            hits++;
          }
        });
      });
      if (!hits) appendTerm(`No matches found for "${term}"`, "muted"); break; }  case "wc": { if (!args[1]) return appendTerm("wc: missing file operand", "error"); const file = resolvePath(args[1]); const content = workspaceFiles[file]; if (content === undefined) return appendTerm(`wc: ${args[1]}: No such file`, "error");
      const lines = content.split("\n").length - 1;
      const words = content.trim() ? content.trim().split(/\s+/).length : 0;
      appendTerm(`  ${lines}   ${words}${content.length} ${file}`); break; }  case "echo": appendTerm(args.slice(1).join(" ")); break;  case "node": case "run": { const target = args[1] ? resolvePath(args[1]) : activeFile;       if (!target || !target.endsWith(".js")) { return appendTerm(`Usage: ${cmd} <file.js>`, "warn");
      }
      executeJSFile(target);
      break;
    }

    case "preview": {
      const url = buildLivePreview(args[1] ? resolvePath(args[1]) : "index.html");
      if (!url) return appendTerm("No HTML file found to preview.", "error");
      window.open(url, "_blank");
      logOutput("Started live preview on port 3000.");
      appendTerm("✔ Live preview opened in new tab (Port 3000)", "success");
      break;
    }

    case "sync": {
      if (editor && activeFile && workspaceFiles[activeFile] !== undefined) {
        workspaceFiles[activeFile] = editor.getValue();
      }
      const status = await FluixCloud.saveProject(currentSyncCode, workspaceFiles);
      dirtyFiles.clear();
      renderSCM();
      logOutput(`Workspace synced (${currentSyncCode}).`); appendTerm(`✔ ${status} | Special Code: ${currentSyncCode}`, "success"); break; }  case "load": { if (!args[1]) return appendTerm("Usage: load <FLUIX-CODE>", "warn"); const code = args[1].toUpperCase(); window.location.href = `ide.html?code=${encodeURIComponent(code)}`;
      break;
    }

    case "git": {
      const sub = args[1];
      if (!sub || sub === "status") {
        appendTerm("On branch main");
        appendTerm(`Modified files (${dirtyFiles.size}):${Array.from(dirtyFiles).join(", ") || "none"}`, "muted");
      } else if (sub === "init") {
        appendTerm(`Reinitialized existing Git repository in /workspaces/${currentSyncCode}/.git/`, "muted");
      } else if (sub === "add") {
        getVisibleFiles().forEach((f) => gitStaged.add(f));
        appendTerm(`Staged ${gitStaged.size} file(s).`, "muted"); } else if (sub === "commit") { const mIdx = args.indexOf("-m"); const msg = mIdx !== -1 && args[mIdx + 1] ? args[mIdx + 1] : "Update workspace"; const { hash, status } = await commitAndSyncChanges(msg); appendTerm(`[main ${hash}] ${msg} (${status})`, "success");
      } else if (sub === "push") {
        if (editor && activeFile) workspaceFiles[activeFile] = editor.getValue();
        const status = await FluixCloud.saveProject(currentSyncCode, workspaceFiles);
        dirtyFiles.clear();
        renderSCM();
        appendTerm(`To cloud://fluix-sync/${currentSyncCode}\n * [new] main -> main (${status})`, "success");
      } else if (sub === "log") {
        if (!gitCommits.length) appendTerm("No commits yet in this session.", "muted");
        else gitCommits.forEach((c) => appendTerm(`${c.hash} (${c.time}) - ${c.msg}`)); } else { appendTerm(`git: '${sub}' is not a supported git command`, "error");
      }
      break;
    }

    case "ai": {
      const prompt = args.slice(1).join(" ");
      if (!prompt) return appendTerm("Usage: ai <your question or task>", "warn");
      appendTerm("Querying Fluix AI...", "muted");
      aiPrompt.value = prompt;
      await handleAISend();
      appendTerm("✔ Fluix AI actions applied.", "success");
      break;
    }

    default:
      appendTerm(`bash: ${cmd}: command not found (type 'help' for available commands)`, "error"); } }  terminalBody.addEventListener("click", () => { if (window.getSelection().toString() === "") termInput.focus(); });  termInput.addEventListener("keydown", async (e) => { if (e.key === "Enter") { const line = termInput.value.trim(); termInput.value = ""; if (!line) return; commandHistory.push(line); historyIndex = commandHistory.length; await runTerminalCommand(line); } else if (e.key === "ArrowUp") { e.preventDefault(); if (historyIndex > 0) { historyIndex--; termInput.value = commandHistory[historyIndex]; } } else if (e.key === "ArrowDown") { e.preventDefault(); if (historyIndex < commandHistory.length - 1) { historyIndex++; termInput.value = commandHistory[historyIndex]; } else { historyIndex = commandHistory.length; termInput.value = ""; } } else if (e.key === "Tab") { e.preventDefault(); const val = termInput.value; const parts = val.split(/\s+/); const last = parts[parts.length - 1]; const commands = ["help", "ls", "cd", "pwd", "mkdir", "touch", "cat", "rm", "mv", "cp", "grep", "wc", "open", "node", "run", "preview", "fix", "sync", "load", "git", "ai", "clear"]; const pool = parts.length === 1 ? [...commands, ...getVisibleFiles()] : getVisibleFiles(); const match = pool.find((item) => item.startsWith(last)); if (match) { parts[parts.length - 1] = match; termInput.value = parts.join(" "); } } else if (e.ctrlKey && e.key.toLowerCase() === "l") { e.preventDefault(); termOutput.innerHTML = ""; } else if (e.ctrlKey && e.key.toLowerCase() === "c") { e.preventDefault(); appendTerm(`$ ${termInput.value}^C`, "muted");
    termInput.value = "";
  }
});

document.getElementById("clear-terminal-btn").onclick = () => (termOutput.innerHTML = "");

const auxPanelView = document.createElement("div");
auxPanelView.className = "aux-panel-view hidden";
terminalBody.parentElement.appendChild(auxPanelView);
const previewPanel = document.getElementById("preview-panel");

document.getElementById("refresh-preview-btn").onclick = refreshPreview;
document.getElementById("open-preview-btn").onclick = () => {
  const url = buildLivePreview(getPreviewEntry() || "index.html");
  if (url) window.open(url, "_blank");
};

document.querySelectorAll(".panel-tab").forEach((tabBtn) => {
  tabBtn.addEventListener("click", () => {
    document.querySelectorAll(".panel-tab").forEach((b) => b.classList.remove("active"));
    tabBtn.classList.add("active");
    const target = tabBtn.dataset.tab;

    if (target === "terminal") {
      auxPanelView.classList.add("hidden");
      previewPanel.classList.add("hidden");
      bottomPanel.classList.remove("preview-active");
      terminalBody.classList.remove("hidden");
      termInput.focus();
    } else {
      terminalBody.classList.add("hidden");
      if (target === "preview") {
        auxPanelView.classList.add("hidden");
        previewPanel.classList.remove("hidden");
        bottomPanel.classList.add("preview-active");
        refreshPreview();
      } else {
        previewPanel.classList.add("hidden");
        bottomPanel.classList.remove("preview-active");
        auxPanelView.classList.remove("hidden");
      }
      if (target === "problems") {
        auxPanelView.innerHTML = `<div class="term-muted">No problems have been detected in the workspace.</div>`;
      } else if (target === "output") {
        auxPanelView.innerHTML = outputLogs.map((l) => `<div class="term-line">${l}</div>`).join("");
      } else if (target === "debug") {
        auxPanelView.innerHTML = `<div class="term-muted">Debug Console ready. Run <b>node &lt;file.js&gt;</b> in Terminal to inspect logs.</div>`;
      } else if (target === "ports") {
        auxPanelView.innerHTML = `
          <div class="ports-row">
            <span><strong>Port 3000</strong> (Live Web Preview)</span>
            <button class="btn-secondary" id="launch-port-preview">Open Preview</button>
          </div>`;
        document.getElementById("launch-port-preview").onclick = () => {
          const url = buildLivePreview("index.html");
          if (url) window.open(url, "_blank");
        };
      }
    }
  });
});

const cloudModal = document.getElementById("cloud-modal");

async function triggerSyncAndOpenModal() {
  if (editor && activeFile && workspaceFiles[activeFile] !== undefined) {
    workspaceFiles[activeFile] = editor.getValue();
  }
  const status = await FluixCloud.saveProject(currentSyncCode, workspaceFiles);
  dirtyFiles.clear();
  renderSCM();
  logOutput(`Cloud sync triggered: ${status} (${currentSyncCode})`);
  document.getElementById("cloud-status-text").innerHTML = `<i class="codicon codicon-cloud"></i> ${status}`; cloudModal.classList.remove("hidden"); }  document.getElementById("cloud-sync-btn").onclick = triggerSyncAndOpenModal; document.getElementById("open-cloud-modal-btn").onclick = triggerSyncAndOpenModal; document.getElementById("close-modal-btn").onclick = () => cloudModal.classList.add("hidden");  document.getElementById("copy-code-btn").onclick = () => { navigator.clipboard.writeText(currentSyncCode); alert(`Copied ${currentSyncCode}!`);
};

document.getElementById("modal-load-btn").onclick = () => {
  const code = document.getElementById("modal-load-input").value.trim().toUpperCase();
  if (!code) return;
  window.location.href = `ide.html?code=${encodeURIComponent(code)}`; };  const aiMessages = document.getElementById("ai-messages"); const aiPrompt = document.getElementById("ai-prompt"); let chatHistory = [];  function applyCodeToEditor(targetFile, newCode) { const cleanFile = targetFile.replace(/^\/+/, "").trim(); const isNewFile = !Object.prototype.hasOwnProperty.call(workspaceFiles, cleanFile); workspaceFiles[cleanFile] = newCode; dirtyFiles.add(cleanFile);  if (isNewFile) { renderExplorerAndTabs(true); } else { renderSCM(); }    if (activeFile !== cleanFile) { openFile(cleanFile, true); } else if (editor) { editor.setValue(newCode); } schedulePreviewRefresh(); }  function resolveTargetFileForBlock(langTag, explicitFile) { if (explicitFile && explicitFile.trim()) { return explicitFile.trim().replace(/^\/+/, ""); }    const tag = (langTag || "").trim().toLowerCase(); const visible = getVisibleFiles();  if (tag && Object.prototype.hasOwnProperty.call(workspaceFiles, tag)) return tag;  if (activeFile) { const activeExt = activeFile.split(".").pop().toLowerCase(); const extByLang = { html: ["html", "htm"], css: ["css", "scss"], js: ["js", "mjs", "jsx"], javascript: ["js", "mjs", "jsx"], ts: ["ts", "tsx"], typescript: ["ts", "tsx"], json: ["json"], py: ["py"], python: ["py"], cpp: ["cpp", "cc", "cxx"], c: ["c", "h"], java: ["java"], go: ["go"], rust: ["rs"], md: ["md"], markdown: ["md"], };  const matchingExts = extByLang[tag]; if (matchingExts) { if (matchingExts.includes(activeExt)) return activeFile; const matchedFile = visible.find((f) => matchingExts.includes(f.split(".").pop().toLowerCase())); if (matchedFile) return matchedFile; } return activeFile; }    return DEFAULT_FILENAME_BY_LANG[tag] || (tag ? `main.${tag}` : "index.html");
}

function renderAIResponse(bubble, replyText) {
  const deleteRegex = /^DELETE_FILE:\s*([^\n\r]+)$/gm;
  const codeBlockRegex = /```([a-zA-Z0-9_.-]*)(?::([^\n`]+))?\n([\s\S]*?)```/g;

  const deletions = [];
  let delMatch;
  while ((delMatch = deleteRegex.exec(replyText)) !== null) {
    const fname = delMatch[1].trim().replace(/^["'`]|["'`]$/g, "").replace(/^\/+/, "");
    if (fname) deletions.push(fname);
  }

  const blocks = [];
  let match;
  while ((match = codeBlockRegex.exec(replyText)) !== null) {
    blocks.push({
      lang: match[1],
      explicitFile: match[2] || "",
      code: match[3].replace(/\n$/, ""),
    });
  }

  if (blocks.length === 0 && deletions.length === 0) {
    bubble.textContent = replyText;
    return;
  }

  bubble.innerHTML = "";
  const explanation = replyText
    .replace(codeBlockRegex, "")
    .replace(deleteRegex, "")
    .trim();

  if (explanation) {
    const textEl = document.createElement("div");
    textEl.className = "ai-reply-text";
    textEl.textContent = explanation;
    bubble.appendChild(textEl);
  }

  deletions.forEach((targetFile) => {
    const existed = Object.prototype.hasOwnProperty.call(workspaceFiles, targetFile);
    const backupCode = existed ? workspaceFiles[targetFile] : null;
    if (existed) {
      deleteFileFromWorkspace(targetFile, true);
    }

    const card = document.createElement("div");
    card.className = "ai-code-card";

    const header = document.createElement("div");
    header.className = "ai-code-header deleted";

    const label = document.createElement("span");
    label.textContent = existed ? `🗑 Deleted ${targetFile}` : `File ${targetFile} not found`;

    const actions = document.createElement("div");
    actions.className = "ai-code-actions";

    if (existed) {
      const restoreBtn = document.createElement("button");
      restoreBtn.className = "ai-mini-btn";
      restoreBtn.textContent = "Restore";
      restoreBtn.onclick = () => {
        applyCodeToEditor(targetFile, backupCode);
        header.classList.remove("deleted");
        label.textContent = `✔ Restored ${targetFile}`;
      };
      actions.appendChild(restoreBtn);
    }

    header.appendChild(label);
    header.appendChild(actions);
    card.appendChild(header);
    bubble.appendChild(card);
  });

  blocks.forEach((block) => {
    const targetFile = resolveTargetFileForBlock(block.lang, block.explicitFile);
    const existedBefore = Object.prototype.hasOwnProperty.call(workspaceFiles, targetFile);
    const previousCode = existedBefore ? workspaceFiles[targetFile] : null;
    applyCodeToEditor(targetFile, block.code);

    const card = document.createElement("div");
    card.className = "ai-code-card";

    const header = document.createElement("div");
    header.className = "ai-code-header";

    const label = document.createElement("span");
    label.textContent = existedBefore ? `✔ Updated ${targetFile}` : `✔ Created ${targetFile}`;

    const actions = document.createElement("div");
    actions.className = "ai-code-actions";

    const applyBtn = document.createElement("button");
    applyBtn.className = "ai-mini-btn";
    applyBtn.textContent = "Apply";
    applyBtn.onclick = () => {
      applyCodeToEditor(targetFile, block.code);
      label.textContent = `✔ Applied to ${targetFile}`;
    };

    const undoBtn = document.createElement("button");
    undoBtn.className = "ai-mini-btn";
    undoBtn.textContent = "Undo";
    undoBtn.onclick = () => {
      if (existedBefore) {
        applyCodeToEditor(targetFile, previousCode);
        label.textContent = `Reverted ${targetFile}`;
      } else {
        deleteFileFromWorkspace(targetFile, true);
        label.textContent = `Removed ${targetFile}`;
      }
    };

    actions.appendChild(applyBtn);
    actions.appendChild(undoBtn);
    header.appendChild(label);
    header.appendChild(actions);

    const pre = document.createElement("pre");
    pre.className = "ai-code-preview";
    pre.textContent = block.code;

    card.appendChild(header);
    card.appendChild(pre);
    bubble.appendChild(card);
  });
}

function addChatBubble(text, role) {
  const welcome = aiMessages.querySelector(".ai-welcome");
  if (welcome) welcome.remove();
  const bubble = document.createElement("div");
  bubble.className = `chat-bubble ${role}`;
  bubble.textContent = text;
  aiMessages.appendChild(bubble);
  aiMessages.scrollTop = aiMessages.scrollHeight;
  return bubble;
}

async function handleAISend() {
  const promptText = aiPrompt.value.trim();
  if (!promptText) return;
  aiPrompt.value = "";

  if (editor && activeFile && workspaceFiles[activeFile] !== undefined) {
    workspaceFiles[activeFile] = editor.getValue();
  }

  addChatBubble(promptText, "user");
  chatHistory.push({ role: "user", content: promptText });

  const thinkingBubble = addChatBubble("Thinking...", "bot");

  try {
    const res = await fetch(AI_PROXY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: chatHistory,
        files: workspaceFiles,
        activeFile,
      }),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Request failed");

    chatHistory.push({ role: "assistant", content: data.reply });
    renderAIResponse(thinkingBubble, data.reply);
  } catch (err) {
    chatHistory.pop();
    thinkingBubble.textContent = `Error: ${err.message}`;
  }
  aiMessages.scrollTop = aiMessages.scrollHeight;
}

document.getElementById("ai-send-btn").onclick = handleAISend;
aiPrompt.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    handleAISend();
  }
});

document.getElementById("clear-chat-btn").onclick = () => {
  chatHistory = [];
  aiMessages.innerHTML = `
    <div class="ai-welcome">
      <i class="codicon codicon-sparkle ai-hero-icon"></i>
      <h3>Build with Agent</h3>
      <p>Ask Fluix AI to create, edit, or delete files in any programming language.</p>
    </div>`;
};
