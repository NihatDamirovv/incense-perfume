import { samples, type Product } from "../app/data";
import { ApiError, database, productSchema } from "./api";
import { env } from "cloudflare:workers";
import { z } from "zod";
import { arrange } from "./product-order";
import {
  productOrigin,
  matchesPrice,
  seasons,
  origins,
} from "./product-options";
type Stored = Product & { deleted?: boolean };
/** Bütün məhsullar, gizlilər daxil. Yalnız admin əməliyyatları üçün. */
export async function storedProducts() {
  const rows = await database()
    // Yeni parfümlər (sort_order NULL) birinci, sonra admin paneldə verilən
    // sıra gəlir. Redaktə (UPSERT) nə rowid-i, nə də sort_order-i dəyişir.
    .prepare(
      "SELECT data,sort_order,locked FROM products ORDER BY sort_order IS NOT NULL, sort_order, rowid DESC",
    )
    .all<{ data: string; sort_order: number | null; locked: number }>();
  if (!rows.results.length) return samples;
  const free: Product[] = [];
  const locked: { item: Product; slot: number }[] = [];
  for (const r of rows.results) {
    const p = JSON.parse(r.data) as Stored;
    if (p.deleted) continue;
    if (r.locked && r.sort_order !== null)
      locked.push({ item: { ...p, locked: true }, slot: r.sort_order });
    else free.push(p);
  }
  return arrange(free, locked);
}
/** Müştərilərin görə biləcəyi məhsullar. */
export async function allProducts() {
  return (await storedProducts())
    .filter((p) => !p.hidden)
    .map((p) => {
      const shown = { ...p };
      delete shown.locked;
      return shown;
    });
}
function findProduct(products: Product[], id: string) {
  const p = products.find((p) => p.id === id);
  if (!p) throw new ApiError(404, "Parfüm tapılmadı.", "NOT_FOUND");
  return p;
}
export async function getProduct(id: string) {
  return findProduct(await allProducts(), id);
}
export async function seedStatements() {
  const db = database();
  const row = await db.prepare("SELECT id FROM products LIMIT 1").first();
  return row
    ? []
    : samples.map((s) =>
        db
          .prepare("INSERT OR IGNORE INTO products(id,data) VALUES (?,?)")
          .bind(s.id, JSON.stringify(s)),
      );
}
export async function saveProduct(raw: unknown, id?: string) {
  const p = productSchema.parse(raw);
  delete p.locked;
  if (id) findProduct(await storedProducts(), id);
  if (p.image) {
    const file = await env.BUCKET?.head(p.image.replace("/api/images/", ""));
    if (!file)
      throw new ApiError(
        400,
        "Şəkil tapılmadı. Yenidən yükləyin.",
        "IMAGE_NOT_FOUND",
      );
  }
  const key = id || crypto.randomUUID();
  const data = { ...p, id: key };
  const db = database();
  await db.batch([
    ...(await seedStatements()),
    db
      .prepare(
        "INSERT INTO products(id,data) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
      )
      .bind(key, JSON.stringify(data)),
    db
      .prepare(
        "INSERT INTO audit_log(id,action,product_id,created_at) VALUES (?,?,?,?)",
      )
      .bind(
        crypto.randomUUID(),
        id ? "product.update" : "product.create",
        key,
        Date.now(),
      ),
  ]);
  return data;
}
const orderSchema = z
  .object({
    ids: z
      .array(z.string().regex(/^[a-zA-Z0-9-]{1,64}$/))
      .min(1)
      .max(3000)
      .refine((v) => new Set(v).size === v.length, "Məhsul təkrarlanır"),
    lock: z.object({ id: z.string(), locked: z.boolean() }).strict().optional(),
  })
  .strict();
export async function saveProductOrder(raw: unknown) {
  const { ids, lock } = orderSchema.parse(raw);
  const products = await storedProducts();
  const current = new Set(products.map((p) => p.id));
  if (
    ids.length !== current.size ||
    ids.some((id) => !current.has(id)) ||
    (lock && !current.has(lock.id))
  )
    throw new ApiError(
      409,
      "Məhsul siyahısı dəyişib. Səhifəni yeniləyib yenidən cəhd edin.",
      "ORDER_CONFLICT",
    );
  if (products.some((p, i) => p.locked && ids[i] !== p.id))
    throw new ApiError(
      409,
      "Kilidli parfümün yeri dəyişdirilə bilməz. Əvvəlcə kilidini açın.",
      "PRODUCT_LOCKED",
    );
  const db = database();
  await db.batch([
    ...(await seedStatements()),
    db
      .prepare(
        "UPDATE products SET sort_order=o.key FROM json_each(?) AS o WHERE products.id=o.value",
      )
      .bind(JSON.stringify(ids)),
    ...(lock
      ? [
          db
            .prepare("UPDATE products SET locked=? WHERE id=?")
            .bind(lock.locked ? 1 : 0, lock.id),
        ]
      : []),
    db
      .prepare(
        "INSERT INTO audit_log(id,action,product_id,created_at) VALUES (?,?,?,?)",
      )
      .bind(
        crypto.randomUUID(),
        !lock
          ? "product.reorder"
          : lock.locked
            ? "product.lock"
            : "product.unlock",
        lock?.id ?? null,
        Date.now(),
      ),
  ]);
  return { ids };
}
export async function deleteProduct(id: string) {
  findProduct(await storedProducts(), id);
  const db = database();
  await db.batch([
    ...(await seedStatements()),
    db
      .prepare(
        "INSERT INTO products(id,data) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
      )
      .bind(id, JSON.stringify({ id, deleted: true })),
    db
      .prepare(
        "INSERT INTO audit_log(id,action,product_id,created_at) VALUES (?,?,?,?)",
      )
      .bind(crypto.randomUUID(), "product.delete", id, Date.now()),
  ]);
}
export async function queryProducts(url: URL) {
  const p = url.searchParams;
  const page = Number(p.get("page") || 1),
    limit = Number(p.get("limit") || 12),
    min = p.has("minPrice") ? Number(p.get("minPrice")) : 0,
    max = p.has("maxPrice") ? Number(p.get("maxPrice")) : Infinity;
  const sort = p.get("sort") || "default";
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isFinite(min) ||
    min < 0 ||
    Number.isNaN(max) ||
    max < min ||
    !["default", "price_asc", "price_desc"].includes(sort)
  )
    throw new ApiError(
      400,
      "Filtr və səhifələmə parametrlərini yoxlayın.",
      "INVALID_QUERY",
    );
  if (
    (p.has("origin") &&
      !origins.includes(p.get("origin") as (typeof origins)[number])) ||
    (p.has("season") &&
      !seasons.includes(p.get("season") as (typeof seasons)[number]))
  )
    throw new ApiError(400, "Filtr düzgün deyil.", "INVALID_QUERY");
  const q = (p.get("q") || "").toLocaleLowerCase("az");
  let rows = (await allProducts()).filter(
    (x) =>
      (!p.get("brand") || x.brand === p.get("brand")) &&
      (!p.get("gender") || x.gender === p.get("gender")) &&
      `${x.name} ${x.brand} ${x.notes}`.toLocaleLowerCase("az").includes(q) &&
      matchesPrice(x, min, max) &&
      (!p.get("origin") || productOrigin(x) === p.get("origin")) &&
      (!p.get("season") || (x.seasons || []).includes(p.get("season")!)) &&
      (!p.has("available") || String(x.available) === p.get("available")),
  );
  if (sort === "price_asc") rows.sort((a, b) => a.price - b.price);
  if (sort === "price_desc") rows.sort((a, b) => b.price - a.price);
  return {
    data: rows.slice((page - 1) * limit, page * limit),
    pagination: {
      page,
      limit,
      total: rows.length,
      pages: Math.ceil(rows.length / limit),
    },
  };
}
