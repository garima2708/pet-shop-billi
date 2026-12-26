// GET /api/returns — the customer's returns. POST — return items from a delivered order; refunded at once.
import { requireUserId } from "@/server/auth";
import { api, ok, readJson } from "@/server/http";
import { listReturns, requestReturn, returnInput } from "@/server/returns";

export const GET = api(async (request) => ok({ returns: await listReturns(await requireUserId(request)) }));

export const POST = api(async (request) => {
  const userId = await requireUserId(request);
  return ok(await requestReturn(userId, await readJson(request, returnInput)), 201);
});
