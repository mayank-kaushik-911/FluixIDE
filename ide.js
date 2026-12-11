(function () {
  const AI_PROXY_URL = "https://fluix-ai-proxy.mayankaushik911.workers.dev";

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
    let out = "FLUIX-";
    for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  async function saveState({ announce = false } = {}) {
    const status = $("cloud-status-text");
    if (announce && status) status.textContent = "Syncing…";

    let saved = true;
    try {
      localStorage.setItem("fluix_workspace_" + syncCode, JSON.stringify({ files, committedFiles, commits }));
      localStorage.setItem("fluix_active_code", syncCode);
    } catch (err) {
      saved = false;
      console.error("Unable to save workspace locally.", err);
    }
    if (window.FluixCloud?.save) {
      try {
        const cloudSaved = await window.FluixCloud.save(syncCode, { files, committedFiles, commits });
        if (cloudSaved === false) saved = false;
      } catch (err) {
        saved = false;
        console.error("Unable to save workspace to cloud storage.", err);
      }
    }
    if (announce && status) status.textContent = saved ? "Synced" : "Sync failed";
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
      } catch (err) {
        console.error("Unable to load workspace from cloud storage.", err);
      }
    }
    if (!loaded) {
      try {
        const raw = localStorage.getItem("fluix_workspace_" + syncCode);
        if (raw) loaded = JSON.parse(raw);
      } catch (err) {
        console.error("Unable to load workspace from local storage.", err);
      }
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
      const icon = document.createElement("i");
      icon.className = "codicon codicon-file";
      const label = document.createElement("span");
      label.textContent = name;
      li.append(icon, label);
      if (modified) {
        const dot = document.createElement("span");
        dot.className = "file-dot";
        dot.title = "Modified";
        dot.textContent = "●";
        li.appendChild(dot);
      }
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

    emptyState.classList.remove("hidden");
    emptyState.classList.add("hidden");
    editorBox.classList.remove("hidden");
    const lang = detectLang(activeFile);
    if (langBtn) langBtn.textContent = lang.toUpperCase();

    if (monacoReady && editor) {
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
      const icon = document.createElement("i");
      icon.className = "codicon codicon-diff";
      const label = document.createElement("span");
      label.textContent = item.name;
      const status = document.createElement("span");
      status.className = "scm-status";
      status.textContent = item.status;
      li.append(icon, label, status);
      if (item.name in files) li.onclick = () => openFile(item.name);
      changesList.appendChild(li);
    });

    historyList.innerHTML = "";
    commits.slice(0, 10).forEach((c) => {
      const li = document.createElement("li");
      li.className = "file-item";
      const icon = document.createElement("i");
      icon.className = "codicon codicon-git-commit";
      const label = document.createElement("span");
      label.textContent = c.message;
      li.append(icon, label);
      historyList.appendChild(li);
    });
  }

  function renderAll() {
    renderExplorer();
    renderTabs();
    renderEditor();
    renderScm();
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
    if (activeFile === name) {
      activeFile = openTabs[Math.max(0, idx - 1)] || null;
    }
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
    await saveState({ announce: true });
    renderAll();
    appendTerm(`Committed: "${escapeHtml(msg)}"`);
  }

  function initPaneResizer({ handleId, targetId, storageKey, direction, min, max, defaultSize }) {
    const handle = $(handleId);
    const target = $(targetId);
    if (!handle || !target) return;

    let savedSize = Number.NaN;
    try {
      savedSize = Number.parseInt(localStorage.getItem(storageKey) || "", 10);
    } catch (err) {
      console.error("Unable to load panel size.", err);
    }
    const initialSize = Number.isFinite(savedSize) ? savedSize : defaultSize;
    const applySize = (size) => {
      const clamped = Math.min(max, Math.max(min, size));
      target.style[direction === "horizontal" ? "height" : "width"] = `${clamped}px`;
      handle.setAttribute("aria-valuemin", String(min));
      handle.setAttribute("aria-valuemax", String(max));
      handle.setAttribute("aria-valuenow", String(clamped));
      return clamped;
    };
    applySize(initialSize);

    const reset = () => {
      try {
        localStorage.removeItem(storageKey);
      } catch (err) {
        console.error("Unable to reset panel size.", err);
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
      } catch (err) {
        console.error("Unable to save panel size.", err);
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
        } catch (err) {
          console.error("Unable to save panel size.", err);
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
    const savedName = localStorage.getItem("fluix_account_name") || "";
    const content = document.createElement("div");
    content.innerHTML = `
      <p class="settings-note">Your profile is stored on this device and used to personalize your workspace.</p>
      <label class="settings-field">
        Display name
        <input id="account-name-input" type="text" maxlength="60" autocomplete="name" value="">
      </label>
      <div class="settings-actions"><button class="btn-primary" id="save-account-btn">Save profile</button></div>
    `;
    content.querySelector("#account-name-input").value = savedName;
    content.querySelector("#save-account-btn").addEventListener("click", () => {
      const name = content.querySelector("#account-name-input").value.trim();
      try {
        localStorage.setItem("fluix_account_name", name);
      } catch (err) {
        console.error("Unable to save account profile.", err);
        appendTerm("Unable to save account profile.", "term-muted");
        return;
      }
      $("utility-modal")?.classList.add("hidden");
      appendTerm(name ? `Account profile saved for ${escapeHtml(name)}.` : "Account profile cleared.", "term-muted");
    });
    openUtilityModal("Account", content);
  }

  function openSettingsModal() {
    const content = document.createElement("div");
    content.innerHTML = `
      <label class="settings-field">
        Theme
        <select id="theme-setting">
          <option value="dark">Dark</option>
          <option value="light">Light</option>
        </select>
      </label>
      <p class="settings-note">Drag the separators beside the file, terminal, and AI panels. Double-click a separator to reset it.</p>
      <div class="settings-actions">
        <button class="btn-secondary" id="reset-panels-btn">Reset panel sizes</button>
        <button class="btn-primary" id="save-settings-btn">Save settings</button>
      </div>
    `;
    const themeSelect = content.querySelector("#theme-setting");
    themeSelect.value = document.documentElement.dataset.theme === "light" ? "light" : "dark";
    content.querySelector("#reset-panels-btn").addEventListener("click", () => {
      Object.entries(DEFAULT_PANE_SIZES).forEach(([name, size]) => {
        try {
          localStorage.removeItem(`fluix_pane_${name}`);
        } catch (err) {
          console.error("Unable to reset panel size.", err);
        }
        const target = $(name === "panel" ? "bottom-panel" : `${name}-sidebar`);
        if (target) target.style[name === "panel" ? "height" : "width"] = `${size}px`;
      });
      editor?.layout();
    });
    content.querySelector("#save-settings-btn").addEventListener("click", () => {
      document.documentElement.dataset.theme = themeSelect.value;
      try {
        localStorage.setItem("fluix_theme", themeSelect.value);
      } catch (err) {
        console.error("Unable to save theme setting.", err);
      }
      $("utility-modal")?.classList.add("hidden");
      if (editor && window.monaco) {
        editor.updateOptions({ theme: themeSelect.value === "light" ? "vs" : "vs-dark" });
      }
    });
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

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function handleTerminalCommand(raw) {
    const cmd = raw.trim();
    if (!cmd) return;
    appendTerm(`<span class="term-prompt">$</span> ${escapeHtml(cmd)}`);
    const parts = cmd.split(/\s+/);
    const base = parts[0];
    if (base === "help") {
      appendTerm("Commands: <b>ls</b>, <b>touch &lt;file&gt;</b>, <b>cat &lt;file&gt;</b>, <b>rm &lt;file&gt;</b>, <b>clear</b>, <b>sync</b>", "term-muted");
    } else if (base === "ls") {
      const list = Object.keys(files).sort().join("  ");
      appendTerm(escapeHtml(list || "(empty directory)"), "term-muted");
    } else if (base === "touch" && parts[1]) {
      createFile(parts[1], "");
      appendTerm(`Created ${escapeHtml(parts[1])}`, "term-muted");
    } else if (base === "cat" && parts[1]) {
      if (parts[1] in files) {
        appendTerm(`<pre style="margin:4px 0;white-space:pre-wrap">${escapeHtml(files[parts[1]])}</pre>`);
      } else {
        appendTerm(`cat: ${escapeHtml(parts[1])}: No such file`, "term-muted");
      }
    } else if (base === "rm" && parts[1]) {
      if (parts[1] in files) {
        deleteFile(parts[1]);
        appendTerm(`Removed ${escapeHtml(parts[1])}`, "term-muted");
      } else {
        appendTerm(`rm: ${escapeHtml(parts[1])}: No such file`, "term-muted");
      }
    } else if (base === "clear") {
      if ($("terminal-output")) $("terminal-output").innerHTML = "";
    } else if (base === "sync") {
      saveState();
      appendTerm(`Synced workspace ${escapeHtml(syncCode)}`, "term-muted");
    } else {
      appendTerm(`bash: ${escapeHtml(base)}: command executed in cloud container`, "term-muted");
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
      const rawResponse = await res.text();
      let data;
      try {
        data = JSON.parse(rawResponse);
      } catch {
        throw new Error(`AI proxy returned invalid JSON (HTTP ${res.status}).`);
      }
      if (!res.ok || data.error) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      if (typeof data.reply !== "string" || !data.reply.trim()) {
        throw new Error("AI proxy returned an empty response.");
      }
      const reply = data.reply;
      chatHistory.push({ role: "assistant", content: reply });
      const summary = applyAiFileActions(reply);
      if (pending) pending.textContent = summary;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown AI request error.";
      console.error("AI request failed.", err);
      if (pending) pending.textContent = `Error: ${message}`;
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

  document.addEventListener("DOMContentLoaded", async () => {
    const promptCreateFile = () => {
      const name = window.prompt("Enter new file name (e.g. main.py, index.html, app.js):");
      if (name) createFile(name, "");
    };

    $("new-file-btn")?.addEventListener("click", promptCreateFile);
    $("empty-new-file-btn")?.addEventListener("click", promptCreateFile);
    $("delete-file-btn")?.addEventListener("click", () => deleteFile());

    $("empty-open-ai-btn")?.addEventListener("click", () => {
      $("ai-sidebar")?.classList.remove("hidden");
      $("ai-prompt")?.focus();
    });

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
    $("toggle-ai-btn")?.addEventListener("click", () => $("ai-sidebar")?.classList.toggle("hidden"));
    $("close-ai-btn")?.addEventListener("click", () => $("ai-sidebar")?.classList.add("hidden"));
    $("account-btn")?.addEventListener("click", openAccountModal);
    $("settings-btn")?.addEventListener("click", openSettingsModal);
    $("close-utility-modal-btn")?.addEventListener("click", () => $("utility-modal")?.classList.add("hidden"));
    $("utility-modal")?.addEventListener("click", (event) => {
      if (event.target === $("utility-modal")) $("utility-modal")?.classList.add("hidden");
    });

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

    let pendingCode = null;
    let savedCode = null;
    let starterTemplate = null;
    try {
      pendingCode = localStorage.getItem("fluix_pending_sync_code");
      if (pendingCode) localStorage.removeItem("fluix_pending_sync_code");
      savedCode = localStorage.getItem("fluix_active_code");
      starterTemplate = localStorage.getItem("fluix_starter_template");
      if (starterTemplate) localStorage.removeItem("fluix_starter_template");
    } catch (err) {
      console.error("Unable to read saved IDE preferences.", err);
    }

    await loadWorkspace(pendingCode || savedCode || generateSyncCode(), starterTemplate);
    initMonaco();
  });
})();