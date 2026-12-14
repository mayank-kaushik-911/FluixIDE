const fs = require("fs");
const path = require("path");

const missing = ["SUPABASE_URL", "SUPABASE_ANON_KEY"].filter((name) => !process.env[name]);
if (missing.length) {
  console.error("Missing environment variables: " + missing.join(", "));
  process.exit(1);
}

const out = "dist";
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out);

const files = fs
  .readdirSync(".")
  .filter((f) => /\.(html|js|css)$/.test(f) && f !== "build-vercel.js" && f !== "cloud-config.js");
for (const f of files) fs.copyFileSync(f, path.join(out, f));

const config = {
  supabaseUrl: process.env.SUPABASE_URL,
  supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
  aiProxyUrl: process.env.AI_PROXY_URL || "",
};
fs.writeFileSync(path.join(out, "cloud-config.js"), "window.FluixCloudConfig = " + JSON.stringify(config) + ";\n");
console.log("Built " + (files.length + 1) + " files into " + out + "/");