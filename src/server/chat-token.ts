// The access token Ask Billi sends to AgentBlit as `Authorization: Bearer <token>`: a
// short-lived JWT that says who is chatting. AgentBlit checks it with the same secret
// (https://docs.agentblit.com/docs/chat/custom-ui#access).
import { createHmac, randomUUID } from "node:crypto";
import { SignJWT } from "jose";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth";

const VISITOR_COOKIE = "billi.chat_visitor";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

// The customer's id for AgentBlit: always the same for one user. A keyed hash, so AgentBlit
// never sees our own user ids.
export function chatUserId(userId: number) {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set");
  return createHmac("sha256", secret).update(`agentblit-user:${userId}`).digest("hex");
}

// Signed-out visitors get a random id, kept in a cookie that page scripts can't read.
async function visitorId() {
  const jar = await cookies();
  const saved = jar.get(VISITOR_COOKIE)?.value ?? "";
  if (UUID.test(saved)) return saved;
  const id = randomUUID();
  jar.set(VISITOR_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return id;
}

// Call from a route handler only: it may set the visitor cookie.
export async function signChatToken() {
  const secret = process.env.AGENTBLIT_CHAT_SECRET?.trim();
  if (!secret) throw new Error("AGENTBLIT_CHAT_SECRET is not set");
  const user = await getCurrentUser();
  return new SignJWT()
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user ? chatUserId(user.id) : await visitorId())
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(secret));
}
