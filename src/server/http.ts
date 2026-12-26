// Shared plumbing for the JSON API under app/api: one error shape, body validation
// with zod, and a wrapper that turns thrown errors into responses.
//
// Every error is { error: { code, message, fields? } } with a matching HTTP status.
import { z } from "zod";
import { connection } from "next/server";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new ApiError(404, "not_found", `${what} not found.`);
export const conflict = (message: string, code = "conflict") => new ApiError(409, code, message);
export const badRequest = (message: string, code = "bad_request") => new ApiError(400, code, message);

export async function readJson<S extends z.ZodType>(request: Request, schema: S): Promise<z.infer<S>> {
  let body: unknown;
  try {
    // An empty body counts as {}, so endpoints whose fields are all optional need none.
    const text = await request.text();
    body = text.trim() ? JSON.parse(text) : {};
  } catch {
    throw badRequest("The request body must be JSON.", "invalid_json");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[issue.path.join(".") || "body"] ??= issue.message;
    throw new ApiError(422, "validation_failed", "Some fields are missing or invalid.", fields);
  }
  return parsed.data;
}

// A positive integer id from a route param, or 404.
export function idParam(value: string, what: string) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n <= 0) throw notFound(what);
  return n;
}

// Postgres error codes the API maps to a client error instead of a 500.
const pgCodes: Record<string, [number, string, string]> = {
  "23505": [409, "conflict", "That already exists."],
  "23503": [409, "in_use", "That is still referenced by other records."],
  "23514": [422, "check_violation", "That value isn't allowed."],
};

type Handler<R extends Request, C> = (request: R, ctx: C) => Promise<Response>;

export function api<R extends Request, C>(handler: Handler<R, C>): Handler<R, C> {
  return async (request, ctx) => {
    // The API reads live database state after startup has initialized it.
    await connection();
    try {
      return await handler(request, ctx);
    } catch (err) {
      if (err instanceof ApiError) {
        return Response.json(
          { error: { code: err.code, message: err.message, ...(err.fields && { fields: err.fields }) } },
          { status: err.status },
        );
      }
      const code = (err as { code?: string; cause?: { code?: string } }).cause?.code ?? (err as { code?: string }).code;
      if (code && pgCodes[code]) {
        const [status, c, message] = pgCodes[code];
        return Response.json({ error: { code: c, message } }, { status });
      }
      console.error(err);
      return Response.json({ error: { code: "internal", message: "Something went wrong." } }, { status: 500 });
    }
  };
}

export const ok = (data: unknown, status = 200) => Response.json(data, { status });
