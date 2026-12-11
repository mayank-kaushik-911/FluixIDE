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

  function saveState() {
    try {
      localStorage.setItem("fluix_workspace_" + syncCode, JSON.stringify({ files, committedFiles, commits }));
      localStorage.setItem("fluix_active_code", syncCode);
    } catch (_) {}
    if (window.FluixCloud?.save) {
      if ($("cloud-status-text")) {
        $("cloud-status-text").innerHTML = `<i class="codicon codicon-sync"></i> Syncing...`;
      }
      window.FluixCloud
        .save(syncCode, { files, committedFiles, commits })
        .then((ok) => {
          if ($("cloud-status-text")) {
            $("cloud-status-text").innerHTML = ok
              ? `<i class="codicon codicon-cloud"></i> Synced (${syncCode})`
              : `<i class="codicon codicon-cloud"></i> Local (${syncCode})`;
          }
        })
        .catch(() => {});
    }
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
      li.innerHTML = `<i class="codicon codicon-git-commit"></i><span>${c.message}</span>`; historyList.appendChild(li); }); }  function renderAll() { renderExplorer(); renderTabs(); renderEditor(); renderScm(); }  function openFile(name, skipNavSync) { if (!(name in files)) return; if (!openTabs.includes(name)) openTabs.push(name); activeFile = name; renderExplorer(); if (!skipNavSync) renderTabs(); renderEditor(); }  function closeTab(name) { const idx = openTabs.indexOf(name); if (idx === -1) return; openTabs.splice(idx, 1); if (activeFile === name) { activeFile = openTabs[Math.max(0, idx - 1)] || null; } renderAll(); }  function createFile(rawName, content = "") { const name = (rawName || "").trim().replace(/^\/+/, ""); if (!name) return; if (!(name in files)) files[name] = content; openFile(name); saveState(); renderAll(); }  function deleteFile(name) { const target = name || activeFile; if (!target || !(target in files)) return; delete files[target]; closeTab(target); saveState(); renderAll(); }  function commitChanges() { const input = $("scm-commit-input"); const msg = input?.value.trim() || "Update workspace files"; committedFiles = { ...files }; commits.unshift({ id: Math.random().toString(16).slice(2, 9), message: msg, time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), }); if (input) input.value = ""; saveState(); renderAll(); appendTerm(`Committed & synced: "${msg}"`);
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
      saveState();
      appendTerm(`Synced workspace ${syncCode}`, "term-muted"); } else { appendTerm(`bash: ${base}: command executed in cloud container`, "term-muted");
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

    window.FluixCloud?.getUser?.().then(updateAuthUI);
    window.FluixCloud?.onAuthStateChange?.(updateAuthUI);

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