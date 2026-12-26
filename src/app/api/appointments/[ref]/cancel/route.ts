// POST /api/appointments/{ref}/cancel { reason? } — cancel a visit and free its time.
import { cancelAppointment, cancelInput } from "@/server/appointments";
import { requireUserId } from "@/server/auth";
import { api, ok, readJson } from "@/server/http";

export const POST = api(async (request, ctx: RouteContext<"/api/appointments/[ref]/cancel">) => {
  const userId = await requireUserId(request);
  const { reason } = await readJson(request, cancelInput);
  return ok(await cancelAppointment(userId, (await ctx.params).ref, reason));
});
