// GET /api/me — the signed-in customer and their cats. PATCH — change name, phone or address.
import { requireUserId } from "@/server/auth";
import { api, ok, readJson } from "@/server/http";
import { getUser, updateUser, userPatch } from "@/server/users";

export const GET = api(async (request) => ok(await getUser(await requireUserId(request))));

export const PATCH = api(async (request) => {
  const userId = await requireUserId(request);
  return ok(await updateUser(userId, await readJson(request, userPatch)));
});
