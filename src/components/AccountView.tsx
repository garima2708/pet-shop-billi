"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { addCatAction, saveDetailsAction, signOutAction } from "@/app/(shop)/account/actions";
import type { Cat, Order } from "@/lib/catalog-types";
import { dollars } from "@/lib/format";
import { OrderTrack } from "./AskBilli";
import { useCart } from "./cart";
import { CatFace } from "./HeroCat";
import { ProductArt } from "./ProductArt";

const detailLabels = { name: "Name", phone: "Phone", email: "Email", address: "Delivery address" } as const;

export type AccountUser = { name: string; email: string; phone: string | null; address: string | null };

export function AccountView({ user, cats: startCats, orders }: { user: AccountUser; cats: Cat[]; orders: Order[] }) {
  const { add } = useCart();
  const [cats, setCats] = useState<Cat[]>(startCats);
  const [at, setAt] = useState(0);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [me, setMe] = useState(user);
  const [editing, setEditing] = useState(false);
  const [saving, startSaving] = useTransition();
  const [problem, setProblem] = useState("");
  const [again, setAgain] = useState<Record<string, boolean>>({});
  const cat = cats[at];

  const addCat = () => {
    const name = newName.trim();
    if (!name) return;
    startSaving(async () => {
      const result = await addCatAction(name);
      if (!result.ok) return setProblem(result.error);
      setProblem("");
      setCats((c) => [
        ...c,
        {
          id: result.id,
          name,
          coat: "#9AA7B8",
          mark: "#5B6472",
          line: "Add age, coat and home",
          facts: [["Weight", "Not weighed yet"], ["Birthday", "Not known"], ["Eats", "Not set yet"], ["Avoids", "Nothing yet"]],
          health: [],
          meds: [],
          visit: "Nothing booked",
          visitInfo: "Book a check-up to start a health record.",
          hasVisit: false,
        },
      ]);
      setAt(cats.length);
      setNewName("");
      setAdding(false);
    });
  };

  const toggleDetails = () => {
    if (!editing) return setEditing(true);
    startSaving(async () => {
      const result = await saveDetailsAction({ name: me.name, phone: me.phone ?? "", address: me.address ?? "" });
      if (!result.ok) return setProblem(result.error);
      setProblem("");
      setEditing(false);
    });
  };

  return (
    <main className="mx-auto max-w-[1280px] px-6 pt-12 pb-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="m-0 font-display text-[clamp(44px,5.4vw,72px)] leading-none font-extrabold tracking-[-0.04em]">My account</h1>
        <form action={signOutAction}>
          <button type="submit" className="press min-h-12 cursor-pointer rounded-lg bg-mist px-5 font-bold">
            Sign out
          </button>
        </form>
      </div>
      {problem && (
        <p role="alert" className="mt-4 mb-0 rounded-lg bg-[#FFF1E3] px-4 py-3 font-semibold text-rust">
          {problem}
        </p>
      )}

      <div role="group" aria-label="Your cats" className="mt-8 flex flex-wrap items-center gap-2">
        {cats.map((c, i) => (
          <button
            key={c.name + i}
            type="button"
            aria-pressed={i === at}
            onClick={() => setAt(i)}
            className={`press flex min-h-14 cursor-pointer items-center gap-2.5 rounded-full py-1.5 pr-5 pl-1.5 font-bold ${i === at ? "bg-blue text-white" : "bg-mist"}`}
          >
            <CatFace coat={c.coat} mark={c.mark} size={40} />
            {c.name}
          </button>
        ))}
        {adding ? (
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              addCat();
            }}
          >
            <label htmlFor="new-cat" className="sr-only">
              New cat&apos;s name
            </label>
            <input id="new-cat" autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Cat's name" className="min-h-14 rounded-full bg-white px-5 shadow-[inset_0_0_0_1px_#8A94A1]" />
            <button type="submit" disabled={saving} className="press min-h-14 cursor-pointer rounded-full bg-blue px-6 font-bold text-white disabled:opacity-60">
              {saving ? "Saving…" : "Save"}
            </button>
          </form>
        ) : (
          <button type="button" onClick={() => setAdding(true)} className="press min-h-14 cursor-pointer rounded-full bg-white px-5 font-bold shadow-[inset_0_0_0_1px_#8A94A1]">
            + Add a cat
          </button>
        )}
      </div>

      {!cat ? (
        <div className="mt-8 rounded-[14px] bg-mist p-8">
          <p className="m-0 text-xl">Add your cat to keep their details, visits and medicines in one place.</p>
        </div>
      ) : (
        <>
      <div className="mt-8 flex flex-wrap items-start gap-6">
        <section aria-label={cat.name} className="flex min-w-0 flex-[2_1_520px] flex-wrap gap-8 rounded-[14px] bg-mist p-8">
          <CatFace coat={cat.coat} mark={cat.mark} size={120} />
          <div className="min-w-0 flex-[1_1_280px]">
            <h2 className="m-0 font-display text-[44px] leading-none font-extrabold tracking-[-0.035em]">{cat.name}</h2>
            <p className="mt-2 text-lg text-muted">{cat.line}</p>
            {cat.facts.length > 0 && (
              <dl className="mt-5 mb-0 grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-x-6 gap-y-3">
                {cat.facts.map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-[15px] text-muted">{k}</dt>
                    <dd className="m-0 font-bold">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={`/ask?q=${encodeURIComponent(`I have a question about ${cat.name}`)}`} className="press rounded-lg bg-blue px-6 py-3 font-bold text-white no-underline hover:text-white">
                Ask Billi about {cat.name}
              </Link>
              <Link href="/book" className="press rounded-lg bg-white px-6 py-3 font-bold text-ink no-underline">
                Book a doctor
              </Link>
            </div>
          </div>
        </section>

        <section className="min-w-0 flex-[1_1_300px] rounded-[14px] bg-sky p-7">
          <h2 className="m-0 text-xl font-bold">{cat.name}&apos;s next visit</h2>
          <p className="mt-3 font-display text-[28px] leading-[1.1] font-extrabold">{cat.visit}</p>
          <p className="mt-2">{cat.visitInfo}</p>
          <Link href={cat.visitRef ? `/appointments/${cat.visitRef}` : "/book"} className="mt-4 inline-block font-bold">
            {cat.hasVisit ? "Change visit" : "Book a visit"}
          </Link>
        </section>
      </div>

      <div className="mt-6 flex flex-wrap items-start gap-6">
        <section className="min-w-0 flex-[1_1_380px] rounded-[14px] p-7 shadow-[inset_0_0_0_1px_#D5DAE1]">
          <h2 className="m-0 text-xl font-bold">Health record</h2>
          {cat.health.length === 0 ? (
            <p className="mt-3 text-muted">Nothing added yet.</p>
          ) : (
            <dl className="mt-3 mb-0">
              {cat.health.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-line py-3 last:border-0">
                  <dt className="text-muted">{k}</dt>
                  <dd className="m-0 font-bold">{v}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
        <section className="min-w-0 flex-[1_1_380px] rounded-[14px] p-7 shadow-[inset_0_0_0_1px_#D5DAE1]">
          <h2 className="m-0 text-xl font-bold">Medicines</h2>
          {cat.meds.length === 0 ? (
            <p className="mt-3 text-muted">
              Nothing added yet.{" "}
              <Link href="/pharmacy" className="font-bold">
                Go to the pharmacy
              </Link>
            </p>
          ) : (
            <ul className="m-0 mt-3 list-none p-0">
              {cat.meds.map((m) => (
                <li key={m.name} className="flex items-center gap-4 border-b border-line py-3 last:border-0">
                  <span className="block w-12 shrink-0 rounded-md bg-mist p-1">
                    <ProductArt kind={m.kind} tone={m.tone} />
                  </span>
                  <span className="flex-1">
                    <strong className="block">{m.name}</strong>
                    <span className="text-muted">{m.info}</span>
                  </span>
                  <Link href="/pharmacy" className="font-bold">
                    Refill
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
        </>
      )}

      <section className="mt-14">
        <h2 className="m-0 font-display text-[42px] leading-[1.1] font-extrabold tracking-[-0.03em]">Your orders</h2>
        <div className="mt-6 flex flex-col gap-5">
          {orders.length === 0 && (
            <p className="m-0 rounded-[14px] bg-mist p-8 text-xl">
              No orders yet.{" "}
              <Link href="/food" className="font-bold">
                Shop cat food
              </Link>
            </p>
          )}
          {orders.map((o) => (
            <article key={o.id} className="rounded-[14px] p-7 shadow-[inset_0_0_0_1px_#D5DAE1]">
              <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                <h3 className="m-0 text-xl font-bold">
                  <Link href={`/orders/${o.id}`} className="text-ink">
                    Order {o.id}
                  </Link>
                </h3>
                <span className="text-muted">{o.date}</span>
                <span className={`rounded-full px-3 py-1 text-[15px] font-bold ${o.status === "Delivered" || o.status === "Cancelled" ? "bg-mist" : "bg-sky text-blue-dark"}`}>{o.status}</span>
              </div>
              {o.status === "On the way" && (
                <div className="mt-4">
                  <strong className="text-lg">On its way to you</strong>
                  <OrderTrack step={2} dates={o.track} />
                </div>
              )}
              <ul className="m-0 mt-4 grid list-none grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3 p-0">
                {o.lines.map((l) => (
                  <li key={l.name + l.info} className="flex items-center gap-3 rounded-[10px] bg-mist p-3">
                    <span className="block w-14 shrink-0">
                      <ProductArt kind={l.kind} tone={l.tone} />
                    </span>
                    <span>
                      <strong className="block leading-tight">{l.name}</strong>
                      <span className="text-[15px] text-muted">{l.info}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
                <span className="text-xl font-bold">{dollars(o.total)}</span>
                <div className="flex flex-wrap gap-3">
                  <Link href={`/ask?q=${encodeURIComponent(o.status === "Delivered" ? `I want to return something from order ${o.id}` : `Where is my order ${o.id}?`)}`} className="press inline-flex min-h-12 items-center rounded-lg bg-mist px-5 font-bold text-ink no-underline">
                    {o.status === "Delivered" ? "Return or refund" : "Help with this order"}
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      o.lines.forEach((l) => add({ key: l.key ?? `${l.slug}|${l.info}`, slug: l.slug, name: l.name, info: l.info, kind: l.kind, tone: l.tone, price: l.price }, l.qty));
                      setAgain((a) => ({ ...a, [o.id]: true }));
                    }}
                    className={`press min-h-12 cursor-pointer rounded-lg px-5 font-bold ${again[o.id] ? "bg-sky text-blue-dark" : "bg-blue text-white"}`}
                  >
                    {again[o.id] ? "Added to cart" : "Buy again"}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-14 max-w-[720px] rounded-[14px] bg-mist p-8">
        <div className="flex items-center justify-between gap-4">
          <h2 className="m-0 text-2xl font-bold">Your details</h2>
          <button type="button" onClick={toggleDetails} disabled={saving} className="press min-h-12 cursor-pointer rounded-lg bg-white px-5 font-bold disabled:opacity-60">
            {editing ? (saving ? "Saving…" : "Save") : "Edit"}
          </button>
        </div>
        <dl className="mt-4 mb-0">
          {(Object.keys(detailLabels) as (keyof typeof detailLabels)[]).map((k) => (
            <div key={k} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-edge py-3 last:border-0">
              <dt className="text-muted">
                {editing && k !== "email" ? <label htmlFor={`me-${k}`}>{detailLabels[k]}</label> : detailLabels[k]}
              </dt>
              <dd className="m-0 min-w-0 flex-[1_1_240px] text-right font-semibold">
                {editing && k !== "email" ? (
                  <input id={`me-${k}`} value={me[k] ?? ""} onChange={(e) => setMe((x) => ({ ...x, [k]: e.target.value }))} className="min-h-11 w-full rounded-md bg-white px-3 text-right" />
                ) : (
                  me[k]
                )}
              </dd>
            </div>
          ))}
        </dl>
      </section>
    </main>
  );
}
