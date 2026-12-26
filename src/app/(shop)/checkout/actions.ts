"use server";

// The Pay button. There is no payment gateway: the order is placed and marked paid
// in one transaction (server/orders.ts checkout).
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { ApiError } from "@/server/http";
import { checkout, shippingInput, skusForCart } from "@/server/orders";

export type ShippingField = keyof z.infer<typeof shippingInput>;
export type PlaceOrderResult =
  | { ok: true; ref: string }
  | { ok: false; error: string; fieldErrors?: Partial<Record<ShippingField, string>>; signedOut?: boolean };

const cartLines = z
  .array(z.object({ key: z.string().min(1).max(300), qty: z.number().int().min(1).max(99) }))
  .min(1)
  .max(50);

const fieldMessages: Record<ShippingField, string> = {
  name: "Enter the name to deliver to.",
  line1: "Enter a street address.",
  line2: "Keep this under 200 characters.",
  city: "Enter a city.",
  state: "Choose a state.",
  postalCode: "Enter a 5-digit ZIP code.",
  phone: "Keep the phone number under 30 characters.",
};

export async function placeOrderAction(input: { lines: unknown; shipping: unknown }): Promise<PlaceOrderResult> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Please sign in again to place your order.", signedOut: true };

  const shipping = shippingInput.safeParse(input.shipping);
  if (!shipping.success) {
    const fieldErrors: Partial<Record<ShippingField, string>> = {};
    for (const issue of shipping.error.issues) {
      const key = issue.path[0] as ShippingField;
      fieldErrors[key] ??= fieldMessages[key];
    }
    return { ok: false, error: "Please check your delivery address.", fieldErrors };
  }
  const lines = cartLines.safeParse(input.lines);
  if (!lines.success) return { ok: false, error: "Your cart is empty or has something odd in it." };

  try {
    const items = await skusForCart(lines.data);
    const order = await checkout(user.id, { items, shipping: shipping.data });
    return { ok: true, ref: order.ref };
  } catch (err) {
    if (err instanceof ApiError) {
      // Problems with particular items (out of stock, needs a prescription…).
      const detail = err.fields ? [...new Set(Object.values(err.fields))].join(" ") : "";
      return { ok: false, error: [err.message, detail].filter(Boolean).join(" ") };
    }
    throw err;
  }
}
