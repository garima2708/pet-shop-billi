// GET /api/appointments/{ref} — one visit. PATCH — change it: any of { slotId,
// visitType, catId, reason, concerns, homeAddress, medicines }.
import { appointmentPatch, getAppointment, updateAppointment } from "@/server/appointments";
import { requireUserId } from "@/server/auth";
import { api, ok, readJson } from "@/server/http";

type Ctx = RouteContext<"/api/appointments/[ref]">;

export const GET = api(async (request, ctx: Ctx) => {
  const userId = await requireUserId(request);
  return ok(await getAppointment({ ref: (await ctx.params).ref, userId }));
});

export const PATCH = api(async (request, ctx: Ctx) => {
  const userId = await requireUserId(request);
  return ok(await updateAppointment(userId, (await ctx.params).ref, await readJson(request, appointmentPatch)));
});
