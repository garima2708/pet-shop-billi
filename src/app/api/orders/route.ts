// GET /api/orders?status=&limit=&before= — the customer's orders, newest first.
// POST /api/orders — place an order (stock is held) and pay later via /payments.
import type { NextRequest } from "next/server";
import { requireUserId } from "@/server/auth";
import { api, ok, readJson } from "@/server/http";
import { createOrder, getOrder, listOrders, orderInput } from "@/server/orders";

export const GET = api(async (request: NextRequest) => {
  const userId = await requireUserId(request);
  const q = request.nextUrl.searchParams;
  return ok(
    await listOrders(userId, {
      status: q.get("status") ?? undefined,
      limit: q.has("limit") ? Number(q.get("limit")) : undefined,
      before: q.get("before") ?? undefined,
    }),
  );
});

export const POST = api(async (request) => {
  const userId = await requireUserId(request);
  const ref = await createOrder(userId, await readJson(request, orderInput));
  return ok(await getOrder({ ref, userId }), 201);
});
