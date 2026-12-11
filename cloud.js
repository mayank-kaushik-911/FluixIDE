(function () {
  const PREFIX = "fluix_cloud_";

  window.FluixCloud = {
    async save(code, payload) {
      if (!code) return false;
      try {
        localStorage.setItem(PREFIX + code.toUpperCase(), JSON.stringify({
          ...payload,
          updatedAt: Date.now()
        }));
        return true;
      } catch (_) {
        return false;
      }
    },

    async load(code) {
      if (!code) return null;
      try {
        const raw = localStorage.getItem(PREFIX + code.toUpperCase());
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    }
  };
})();