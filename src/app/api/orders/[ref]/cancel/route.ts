// POST /api/orders/{ref}/cancel { reason? } — cancel before the order is packed.
// Stock is released and a paid order is refunded in full.
import { z } from "zod";
import { requireUserId } from "@/server/auth";
import { api, ok, readJson } from "@/server/http";
import { cancelOrder } from "@/server/orders";

const body = z.object({ reason: z.string().trim().min(1).max(500).default("Cancelled by customer") });

export const POST = api(async (request, ctx: RouteContext<"/api/orders/[ref]/cancel">) => {
  const userId = await requireUserId(request);
  const { reason } = await readJson(request, body);
  return ok(await cancelOrder((await ctx.params).ref, userId, reason));
});
