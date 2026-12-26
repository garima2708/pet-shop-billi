CREATE TYPE "public"."review_status" AS ENUM('published', 'hidden');--> statement-breakpoint
CREATE TABLE "product_reviews" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "product_reviews_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"product_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"cat_id" integer,
	"author_name" varchar(100) NOT NULL,
	"rating" smallint NOT NULL,
	"title" varchar(120),
	"body" text NOT NULL,
	"verified_purchase" boolean DEFAULT false NOT NULL,
	"status" "review_status" DEFAULT 'published' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_reviews_one_per_customer" UNIQUE("product_id","user_id"),
	CONSTRAINT "product_reviews_rating_check" CHECK ("product_reviews"."rating" BETWEEN 1 AND 5),
	CONSTRAINT "product_reviews_body_check" CHECK (char_length("product_reviews"."body") BETWEEN 10 AND 4000)
);
--> statement-breakpoint
ALTER TABLE "product_reviews" ADD CONSTRAINT "product_reviews_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_reviews" ADD CONSTRAINT "product_reviews_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_reviews" ADD CONSTRAINT "product_reviews_cat_id_cats_id_fk" FOREIGN KEY ("cat_id") REFERENCES "public"."cats"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "product_reviews_product_idx" ON "product_reviews" USING btree ("product_id","status","created_at" DESC NULLS LAST);--> statement-breakpoint
-- Reviews can't be edited once posted. Only status may change (to hide one).
CREATE FUNCTION "product_reviews_no_edit"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.product_id, NEW.user_id, NEW.cat_id, NEW.author_name, NEW.rating, NEW.title, NEW.body, NEW.verified_purchase, NEW.created_at)
     IS DISTINCT FROM
     (OLD.product_id, OLD.user_id, OLD.cat_id, OLD.author_name, OLD.rating, OLD.title, OLD.body, OLD.verified_purchase, OLD.created_at) THEN
    RAISE EXCEPTION 'Reviews cannot be edited once posted' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;--> statement-breakpoint
CREATE TRIGGER "product_reviews_no_edit" BEFORE UPDATE ON "product_reviews"
  FOR EACH ROW EXECUTE FUNCTION "product_reviews_no_edit"();
