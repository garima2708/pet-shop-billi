"use server";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { ApiError } from "@/server/http";
import { cancelOrder } from "@/server/orders";

// Cancel before packing: stock goes back and the (simulated) payment is refunded.
export async function cancelOrderAction(formData: FormData) {
  const ref = String(formData.get("ref") ?? "");
  const user = await getCurrentUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(`/orders/${ref}`)}`);
  let problem = "";
  try {
    await cancelOrder(ref, user.id, "Cancelled by customer");
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    problem = err.message;
  }
  redirect(`/orders/${encodeURIComponent(ref)}${problem ? `?problem=${encodeURIComponent(problem)}` : ""}`);
}
