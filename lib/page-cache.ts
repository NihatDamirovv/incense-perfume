type CacheEnv = Cloudflare.Env & { CF_VERSION_METADATA?: { id: string } };

/** Eyni URL üçün fərqli cavab verə bilən framework başlıqları (Vary). */
const VARY = [
  "rsc",
  "next-router-state-tree",
  "next-router-prefetch",
  "next-router-segment-prefetch",
  "next-url",
  "x-vinext-interception-context",
  "x-vinext-mounted-slots",
  "x-vinext-rsc-render-mode",
];

/**
 * İctimai səhifələrin hazır nüsxəsini Cloudflare keşində saxlayır ki, hər
 * ziyarətdə render üçün CPU sərf olunmasın. Açara deploy versiyası və son
 * audit qeydi daxildir: məzmunu dəyişən hər admin əməliyyatı audit_log-a
 * yazıldığı üçün dəyişiklik dərhal görünür.
 * CF_VERSION_METADATA olmayan mühitlərdə (lokal, EC2) keş işləmir.
 */
export async function cachedPage(
  request: Request,
  env: CacheEnv,
  ctx: { waitUntil(promise: Promise<unknown>): void },
  render: () => Response | Promise<Response>,
): Promise<Response> {
  const url = new URL(request.url);
  const deployment = env.CF_VERSION_METADATA?.id;
  if (
    !deployment ||
    !env.DB ||
    request.method !== "GET" ||
    /^\/(api|admin|_next)(\/|\.|$)/.test(url.pathname)
  )
    return render();

  let key: Request;
  let cache: Cache;
  try {
    const last = await env.DB.prepare(
      "SELECT id FROM audit_log ORDER BY created_at DESC, rowid DESC LIMIT 1",
    ).first<{ id: string }>();
    url.searchParams.set(
      "__page_cache",
      JSON.stringify([
        deployment,
        last?.id ?? "",
        ...VARY.map((name) => request.headers.get(name) ?? ""),
      ]),
    );
    key = new Request(url);
    cache = (caches as unknown as { default: Cache }).default;
    const hit = await cache.match(key);
    if (hit) {
      const headers = new Headers(hit.headers);
      headers.set("Cache-Control", "no-store, must-revalidate");
      headers.set("X-Page-Cache", "HIT");
      return new Response(hit.body, { status: hit.status, headers });
    }
  } catch {
    return render();
  }

  const response = await render();
  if (response.status !== 200 || response.headers.has("Set-Cookie"))
    return response;
  const stored = new Response(response.clone().body, response);
  stored.headers.set("Cache-Control", "public, max-age=86400");
  stored.headers.delete("Vary");
  ctx.waitUntil(cache.put(key, stored).catch(() => {}));
  const result = new Response(response.body, response);
  result.headers.set("X-Page-Cache", "MISS");
  return result;
}
