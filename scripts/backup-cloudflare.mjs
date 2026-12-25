// Canlı D1 bazasının və saytda istifadə olunan şəkillərin nüsxəsini kompüterə
// yazır. Canlı sayta heç nə yazmır, köhnə nüsxələri silmir.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const site = "https://www.incenseperfume.az";
const root =
  process.env.BACKUP_DIR || join(homedir(), "Documents", "incense-backup");
const images = join(root, "images");
await mkdir(images, { recursive: true });

const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
const file = join(root, `baza-${stamp}.sql`);
const config = join(root, "wrangler.json");
await writeFile(
  config,
  JSON.stringify({
    name: "incense-perfume",
    compatibility_date: "2026-05-15",
    d1_databases: [
      {
        binding: "DB",
        database_name: "incense-perfume",
        database_id: "791edffe-9e7c-4ea5-a20f-6f6f626cc766",
      },
    ],
  }),
);
try {
  execFileSync(
    process.execPath,
    [
      "./node_modules/wrangler/bin/wrangler.js",
      "d1",
      "export",
      "incense-perfume",
      "--remote",
      "--config",
      config,
      "--output",
      file,
    ],
    { stdio: ["ignore", "ignore", "inherit"] },
  );
} finally {
  await rm(config, { force: true });
}

// Nüsxə həqiqətən bərpa oluna bilirmi: müvəqqəti bazaya yükləyib yoxlayırıq.
const sql = await readFile(file, "utf8");
const db = new DatabaseSync(":memory:");
db.exec(sql);
const count = (table) =>
  db.prepare(`SELECT count(*) AS n FROM ${table}`).get().n;
const products = count("products");
if (!products) throw new Error("Nüsxədə məhsul yoxdur, etibar etməyin: " + file);

const data = ["products", "brands", "site_settings"]
  .flatMap((table) => db.prepare(`SELECT data FROM ${table}`).all())
  .map((row) => row.data)
  .join("\n");
const names = [
  ...new Set(
    [...data.matchAll(/\/api\/images\/([a-f0-9-]+\.(?:jpg|png|webp))/g)].map(
      (match) => match[1],
    ),
  ),
];
const queue = names.filter((name) => !existsSync(join(images, name)));
const fresh = queue.length;
const failed = [];
await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let name; (name = queue.shift()); ) {
      try {
        const response = await fetch(`${site}/api/images/${name}`, {
          signal: AbortSignal.timeout(30000),
        });
        if (!response.ok) throw new Error(String(response.status));
        const path = join(images, name);
        await writeFile(path + ".part", Buffer.from(await response.arrayBuffer()));
        await rename(path + ".part", path);
      } catch (error) {
        failed.push(`${name}: ${error.message}`);
      }
    }
  }),
);
console.log(
  `Baza: ${products} məhsul, ${count("brands")} brend, ${count("audit_log")} tarixçə qeydi`,
);
console.log(`Şəkillər: ${names.length} (yeni: ${fresh - failed.length})`);
console.log(`Qovluq: ${root}`);
if (failed.length) {
  console.error("Endirilməyən şəkillər:\n" + failed.join("\n"));
  process.exit(1);
}
