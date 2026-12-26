// GET, PATCH, DELETE /api/me/cats/{catId} — one of the customer's cats.
import { requireUserId } from "@/server/auth";
import { api, idParam, ok, readJson } from "@/server/http";
import { catPatch, getCat, removeCat, updateCat } from "@/server/users";

type Ctx = RouteContext<"/api/me/cats/[catId]">;

export const GET = api(async (request, ctx: Ctx) => {
  const userId = await requireUserId(request);
  return ok(await getCat(userId, idParam((await ctx.params).catId, "Cat")));
});

export const PATCH = api(async (request, ctx: Ctx) => {
  const userId = await requireUserId(request);
  const catId = idParam((await ctx.params).catId, "Cat");
  return ok(await updateCat(userId, catId, await readJson(request, catPatch)));
});

export const DELETE = api(async (request, ctx: Ctx) => {
  const userId = await requireUserId(request);
  await removeCat(userId, idParam((await ctx.params).catId, "Cat"));
  return new Response(null, { status: 204 });
});
