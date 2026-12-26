// GET /api/returns/{ref} — one return with its items and refund.
import { requireUserId } from "@/server/auth";
import { api, ok } from "@/server/http";
import { getReturn } from "@/server/returns";

export const GET = api(async (request, ctx: RouteContext<"/api/returns/[ref]">) => {
  const userId = await requireUserId(request);
  return ok(await getReturn({ ref: (await ctx.params).ref, userId }));
});
