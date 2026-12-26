"use server";

import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { cancelAppointment, updateAppointment } from "@/server/appointments";
import { ApiError } from "@/server/http";

// Both use the same service as the API, then reopen the booking page with the outcome.
async function act(formData: FormData, run: (userId: number, ref: string) => Promise<unknown>, done: string) {
  const ref = String(formData.get("ref") ?? "");
  const page = `/appointments/${encodeURIComponent(ref)}`;
  const user = await getCurrentUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(page)}`);
  let problem = "";
  try {
    await run(user.id, ref);
  } catch (err) {
    if (!(err instanceof ApiError)) throw err;
    problem = err.message;
  }
  redirect(`${page}?${problem ? `problem=${encodeURIComponent(problem)}` : done}`);
}

export async function cancelAppointmentAction(formData: FormData) {
  await act(formData, (userId, ref) => cancelAppointment(userId, ref, "Cancelled by customer"), "cancelled=1");
}

export async function changeTimeAction(formData: FormData) {
  const slotId = Number(formData.get("slotId"));
  await act(
    formData,
    async (userId, ref) => {
      if (!Number.isSafeInteger(slotId) || slotId <= 0) throw new ApiError(400, "bad_request", "Pick a new time first.");
      await updateAppointment(userId, ref, { slotId });
    },
    "moved=1",
  );
}
