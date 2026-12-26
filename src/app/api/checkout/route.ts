// POST /api/checkout { items, shipping, notes? } — place an order and pay for it in
// one go (the Pay button). Payment is simulated, so the order comes back paid.
import { requireUserId } from "@/server/auth";
import { api, ok, readJson } from "@/server/http";
import { checkout, orderInput } from "@/server/orders";

export const POST = api(async (request) => {
  const userId = await requireUserId(request);
  return ok(await checkout(userId, await readJson(request, orderInput)), 201);
});
