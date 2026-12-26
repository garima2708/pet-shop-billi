// GET /api/orders/{ref} — one order with its lines, payments, refunds and returns.
import { requireUserId } from "@/server/auth";
import { api, ok } from "@/server/http";
import { getOrder } from "@/server/orders";

export const GET = api(async (request, ctx: RouteContext<"/api/orders/[ref]">) => {
  const userId = await requireUserId(request);
  return ok(await getOrder({ ref: (await ctx.params).ref, userId }));
});
