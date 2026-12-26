import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getOpenDays } from "@/lib/account";
import { requireCurrentUser } from "@/lib/auth";
import { dollars } from "@/lib/format";
import { getAppointment } from "@/server/appointments";
import { ApiError } from "@/server/http";
import { cancelAppointmentAction, changeTimeAction } from "./actions";

export const metadata: Metadata = { title: "Your visit" };

export default function AppointmentPage({ params, searchParams }: PageProps<"/appointments/[ref]">) {
  return (
    <main className="mx-auto max-w-[1280px] px-6 pt-12 pb-20">
      <Suspense fallback={<div className="h-[640px] rounded-[14px] bg-mist" aria-label="Loading your visit" />}>
        <Appointment params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const statusText: Record<string, string> = {
  booked: "Booked",
  confirmed: "Confirmed",
  completed: "Done",
  cancelled: "Cancelled",
  no_show: "Missed",
};

const TZ = "America/Los_Angeles";
const when = (d: Date) =>
  d.toLocaleString("en-US", { weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ });

async function Appointment({ params, searchParams }: Pick<PageProps<"/appointments/[ref]">, "params" | "searchParams">) {
  const { ref } = await params;
  const { booked, moved, cancelled, problem } = await searchParams;
  const user = await requireCurrentUser(`/appointments/${ref}`);
  const appt = await getAppointment({ ref, userId: user.id }).catch((err) => {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  });
  // The same doctor's free times that are open to this kind of visit.
  const openDays = (appt.canChange ? ((await getOpenDays())[appt.doctor.slug] ?? []) : [])
    .map((d) => ({ ...d, times: d.times.filter((t) => !t.visitType || t.visitType === appt.visitType.slug) }))
    .filter((d) => d.times.length > 0);
  const banner = booked ? `${appt.cat.name} is booked in.` : moved ? "Your visit has moved." : cancelled ? "Your visit is cancelled." : null;

  return (
    <>
      {banner && (
        <div role="status" className="mb-8 rounded-[14px] bg-sky p-7">
          <p className="m-0 font-display text-[32px] leading-tight font-extrabold">{banner}</p>
          {!cancelled && <p className="mt-2 mb-0 text-lg">You can change or cancel it here up to 2 hours before.</p>}
        </div>
      )}
      {typeof problem === "string" && (
        <p role="alert" className="mt-0 mb-8 rounded-lg bg-[#FFF1E3] px-4 py-3 font-semibold text-rust">
          {problem}
        </p>
      )}

      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h1 className="m-0 font-display text-[clamp(40px,5vw,64px)] leading-none font-extrabold tracking-[-0.04em]">
          {appt.cat.name}&apos;s visit
        </h1>
        <span className={`rounded-full px-4 py-1.5 font-bold ${appt.status === "booked" || appt.status === "confirmed" ? "bg-sky text-blue-dark" : "bg-mist"}`}>
          {statusText[appt.status]}
        </span>
      </div>
      <p className="mt-3 text-muted">Booking {appt.ref}</p>

      <div className="mt-8 flex flex-wrap items-start gap-10">
        <section aria-label="Details" className="min-w-0 flex-[2_1_520px]">
          <dl className="m-0 text-lg">
            {[
              ["When", when(appt.startsAt)],
              ["Where", appt.visitType.name],
              ["Doctor", appt.doctor.name],
              ["Reason", appt.reason],
              ...(appt.concerns ? [["Notes", appt.concerns]] : []),
              ...(appt.homeAddress ? [["Address", appt.homeAddress]] : []),
              ...(appt.medicines.length ? [["Pharmacy", appt.medicines.map((m) => m.productName).join(", ")]] : []),
            ].map(([k, v]) => (
              <div key={k} className="flex flex-wrap gap-x-6 border-b border-line py-4">
                <dt className="w-28 shrink-0 text-muted">{k}</dt>
                <dd className="m-0 min-w-0 flex-1 font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          {appt.cancelReason && <p className="mt-6 text-muted">{appt.cancelReason}.</p>}

          {appt.canChange && openDays.length > 0 && (
            <form action={changeTimeAction} className="mt-10">
              <input type="hidden" name="ref" value={appt.ref} />
              <h2 className="mt-0 mb-4 text-2xl font-bold">Change the time</h2>
              <div className="flex flex-col gap-5">
                {openDays.map((d) => (
                  <fieldset key={d.month + d.day} className="m-0 border-0 p-0">
                    <legend className="mb-2 font-bold">
                      {d.weekday} {d.month} {d.day}
                    </legend>
                    <div className="flex flex-wrap gap-2">
                      {d.times.map((t) => (
                        <label key={t.slotId} className="press flex min-h-12 cursor-pointer items-center gap-2 rounded-lg bg-mist px-4 font-semibold has-[:checked]:bg-blue has-[:checked]:text-white">
                          <input type="radio" name="slotId" value={t.slotId} required className="sr-only" />
                          {t.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
              <button type="submit" className="press mt-6 min-h-12 cursor-pointer rounded-lg bg-blue px-6 font-bold text-white">
                Move my visit
              </button>
            </form>
          )}
        </section>

        <aside className="min-w-0 flex-[1_1_320px] rounded-[14px] bg-mist p-7">
          <dl className="m-0">
            <div className="flex justify-between text-xl font-bold">
              <dt>Visit fee</dt>
              <dd className="m-0">{dollars(appt.feeCents)}</dd>
            </div>
          </dl>
          <p className="mt-2 mb-0 text-[15px] text-muted">Paid at the visit.</p>
          {appt.canChange && (
            <form action={cancelAppointmentAction} className="mt-6">
              <input type="hidden" name="ref" value={appt.ref} />
              <button type="submit" className="press min-h-12 w-full cursor-pointer rounded-lg bg-white px-5 font-bold">
                Cancel this visit
              </button>
            </form>
          )}
        </aside>
      </div>

      <p className="mt-10 flex flex-wrap gap-6">
        <Link href="/account" className="font-bold">
          Back to your account
        </Link>
        <Link href="/book" className="font-bold">
          Book another visit
        </Link>
      </p>
    </>
  );
}
