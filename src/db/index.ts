// Database connection for server code. One pool per process; reused across hot reloads in dev.
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { billiPool?: Pool };
const pool = globalForDb.billiPool ?? new Pool({ connectionString: process.env.DATABASE_URL });
if (process.env.NODE_ENV !== "production") globalForDb.billiPool = pool;

export const db = drizzle(pool, { schema, casing: "snake_case" });
export { pool };
