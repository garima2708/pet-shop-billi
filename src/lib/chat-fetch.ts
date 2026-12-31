// `fetch` for AgentBlit: adds our bearer token (POST /api/chat-token) to every request, and
// gets a new one once if AgentBlit answers 401, such as when it has expired.
// Make one per chat, so a token is never reused after someone else signs in.
export function createChatFetch(): typeof fetch {
  let token: Promise<string> | null = null;

  const requestToken = async () => {
    const res = await fetch("/api/chat-token", { method: "POST" });
    const body = (await res.json().catch(() => null)) as { token?: string } | null;
    if (!res.ok || !body?.token) throw new Error("Could not get a chat token");
    return body.token;
  };

  const currentToken = () =>
    (token ??= requestToken().catch((e: unknown) => {
      token = null; // try again on the next request
      throw e;
    }));

  return async (input, init) => {
    const send = async (bearer: string) => {
      const headers = new Headers(init?.headers);
      headers.set("Authorization", `Bearer ${bearer}`);
      return fetch(input, { ...init, headers });
    };
    const used = currentToken();
    const res = await send(await used);
    if (res.status !== 401) return res;
    // Another request may have replaced it already.
    if (token === used) token = null;
    return send(await currentToken());
  };
}
