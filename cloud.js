const FluixCloud = (() => {
  const STORAGE_PREFIX = "fluix_ws_";
  const FIREBASE_DB_URL = "";

  function generateSyncCode() {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let suffix = "";
    for (let i = 0; i < 6; i++) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    return `FLUIX-${suffix}`;
  }

  async function saveProject(code, files) {
    const cleanCode = (code || generateSyncCode()).trim().toUpperCase();
    const payload = JSON.stringify({
      files: files || {},
      updatedAt: Date.now(),
    });

    localStorage.setItem(`${STORAGE_PREFIX}${cleanCode}`, payload);

    if (FIREBASE_DB_URL) {
      try {
        const base = FIREBASE_DB_URL.replace(/\/+$/, "");
        const res = await fetch(`${base}/projects/${encodeURIComponent(cleanCode)}.json`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: payload,
        });
        if (res.ok) return "Cloud Synced";
      } catch {}
    }

    return "Saved Locally";
  }

  async function loadProject(code) {
    if (!code) return null;
    const cleanCode = code.trim().toUpperCase();

    if (FIREBASE_DB_URL) {
      try {
        const base = FIREBASE_DB_URL.replace(/\/+$/, "");
        const res = await fetch(`${base}/projects/${encodeURIComponent(cleanCode)}.json`);
        if (res.ok) {
          const data = await res.json();
          if (data && data.files && typeof data.files === "object") {
            localStorage.setItem(`${STORAGE_PREFIX}${cleanCode}`, JSON.stringify(data));
            return data.files;
          }
        }
      } catch {}
    }

    const raw = localStorage.getItem(`${STORAGE_PREFIX}${cleanCode}`);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return parsed && parsed.files && typeof parsed.files === "object" ? parsed.files : null;
    } catch {
      return null;
    }
  }

  return {
    generateSyncCode,
    saveProject,
    loadProject,
  };
})();
