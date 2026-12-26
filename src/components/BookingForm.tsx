"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { bookAction } from "@/app/(shop)/book/actions";
import type { OpenDay } from "@/lib/account";
import type { Doctor, Product, VisitType } from "@/lib/catalog-types";
import { dollars } from "@/lib/format";
import { ProductArt } from "./ProductArt";

const reasons = ["Not eating", "Vomiting", "Itching or skin", "Fleas or ticks", "Ears", "Cold symptoms", "Diet and weight", "Vaccination", "Behaviour", "Check-up"];

const pill = (on: boolean) => `press min-h-12 cursor-pointer rounded-lg px-5 font-semibold ${on ? "bg-blue text-white" : "bg-mist text-ink"}`;

type Props = {
  doctors: Doctor[];
  visitTypes: VisitType[];
  medicines: Product[];
  openDays: Record<string, OpenDay[]>;
  // null when signed out; the customer's cats when signed in.
  cats: { id: number; name: string }[] | null;
};

// Doctors, visit types, open slots (doctor_slots) and medicines come from Postgres.
// Confirm saves the booking (book/actions.ts) and opens it at /appointments/{ref}.
export function BookingForm({ doctors, visitTypes, medicines: stock, openDays, cats }: Props) {
  const router = useRouter();
  // A doctor's open days, keeping only times open to the chosen kind of visit.
  const daysFor = (doctor: string | undefined, visitType: string | undefined): OpenDay[] =>
    (doctor ? (openDays[doctor] ?? []) : [])
      .map((d) => ({ ...d, times: d.times.filter((t) => !t.visitType || t.visitType === visitType) }))
      .filter((d) => d.times.length > 0);
  const firstSlot = (doctor: string | undefined, visitType: string | undefined) => daysFor(doctor, visitType)[0]?.times[0]?.slotId ?? 0;
  const firstDoc = Math.max(0, doctors.findIndex((d) => daysFor(d.slug, visitTypes[0]?.slug).length > 0));

  const [reason, setReason] = useState(reasons[0]);
  const [place, setPlace] = useState(0);
  const [doc, setDoc] = useState(firstDoc);
  const [day, setDay] = useState(0);
  const [slotId, setSlotId] = useState(firstSlot(doctors[firstDoc]?.slug, visitTypes[0]?.slug));
  const [catId, setCatId] = useState(cats?.[0]?.id ?? 0);
  const [concerns, setConcerns] = useState("");
  const [meds, setMeds] = useState<Record<string, boolean>>({});
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const chosen = stock.filter((m) => meds[m.slug]);
  const medSum = chosen.reduce((a, m) => a + m.sizes[0].price, 0);
  const visit = visitTypes[place];
  const days = daysFor(doctors[doc]?.slug, visit?.slug);
  const today = days[day] ?? days[0];
  const times = today?.times ?? [];
  const time = times.find((t) => t.slotId === slotId);
  const when = today && time ? `${today.weekday} ${today.month} ${today.day}, ${time.label}` : "No times free";
  const change = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setError("");
  };
  const confirm = () =>
    startTransition(async () => {
      const result = await bookAction({
        slotId,
        visitType: visit.slug,
        catId,
        reason,
        concerns,
        medicines: chosen.map((m) => m.slug),
      });
      // Only failures come back; on success the action opens the booking.
      if (result?.error) {
        setError(result.error);
        router.refresh(); // the time may have just been taken: reload free times
      }
    });

  return (
    <main className="mx-auto max-w-[1280px] px-6 pt-12 pb-20">
      <h1 className="m-0 font-display text-[clamp(44px,5.4vw,72px)] leading-none font-extrabold tracking-[-0.04em]">Book a doctor</h1>
      <div role="note" className="mt-6 rounded-[10px] bg-[#FFF4E5] px-6 py-4 text-lg">
        <strong>Struggling to breathe, unable to pee, or ate something poisonous?</strong> Don&apos;t book: go to your nearest 24-hour emergency vet now. For poisoning, call ASPCA Animal Poison Control on (888) 426-4435.
      </div>

      <div className="mt-10 flex flex-wrap items-start gap-10">
        <div className="flex min-w-0 flex-[2_1_560px] flex-col gap-10">
          <Step title="What's going on?">
            <div className="flex flex-wrap gap-2">
              {reasons.map((r) => (
                <button key={r} type="button" aria-pressed={reason === r} onClick={() => change(setReason)(r)} className={pill(reason === r)}>
                  {r}
                </button>
              ))}
            </div>
          </Step>

          <Step title="Where?">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
              {visitTypes.map((v, i) => (
                <button
                  key={v.name}
                  type="button"
                  aria-pressed={place === i}
                  onClick={() => {
                    change(setPlace)(i);
                    // Keep the chosen time if it's open to this kind of visit too.
                    const open = daysFor(doctors[doc]?.slug, v.slug);
                    const dayIndex = open.findIndex((d) => d.times.some((t) => t.slotId === slotId));
                    if (dayIndex >= 0) setDay(dayIndex);
                    else {
                      setDay(0);
                      setSlotId(open[0]?.times[0]?.slotId ?? 0);
                    }
                  }}
                  className={`press flex min-h-20 cursor-pointer flex-col items-start justify-center rounded-[10px] px-5 py-4 text-left ${place === i ? "bg-blue text-white" : "bg-mist"}`}
                >
                  <span className="font-bold">{v.name}</span>
                  <span>{dollars(v.feeCents)}</span>
                </button>
              ))}
            </div>
          </Step>

          <Step title="Which doctor?">
            <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
              {doctors.map((d, i) => {
                const next = daysFor(d.slug, visit?.slug)[0];
                return (
                <button
                  key={d.slug}
                  type="button"
                  aria-pressed={doc === i}
                  disabled={!next}
                  onClick={() => {
                    // Each doctor has their own free times.
                    change(setDoc)(i);
                    setDay(0);
                    setSlotId(firstSlot(d.slug, visit?.slug));
                  }}
                  className={`press flex cursor-pointer flex-col gap-3 rounded-[10px] p-4 text-left disabled:cursor-default disabled:opacity-60 ${doc === i ? "bg-sky shadow-[inset_0_0_0_2px_#1F6FEB]" : "bg-mist"}`}
                >
                  <div className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-lg bg-white font-display text-5xl font-extrabold text-blue">
                    {d.photoUrl ? (
                      <Image src={d.photoUrl} alt="" fill sizes="(max-width: 475px) calc(100vw - 80px), 240px" className="object-cover" />
                    ) : (
                      <span aria-hidden>{d.name.replace(/^Dr\.\s*/, "").split(" ").map((w) => w[0]).join("")}</span>
                    )}
                  </div>
                  <span>
                    <strong className="block">{d.name}</strong>
                    {d.specialty}
                    {d.yearsExperience ? <span className="block text-[15px] text-muted">{d.yearsExperience} years with cats</span> : null}
                  </span>
                  <span className="text-[15px] leading-snug">
                    <span className="block font-semibold">{d.hours || "Hours not set"}</span>
                    {next ? `Next free ${next.weekday} ${next.times[0].label}` : "No times free in the next 2 weeks"}
                  </span>
                  <span className="text-[15px] leading-snug text-muted">{d.description}</span>
                </button>
                );
              })}
            </div>
          </Step>

          <Step title="When?">
            <div className="mb-4 grid grid-cols-[repeat(auto-fit,minmax(80px,1fr))] gap-2">
              {days.map(({ weekday: wd, day: num, month, times: dayTimes }, i) => (
                <button
                  key={wd + num}
                  type="button"
                  aria-pressed={day === i}
                  aria-label={`${wd} ${month} ${num}`}
                  onClick={() => {
                    change(setDay)(i);
                    const same = dayTimes.find((t) => t.label === time?.label);
                    setSlotId((same ?? dayTimes[0]).slotId);
                  }}
                  className={`press flex min-h-20 cursor-pointer flex-col items-center justify-center rounded-[10px] ${day === i ? "bg-blue text-white" : "bg-mist"}`}
                >
                  <span className="text-[15px]">{wd}</span>
                  <span className="text-2xl font-bold">{num}</span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {times.map((t) => (
                <button key={t.slotId} type="button" aria-pressed={slotId === t.slotId} onClick={() => change(setSlotId)(t.slotId)} className={pill(slotId === t.slotId)}>
                  {t.label}
                </button>
              ))}
            </div>
          </Step>

          <Step title="Anything from the pharmacy?">
            <p className="-mt-2 mb-4 text-muted">We&apos;ll have it ready with your visit. The doctor checks it suits your cat first.</p>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-3">
              {stock.map((m) => {
                const on = !!meds[m.slug];
                return (
                  <button
                    key={m.slug}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      setMeds((x) => ({ ...x, [m.slug]: !x[m.slug] }));
                      setError("");
                    }}
                    className={`press card flex cursor-pointer items-center gap-3 rounded-[10px] p-4 text-left ${on ? "bg-blue text-white" : "bg-mist"}`}
                  >
                    <span className="pic block w-14 shrink-0 rounded-md bg-white p-1">
                      <ProductArt kind={m.kind} tone={m.tone} />
                    </span>
                    <span>
                      <strong className="block leading-tight">{m.name}</strong>
                      {dollars(m.sizes[0].price)}
                    </span>
                  </button>
                );
              })}
            </div>
            <Link href="/pharmacy" className="mt-4 inline-block font-bold">
              See the whole pharmacy
            </Link>
          </Step>
        </div>

        <aside aria-label="Your booking" className="sticky top-6 min-w-0 flex-[1_1_320px] rounded-[14px] bg-mist p-7">
          <h2 className="m-0 font-display text-[30px] leading-none font-extrabold tracking-[-0.03em]">Your booking</h2>
          {cats && cats.length > 0 && (
            <fieldset className="mt-5 border-0 p-0">
              <legend className="font-bold">Which cat?</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {cats.map((c) => (
                  <button key={c.id} type="button" aria-pressed={catId === c.id} onClick={() => change(setCatId)(c.id)} className={pill(catId === c.id)}>
                    {c.name}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
          {cats && (
            <>
              <label className="mt-5 block font-bold" htmlFor="concerns">
                Anything the doctor should know?
              </label>
              <textarea
                id="concerns"
                value={concerns}
                maxLength={2000}
                rows={3}
                onChange={(e) => setConcerns(e.target.value)}
                className="mt-2 w-full rounded-lg bg-white px-4 py-3 text-lg shadow-[inset_0_0_0_1px_#8A94A1]"
              />
            </>
          )}
          <dl className="mt-5 mb-0">
            {[
              ["Reason", reason],
              ["Where", visit.name],
              ["Doctor", doctors[doc].name],
              ["When", when],
              ["Visit fee", dollars(visit.feeCents)],
              ["Pharmacy", medSum ? dollars(medSum) : "None"],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-1.5">
                <dt className="text-muted">{k}</dt>
                <dd className="m-0 text-right font-semibold">{v}</dd>
              </div>
            ))}
            <div className="mt-2 flex justify-between border-t border-edge pt-4 text-xl font-bold">
              <dt>Total</dt>
              <dd className="m-0">{dollars(visit.feeCents + medSum)}</dd>
            </div>
          </dl>
          <p className="mt-2 mb-0 text-[15px] text-muted">You pay at the visit. Pharmacy items are only added if the doctor agrees.</p>
          {error && (
            <p role="alert" className="mt-4 mb-0 rounded-lg bg-[#FFF1E3] px-4 py-3 font-semibold text-rust">
              {error}
            </p>
          )}
          {cats === null ? (
            <Link href="/signin?next=/book" className="press mt-6 flex min-h-14 w-full items-center justify-center rounded-lg bg-blue text-lg font-bold text-white no-underline">
              Sign in to book
            </Link>
          ) : cats.length === 0 ? (
            <Link href="/account" className="press mt-6 flex min-h-14 w-full items-center justify-center rounded-lg bg-blue text-lg font-bold text-white no-underline">
              Add your cat to book
            </Link>
          ) : (
            <button
              type="button"
              onClick={confirm}
              disabled={pending || !time}
              className="press mt-6 min-h-14 w-full cursor-pointer rounded-lg bg-blue text-lg font-bold text-white disabled:cursor-default disabled:opacity-60"
            >
              {pending ? "Booking…" : "Confirm booking"}
            </button>
          )}
        </aside>
      </div>
    </main>
  );
}

function Step({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mt-0 mb-4 text-2xl font-bold">{title}</h2>
      {children}
    </section>
  );
}
