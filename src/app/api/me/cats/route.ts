// GET /api/me/cats — all of the customer's cats. POST — add a cat.
import { requireUserId } from "@/server/auth";
import { api, ok, readJson } from "@/server/http";
import { addCat, catInput, listCats } from "@/server/users";

export const GET = api(async (request) => ok({ cats: await listCats(await requireUserId(request)) }));

export const POST = api(async (request) => {
  const userId = await requireUserId(request);
  return ok(await addCat(userId, await readJson(request, catInput)), 201);
});
