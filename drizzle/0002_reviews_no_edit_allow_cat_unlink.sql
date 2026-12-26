-- Let a deleted cat unlink from its reviews (cat_id ON DELETE SET NULL); everything
-- a customer wrote still can't change. Only cat_id and status may change.
CREATE OR REPLACE FUNCTION "product_reviews_no_edit"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.product_id, NEW.user_id, NEW.author_name, NEW.rating, NEW.title, NEW.body, NEW.verified_purchase, NEW.created_at)
     IS DISTINCT FROM
     (OLD.product_id, OLD.user_id, OLD.author_name, OLD.rating, OLD.title, OLD.body, OLD.verified_purchase, OLD.created_at)
     OR (NEW.cat_id IS NOT NULL AND NEW.cat_id IS DISTINCT FROM OLD.cat_id) THEN
    RAISE EXCEPTION 'Reviews cannot be edited once posted' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
