// GET /api/refunds — every refund on the customer's orders, newest first.
import { requireUserId } from "@/server/auth";
import { api, ok } from "@/server/http";
import { listRefunds } from "@/server/refunds";

export const GET = api(async (request) => ok({ refunds: await listRefunds(await requireUserId(request)) }));
