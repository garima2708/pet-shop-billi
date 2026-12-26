"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { cartLineFor } from "@/lib/cart-line";
import type { Order, Product, RegularBuy, VisitType } from "@/lib/catalog-types";
import { dollars } from "@/lib/format";
import { useCart, type CartLine } from "./cart";
import { CartStepper } from "./CartStepper";
import { HeroCat } from "./HeroCat";
import { ProductArt } from "./ProductArt";

// Ask Billi: the scripted cat-care helper from the design. Replies are rule-based for
// now; the facts in them (orders, cats, fees, free times, products) come from Postgres
// via AskData (loaded in app/ask/page.tsx). Bookings and refunds made in the chat are
// not saved yet.

export type PickTopic = "food" | "treats" | "litter" | "toys" | "pharmacy";
export type AskData = {
  signedIn: boolean;
  cats: { name: string }[];
  // The customer's latest order that isn't cancelled, with its item count.
  latestOrder: (Order & { itemCount: number; state: "preparing" | "shipped" | "delivered" }) | null;
  regularBuys: Record<string, RegularBuy[]>;
  doctorName: string;
  visitTypes: VisitType[];
  freeTimes: [string, string[]][];
  picks: Record<PickTopic, string[]>; // product slugs (product_picks "ask-…")
  products: Record<string, Product>; // every product the chat may show
};

type Ticket = { kind: string; big: string; small: string };
// A doctor visit or refund sorted in this chat, for "Sorted so far" (cart items come from the cart).
type Sorted = { key: string; kind: string; label: string; info: string };

const KIND: Record<string, string> = { food: "Food", toys: "Toy", pharmacy: "Pharmacy", litter: "Litter" };
type Msg = {
  me?: boolean;
  text: string;
  products?: string[];
  track?: boolean;
  card?: [string, string][];
  slots?: [string, string[]][];
  options?: string[];
  next?: string;
  ticket?: Ticket;
  link?: { label: string; href: string };
};
type Topic =
  | "bye" | "urgent" | "pharmacy" | "refund" | "cancel" | "address" | "book" | "person"
  | "concern" | "track" | "litter" | "treats" | "toys" | "food" | "other";

const prompts = [
  "Book a doctor for tomorrow morning",
  "My kitten won’t touch her food",
  "Return the cans she refused",
  "Buy her usual litter",
  "Refill her flea drops",
  "Why does he hide under the bed?",
  "Where is my order?",
];

// The side panel's two tabs.
type Panel = "regulars" | "sorted";
const PANELS: Panel[] = ["regulars", "sorted"];

function findTopic(t: string): Topic {
  const has = (r: RegExp) => r.test(t);
  if (has(/\bthank/i)) return "bye";
  if (has(/breath|poison|toxic|seizure|bleed|collaps|hit by|(can.?t|cannot|unable|not) (to )?pee/i)) return "urgent";
  if (has(/pharmac|medicine|\bmeds?\b|tablet|pill|flea|tick\b|worm|prescription|refill|eye drop|ear clean/i)) return "pharmacy";
  if (has(/refund|return|money back|damaged|wrong item/i)) return "refund";
  if (has(/cancel/i)) return "cancel";
  if (has(/address/i)) return "address";
  if (has(/\bbook|appointment|doctor|\bvet\b|vaccin|check.?up/i)) return "book";
  if (has(/person|human|someone|support|complain|charged|payment|coupon/i)) return "person";
  if (has(/\beat|sick|\bill\b|vomit|itch|pain|limp|\bhid(e|es|ing)\b|worr|sneez|won.?t touch|unwell|behav|aggress|\bpee|sofa|scared|losing weight/i)) return "concern";
  if (has(/track|where.*(order|parcel)/i)) return "track";
  if (has(/litter|smell|bowl|\bbed\b|carrier|brush/i)) return "litter";
  if (has(/treat|snack|reward/i)) return "treats";
  if (has(/toy|bored|play|scratch/i)) return "toys";
  if (has(/buy|reorder|usual|again|food|kitten|feed|senior|need more/i)) return "food";
  if (has(/track|order|parcel|deliver/i)) return "track";
  return "other";
}

const noOrders = (signedIn: boolean): Msg =>
  signedIn
    ? { text: "I can’t see any orders on your account yet. Anything I can help you find?" }
    : { text: "Sign in and I can look up your orders.", link: { label: "Sign in", href: "/signin?next=/ask" } };

function answersFor(data: AskData): Record<Topic, Msg> {
  const o = data.latestOrder;
  return {
    track: o
      ? {
          text:
            o.state === "delivered"
              ? `Order ${o.id} was delivered${o.track[3] ? ` on ${o.track[3]}` : ""}.`
              : o.state === "shipped"
                ? `Order ${o.id} is on the way.`
                : `We’re getting order ${o.id} ready.`,
          track: true,
        }
      : noOrders(data.signedIn),
    refund: o
      ? { text: `Sorry about that. Which item from order ${o.id} is it?`, options: o.lines.map((l) => `${l.name}, ${dollars(l.price)}`), next: "item" }
      : noOrders(data.signedIn),
    cancel: !o
      ? noOrders(data.signedIn)
      : o.state === "preparing"
        ? { text: `Order ${o.id} hasn’t been packed yet, so you can still cancel it from its page.`, link: { label: `Open order ${o.id}`, href: `/orders/${o.id}` } }
        : { text: `Order ${o.id} has already left, so I can’t cancel it. Once it arrives, tell me and I’ll set up the return.` },
    address: !o
      ? noOrders(data.signedIn)
      : o.state === "preparing"
        ? { text: `Order ${o.id} hasn’t shipped yet. Our team can change the address. Shall I pass this on?`, options: ["Yes, pass it on", "No, leave it"], next: "pass" }
        : { text: `Order ${o.id} has already left, so I can’t change its address. Our team can try to reach the courier. Shall I pass this on?`, options: ["Yes, pass it on", "No, leave it"], next: "pass" },
    person: { text: "I’ve passed this chat to our support team, so you won’t need to explain it again. They reply every day from 8 am to 8 pm Pacific, usually within the hour." },
    urgent: { text: "That sounds urgent. Please don’t wait for a booking. Take your cat to the nearest 24-hour emergency vet now. If they may have eaten something poisonous, call ASPCA Animal Poison Control on (888) 426-4435." },
    concern: { text: "I’m sorry, that’s a worry. How long has it been going on?", options: ["Since today", "A day or more", "It comes and goes"], next: "since" },
    book: { text: "Of course. Where suits you and your cat?", options: data.visitTypes.map((v) => `${v.name}, ${dollars(v.feeCents)}`), next: "place" },
    pharmacy: {
      text: "These need no prescription, but the dose depends on weight, so check the label or ask the doctor. Please never use human medicine on a cat.",
      products: data.picks.pharmacy,
      link: { label: "Add a prescription", href: "/pharmacy" },
    },
    food: { text: "Here are three to start with. Tell me your cat’s age or favourite flavour and I’ll narrow it down.", products: data.picks.food },
    treats: { text: "These three are easy to share and quick to finish.", products: data.picks.treats },
    litter: { text: "Clumping clay is easy to scoop. Tofu litter is lighter to carry. Which shall I add?", products: data.picks.litter },
    toys: { text: "Does your cat chase, bite or hide? Here is one for each.", products: data.picks.toys },
    bye: { text: "Happy to help. Give your cat a scratch behind the ears from me." },
    other: { text: "Tell me a little more and I’ll sort it out. If I can’t, I’ll bring in a person from our team." },
  };
}

const spokenLines: Partial<Record<Topic, string>> = {
  concern: "I’m listening.",
  book: "Let’s get {cat} seen.",
  refund: "Let’s put that right.",
  cancel: "Let’s put that right.",
  track: "It’s on its way.",
  urgent: "Please call now.",
  person: "Help is coming.",
  bye: "Any time.",
  food: "Here’s what I’d pick.",
  treats: "Here’s what I’d pick.",
  litter: "Here’s what I’d pick.",
  toys: "Here’s what I’d pick.",
  pharmacy: "Here’s what I’d pick.",
};

const freeTimesFor = (data: AskData): Msg =>
  data.freeTimes.length
    ? { text: "These are free. Which one works?", slots: data.freeTimes, next: "time" }
    : { text: "There are no free times in the next two weeks. Our team can fit you in: shall I pass this on?", options: ["Yes, pass it on", "No, leave it"], next: "pass" };

function replyFor(answers: Record<Topic, Msg>, t: string): [Topic, Msg] {
  const found = findTopic(t);
  let reply = answers[found];
  if (found === "litter" && /usual|again/i.test(t)) reply = { ...reply, text: "Her last order was the clumping clay. Same again, or something lighter?" };
  return [found, reply];
}

// Height of the screen below the header. The header wraps on narrow screens, so measure it.
function useFitHeight(ref: React.RefObject<HTMLElement | null>) {
  const [fit, setFit] = useState<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setFit(Math.max(420, window.innerHeight - (el.getBoundingClientRect().top + window.scrollY)));
    const ro = new ResizeObserver(measure);
    ro.observe(document.documentElement);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [ref]);
  return fit;
}

const homeLinks = [
  ["/food", "Shop cat food", "bg-blue text-white hover:text-white"],
  ["/toys", "Shop cat toys", "bg-mist text-ink"],
  ["/book", "Book a doctor", "bg-sky text-blue-dark"],
];

// Homepage hero. Asking a question opens the chat on its own page, /ask.
export function AskBilliHome() {
  const router = useRouter();
  const [draft, setDraft] = useState("");
  const [placeholder, setPlaceholder] = useState("Ask anything");
  const sectionRef = useRef<HTMLElement>(null);
  const fit = useFitHeight(sectionRef);

  // Typewriter placeholder (skipped with reduced motion).
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let n = 0, i = 0, wait = 0;
    const id = setInterval(() => {
      if (wait > 0) return void (wait -= 1);
      i += 1;
      setPlaceholder(prompts[n].slice(0, i));
      if (i >= prompts[n].length) {
        wait = 32;
        i = 0;
        n = (n + 1) % prompts.length;
      }
    }, 55);
    return () => clearInterval(id);
  }, []);

  return (
    // Exactly the screen below the header, content centred, so the shop sections start below the fold.
    <section ref={sectionRef} className="h-[calc(100svh-80px)] overflow-hidden bg-white" style={fit ? { height: fit } : undefined}>
      <div className="mx-auto flex h-full max-w-[1280px] flex-col justify-center px-6 py-5 md:pt-8">
        <div className="flex min-h-0 shrink-0 items-end justify-end gap-x-10">
          <div className="min-w-0 flex-1 pb-5 md:pb-10">
            <h1 className="rise m-0 font-display text-[clamp(36px,min(6.4vw,7.5vh),92px)] leading-[0.96] font-extrabold tracking-[-0.04em]">
              Everything your cat will pretend not to like.
            </h1>
            <p className="mt-4 hidden max-w-[30em] text-[clamp(17px,2.2vh,20px)] text-muted sm:block">
              Food, treats, litter, toys, medicine and a doctor who only sees cats.
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5 md:mt-7 md:gap-3">
              {homeLinks.map(([href, label, look]) => (
                <Link key={href} href={href} className={`press rounded-lg px-5 py-3 text-base font-bold no-underline md:px-7 md:py-[15px] md:text-[19px] ${look}`}>
                  {label}
                </Link>
              ))}
            </div>
          </div>
          <div className="relative z-2 -mb-0.5 hidden w-[min(420px,42vh,34vw)] shrink-0 md:block">
            <HeroCat awake={false} />
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-4 rounded-[14px] bg-white p-[clamp(18px,2.6vw,36px)] shadow-[0_0_0_1px_#DCE1E7,0_18px_40px_-24px_rgba(27,36,48,0.35)] md:gap-5">
          <div>
            <h2 className="m-0 font-display text-[clamp(32px,min(5vw,6vh),64px)] leading-none font-extrabold tracking-[-0.035em]">Ask Billi</h2>
            <p className="mt-2 text-[17px] text-muted md:text-[19px]">Ask anything. Book a doctor, buy food or medicine, return an order, or talk through a worry.</p>
          </div>
          <AskForm
            draft={draft}
            setDraft={setDraft}
            placeholder={placeholder}
            onAsk={(t) => router.push(`/ask?q=${encodeURIComponent(t)}`)}
          />
        </div>
      </div>
    </section>
  );
}

function AskForm({ draft, setDraft, placeholder, onAsk }: { draft: string; setDraft: (v: string) => void; placeholder: string; onAsk: (t: string) => void }) {
  return (
    <form
      className="flex shrink-0 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const t = draft.trim();
        if (t) onAsk(t);
      }}
    >
      <label htmlFor="ask" className="sr-only">
        Your question
      </label>
      <input
        id="ask"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        className="min-h-14 min-w-0 flex-1 rounded-[10px] bg-mist px-5 text-lg placeholder:text-muted"
      />
      <button type="submit" className="press min-h-14 shrink-0 cursor-pointer rounded-[10px] bg-blue px-6 text-lg font-bold text-white md:px-8">
        Ask
      </button>
    </form>
  );
}

// The /ask page: reads the question from the link. A new question starts a new chat.
export function AskBilliFromUrl({ data }: { data: AskData }) {
  const q = useSearchParams().get("q")?.trim() ?? "";
  return <AskBilliChat key={q} initialQuestion={q} data={data} />;
}

function AskBilliChat({ initialQuestion, data }: { initialQuestion: string; data: AskData }) {
  const first = initialQuestion;
  const { cats, regularBuys, doctorName, products } = data;
  const getProduct = (slug: string) => products[slug];
  const answers = useMemo(() => answersFor(data), [data]);
  const freeTimes = useMemo(() => freeTimesFor(data), [data]);
  const [msgs, setMsgs] = useState<Msg[]>(
    first
      ? [{ me: true, text: first }]
      : [{ text: "Hi, I’m Billi. Ask me about food, a doctor visit, an order or medicine.", options: [prompts[0], prompts[3], prompts[6]] }],
  );
  const [typing, setTyping] = useState(!!first);
  const [topic, setTopic] = useState<Topic | null>(first ? findTopic(first) : null);
  const [draft, setDraft] = useState("");
  const [memo, setMemo] = useState<{ place?: string; time?: string; item?: string[] }>({});
  const [sorted, setSorted] = useState<Sorted[]>([]);
  const [catIdx, setCatIdx] = useState(0);
  const [panel, setPanel] = useState<Panel>("regulars");
  const catName = cats[catIdx]?.name ?? "your cat";
  // Sorted so far = what the chat sorted (visits, refunds) + everything in the cart, wherever it was added.
  const { lines } = useCart();
  // Every cart line seen while this page is open, so an item taken down to 0 stays listed
  // (showing 0) and can be added back. Updated during render when the cart gains a line.
  const [seen, setSeen] = useState<CartLine[]>([]);
  const fresh = lines.filter((l) => !seen.some((x) => x.key === l.key));
  if (fresh.length) setSeen([...seen, ...fresh]);
  const cartItems = [...seen, ...fresh];
  const sortedCount = sorted.length + cartItems.length;
  const logRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const fit = useFitHeight(sectionRef);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const answeredFirst = useRef(false);

  // Answer the question the page was opened with. The flag is set only once the reply lands,
  // so a cleared timer (Strict Mode, or the route being hidden) schedules it again.
  useEffect(() => {
    if (!first || answeredFirst.current) return;
    const id = setTimeout(() => {
      answeredFirst.current = true;
      setTyping(false);
      setMsgs((m) => [...m, replyFor(answers, first)[1]]);
    }, 1100);
    return () => clearTimeout(id);
  }, [first, answers]);

  // This page shows only the agent (no footer, see app/(shop)/layout.tsx) and never scrolls; only the message list does.
  // The cleanup runs when the route is hidden on navigation, so other pages scroll normally.
  useEffect(() => {
    window.scrollTo({ top: 0 });
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = before;
    };
  }, []);

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs, typing]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const say = (text: string, t: Topic, reply: Msg, did?: [string, string]) => {
    clearTimeout(timer.current);
    setTopic(t);
    setTyping(true);
    setDraft("");
    setMsgs((m) => [...m, { me: true, text }]);
    timer.current = setTimeout(() => {
      setTyping(false);
      setMsgs((m) => [...m, reply]);
      if (did)
        setSorted((d) => [...d, { key: `${t}-${d.length}`, kind: t === "book" ? "Doctor visit" : t === "refund" ? "Refund" : "Done", label: did[0], info: did[1] }]);
    }, 1100);
  };

  const ask = (raw: string) => {
    const t = raw.trim();
    if (!t) return;
    const [found, reply] = replyFor(answers, t);
    say(t, found, reply);
  };

  const choose = (m: Msg, label: string) => {
    switch (m.next) {
      case "item":
        setMemo((x) => ({ ...x, item: label.split(", ") }));
        return say(label, "refund", { text: "Got it. What went wrong?", options: ["Arrived damaged", "Wrong item", "My cat refused it", "Changed my mind"], next: "reason" });
      case "reason": {
        const [name, price] = memo.item ?? ["", ""];
        return say(label, "refund", {
          text: "Here is your refund. Shall I send it?",
          card: [["Item", name], ["Reason", label], ["Back to", "The way you paid"], ["Refund", price]],
          options: ["Yes, refund me", "Not now"],
          next: "confirm",
        });
      }
      case "confirm": {
        const [name, price] = memo.item ?? ["", ""];
        if (label === "Not now") return say(label, "refund", { text: "No problem, nothing has changed. Ask me any time." });
        return say(
          label,
          "refund",
          { text: "All done. It usually takes 5 to 10 business days to arrive.", ticket: { kind: "Refund sent", big: price, small: `${name}, back to the way you paid` } },
          [`Refund of ${price}`, name],
        );
      }
      case "pass":
        return say(label, "person", label.startsWith("Yes") ? answers.person : { text: "Okay, it will arrive at the address on the order." });
      case "since":
        return say(
          label,
          "concern",
          label === "Since today"
            ? { text: "Cats do have off days. Keep fresh water out and watch closely tonight. If your cat still isn’t right tomorrow, see a doctor. Shall I hold a slot?", options: ["Yes, find a time", "Not yet"], next: "offer" }
            : { text: "That’s long enough to have a doctor take a look. If your cat struggles to breathe or can’t pee, go to a 24-hour emergency vet straight away. Shall I find a time?", options: ["Yes, find a time", "Not yet"], next: "offer" },
        );
      case "offer":
        return say(label, "book", label.startsWith("Yes") ? answers.book : { text: "All right. Tell me if anything changes, day or night." });
      case "place":
        setMemo((x) => ({ ...x, place: label }));
        return say(label, "book", freeTimes);
      case "time": {
        setMemo((x) => ({ ...x, time: label }));
        const firstVisit = data.visitTypes[0];
        const [where, fee] = (memo.place ?? (firstVisit ? `${firstVisit.name}, ${dollars(firstVisit.feeCents)}` : "Clinic visit, ")).split(", ");
        return say(label, "book", {
          text: "Here is the booking. Shall I confirm it?",
          card: [["Visit", where], ["When", label], ["Doctor", doctorName], ["Fee", fee]],
          options: ["Yes, book it", "Pick another time"],
          next: "booked",
        });
      }
      case "booked": {
        if (!label.startsWith("Yes")) return say(label, "book", freeTimes);
        const where = (memo.place ?? "Clinic visit").split(", ")[0];
        const when = memo.time ?? "";
        return say(
          label,
          "book",
          { text: "You’re booked in. I’ll remind you the evening before.", ticket: { kind: `${where} for ${catName}`, big: when, small: `With ${doctorName}` } },
          [`${where} for ${catName}`, `${when}, with ${doctorName}`],
        );
      }
      default:
        return ask(label);
    }
  };

  const last = msgs.length - 1;
  const spoken = typing ? "Let me look." : (topic && spokenLines[topic]?.replace("{cat}", catName)) || "I’m up. What do you need?";

  return (
    // Exactly the screen below the header; only the message list scrolls.
    <section ref={sectionRef} className="h-[calc(100svh-80px)] overflow-hidden bg-white" style={fit ? { height: fit } : undefined}>
      <h1 className="sr-only">Ask Billi</h1>
      <div className="mx-auto flex h-full max-w-[1280px] flex-col px-6 py-5 md:pt-4">
        <div className="hidden min-h-0 shrink-0 items-end justify-end gap-x-10 md:flex">
          <p className="msg m-0 min-w-0 flex-1 self-center font-display text-[clamp(30px,min(4.4vw,6vh),60px)] leading-none font-extrabold tracking-[-0.035em]" aria-live="polite">
            {spoken}
          </p>
          <div className="relative z-2 -mb-0.5 w-[min(320px,23vh,30vw)] shrink-0">
            <HeroCat awake />
          </div>
        </div>

        <div className="flex min-h-0 flex-1 overflow-hidden rounded-md bg-white shadow-[0_0_0_1px_#DCE1E7,0_18px_40px_-24px_rgba(27,36,48,0.35)]">
          <div
            id="agent"
            className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 bg-white p-[clamp(18px,2.6vw,36px)] md:gap-5"
          >
            <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#DCE1E7] pb-4">
                <div className="leading-tight">
                  <h2 className="m-0 font-display text-[28px] leading-none font-extrabold tracking-[-0.03em]">Billi</h2>
                  <p aria-live="polite" className="mt-1.5 text-base text-muted">
                    {typing ? "Typing…" : "Your cat care agent"}
                  </p>
                </div>
                <Link href="/" className="press inline-flex min-h-12 items-center rounded-lg bg-mist px-[22px] font-bold text-ink no-underline">
                  Close chat
                </Link>
              </div>

              <div ref={logRef} role="log" aria-label="Chat with Billi" tabIndex={0} className="flex min-h-0 flex-1 flex-col gap-[18px] overflow-y-auto pr-2">
                {msgs.map((m, i) => (
                  <div key={i} className={`msg flex flex-col gap-2.5 ${m.me ? "items-end" : "items-start"}`}>
                    <p className={`m-0 max-w-[34em] px-[22px] py-[13px] text-lg ${m.me ? "rounded-[18px_18px_4px_18px] bg-blue text-white" : "rounded-[18px_18px_18px_4px] bg-mist"}`}>{m.text}</p>

                    {m.track && data.latestOrder && (
                      <div className="w-full rounded-[10px] px-6 py-[22px] shadow-[inset_0_0_0_1px_#D5DAE1]">
                        <div className="flex flex-wrap justify-between gap-x-5 gap-y-1">
                          <strong className="text-xl">{data.latestOrder.status}</strong>
                          <span className="text-muted">
                            Order {data.latestOrder.id}, {data.latestOrder.itemCount} {data.latestOrder.itemCount === 1 ? "item" : "items"}
                          </span>
                        </div>
                        <OrderTrack step={{ preparing: data.latestOrder.status === "Packed" ? 1 : 0, shipped: 2, delivered: 3 }[data.latestOrder.state]} dates={data.latestOrder.track} />
                      </div>
                    )}

                    {m.products && (
                      <div className="grid w-full grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
                        {m.products.map((slug) => {
                          const p = getProduct(slug);
                          if (!p) return null;
                          return (
                            <div key={slug} className="card flex flex-col gap-2 rounded-[10px] bg-mist p-[18px]">
                              <div className="pic mx-auto w-28">
                                <ProductArt kind={p.kind} tone={p.tone} />
                              </div>
                              <Link href={`/product/${p.slug}`} className="flex-1 text-[17px] leading-[1.3] font-bold no-underline">
                                {p.name}
                              </Link>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[19px] font-bold">{dollars(p.sizes[0].price)}</span>
                                <CartStepper
                                  line={cartLineFor(p, p.flavours?.[0], 0)}
                                  name={p.name}
                                  onWhite={false}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {m.card && (
                      <dl className="m-0 w-full max-w-[480px] rounded-[10px] px-6 py-3.5 shadow-[inset_0_0_0_1px_#D5DAE1]">
                        {m.card.map(([k, v]) => (
                          <div key={k} className="flex items-baseline justify-between gap-5 py-1.5">
                            <dt className="text-muted">{k}</dt>
                            <dd className="m-0 text-right font-bold">{v}</dd>
                          </div>
                        ))}
                      </dl>
                    )}

                    {m.slots && (
                      <div className="grid w-full grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
                        {m.slots.map(([day, times]) => (
                          <div key={day} className="rounded-[10px] bg-mist p-[18px]">
                            <strong className="mb-3 block text-[17px]">{day}</strong>
                            <div className="flex flex-col gap-2">
                              {times.map((t) => (
                                <button
                                  key={t}
                                  type="button"
                                  disabled={i !== last}
                                  onClick={() => choose(m, `${day}, ${t}`)}
                                  className="press min-h-11 cursor-pointer rounded-md bg-white font-semibold disabled:cursor-default disabled:opacity-50"
                                >
                                  {t}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {m.ticket && (
                      <div className="w-full max-w-[560px] rounded-[10px] bg-blue px-7 py-6 text-white">
                        <p className="m-0 font-semibold">{m.ticket.kind}</p>
                        <p className="mt-1.5 mb-2 font-display text-[28px] leading-none font-extrabold tracking-[-0.03em]">{m.ticket.big}</p>
                        <p className="m-0">{m.ticket.small}</p>
                      </div>
                    )}

                    {m.options && (
                      <div className="flex flex-wrap gap-2">
                        {m.options.map((o) => (
                          <button
                            key={o}
                            type="button"
                            disabled={i !== last}
                            onClick={() => choose(m, o)}
                            className="min-h-12 cursor-pointer rounded-lg bg-sky px-[18px] font-semibold text-blue-dark disabled:cursor-default disabled:opacity-50"
                          >
                            {o}
                          </button>
                        ))}
                      </div>
                    )}

                    {m.link && (
                      <Link href={m.link.href} className="font-bold">
                        {m.link.label}
                      </Link>
                    )}
                  </div>
                ))}
                {typing && (
                  <div className="flex gap-1.5 rounded-[18px] bg-mist px-[22px] py-4 self-start" aria-hidden="true">
                    {[0, 1, 2].map((d) => (
                      <span key={d} className="dot block size-2 rounded-full bg-muted" style={{ animationDelay: `${d * 0.15}s` }} />
                    ))}
                  </div>
                )}
              </div>

            <AskForm draft={draft} setDraft={setDraft} placeholder="Ask anything" onAsk={ask} />
          </div>

          <aside aria-label="Your cats" className="hidden min-h-0 w-[340px] shrink-0 flex-col border-l border-[#DCE1E7] bg-mist p-5 lg:flex">
            <div
              role="tablist"
              aria-label="Your cats"
              className="flex shrink-0 gap-1 rounded-md bg-white p-1"
              onKeyDown={(e) => {
                if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                const next = PANELS[(PANELS.indexOf(panel) + (e.key === "ArrowRight" ? 1 : PANELS.length - 1)) % PANELS.length];
                setPanel(next);
                document.getElementById(`panel-tab-${next}`)?.focus();
              }}
            >
              {PANELS.map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  id={`panel-tab-${key}`}
                  aria-selected={panel === key}
                  aria-controls={`panel-${key}`}
                  tabIndex={panel === key ? 0 : -1}
                  onClick={() => setPanel(key)}
                  className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded px-3 font-bold ${panel === key ? "bg-ink text-white" : "text-ink hover:bg-mist"}`}
                >
                  {key === "regulars" ? "Regular buys" : "Sorted so far"}
                  {key === "sorted" && sortedCount > 0 && (
                    <span className={`min-w-6 rounded-full px-1.5 text-sm leading-6 ${panel === key ? "bg-white text-ink" : "bg-blue text-white"}`}>
                      {sortedCount}
                      <span className="sr-only"> {sortedCount === 1 ? "item" : "items"}</span>
                    </span>
                  )}
                </button>
              ))}
            </div>

            <section
              id="panel-regulars"
              role="tabpanel"
              aria-labelledby="panel-tab-regulars"
              hidden={panel !== "regulars"}
              className="mt-5 min-h-0 flex-1 flex-col [&:not([hidden])]:flex"
            >
              {cats.length === 0 && (
                <p className="mt-0 text-muted">
                  {data.signedIn ? (
                    "Add your cats on your account page and their usual food, litter and medicine will show up here."
                  ) : (
                    <>
                      <Link href="/signin?next=/ask" className="font-bold">
                        Sign in
                      </Link>{" "}
                      to see what your cats usually get.
                    </>
                  )}
                </p>
              )}
              <div role="tablist" aria-label="Cat" className="flex shrink-0 gap-1.5">
                {cats.map((c, i) => (
                  <button
                    key={c.name}
                    type="button"
                    role="tab"
                    id={`cat-tab-${i}`}
                    aria-selected={i === catIdx}
                    aria-controls="cat-regulars"
                    onClick={() => setCatIdx(i)}
                    className={`min-h-11 cursor-pointer rounded px-4 font-semibold ${i === catIdx ? "bg-blue text-white" : "bg-white text-ink"}`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
              <ul id="cat-regulars" role="tabpanel" aria-labelledby={`cat-tab-${catIdx}`} className="-mx-1 mt-3 flex min-h-0 list-none flex-col gap-2 overflow-y-auto px-1 pb-1">
                {(regularBuys[catName] ?? []).map((r) => {
                  const p = getProduct(r.slug);
                  if (!p) return null;
                  const line = cartLineFor(p, r.flavour ?? p.flavours?.[0], r.size ?? 0);
                  return (
                    <li key={line.key} className="flex shrink-0 items-center gap-3 rounded-md bg-white p-2.5">
                      <div className="pic w-10 shrink-0">
                        <ProductArt kind={p.kind} tone={line.tone} />
                      </div>
                      <div className="min-w-0 flex-1 leading-tight">
                        <Link href={`/product/${p.slug}`} className="line-clamp-2 text-[15px] leading-tight font-bold text-ink no-underline">
                          {p.name}
                        </Link>
                        <span className="mt-0.5 block text-sm text-muted">{dollars(line.price)}</span>
                      </div>
                      <CartStepper line={line} name={p.name} small />
                    </li>
                  );
                })}
              </ul>
            </section>

            <section
              id="panel-sorted"
              role="tabpanel"
              aria-labelledby="panel-tab-sorted"
              hidden={panel !== "sorted"}
              className="mt-5 min-h-0 flex-1 flex-col [&:not([hidden])]:flex"
            >
              {sortedCount === 0 ? (
                <p className="mt-0 text-muted">Food, toys, medicine and doctor visits you sort out here will show up in this list.</p>
              ) : (
                <ul className="flex min-h-0 list-none flex-col gap-2 overflow-y-auto p-0">
                  {sorted.map((d) => (
                    <li key={d.key} className="shrink-0 rounded-md bg-white px-4 py-3">
                      <span className="text-xs font-bold tracking-wide text-blue-dark uppercase">{d.kind}</span>
                      <strong className="block">{d.label}</strong>
                      <span className="text-muted">{d.info}</span>
                    </li>
                  ))}
                  {cartItems.map((l) => (
                    <li key={l.key} className="flex shrink-0 items-center gap-3 rounded-md bg-white py-2.5 pr-2.5 pl-4">
                      <div className="min-w-0 flex-1 leading-tight">
                        <span className="text-xs font-bold tracking-wide text-blue-dark uppercase">{KIND[l.category ?? getProduct(l.slug)?.category ?? ""] ?? "Item"}</span>
                        <strong className="line-clamp-2 block text-[15px]">{l.name}</strong>
                        <span className="mt-0.5 block text-sm text-muted">
                          {l.info}, {dollars(l.price)}
                        </span>
                      </div>
                      <CartStepper line={l} name={l.name} small />
                    </li>
                  ))}
                </ul>
              )}
              <Link href="/cart" className="mt-4 shrink-0 self-start rounded bg-white px-5 py-3 font-bold no-underline">
                Go to cart
              </Link>
            </section>
          </aside>
        </div>
      </div>
    </section>
  );
}

const steps = ["Ordered", "Packed", "On the way", "Delivered"];

// dates: when each step happened ("" for steps not reached or not recorded).
export function OrderTrack({ step, dates }: { step: number; dates: [string, string, string, string] }) {
  const width = ["8%", "36%", "62%", "100%"][step];
  return (
    <>
      <div className="mt-6 mb-3.5 h-3 rounded-xl bg-mist" role="img" aria-label={`Order status: ${steps[step]}`}>
        <div className="h-3 rounded-xl bg-blue" style={{ width }} />
      </div>
      <ol className="m-0 grid list-none grid-cols-4 gap-2 p-0 text-[15px] leading-[1.35]">
        {steps.map((label, i) => (
          <li key={label} className={`${i === 0 ? "" : i === 3 ? "text-right" : "text-center"} ${i > step ? "text-muted" : ""}`}>
            <strong>{label}</strong>
            <br />
            {dates[i]}
          </li>
        ))}
      </ol>
    </>
  );
}
