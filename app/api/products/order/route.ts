import { handle, json, authorize, readJson } from "../../../../lib/api";
import { saveProductOrder } from "../../../../lib/catalog";
export async function PUT(req: Request) {
  return handle(async () => {
    await authorize(req);
    return json({ data: await saveProductOrder(await readJson(req, 200000)) });
  });
}
