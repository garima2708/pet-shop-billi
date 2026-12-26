// Who is calling the API: `Authorization: Bearer <access token>`, where the access
// token comes from POST /api/auth/sign-in/email (Better Auth, see lib/auth.ts).
import { getBearerUser } from "@/lib/auth";
import { ApiError } from "./http";

export async function requireUserId(request: Request): Promise<number> {
  const user = await getBearerUser(request);
  if (!user) throw new ApiError(401, "unauthenticated", "Send a valid access token: Authorization: Bearer <token>.");
  return user.id;
}
