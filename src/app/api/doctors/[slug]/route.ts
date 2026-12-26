// GET /api/doctors/{slug}?visitType= — one doctor with working hours and every free
// slot in the next 14 days. Public.
import type { NextRequest } from "next/server";
import { getDoctorAvailability } from "@/server/availability";
import { api, ok } from "@/server/http";

export const GET = api(async (request: NextRequest, ctx: RouteContext<"/api/doctors/[slug]">) =>
  ok(await getDoctorAvailability((await ctx.params).slug, { visitType: request.nextUrl.searchParams.get("visitType") ?? undefined })),
);
