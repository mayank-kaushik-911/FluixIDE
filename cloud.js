(function () {
  const LOCAL_PREFIX = "fluix_cloud_";

  let sb = null;
  let initialization = null;

  async function initialize() {
    if (initialization) return initialization;

    initialization = (async () => {
      if (!window.supabase) {
        throw new Error("Supabase client failed to load.");
      }

      const config = window.FluixCloudConfig;
      if (!config.supabaseUrl || !config.supabaseAnonKey) {
        throw new Error("Cloud configuration is incomplete.");
      }

      sb = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
    })();

    return initialization;
  }

  window.FluixCloud = {
    isConfigured() {
      return Boolean(sb);
    },

    async signInWithGitHub() {
      await initialize();
      const redirectTo = window.location.origin + window.location.pathname.replace(/[^/]*$/, "ide.html");
      const { error } = await sb.auth.signInWithOAuth({
        provider: "github",
        options: {
          redirectTo,
          scopes: "read:user"
        }
      });
      if (error) throw error;
    },

    async signOut() {
      await initialize();
      await sb.auth.signOut();
    },

    async getUser() {
      await initialize();
      const { data } = await sb.auth.getUser();
      const user = data?.user;
      if (!user) return null;
      const meta = user.user_metadata || {};
      return {
        id: user.id,
        username: meta.user_name || meta.preferred_username || "github-user",
        name: meta.full_name || meta.name || meta.user_name || "GitHub User",
        avatar: meta.avatar_url || ""
      };
    },

    async onAuthStateChange(callback) {
      await initialize();
      return sb.auth.onAuthStateChange(async (_event, session) => {
        if (!session?.user) {
          callback(null);
          return;
        }
        const meta = session.user.user_metadata || {};
        callback({
          id: session.user.id,
          username: meta.user_name || meta.preferred_username || "github-user",
          name: meta.full_name || meta.name || meta.user_name || "GitHub User",
          avatar: meta.avatar_url || ""
        });
      });
    },

    async save(code, payload) {
      if (!code) return false;
      const cleanCode = code.trim().toUpperCase();
      try {
        localStorage.setItem(LOCAL_PREFIX + cleanCode, JSON.stringify({ ...payload, updatedAt: Date.now() }));
      } catch (_) {}

      await initialize();
      const user = await this.getUser();
      const { error } = await sb.from("workspaces").upsert({
        sync_code: cleanCode,
        user_id: user ? user.id : null,
        github_username: user ? user.username : null,
        files: payload.files || {},
        committed_files: payload.committedFiles || {},
        commits: payload.commits || [],
        updated_at: new Date().toISOString()
      }, { onConflict: "sync_code" });

      if (error) {
        console.error("Unable to save workspace to Supabase.", error);
      }
      return !error;
    },

    async load(code) {
      if (!code) return null;
      const cleanCode = code.trim().toUpperCase();

      await initialize();
      {
        const { data, error } = await sb
          .from("workspaces")
          .select("files, committed_files, commits, updated_at")
          .eq("sync_code", cleanCode)
          .maybeSingle();

        if (error) {
          console.error("Unable to load workspace from Supabase.", error);
        }
        if (!error && data) {
          const normalized = {
            files: data.files || {},
            committedFiles: data.committed_files || {},
            commits: data.commits || [],
            updatedAt: data.updated_at
          };
          try {
            localStorage.setItem(LOCAL_PREFIX + cleanCode, JSON.stringify(normalized));
          } catch (_) {}
          return normalized;
        }
      }

      try {
        const raw = localStorage.getItem(LOCAL_PREFIX + cleanCode);
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    },

    async listUserWorkspaces() {
      await initialize();
      const user = await this.getUser();
      if (!user) return [];
      const { data, error } = await sb
        .from("workspaces")
        .select("sync_code, updated_at")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false })
        .limit(10);
      if (error) {
        console.error("Unable to list user workspaces from Supabase.", error);
        return [];
      }
      return data || [];
    }
  };
})();