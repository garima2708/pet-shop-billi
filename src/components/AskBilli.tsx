"use client";

import { useChat } from "@ai-sdk/react";
import {
  DefaultChatTransport,
  generateId,
  getToolName,
  isToolUIPart,
  lastAssistantMessageIsCompleteWithApprovalResponses,
  lastAssistantMessageIsCompleteWithToolCalls,
  type UIMessage,
} from "ai";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cartLineFor } from "@/lib/cart-line";
import type { Product, RegularBuy } from "@/lib/catalog-types";
import { dollars } from "@/lib/format";
import { useCart, type CartLine } from "./cart";
import { CartStepper } from "./CartStepper";
import { HeroCat } from "./HeroCat";
import { ProductArt } from "./ProductArt";

// Ask Billi: the cat-care chat. Replies come from an AgentBlit agent over its chat v2 API
// (https://docs.agentblit.com/docs/chat/custom-ui). The agent keeps the conversation
// history; the side panel's cats and regular buys come from Postgres via AskData.

const API_BASE = process.env.NEXT_PUBLIC_AGENTBLIT_API_BASE?.replace(/\/$/, "");
const AGENT_ID = process.env.NEXT_PUBLIC_AGENTBLIT_AGENT_ID?.trim();
const CHAT_URL = API_BASE && AGENT_ID ? `${API_BASE}/api/v2/agents/${AGENT_ID}/chat` : null;

export type AskData = {
  signedIn: boolean;
  cats: { name: string }[];
  regularBuys: Record<string, RegularBuy[]>;
  products: Record<string, Product>; // every product in regularBuys
};

const KIND: Record<string, string> = { food: "Food", toys: "Toy", pharmacy: "Pharmacy", litter: "Litter" };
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

// onStop is set while a reply is on its way: the button then stops it instead of asking.
function AskForm({ draft, setDraft, placeholder, onAsk, onStop }: { draft: string; setDraft: (v: string) => void; placeholder: string; onAsk: (t: string) => void; onStop?: () => void }) {
  return (
    <form
      className="flex shrink-0 gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        const t = draft.trim();
        if (t && !onStop) onAsk(t);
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
      <button
        key={onStop ? "stop" : "ask"}
        type={onStop ? "button" : "submit"}
        onClick={onStop}
        className="press min-h-14 shrink-0 cursor-pointer rounded-[10px] bg-blue px-6 text-lg font-bold text-white md:px-8"
      >
        {onStop ? "Stop" : "Ask"}
      </button>
    </form>
  );
}

const BUBBLE = "max-w-[34em] px-[22px] py-[13px] text-lg";
const BILLI_BUBBLE = "rounded-[18px_18px_18px_4px] bg-mist";
const CHOICE = "min-h-12 cursor-pointer rounded-lg bg-sky px-[18px] font-semibold text-blue-dark disabled:cursor-default disabled:opacity-50";

// One message: the customer's words as typed, Billi's as markdown, plus any action
// the agent needs a yes for.
function ChatMessage({ message, canApprove, onApprove }: { message: UIMessage; canApprove: boolean; onApprove: (id: string, approved: boolean) => void }) {
  const me = message.role === "user";
  return (
    <div className={`msg flex flex-col gap-2.5 ${me ? "items-end" : "items-start"}`}>
      {message.parts.map((part, i) => {
        if (part.type === "text" && part.text)
          return me ? (
            <p key={i} className={`m-0 whitespace-pre-wrap ${BUBBLE} rounded-[18px_18px_4px_18px] bg-blue text-white`}>
              {part.text}
            </p>
          ) : (
            <div key={i} className={`chat-md min-w-0 wrap-anywhere ${BUBBLE} ${BILLI_BUBBLE}`}>
              <Markdown remarkPlugins={[remarkGfm]} disallowedElements={["img"]}>
                {part.text}
              </Markdown>
            </div>
          );
        if (isToolUIPart(part) && part.state === "approval-requested" && !part.approval.isAutomatic)
          return (
            <div key={part.toolCallId} className="w-full max-w-[480px] rounded-[10px] px-6 py-4 shadow-[inset_0_0_0_1px_#D5DAE1]">
              <p className="m-0 font-bold">Allow Billi to use “{getToolName(part)}”?</p>
              <pre className="my-3 max-h-40 overflow-auto text-sm whitespace-pre-wrap text-muted">{JSON.stringify(part.input, null, 2)}</pre>
              <div className="flex gap-2">
                <button type="button" disabled={!canApprove} onClick={() => onApprove(part.approval.id, true)} className={CHOICE}>
                  Allow
                </button>
                <button type="button" disabled={!canApprove} onClick={() => onApprove(part.approval.id, false)} className={CHOICE}>
                  Don’t allow
                </button>
              </div>
            </div>
          );
        return null;
      })}
    </div>
  );
}

// 128 random bits as hex. (crypto.randomUUID is missing on plain http, such as a phone on the LAN.)
const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

// The /ask page: reads the question from the link. A new question starts a new chat.
export function AskBilliFromUrl({ data }: { data: AskData }) {
  const q = useSearchParams().get("q")?.trim() ?? "";
  return <AskBilliChat key={q} initialQuestion={q} data={data} />;
}

function AskBilliChat({ initialQuestion, data }: { initialQuestion: string; data: AskData }) {
  const { cats, regularBuys, products } = data;
  const getProduct = (slug: string) => products[slug];
  // One thread per chat; AgentBlit stores the history under this id.
  const [threadId] = useState(() => generateId());
  // AgentBlit only lets a thread's owner continue it. Its own visitor cookie isn't sent from
  // our site, so every message must carry the same id. Random, so nobody can guess it.
  const [transport] = useState(() => new DefaultChatTransport({ api: CHAT_URL ?? "", headers: { "X-Agentblit-User": randomId() } }));
  const { messages, sendMessage, status, stop, error, clearError, regenerate, addToolApprovalResponse } = useChat({
    id: threadId,
    transport,
    // After an approval, carry on with the same reply.
    sendAutomaticallyWhen: ({ messages }) =>
      lastAssistantMessageIsCompleteWithApprovalResponses({ messages }) || lastAssistantMessageIsCompleteWithToolCalls({ messages }),
  });
  const busy = status === "submitted" || status === "streaming";
  const [draft, setDraft] = useState("");
  const [catIdx, setCatIdx] = useState(0);
  const [panel, setPanel] = useState<Panel>("regulars");
  const catName = cats[catIdx]?.name ?? "your cat";
  // Sorted so far = everything in the cart, wherever it was added.
  const { lines } = useCart();
  // Every cart line seen while this page is open, so an item taken down to 0 stays listed
  // (showing 0) and can be added back. Updated during render when the cart gains a line.
  const [seen, setSeen] = useState<CartLine[]>([]);
  const fresh = lines.filter((l) => !seen.some((x) => x.key === l.key));
  if (fresh.length) setSeen([...seen, ...fresh]);
  const cartItems = [...seen, ...fresh];
  const sortedCount = cartItems.length;
  const logRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const fit = useFitHeight(sectionRef);
  const sentFirst = useRef(false);

  // Send the question the page was opened with, once. useChat stops the chat when effects
  // are cleaned up (Strict Mode mounts twice), so send only after the mount has settled.
  useEffect(() => {
    if (!CHAT_URL || !initialQuestion || sentFirst.current) return;
    const id = setTimeout(() => {
      sentFirst.current = true;
      void sendMessage({ text: initialQuestion });
    }, 0);
    return () => clearTimeout(id);
  }, [initialQuestion, sendMessage]);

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
  }, [messages, status, error]);

  const ask = (text: string) => {
    if (!CHAT_URL || busy) return;
    if (error) clearError();
    setDraft("");
    void sendMessage({ text });
  };

  const last = messages.at(-1);
  // Waiting = nothing to read yet; once text arrives the reply itself shows progress.
  const waiting = busy && !(last?.role === "assistant" && last.parts.some((p) => p.type === "text" && p.text));
  const spoken = waiting ? "Let me look." : error ? "Something went wrong." : messages.length ? "Here to help." : "I’m up. What do you need?";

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
                    {busy ? "Typing…" : "Your cat care agent"}
                  </p>
                </div>
                <Link href="/" className="press inline-flex min-h-12 items-center rounded-lg bg-mist px-[22px] font-bold text-ink no-underline">
                  Close chat
                </Link>
              </div>

              <div ref={logRef} role="log" aria-label="Chat with Billi" tabIndex={0} className="flex min-h-0 flex-1 flex-col gap-[18px] overflow-y-auto pr-2">
                {!messages.length && !initialQuestion && (
                  <div className="msg flex flex-col items-start gap-2.5">
                    <p className={`m-0 ${BUBBLE} ${BILLI_BUBBLE}`}>Hi, I’m Billi. Ask me about food, a doctor visit, an order or medicine.</p>
                    <div className="flex flex-wrap gap-2">
                      {[prompts[0], prompts[3], prompts[6]].map((p) => (
                        <button key={p} type="button" disabled={!CHAT_URL} onClick={() => ask(p)} className={CHOICE}>
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {messages.map((m) => (
                  <ChatMessage
                    key={m.id}
                    message={m}
                    canApprove={m === last && !busy}
                    onApprove={(id, approved) => void addToolApprovalResponse({ id, approved })}
                  />
                ))}
                {waiting && (
                  <div className="flex gap-1.5 rounded-[18px] bg-mist px-[22px] py-4 self-start" aria-hidden="true">
                    {[0, 1, 2].map((d) => (
                      <span key={d} className="dot block size-2 rounded-full bg-muted" style={{ animationDelay: `${d * 0.15}s` }} />
                    ))}
                  </div>
                )}
                {!CHAT_URL && <p role="alert" className="m-0 text-muted">Chat isn’t set up yet. Add the AgentBlit settings from .env.example and restart.</p>}
                {error && (
                  <div role="alert" className="flex flex-col items-start gap-2.5">
                    <p className={`m-0 ${BUBBLE} ${BILLI_BUBBLE}`}>Sorry, I couldn’t finish that reply.</p>
                    <button type="button" onClick={() => void regenerate()} className={CHOICE}>
                      Try again
                    </button>
                  </div>
                )}
              </div>

            <AskForm draft={draft} setDraft={setDraft} placeholder="Ask anything" onAsk={ask} onStop={busy ? () => void stop() : undefined} />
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
                <p className="mt-0 text-muted">Food, toys and medicine you add to your cart will show up in this list.</p>
              ) : (
                <ul className="flex min-h-0 list-none flex-col gap-2 overflow-y-auto p-0">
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
