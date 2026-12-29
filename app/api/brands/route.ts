import { handle, json, authorize, readJson } from "../../../lib/api";
import { listBrands, saveBrand } from "../../../lib/content";
// Admin girişi ilə saylara gizli məhsullar da daxildir.
export async function GET(req: Request) {
  return handle(async () => {
    const admin = req.headers.has("authorization");
    if (admin) await authorize(req, { write: false });
    return json({ data: await listBrands(admin) });
  });
}
export async function POST(req: Request) {
  return handle(async () => {
    await authorize(req);
    return json({ data: await saveBrand(await readJson(req)) }, 201);
  });
}
