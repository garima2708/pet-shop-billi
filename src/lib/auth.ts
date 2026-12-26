// Sign-in, with Better Auth (email and password for now).
//
// - Website: a session cookie, set by the server actions in app/(shop)/account/actions.ts.
// - API: `Authorization: Bearer <access token>` (bearer plugin). The access token is
//   the session token Better Auth returns from POST /api/auth/sign-in/email and
//   /api/auth/sign-up/email (also in the `set-auth-token` response header).
//
// Better Auth's own endpoints live at /api/auth/* (app/api/auth/[...all]/route.ts).
// It uses the tables users, sessions, accounts and verifications (db/schema.ts).
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { bearer } from "better-auth/plugins/bearer";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/db";
import * as s from "@/db/schema";

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export const auth = betterAuth({
  appName: "billi",
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, {
    provider: "pg",
    usePlural: true, // users, sessions, accounts, verifications
    schema: { users: s.users, sessions: s.sessions, accounts: s.accounts, verifications: s.verifications },
  }),
  advanced: {
    cookiePrefix: "billi",
    database: { generateId: "serial" }, // integer identity ids, like every other table
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: PASSWORD_MIN,
    maxPasswordLength: PASSWORD_MAX,
    autoSignIn: true,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    updateAge: 60 * 60 * 24, // extended at most once a day while in use
  },
  user: {
    additionalFields: {
      phone: { type: "string", required: false },
      address: { type: "string", required: false },
    },
  },
  // nextCookies must be last: it sets cookies from server actions.
  plugins: [bearer(), nextCookies()],
});

export type SessionUser = { id: number; name: string; email: string };

const toSessionUser = (u: { id: string | number; name: string; email: string }): SessionUser => ({
  id: Number(u.id),
  name: u.name,
  email: u.email,
});

// The website's signed-in customer (session cookie), once per request. Reads the
// request, so callers must sit behind <Suspense> (Cache Components).
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  return session ? toSessionUser(session.user) : null;
});

// An API caller, from the Authorization header only: cookies are ignored, so a
// browser session can't be used against the API from another site.
export async function getBearerUser(request: Request): Promise<SessionUser | null> {
  const authorization = request.headers.get("authorization");
  if (!authorization?.match(/^Bearer\s+\S+/i)) return null;
  const session = await auth.api.getSession({ headers: new Headers({ authorization }) });
  return session ? toSessionUser(session.user) : null;
}

// For pages: the signed-in customer, or off to sign in and back to `returnTo` after.
export async function requireCurrentUser(returnTo: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(returnTo)}`);
  return user;
}

// Only same-site paths, so ?next= can't send people to another website.
export function safeNext(next: unknown, fallback = "/account") {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : fallback;
}
