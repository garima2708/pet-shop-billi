import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { is, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { PgTable } from "drizzle-orm/pg-core";
import { Client } from "pg";
import * as schema from "./schema";
import { applySeedData } from "./seed-data/apply";

export async function migrateDatabase() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required to run database migrations.");
  }

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();

  try {
    // Serialize concurrent application starts against the same database.
    // PostgreSQL releases this session lock when the client disconnects.
    await client.query("SELECT pg_advisory_lock(hashtext('billi:initialize'))");
    const db = drizzle(client, { schema, casing: "snake_case" });
    await migrate(db, {
      migrationsFolder: join(process.cwd(), "drizzle"),
    });
    console.info("Database migrations complete.");

    const seeded = await db.transaction(async (tx) => {
      // Seed only a completely empty application database. A failed seed rolls
      // back all inserts, so the next startup can safely retry it.
      const tables = Object.values(schema).filter((value) => is(value, PgTable));
      const populated = sql.join(tables.map((table) => sql`exists (select 1 from ${table})`), sql` or `);
      const { rows: [state] } = await tx.execute<{ populated: boolean }>(sql`select ${populated} as populated`);
      if (state.populated) return false;

      const samplePassword = process.env.SAMPLE_PASSWORD || (process.env.NODE_ENV === "production" ? randomBytes(32).toString("base64url") : "billi-sample-cat");
      await applySeedData(tx, samplePassword);
      return true;
    });
    if (seeded) console.info("Initial database seed complete.");
  } finally {
    await client.end();
  }
}
