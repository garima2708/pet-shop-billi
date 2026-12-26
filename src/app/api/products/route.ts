// GET /api/products?q=&category=&foodType=&lifeStage=&inStock=&limit=&offset= — search
// the catalogue. Public: no token needed.
import type { NextRequest } from "next/server";
import { api, ok } from "@/server/http";
import { listProducts, parseProductQuery } from "@/server/products";

export const GET = api(async (request: NextRequest) => ok(await listProducts(parseProductQuery(request.nextUrl.searchParams))));
