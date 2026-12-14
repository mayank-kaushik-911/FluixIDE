(function () {
  const AI_PROXY_URL = window.FluixCloudConfig?.aiProxyUrl || "";

  const STARTER_TEMPLATES = {
    JavaScript: {
      "index.js": `function greet(name) {\n  return \`Hello, \${name}! Welcome to FluixIDE.\`;\n}\n\nconsole.log(greet("Developer"));\n`,
    },
    TypeScript: {
      "index.ts": `interface User {\n  name: string;\n  role: string;\n}\n\nfunction greet(user: User): string {\n  return \`Hello, \${user.name} (\${user.role})!\`;\n}\n\nconsole.log(greet({ name: "Mayank", role: "Builder" }));\n`,
    },
    Python: {
      "main.py": `def main():\n    print("Hello from FluixIDE!")\n\nif __name__ == "__main__":\n    main()\n`,
    },
    "HTML + CSS": {
      "index.html": `<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8" />\n  <title>Fluix App</title>\n  <link rel="stylesheet" href="style.css" />\n</head>\n<body>\n  <h1>Hello FluixIDE</h1>\n</body>\n</html>\n`,
      "style.css": `body {\n  font-family: system-ui, sans-serif;\n  display: grid;\n  place-items: center;\n  min-height: 100vh;\n  margin: 0;\n  background: #0b132b;\n  color: #f1f7ff;\n}\n`,
    },
    Java: {
      "Main.java": `public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello from FluixIDE!");\n    }\n}\n`,
    },
    "C++": {
      "main.cpp": `#include <iostream>\n\nint main() {\n    std::cout << "Hello from FluixIDE!" << std::endl;\n    return 0;\n}\n`,
    },
    Go: {
      "main.go": `package main\n\nimport "fmt"\n\nfunc main() {\n\tfmt.Println("Hello from FluixIDE!")\n}\n`,
    },
  };

  let files = {};
  let committedFiles = {};
  let commits = [];
  let openTabs = [];
  let activeFile = null;
  let editor = null;
  let monacoReady = false;
  let ignoreEditorChange = false;
  let liquidNavInstance = null;
  let panelNavInstance = null;
  let activePanel = "terminal";
  let chatHistory = [];
  let syncCode = "";
  const DEFAULT_PANE_SIZES = {
    explorer: 220,
    panel: 185,
    ai: 280,
  };

  const $ = (id) => document.getElementById(id);

  function detectLang(filename) {
    const ext = (filename.split(".").pop() || "").toLowerCase();
    const map = {
      js: "javascript",
      jsx: "javascript",
      ts: "typescript",
      tsx: "typescript",
      py: "python",
      html: "html",
      css: "css",
      json: "json",
      md: "markdown",
      java: "java",
      cpp: "cpp",
      cc: "cpp",
      c: "c",
      h: "cpp",
      go: "go",
      rs: "rust",
      sh: "shell",
      sql: "sql",
      xml: "xml",
      yaml: "yaml",
      yml: "yaml",
    };
    return map[ext] || "plaintext";
  }

  function generateSyncCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const randomValues = new Uint8Array(24);
    crypto.getRandomValues(randomValues);
    let out = "FLUIX-";
    for (const value of randomValues) {
      out += chars[value % chars.length];
    }
    return out;
  }

  async function saveState({ announce = false } = {}) {
    const status = $("cloud-status-text");
    if (announce && status) status.textContent = "Syncing...";

    let saved = true;
    try {
      localStorage.setItem("fluix_workspace_" + syncCode, JSON.stringify({ files, committedFiles, commits }));
      localStorage.setItem("fluix_active_code", syncCode);
    } catch (error) {
      saved = false;
      console.error("Unable to save workspace locally.", error);
    }

    if (window.FluixCloud?.save) {
      if (status) status.innerHTML = `<i class="codicon codicon-sync"></i> Syncing...`;
      try {
        const cloudSaved = await window.FluixCloud.save(syncCode, { files, committedFiles, commits });
        if (!cloudSaved) saved = false;
      } catch (error) {
        saved = false;
        console.error("Unable to save workspace to cloud storage.", error);
      }
    }

    if (status) {
      status.innerHTML = saved
        ? `<i class="codicon codicon-cloud"></i> Synced (${syncCode})`
        : `<i class="codicon codicon-cloud"></i> Sync failed (${syncCode})`;
    }
    return saved;
  }

  async function loadWorkspace(code, starterTemplate) {
    syncCode = (code || "").trim().toUpperCase() || generateSyncCode();
    if ($("sync-code-display")) $("sync-code-display").textContent = syncCode;
    if ($("modal-sync-code")) $("modal-sync-code").textContent = syncCode;
    if ($("term-path")) $("term-path").textContent = `➜ /workspaces/${syncCode} (main)$`;

    let loaded = null;
    if (window.FluixCloud?.load) {
      try {
        loaded = await window.FluixCloud.load(syncCode);
      } catch (_) {}
    }
    if (!loaded) {
      try {
        const raw = localStorage.getItem("fluix_workspace_" + syncCode);
        if (raw) loaded = JSON.parse(raw);
      } catch (_) {}
    }

    if (loaded && loaded.files) {
      files = { ...loaded.files };
      committedFiles = { ...(loaded.committedFiles || loaded.files) };
      commits = Array.isArray(loaded.commits) ? [...loaded.commits] : [];
    } else if (starterTemplate && STARTER_TEMPLATES[starterTemplate]) {
      files = { ...STARTER_TEMPLATES[starterTemplate] };
      committedFiles = {};
      commits = [];
    } else {
      files = {};
      committedFiles = {};
      commits = [];
    }

    openTabs = Object.keys(files);
    activeFile = openTabs[0] || null;
    saveState();
    renderAll();
  }

  function renderExplorer() {
    const list = $("file-list");
    if (!list) return;
    list.innerHTML = "";
    const names = Object.keys(files).sort();
    names.forEach((name) => {
      const li = document.createElement("li");
      li.className = "file-item" + (name === activeFile ? " active" : "");
      const modified = committedFiles[name] !== files[name];
      li.innerHTML = `<i class="codicon codicon-file"></i><span>${name}</span>${modified ? '<span class="file-dot" title="Modified">●</span>' : ""}`;
      li.onclick = () => openFile(name);
      list.appendChild(li);
    });
  }

  function renderTabs() {
    const navSlot = $("liquid-file-navbar");
    const emptyHint = $("empty-tabs-hint");
    if (!navSlot || !emptyHint) return;

    if (openTabs.length === 0) {
      navSlot.classList.add("hidden");
      emptyHint.classList.remove("hidden");
      return;
    }

    emptyHint.classList.add("hidden");
    navSlot.classList.remove("hidden");

    const items = openTabs.map((name) => ({ label: name, closable: true }));
    const activeIdx = Math.max(0, openTabs.indexOf(activeFile));

    if (window.mountLiquidNavbar) {
      if (!liquidNavInstance) {
        liquidNavInstance = window.mountLiquidNavbar(navSlot, {
          items,
          active: activeIdx,
          sound: true,
          onChange: (idx) => {
            const target = openTabs[idx];
            if (target && target !== activeFile) openFile(target, true);
          },
          onClose: (idx) => {
            const target = openTabs[idx];
            if (target) closeTab(target);
          },
        });
      } else {
        liquidNavInstance.update(items, activeIdx, {
          onChange: (idx) => {
            const target = openTabs[idx];
            if (target && target !== activeFile) openFile(target, true);
          },
          onClose: (idx) => {
            const target = openTabs[idx];
            if (target) closeTab(target);
          },
        });
      }
    }
  }

  function renderEditor() {
    const emptyState = $("empty-workspace-state");
    const editorBox = $("editor-container");
    const langBtn = $("active-lang-status");
    if (!emptyState || !editorBox) return;

    if (!activeFile || !(activeFile in files)) {
      emptyState.classList.remove("hidden");
      editorBox.classList.add("hidden");
      if (langBtn) langBtn.textContent = "NO FILE";
      return;
    }

    emptyState.classList.add("hidden");
    editorBox.classList.remove("hidden");
    const lang = detectLang(activeFile);
    if (langBtn) langBtn.textContent = lang.toUpperCase();

    if (monacoReady && editor) {
      editorBox.querySelectorAll("textarea.fallback-editor").forEach((t) => t.remove());
      ignoreEditorChange = true;
      const model = editor.getModel();
      if (model) {
        window.monaco.editor.setModelLanguage(model, lang);
        if (model.getValue() !== files[activeFile]) {
          model.setValue(files[activeFile]);
        }
      }
      ignoreEditorChange = false;
      editor.layout();
    } else {
      let ta = editorBox.querySelector("textarea.fallback-editor");
      if (!ta) {
        ta = document.createElement("textarea");
        ta.className = "fallback-editor";
        ta.spellcheck = false;
        ta.style.cssText = "width:100%;height:100%;border:0;outline:none;resize:none;padding:16px;background:transparent;color:inherit;font:14px/1.6 monospace;";
        ta.addEventListener("input", () => {
          if (activeFile) {
            files[activeFile] = ta.value;
            saveState();
            renderExplorer();
            renderScm();
          }
        });
        editorBox.innerHTML = "";
        editorBox.appendChild(ta);
      }
      if (ta.value !== files[activeFile]) ta.value = files[activeFile];
    }
  }

  function renderScm() {
    const changesList = $("scm-changes-list");
    const countBadge = $("scm-changes-count");
    const historyList = $("scm-history-list");
    if (!changesList || !countBadge || !historyList) return;

    const allNames = new Set([...Object.keys(files), ...Object.keys(committedFiles)]);
    const changed = [];
    allNames.forEach((name) => {
      if (!(name in files)) changed.push({ name, status: "D" });
      else if (!(name in committedFiles)) changed.push({ name, status: "U" });
      else if (files[name] !== committedFiles[name]) changed.push({ name, status: "M" });
    });

    countBadge.textContent = String(changed.length);
    changesList.innerHTML = "";
    changed.forEach((item) => {
      const li = document.createElement("li");
      li.className = "file-item";
      li.innerHTML = `<i class="codicon codicon-diff"></i><span>${item.name}</span><span class="scm-status">${item.status}</span>`;
      if (item.name in files) li.onclick = () => openFile(item.name);
      changesList.appendChild(li);
    });

    historyList.innerHTML = "";
    commits.slice(0, 10).forEach((c) => {
      const li = document.createElement("li");
      li.className = "file-item";
      li.innerHTML = `<i class="codicon codicon-git-commit"></i><span>${c.message}</span>`;
      historyList.appendChild(li);
    });
  }

  function renderAll() {
    renderExplorer();
    renderTabs();
    renderEditor();
    renderScm();
  }

  function panelIcon(name) {
    const icons = {
      terminal: "terminal",
      preview: "open-preview",
    };
    return `<i class="codicon codicon-${icons[name]}" aria-hidden="true"></i>`;
  }

  function renderPanelTabs() {
    const slot = $("panel-tabs");
    if (!slot || !window.mountLiquidNavbar) return;

    const panels = [
      { id: "terminal", label: "Terminal" },
      { id: "preview", label: "Preview" },
    ];
    const items = panels.map((panel) => ({
      label: panel.label,
      icon: panelIcon(panel.id),
      closable: false,
    }));
    const active = Math.max(0, panels.findIndex((panel) => panel.id === activePanel));
    const onChange = (idx) => setActivePanel(panels[idx]?.id || "terminal");

    if (!panelNavInstance) {
      panelNavInstance = window.mountLiquidNavbar(slot, {
        items,
        active,
        sound: true,
        onChange,
      });
      slot.querySelector(".nimbus-nav")?.setAttribute("aria-label", "Panel views");
    } else {
      panelNavInstance.update(items, active, { onChange });
    }
  }

  function setActivePanel(panelId) {
    const validPanels = ["terminal", "preview"];
    activePanel = validPanels.includes(panelId) ? panelId : "terminal";

    document.querySelectorAll("[data-panel-view]").forEach((view) => {
      view.classList.toggle("hidden", view.dataset.panelView !== activePanel);
    });
    $("terminal-body")?.classList.toggle("hidden", activePanel !== "terminal");
    $("clear-terminal-btn")?.classList.toggle("hidden", activePanel !== "terminal");
    $("panel-context-badge")?.classList.toggle("hidden", activePanel !== "terminal");
    $("panel-tabs")?.querySelector(".nimbus-nav")?.setAttribute("data-active-panel", activePanel);

    if (activePanel === "preview") renderPreview();
    if (activePanel !== "terminal") $("bottom-panel")?.classList.remove("hidden");
  }

  function getPreviewEntry() {
    if (files["index.html"]) return "index.html";
    if (files["index.htm"]) return "index.htm";
    return Object.keys(files).find((name) => /\.html?$/i.test(name)) || null;
  }

  function resolvePreviewPath(entry, resource) {
    const cleanResource = resource.split(/[?#]/)[0].replace(/^\/+/, "");
    if (!cleanResource) return null;
    const entryParts = entry.split("/");
    entryParts.pop();
    const parts = [...entryParts, ...cleanResource.split("/")];
    const resolved = [];
    parts.forEach((part) => {
      if (!part || part === ".") return;
      if (part === "..") resolved.pop();
      else resolved.push(part);
    });
    return resolved.join("/");
  }

  function buildPreviewDocument() {
    const entry = getPreviewEntry();
    if (!entry) {
      const scriptName = ["index.js", "app.js", "main.js"].find((name) => files[name] !== undefined);
      if (!scriptName) {
        return {
          entry: null,
          document: "<!doctype html><html><head><style>html,body{scrollbar-width:none}html::-webkit-scrollbar,body::-webkit-scrollbar{display:none}</style></head><body><main><h1>Preview unavailable</h1><p>Add an HTML file or a JavaScript entry file to preview this app.</p></main></body></html>",
        };
      }
      const parser = new DOMParser();
      const preview = parser.parseFromString("<!doctype html><html><head><meta charset=\"UTF-8\"></head><body><main id=\"app\"></main></body></html>", "text/html");
      const style = preview.createElement("style");
      style.textContent = "body{font-family:system-ui,sans-serif;margin:0;background:#0b132b;color:#f1f7ff}main{padding:24px}html,body{scrollbar-width:none}html::-webkit-scrollbar,body::-webkit-scrollbar{display:none}";
      preview.head.appendChild(style);
      const script = preview.createElement("script");
      script.textContent = files[scriptName];
      preview.body.appendChild(script);
      return {
        entry: scriptName,
        document: "<!doctype html>\n" + preview.documentElement.outerHTML,
      };
    }

    const parser = new DOMParser();
    const preview = parser.parseFromString(files[entry], "text/html");
    preview.querySelectorAll("link[rel~='stylesheet'][href]").forEach((link) => {
      const path = resolvePreviewPath(entry, link.getAttribute("href") || "");
      if (!path || files[path] === undefined) return;
      const style = preview.createElement("style");
      style.textContent = files[path];
      link.replaceWith(style);
    });
    preview.querySelectorAll("script[src]").forEach((script) => {
      const path = resolvePreviewPath(entry, script.getAttribute("src") || "");
      if (!path || files[path] === undefined) return;
      const inlineScript = preview.createElement("script");
      inlineScript.textContent = files[path];
      script.replaceWith(inlineScript);
    });
    const scrollbarStyle = preview.createElement("style");
    scrollbarStyle.textContent = "html,body{scrollbar-width:none}html::-webkit-scrollbar,body::-webkit-scrollbar{display:none}";
    preview.head.appendChild(scrollbarStyle);
    return { entry, document: "<!doctype html>\n" + preview.documentElement.outerHTML };
  }

  function renderPreview() {
    const frame = $("app-preview-frame");
    const address = $("preview-address");
    if (!frame) return;

    const preview = buildPreviewDocument();
    if (address) address.textContent = preview.entry ? `Preview: ${preview.entry}` : "Preview unavailable";
    frame.srcdoc = preview.document;
  }

  function openFile(name, skipNavSync) {
    if (!(name in files)) return;
    if (!openTabs.includes(name)) openTabs.push(name);
    activeFile = name;
    renderExplorer();
    if (!skipNavSync) renderTabs();
    renderEditor();
  }

  function closeTab(name) {
    const idx = openTabs.indexOf(name);
    if (idx === -1) return;
    openTabs.splice(idx, 1);
    if (activeFile === name) activeFile = openTabs[Math.max(0, idx - 1)] || null;
    renderAll();
  }

  function createFile(rawName, content = "") {
    const name = (rawName || "").trim().replace(/^\/+/, "");
    if (!name) return;
    if (!(name in files)) files[name] = content;
    openFile(name);
    saveState();
    renderAll();
  }

  function deleteFile(name) {
    const target = name || activeFile;
    if (!target || !(target in files)) return;
    delete files[target];
    closeTab(target);
    saveState();
    renderAll();
  }

  async function commitChanges() {
    const input = $("scm-commit-input");
    const msg = input?.value.trim() || "Update workspace files";
    committedFiles = { ...files };
    commits.unshift({
      id: Math.random().toString(16).slice(2, 9),
      message: msg,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    });
    if (input) input.value = "";
    const synced = await saveState({ announce: true });
    renderAll();
    appendTerm(
      synced ? `Committed & synced: "${msg}"` : `Committed locally; cloud sync failed: "${msg}"`,
      synced ? "" : "term-muted"
    );
  }

  function initPaneResizer({ handleId, targetId, storageKey, direction, min, max, defaultSize }) {
    const handle = $(handleId);
    const target = $(targetId);
    if (!handle || !target) return;

    let savedSize = Number.NaN;
    try {
      savedSize = Number.parseInt(localStorage.getItem(storageKey) || "", 10);
    } catch (error) {
      console.error("Unable to load panel size.", error);
    }

    const applySize = (size) => {
      const clamped = Math.min(max, Math.max(min, size));
      target.style[direction === "horizontal" ? "height" : "width"] = `${clamped}px`;
      handle.setAttribute("aria-valuemin", String(min));
      handle.setAttribute("aria-valuemax", String(max));
      handle.setAttribute("aria-valuenow", String(clamped));
      return clamped;
    };

    applySize(Number.isFinite(savedSize) ? savedSize : defaultSize);

    const reset = () => {
      try {
        localStorage.removeItem(storageKey);
      } catch (error) {
        console.error("Unable to reset panel size.", error);
      }
      applySize(defaultSize);
      editor?.layout();
    };

    handle.addEventListener("dblclick", reset);
    handle.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
      event.preventDefault();
      const current = Number.parseInt(handle.getAttribute("aria-valuenow") || String(defaultSize), 10);
      const grow = direction === "left"
        ? event.key === "ArrowLeft"
        : direction === "horizontal"
          ? event.key === "ArrowUp"
          : event.key === "ArrowRight";
      const adjusted = applySize(current + (grow ? 10 : -10));
      try {
        localStorage.setItem(storageKey, String(adjusted));
      } catch (error) {
        console.error("Unable to save panel size.", error);
      }
      editor?.layout();
    });

    handle.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      const start = direction === "horizontal" ? event.clientY : event.clientX;
      const startSize = target.getBoundingClientRect()[direction === "horizontal" ? "height" : "width"];
      handle.classList.add("dragging");
      handle.setPointerCapture(event.pointerId);

      const onMove = (moveEvent) => {
        const pointer = direction === "horizontal" ? moveEvent.clientY : moveEvent.clientX;
        const delta = pointer - start;
        const next = direction === "left" || direction === "horizontal" ? startSize - delta : startSize + delta;
        applySize(next);
        editor?.layout();
      };

      const onEnd = () => {
        handle.classList.remove("dragging");
        handle.removeEventListener("pointermove", onMove);
        handle.removeEventListener("pointerup", onEnd);
        handle.removeEventListener("pointercancel", onEnd);
        try {
          localStorage.setItem(storageKey, handle.getAttribute("aria-valuenow") || String(defaultSize));
        } catch (error) {
          console.error("Unable to save panel size.", error);
        }
      };

      handle.addEventListener("pointermove", onMove);
      handle.addEventListener("pointerup", onEnd);
      handle.addEventListener("pointercancel", onEnd);
    });
  }

  function openUtilityModal(title, content) {
    const modal = $("utility-modal");
    $("utility-modal-title").textContent = title;
    $("utility-modal-content").replaceChildren(content);
    modal?.classList.remove("hidden");
  }

  function openAccountModal() {
    let savedName = "";
    try {
      savedName = localStorage.getItem("fluix_account_name") || "";
    } catch (error) {
      console.error("Unable to load account profile.", error);
    }

    const content = document.createElement("div");
    const note = document.createElement("p");
    note.className = "settings-note";
    note.textContent = "Your profile is stored on this device and used to personalize your workspace.";

    const label = document.createElement("label");
    label.className = "settings-field";
    label.append("Display name");
    const input = document.createElement("input");
    input.id = "account-name-input";
    input.type = "text";
    input.maxLength = 60;
    input.autocomplete = "name";
    input.value = savedName;
    label.append(input);

    const actions = document.createElement("div");
    actions.className = "settings-actions";
    const saveButton = document.createElement("button");
    saveButton.className = "btn-primary";
    saveButton.type = "button";
    saveButton.textContent = "Save profile";
    saveButton.addEventListener("click", () => {
      const name = input.value.trim();
      try {
        localStorage.setItem("fluix_account_name", name);
      } catch (error) {
        console.error("Unable to save account profile.", error);
        appendTerm("Unable to save account profile.", "term-muted");
        return;
      }
      $("utility-modal")?.classList.add("hidden");
      appendTerm(name ? `Account profile saved for ${name}.` : "Account profile cleared.", "term-muted");
    });
    actions.append(saveButton);
    content.append(note, label, actions);
    openUtilityModal("Account", content);
  }

  function openSettingsModal() {
    const content = document.createElement("div");
    const label = document.createElement("label");
    label.className = "settings-field";
    label.append("Theme");
    const themeSelect = document.createElement("select");
    themeSelect.id = "theme-setting";
    ["dark", "light"].forEach((theme) => {
      const option = document.createElement("option");
      option.value = theme;
      option.textContent = theme === "dark" ? "Dark" : "Light";
      themeSelect.append(option);
    });
    themeSelect.value = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    label.append(themeSelect);

    const note = document.createElement("p");
    note.className = "settings-note";
    note.textContent = "Drag the separators beside the file, terminal, and AI panels. Double-click a separator to reset it.";

    const actions = document.createElement("div");
    actions.className = "settings-actions";
    const resetButton = document.createElement("button");
    resetButton.className = "btn-secondary";
    resetButton.type = "button";
    resetButton.textContent = "Reset panel sizes";
    resetButton.addEventListener("click", () => {
      Object.entries(DEFAULT_PANE_SIZES).forEach(([name, size]) => {
        try {
          localStorage.removeItem(`fluix_pane_${name}`);
        } catch (error) {
          console.error("Unable to reset panel size.", error);
        }
        const target = $(name === "panel" ? "bottom-panel" : `${name}-sidebar`);
        if (target) target.style[name === "panel" ? "height" : "width"] = `${size}px`;
      });
      editor?.layout();
    });

    const saveButton = document.createElement("button");
    saveButton.className = "btn-primary";
    saveButton.type = "button";
    saveButton.textContent = "Save settings";
    saveButton.addEventListener("click", () => {
      document.documentElement.dataset.theme = themeSelect.value;
      try {
        localStorage.setItem("fluix_theme", themeSelect.value);
      } catch (error) {
        console.error("Unable to save theme setting.", error);
      }
      $("utility-modal")?.classList.add("hidden");
      editor?.updateOptions({ theme: themeSelect.value === "light" ? "vs" : "vs-dark" });
    });

    actions.append(resetButton, saveButton);
    content.append(label, note, actions);
    openUtilityModal("Settings", content);
  }

  function appendTerm(html, cls = "") {
    const out = $("terminal-output");
    if (!out) return;
    const div = document.createElement("div");
    if (cls) div.className = cls;
    div.innerHTML = html;
    out.appendChild(div);
    const body = $("terminal-body");
    if (body) body.scrollTop = body.scrollHeight;
  }

  function handleTerminalCommand(raw) {
    const cmd = raw.trim();
    if (!cmd) return;
    appendTerm(`<span class="term-prompt">$</span> ${cmd.replace(/</g, "&lt;")}`); const parts = cmd.split(/\s+/); const base = parts[0];  if (base === "help") { appendTerm("Commands: <b>ls</b>, <b>touch &lt;file&gt;</b>, <b>cat &lt;file&gt;</b>, <b>rm &lt;file&gt;</b>, <b>clear</b>, <b>sync</b>", "term-muted"); } else if (base === "ls") { const list = Object.keys(files).sort().join("  "); appendTerm(list || "(empty directory)", "term-muted"); } else if (base === "touch" && parts[1]) { createFile(parts[1], ""); appendTerm(`Created ${parts[1]}`, "term-muted");
    } else if (base === "cat" && parts[1]) {
      if (parts[1] in files) {
        appendTerm(`<pre style="margin:4px 0;white-space:pre-wrap">${files[parts[1]].replace(/</g, "&lt;")}</pre>`); } else { appendTerm(`cat: ${parts[1]}: No such file`, "term-muted");
      }
    } else if (base === "rm" && parts[1]) {
      if (parts[1] in files) {
        deleteFile(parts[1]);
        appendTerm(`Removed ${parts[1]}`, "term-muted"); } else { appendTerm(`rm: ${parts[1]}: No such file`, "term-muted");
      }
    } else if (base === "clear") {
      if ($("terminal-output")) $("terminal-output").innerHTML = "";
    } else if (base === "sync") {
      saveState().then((synced) => {
        appendTerm(
          synced ? `Synced workspace ${syncCode}` : `Sync failed for workspace ${syncCode}`,
          synced ? "term-muted" : "term-error"
        );
      });
    } else { appendTerm(`bash: ${base}: command executed in cloud container`, "term-muted");
    }
  }

  function appendChatMessage(role, text) {
    const box = $("ai-messages");
    if (!box) return null;
    const welcome = box.querySelector(".ai-welcome");
    if (welcome) welcome.remove();

    const msg = document.createElement("div");
    msg.className = "ai-msg " + (role === "user" ? "user" : "assistant");
    msg.textContent = text;
    box.appendChild(msg);
    box.scrollTop = box.scrollHeight;
    return msg;
  }

  function applyAiFileActions(reply) {
    let changed = false;
    const fileBlockRegex = /```[a-zA-Z0-9_+-]*:([^\n`]+)\n([\s\S]*?)```/g;
    let match;
    while ((match = fileBlockRegex.exec(reply)) !== null) {
      const fname = match[1].trim();
      const content = match[2];
      if (fname) {
        files[fname] = content;
        if (!openTabs.includes(fname)) openTabs.push(fname);
        activeFile = fname;
        changed = true;
      }
    }

    const delRegex = /^DELETE_FILE:\s*(.+)$/gm;
    let delMatch;
    while ((delMatch = delRegex.exec(reply)) !== null) {
      const fname = delMatch[1].trim();
      if (fname && fname in files) {
        delete files[fname];
        const idx = openTabs.indexOf(fname);
        if (idx !== -1) openTabs.splice(idx, 1);
        if (activeFile === fname) activeFile = openTabs[0] || null;
        changed = true;
      }
    }

    if (changed) {
      saveState();
      renderAll();
    }

    const cleaned = reply
      .replace(/```[a-zA-Z0-9_+-]*:[^\n`]+\n[\s\S]*?```/g, "")
      .replace(/^DELETE_FILE:\s*.+$/gm, "")
      .trim();

    return cleaned || "Updated workspace files.";
  }

  async function sendAiPrompt() {
    const input = $("ai-prompt");
    const sendBtn = $("ai-send-btn");
    const prompt = input?.value.trim();
    if (!prompt) return;

    input.value = "";
    appendChatMessage("user", prompt);
    chatHistory.push({ role: "user", content: prompt });

    const pending = appendChatMessage("assistant", "Thinking…");
    if (sendBtn) sendBtn.disabled = true;

    try {
      if (!AI_PROXY_URL) {
        throw new Error("AI proxy is not configured.");
      }
      const res = await fetch(AI_PROXY_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          files,
          activeFile,
          messages: chatHistory.slice(-10),
        }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      const reply = data.reply || "Done.";
      chatHistory.push({ role: "assistant", content: reply });
      const summary = applyAiFileActions(reply);
      if (pending) pending.textContent = summary;
    } catch (err) {
      if (pending) pending.textContent = `Error: ${err.message}`;
    } finally {
      if (sendBtn) sendBtn.disabled = false;
    }
  }

  function initMonaco() {
    if (!window.require) {
      renderEditor();
      return;
    }
    window.require.config({
      paths: { vs: "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.58.0/min/vs" },
    });
    window.require(["vs/editor/editor.main"], () => {
      const box = $("editor-container");
      if (!box) return;
      const isDark = document.documentElement.getAttribute("data-theme") !== "light";
      box.innerHTML = ""; // remove the temporary fallback textarea before Monaco mounts
      editor = window.monaco.editor.create(box, {
        value: activeFile ? files[activeFile] || "" : "",
        language: activeFile ? detectLang(activeFile) : "plaintext",
        theme: isDark ? "vs-dark" : "vs",
        automaticLayout: true,
        minimap: { enabled: false },
        fontSize: 14,
        wordWrap: "on",
      });
      editor.onDidChangeModelContent(() => {
        if (ignoreEditorChange || !activeFile) return;
        files[activeFile] = editor.getValue();
        saveState();
        renderExplorer();
        renderScm();
      });
      monacoReady = true;
      renderEditor();
    });
  }

  async function updateAuthUI(user) {
    const label = $("github-user-label");
    const btn = $("github-auth-btn");
    const wsSection = $("user-workspaces-section");
    const wsList = $("user-workspaces-list");

    if (!user) {
      if (label) label.textContent = "Sign in";
      if (btn) {
        btn.onclick = () => window.FluixCloud?.signInWithGitHub?.().catch((e) => alert(e.message));
      }
      wsSection?.classList.add("hidden");
      return;
    }

    if (label) label.textContent = `@${user.username}`;
    if (btn) {
      btn.title = `Signed in as ${user.name} (Click to sign out)`;
      btn.onclick = async () => {
        if (confirm(`Sign out of @${user.username}?`)) {
          await window.FluixCloud.signOut();
          updateAuthUI(null);
        }
      };
    }

    const savedList = await window.FluixCloud.listUserWorkspaces();
    if (wsSection && wsList && savedList.length > 0) {
      wsSection.classList.remove("hidden");
      wsList.innerHTML = savedList
        .map(
          (w) =>
            `<button type="button" class="btn-secondary" style="width:100%;justify-content:space-between;" data-load-code="${w.sync_code}">
              <span>${w.sync_code}</span>
              <span style="font-size:11px;opacity:.7;">Open</span>
            </button>`
        )
        .join("");
      wsList.querySelectorAll("[data-load-code]").forEach((b) => {
        b.onclick = async () => {
          await loadWorkspace(b.dataset.loadCode);
          $("cloud-modal")?.classList.add("hidden");
        };
      });
    }
  }

  document.addEventListener("DOMContentLoaded", async () => {
    const promptCreateFile = () => {
      const name = window.prompt("Enter new file name (e.g. main.py, index.html, app.js):");
      if (name) createFile(name, "");
    };

    $("new-file-btn")?.addEventListener("click", promptCreateFile);
    $("empty-new-file-btn")?.addEventListener("click", promptCreateFile);
    $("delete-file-btn")?.addEventListener("click", () => deleteFile());

    $("nav-explorer-btn")?.addEventListener("click", () => {
      $("nav-explorer-btn")?.classList.add("active");
      $("nav-scm-btn")?.classList.remove("active");
      $("explorer-sidebar")?.classList.remove("hidden");
      $("scm-sidebar")?.classList.add("hidden");
    });

    $("nav-scm-btn")?.addEventListener("click", () => {
      $("nav-scm-btn")?.classList.add("active");
      $("nav-explorer-btn")?.classList.remove("active");
      $("scm-sidebar")?.classList.remove("hidden");
      $("explorer-sidebar")?.classList.add("hidden");
      renderScm();
    });

    $("account-btn")?.addEventListener("click", openAccountModal);
    $("settings-btn")?.addEventListener("click", openSettingsModal);
    $("close-utility-modal-btn")?.addEventListener("click", () => $("utility-modal")?.classList.add("hidden"));
    $("utility-modal")?.addEventListener("click", (event) => {
      if (event.target === $("utility-modal")) $("utility-modal")?.classList.add("hidden");
    });

    $("scm-commit-btn")?.addEventListener("click", commitChanges);
    $("scm-refresh-btn")?.addEventListener("click", renderScm);
    $("scm-commit-input")?.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") commitChanges();
    });

    $("toggle-sidebar-btn")?.addEventListener("click", () => {
      const exp = $("explorer-sidebar");
      const scm = $("scm-sidebar");
      if (exp && scm) {
        if (!exp.classList.contains("hidden") || !scm.classList.contains("hidden")) {
          exp.classList.add("hidden");
          scm.classList.add("hidden");
        } else {
          exp.classList.remove("hidden");
        }
      }
    });

    $("toggle-panel-btn")?.addEventListener("click", () => $("bottom-panel")?.classList.toggle("hidden"));
    $("close-panel-btn")?.addEventListener("click", () => $("bottom-panel")?.classList.add("hidden"));
    renderPanelTabs();
    setActivePanel(activePanel);
    $("refresh-preview-btn")?.addEventListener("click", renderPreview);
    const setAiVisibility = (visible) => {
      $("ai-sidebar")?.classList.toggle("hidden", !visible);
      $("ai-resizer")?.classList.toggle("hidden", !visible);
      editor?.layout();
    };
    $("empty-open-ai-btn")?.addEventListener("click", () => {
      setAiVisibility(true);
      $("ai-prompt")?.focus();
    });
    $("toggle-ai-btn")?.addEventListener("click", () => setAiVisibility($("ai-sidebar")?.classList.contains("hidden") ?? true));
    $("close-ai-btn")?.addEventListener("click", () => setAiVisibility(false));

    $("clear-terminal-btn")?.addEventListener("click", () => {
      if ($("terminal-output")) $("terminal-output").innerHTML = "";
    });

    $("terminal-input")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const val = e.target.value;
        e.target.value = "";
        handleTerminalCommand(val);
      }
    });

    $("ai-send-btn")?.addEventListener("click", sendAiPrompt);
    $("ai-prompt")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendAiPrompt();
      }
    });

    $("clear-chat-btn")?.addEventListener("click", () => {
      chatHistory = [];
      const box = $("ai-messages");
      if (box) {
        box.innerHTML = `<div class="ai-welcome"><i class="codicon codicon-sparkle ai-hero-icon"></i><h3>Build with Agent</h3><p>Ask Fluix AI to create, edit, or delete files in any programming language.</p></div>`;
      }
    });

    const openCloudModal = () => $("cloud-modal")?.classList.remove("hidden");
    const closeCloudModal = () => $("cloud-modal")?.classList.add("hidden");
    $("cloud-sync-btn")?.addEventListener("click", openCloudModal);
    $("open-cloud-modal-btn")?.addEventListener("click", openCloudModal);
    $("close-modal-btn")?.addEventListener("click", closeCloudModal);
    $("copy-code-btn")?.addEventListener("click", () => {
      navigator.clipboard?.writeText(syncCode);
      if ($("copy-code-btn")) $("copy-code-btn").textContent = "Copied!";
      setTimeout(() => {
        if ($("copy-code-btn")) $("copy-code-btn").textContent = "Copy";
      }, 1500);
    });
    $("modal-load-btn")?.addEventListener("click", async () => {
      const targetCode = $("modal-load-input")?.value.trim();
      if (targetCode) {
        await loadWorkspace(targetCode);
        closeCloudModal();
      }
    });

    initPaneResizer({
      handleId: "explorer-resizer",
      targetId: "explorer-sidebar",
      storageKey: "fluix_pane_explorer",
      direction: "right",
      min: 150,
      max: 420,
      defaultSize: DEFAULT_PANE_SIZES.explorer,
    });
    initPaneResizer({
      handleId: "panel-resizer",
      targetId: "bottom-panel",
      storageKey: "fluix_pane_panel",
      direction: "horizontal",
      min: 100,
      max: 500,
      defaultSize: DEFAULT_PANE_SIZES.panel,
    });
    initPaneResizer({
      handleId: "ai-resizer",
      targetId: "ai-sidebar",
      storageKey: "fluix_pane_ai",
      direction: "left",
      min: 220,
      max: 520,
      defaultSize: DEFAULT_PANE_SIZES.ai,
    });

    window.FluixCloud?.getUser?.()
      .then(updateAuthUI)
      .catch((error) => console.error("Unable to load the signed-in user.", error));
    window.FluixCloud?.onAuthStateChange?.(updateAuthUI)
      .catch((error) => console.error("Unable to watch authentication state.", error));

    let pendingCode = null;
    let savedCode = null;
    let starterTemplate = null;
    try {
      pendingCode = localStorage.getItem("fluix_pending_sync_code");
      if (pendingCode) localStorage.removeItem("fluix_pending_sync_code");
      savedCode = localStorage.getItem("fluix_active_code");
      starterTemplate = localStorage.getItem("fluix_starter_template");
      if (starterTemplate) localStorage.removeItem("fluix_starter_template");
    } catch (_) {}

    await loadWorkspace(pendingCode || savedCode || generateSyncCode(), starterTemplate);
    initMonaco();
  });
})();