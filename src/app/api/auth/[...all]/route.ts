// Better Auth's endpoints (src/lib/auth.ts), for example:
//   POST /api/auth/sign-up/email  { name, email, password, phone?, address? }
//   POST /api/auth/sign-in/email  { email, password }   → { token, user }
//   POST /api/auth/sign-out       (Authorization: Bearer <token>)
//   GET  /api/auth/get-session
// The returned token is the access token for the rest of the API.
import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/lib/auth";

export const { GET, POST } = toNextJsHandler(auth);
