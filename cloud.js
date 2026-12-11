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
      } catch (err) {
        console.error("Unable to save workspace to local storage.", err);
        return false;
      }
    },

    async load(code) {
      if (!code) return null;
      try {
        const raw = localStorage.getItem(PREFIX + code.toUpperCase());
        return raw ? JSON.parse(raw) : null;
      } catch (err) {
        console.error("Unable to load workspace from local storage.", err);
        return null;
      }
    }
  };
})();