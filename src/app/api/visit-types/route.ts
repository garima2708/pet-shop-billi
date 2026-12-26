// GET /api/visit-types — kinds of visit (clinic, home, video) and their fees. Public.
import { listVisitTypes } from "@/server/appointments";
import { api, ok } from "@/server/http";

export const GET = api(async () => ok({ visitTypes: await listVisitTypes() }));
