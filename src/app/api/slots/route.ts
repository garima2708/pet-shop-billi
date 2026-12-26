// GET /api/slots?doctor=&visitType=&from=&to=&limit= — free times to book, soonest
// first. Public.
import type { NextRequest } from "next/server";
import { listFreeSlots, parseSlotQuery } from "@/server/appointments";
import { api, ok } from "@/server/http";

export const GET = api(async (request: NextRequest) => ok({ slots: await listFreeSlots(parseSlotQuery(request.nextUrl.searchParams)) }));
