// GET /api/doctors?date=&visitType= — doctors with their working hours and next free
// time. With date (YYYY-MM-DD, clinic time), only doctors free that day. Public.
import type { NextRequest } from "next/server";
import { listDoctorAvailability } from "@/server/availability";
import { api, ok } from "@/server/http";

export const GET = api(async (request: NextRequest) => {
  const q = request.nextUrl.searchParams;
  return ok({ doctors: await listDoctorAvailability({ date: q.get("date") ?? undefined, visitType: q.get("visitType") ?? undefined }) });
});
