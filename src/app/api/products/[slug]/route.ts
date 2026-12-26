// GET /api/products/{slug} — one product in full, with its variants. Public.
import { api, ok } from "@/server/http";
import { getProductDetail } from "@/server/products";

export const GET = api(async (_request: Request, ctx: RouteContext<"/api/products/[slug]">) => ok(await getProductDetail((await ctx.params).slug)));
