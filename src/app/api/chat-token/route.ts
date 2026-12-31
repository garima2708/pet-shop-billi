// POST /api/chat-token — a token for the Ask Billi chat, for the signed-in customer (session
// cookie) or a signed-out visitor. Used by the website only (lib/chat-fetch.ts).
import { signChatToken } from "@/server/chat-token";
import { api, ok } from "@/server/http";

export const POST = api(async () => {
  const res = ok({ token: await signChatToken() });
  res.headers.set("Cache-Control", "no-store");
  return res;
});
