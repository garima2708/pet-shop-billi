-- Give every product variant (food, litter, toys, pharmacy) a random stock of 5 to 100,
-- so nothing is sold out. random() runs once per row, so each variant gets its own number.
UPDATE "product_variants"
SET "stock" = floor(random() * 96)::int + 5,
    "updated_at" = now();
