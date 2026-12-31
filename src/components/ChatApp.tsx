"use client";

import type { UIMessage } from "ai";
import { useEffect, useRef, useState } from "react";

// A card the agent shows in the chat, such as a product list with steppers. AgentBlit sends
// it as a `data-mcp-app` part (an MCP App): a small HTML page that we run in a sandboxed
// iframe and talk to over postMessage. Its requests go to AgentBlit through the apps bridge
// (https://docs.agentblit.com/docs/chat/custom-ui, step 5).

export type ChatAppData = {
  toolCallId: string;
  connectorKey: string;
  toolName: string;
  resourceUri: string;
  input?: Record<string, unknown>;
  output?: Record<string, unknown>;
};

// fetch: adds the chat's bearer token (lib/chat-fetch.ts).
export type Bridge = { url: string; fetch: typeof fetch };

// The cards in a message.
export function chatApps(message: UIMessage): ChatAppData[] {
  return message.parts.flatMap((p) => {
    if (p.type !== "data-mcp-app" || !("data" in p)) return [];
    const data = p.data as Partial<ChatAppData> | null;
    return data?.toolCallId && data.connectorKey && data.toolName && data.resourceUri ? [data as ChatAppData] : [];
  });
}

type Csp = Partial<Record<"connectDomains" | "resourceDomains" | "imageDomains" | "frameDomains", string[]>>;
type Resource = { contents?: { text?: string; blob?: string; _meta?: { ui?: { csp?: Csp } } }[] };
type RpcMessage = { jsonrpc?: string; id?: string | number; method?: string; params?: Record<string, unknown> };
type Approval = { toolName: string; decide: (allowed: boolean) => void };

class BridgeError extends Error {
  constructor(
    message: string,
    readonly needsApproval: boolean,
  ) {
    super(message);
  }
}

async function callBridge<T>(bridge: Bridge, app: ChatAppData, method: string, params: unknown, extra?: { approved?: boolean; signal?: AbortSignal }): Promise<T> {
  const res = await bridge.fetch(bridge.url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      connector_key: app.connectorKey,
      tool_call_id: app.toolCallId,
      tool_name: app.toolName,
      method,
      params,
      ...(extra?.approved && { approved: true }),
    }),
    signal: extra?.signal,
  });
  const body = (await res.json().catch(() => null)) as { ok?: boolean; result?: T; error?: unknown; approval_required?: boolean } | null;
  if (!res.ok || !body?.ok)
    throw new BridgeError(typeof body?.error === "string" ? body.error : "Request failed", res.status === 409 && body?.approval_required === true);
  return body.result as T;
}

// The card may only load from the places its connector declared.
function withCsp(html: string, csp: Csp = {}) {
  const from = (...lists: (string[] | undefined)[]) =>
    lists
      .flatMap((l) => l ?? [])
      .filter((d) => /^(https|wss):\/\/[\w.*:-]+\/?$/.test(d))
      .join(" ");
  const assets = from(csp.resourceDomains);
  const policy = [
    "default-src 'none'",
    `script-src 'unsafe-inline' ${assets}`,
    `style-src 'unsafe-inline' ${assets}`,
    `img-src data: blob: ${from(csp.resourceDomains, csp.imageDomains)}`,
    `font-src data: ${assets}`,
    `media-src data: blob: ${assets}`,
    `connect-src ${from(csp.connectDomains) || "'none'"}`,
    `frame-src ${from(csp.frameDomains) || "'none'"}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
  return `<!DOCTYPE html><meta http-equiv="Content-Security-Policy" content="${policy}">${html}`;
}

const BUTTON = "min-h-12 cursor-pointer rounded-lg bg-sky px-[18px] font-semibold text-blue-dark";

// onMessage: the customer pressed something in the card that says a message for them.
export function ChatApp({ app, bridge, onMessage }: { app: ChatAppData; bridge: Bridge; onMessage: (text: string) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [html, setHtml] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [height, setHeight] = useState(320);
  const [approvals, setApprovals] = useState<Approval[]>([]);
  // Chat re-renders often; the listeners below always read the latest props from here.
  const latest = useRef({ app, bridge, onMessage });
  useEffect(() => {
    latest.current = { app, bridge, onMessage };
  });

  useEffect(() => {
    const abort = new AbortController();
    const { app, bridge } = latest.current;
    callBridge<Resource>(bridge, app, "resources/read", { uri: app.resourceUri }, { signal: abort.signal })
      .then((resource) => {
        const page = resource.contents?.[0];
        const text = page?.text ?? (page?.blob && new TextDecoder().decode(Uint8Array.from(atob(page.blob), (c) => c.charCodeAt(0))));
        if (!text) throw new Error("Empty card");
        if (!abort.signal.aborted) setHtml(withCsp(text, page?._meta?.ui?.csp));
      })
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, [attempt]);

  useEffect(() => {
    // Context updates go one at a time, so an older one can't overwrite a newer one.
    let contextQueue: Promise<unknown> = Promise.resolve();
    const post = (message: object) => frame.current?.contentWindow?.postMessage({ jsonrpc: "2.0", ...message }, "*");
    // True just after a click or key press inside this card.
    const pressed = () => document.activeElement === frame.current && (navigator.userActivation?.isActive ?? true);

    const callTool = async (params: unknown) => {
      const { app, bridge } = latest.current;
      try {
        return await callBridge(bridge, app, "tools/call", params);
      } catch (e) {
        if (!(e instanceof BridgeError) || !e.needsApproval) throw e;
        const toolName = String((params as { name?: unknown } | undefined)?.name ?? "this tool");
        const allowed = await new Promise<boolean>((resolve) => {
          const approval: Approval = {
            toolName,
            decide: (yes) => {
              setApprovals((all) => all.filter((a) => a !== approval));
              resolve(yes);
            },
          };
          setApprovals((all) => [...all, approval]);
        });
        if (!allowed) throw new Error("The customer did not allow this");
        return callBridge(bridge, app, "tools/call", params, { approved: true });
      }
    };

    const answer = async ({ method, params }: RpcMessage): Promise<unknown> => {
      const { app, bridge, onMessage } = latest.current;
      switch (method) {
        case "ui/initialize":
          return {
            protocolVersion: "2026-01-26",
            hostInfo: { name: "billi-pet-store", version: "1.0.0" },
            hostCapabilities: { openLinks: {}, serverTools: {}, serverResources: {}, updateModelContext: { text: {}, structuredContent: {} }, message: { text: {} } },
            hostContext: { theme: "light", displayMode: "inline", availableDisplayModes: ["inline"], platform: "web" },
          };
        case "ping":
          return {};
        case "tools/call":
          return callTool(params);
        case "resources/read":
          return callBridge(bridge, app, method, params);
        case "ui/update-model-context": {
          const update = contextQueue.then(() => callBridge(bridge, app, method, params));
          contextQueue = update.catch(() => {});
          return (await update) ?? {};
        }
        case "ui/message": {
          const content = Array.isArray(params?.content) ? (params.content as { type?: string; text?: string }[]) : [];
          const text = content
            .flatMap((c) => (c.type === "text" && c.text ? [c.text] : []))
            .join("\n")
            .trim();
          if (!text || !pressed()) return { isError: true };
          onMessage(text);
          return {};
        }
        case "ui/open-link": {
          const url = URL.parse(String(params?.url));
          if (!url || !["https:", "http:"].includes(url.protocol) || !pressed()) return { isError: true };
          window.open(url, "_blank", "noopener,noreferrer");
          return {};
        }
        case "ui/request-display-mode":
          return { mode: "inline" };
        default:
          throw new Error(`Unsupported method: ${method}`);
      }
    };

    const onWindowMessage = (event: MessageEvent) => {
      if (!frame.current || event.source !== frame.current.contentWindow) return;
      const message = event.data as RpcMessage | null;
      if (message?.jsonrpc !== "2.0" || !message.method) return;
      const { id, method, params } = message;
      if (id != null) {
        answer(message).then(
          (result) => post({ id, result }),
          (e: unknown) => post({ id, error: { code: -32000, message: e instanceof Error ? e.message : "Request failed" } }),
        );
      } else if (method === "ui/notifications/initialized") {
        const { input, output } = latest.current.app;
        post({ method: "ui/notifications/tool-input", params: { arguments: input ?? {} } });
        post({ method: "ui/notifications/tool-result", params: { content: [], ...output } });
      } else if (method === "ui/notifications/size-changed") {
        const h = Number(params?.height);
        if (h > 0) setHeight(Math.min(Math.ceil(h), 5000));
      }
    };
    window.addEventListener("message", onWindowMessage);
    return () => window.removeEventListener("message", onWindowMessage);
  }, []);

  if (failed)
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 text-muted">
        <span>This part of the reply didn’t load.</span>
        <button
          type="button"
          onClick={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
          className={BUTTON}
        >
          Try again
        </button>
      </div>
    );

  return (
    <div className="w-full">
      {html === null ? (
        <div role="status" className="grid h-80 place-items-center rounded-[14px] bg-mist text-muted">
          Loading…
        </div>
      ) : (
        // No allow-same-origin: the card can't reach this site's cookies, storage or page.
        <iframe ref={frame} title={app.toolName.replaceAll("_", " ")} sandbox="allow-scripts" srcDoc={html} className="block w-full border-0" style={{ height }} />
      )}
      {approvals[0] && (
        <div role="alert" className="mt-2.5 max-w-[480px] rounded-[10px] px-6 py-4 shadow-[inset_0_0_0_1px_#D5DAE1]">
          <p className="mt-0 mb-3 font-bold">Allow Billi to use “{approvals[0].toolName}”?</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => approvals[0].decide(true)} className={BUTTON}>
              Allow
            </button>
            <button type="button" onClick={() => approvals[0].decide(false)} className={BUTTON}>
              Don’t allow
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
