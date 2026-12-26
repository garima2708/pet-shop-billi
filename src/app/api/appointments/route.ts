// GET /api/appointments?upcoming=true — the customer's vet visits.
// POST — book one: { slotId, visitType, catId, reason, concerns?, homeAddress?, medicines? }.
import type { NextRequest } from "next/server";
import { appointmentInput, bookAppointment, listAppointments } from "@/server/appointments";
import { requireUserId } from "@/server/auth";
import { api, ok, readJson } from "@/server/http";

export const GET = api(async (request: NextRequest) => {
  const userId = await requireUserId(request);
  return ok({ appointments: await listAppointments(userId, { upcoming: request.nextUrl.searchParams.get("upcoming") === "true" }) });
});

export const POST = api(async (request) => {
  const userId = await requireUserId(request);
  return ok(await bookAppointment(userId, await readJson(request, appointmentInput)), 201);
});
