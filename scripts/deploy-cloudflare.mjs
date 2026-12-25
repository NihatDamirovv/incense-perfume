// `npm run build` nəticəsini real Cloudflare hesabına yükləyir.
// ADMIN_PASSWORD burada saxlanmır: Worker secret kimi bir dəfə təyin edilir.
import { readFile, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const config = JSON.parse(await readFile("dist/server/wrangler.json", "utf8"));
config.name = config.topLevelName = "incense-perfume";
config.workers_dev = true;
config.preview_urls = false;
config.routes = ["incenseperfume.az", "www.incenseperfume.az"].map((pattern) => ({
  pattern,
  custom_domain: true,
}));
config.d1_databases = [
  {
    binding: "DB",
    database_name: "incense-perfume",
    database_id: "791edffe-9e7c-4ea5-a20f-6f6f626cc766",
  },
];
config.r2_buckets = [
  { binding: "BUCKET", bucket_name: "incense-perfume-images" },
];
// Səhifə keşinin açarı üçün (lib/page-cache.ts).
config.version_metadata = { binding: "CF_VERSION_METADATA" };
const path = "dist/server/wrangler.production.json";
await writeFile(path, JSON.stringify(config));
const result = spawnSync(
  process.execPath,
  [
    "./node_modules/wrangler/bin/wrangler.js",
    "deploy",
    "--config",
    path,
    ...process.argv.slice(2),
  ],
  { stdio: "inherit" },
);
process.exit(result.status ?? 1);
