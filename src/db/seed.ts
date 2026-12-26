// Manual reset of the development database, including orders and accounts.
import "dotenv/config";
import { sql } from "drizzle-orm";
import { db, pool } from "./index";
import { applySeedData } from "./seed-data/apply";

async function main() {
  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('billi:initialize'))`);
    const { rows } = await tx.execute<{ tablename: string }>(sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`);
    const tables = sql.join(rows.map((r) => sql`"public".${sql.identifier(r.tablename)}`), sql`, `);
    await tx.execute(sql`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
    await applySeedData(tx, process.env.SAMPLE_PASSWORD || "billi-sample-cat");
  });

  const { rows } = await pool.query(`
    SELECT (SELECT count(*) FROM products) products, (SELECT count(*) FROM product_variants) variants,
           (SELECT count(*) FROM brands) brands, (SELECT count(*) FROM doctor_hours) doctor_hours, (SELECT count(*) FROM doctor_slots) slots,
           (SELECT count(*) FROM appointments) appointments, (SELECT count(*) FROM product_reviews) reviews,
           (SELECT count(*) FROM orders) orders, (SELECT count(*) FROM product_picks) picks, (SELECT count(*) FROM categories) categories`);
  console.log(rows[0]);
}

main()
  .then(() => pool.end())
  .catch(async (e) => {
    console.error(e);
    await pool.end();
    process.exit(1);
  });
