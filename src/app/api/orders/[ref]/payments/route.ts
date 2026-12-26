// GET /api/orders/{ref}/payments — payments on an order.
// POST — pay for an order that is waiting for payment. There is no payment gateway:
// the payment is simulated and always succeeds.
import { requireUserId } from "@/server/auth";
import { api, ok } from "@/server/http";
import { getOrder, payOrder } from "@/server/orders";

type Ctx = RouteContext<"/api/orders/[ref]/payments">;

export const GET = api(async (request, ctx: Ctx) => {
  const userId = await requireUserId(request);
  const order = await getOrder({ ref: (await ctx.params).ref, userId });
  return ok({ payments: order.payments });
});

export const POST = api(async (request, ctx: Ctx) => {
  const userId = await requireUserId(request);
  const { ref } = await ctx.params;
  const payment = await payOrder(userId, ref);
  return ok({ payment, order: await getOrder({ ref, userId }) }, 201);
});
