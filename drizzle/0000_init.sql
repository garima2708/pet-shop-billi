-- billi: first migration. Written by hand from src/db/schema.ts so it reads top to
-- bottom; it builds exactly the same database as `drizzle-kit generate` does.
-- Prices are US dollar cents. Constraint names match Drizzle's so later
-- generated migrations can find them.
--
-- Conventions: ids are identity columns; short values are varchar(n), long free
-- text is text; colours are char(7) "#RRGGBB"; columns that point to another
-- table and are searched on have an index; checks keep impossible values out.

-- ---------- Lists of allowed values ----------

CREATE TYPE product_category AS ENUM ('food', 'litter', 'toys', 'pharmacy');
CREATE TYPE life_stage AS ENUM ('kitten', 'adult', 'senior');
CREATE TYPE texture AS ENUM ('kibble', 'pate', 'chunks_in_gravy', 'shreds', 'flakes', 'mousse', 'broth', 'freeze_dried', 'raw', 'puree');
CREATE TYPE offer_kind AS ENUM ('percent_off', 'flat_off', 'buy_x_get_y', 'subscribe_save');
CREATE TYPE product_form AS ENUM ('tablet', 'capsule', 'chewable', 'liquid', 'drops', 'spot_on', 'spray', 'powder', 'gel', 'ointment', 'shampoo', 'injection', 'collar');
CREATE TYPE litter_feature AS ENUM ('clumping', 'scented', 'unscented', 'natural', 'lightweight', 'crystal');
CREATE TYPE litter_material AS ENUM ('clay', 'tofu', 'corn', 'wood', 'wheat', 'walnut', 'grass', 'cassava', 'pine', 'crystal', 'natural_pebbles');
CREATE TYPE toy_material AS ENUM ('plush', 'fabric', 'felt', 'wool', 'cotton_rope', 'sisal', 'feather', 'rubber', 'silicone', 'plastic', 'wood', 'cardboard', 'paper', 'metal');
CREATE TYPE play_style AS ENUM ('chase', 'bite', 'hide', 'scratch', 'puzzle');
CREATE TYPE visit_mode AS ENUM ('online', 'offline');
CREATE TYPE appointment_status AS ENUM ('booked', 'confirmed', 'completed', 'cancelled', 'no_show');
CREATE TYPE cancelled_by AS ENUM ('customer', 'doctor', 'billi');
CREATE TYPE prescription_source AS ENUM ('billi_doctor', 'uploaded');
CREATE TYPE prescription_status AS ENUM ('pending_review', 'approved', 'rejected', 'expired');

-- ---------- Catalogue ----------

CREATE TABLE brands (
  id       integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug     varchar(100) NOT NULL CONSTRAINT brands_slug_unique UNIQUE,
  name     varchar(200) NOT NULL,
  logo_url text
);

CREATE TABLE food_types (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug         varchar(100) NOT NULL CONSTRAINT food_types_slug_unique UNIQUE,
  name         varchar(200) NOT NULL,
  description  text NOT NULL,
  great_for    varchar(200),
  image_url    text,
  image_credit varchar(200),
  sort_order   integer NOT NULL DEFAULT 0
);

CREATE TABLE products (
  id                   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug                 varchar(100) NOT NULL CONSTRAINT products_slug_unique UNIQUE,
  name                 varchar(200) NOT NULL,
  brand_id             integer NOT NULL CONSTRAINT products_brand_id_brands_id_fk REFERENCES brands,
  category             product_category NOT NULL,  -- treats are food, food type "treats"
  food_type_id         integer CONSTRAINT products_food_type_id_food_types_id_fk REFERENCES food_types,
  texture              texture,
  description          text NOT NULL,
  ingredients          text,
  feeding_instructions text,
  image_url            text,
  subtype              varchar(50),  -- filter chip: "Litter boxes", "Fleas and ticks", "Crunchy"…
  art_kind             varchar(30),  -- drawing shown when there is no photo: bag, can, tub…
  art_tone             char(7) CONSTRAINT products_art_tone_check CHECK (art_tone ~ '^#[0-9A-Fa-f]{6}$'),
  is_vet_diet          boolean NOT NULL DEFAULT false,
  is_active            boolean NOT NULL DEFAULT true,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX products_brand_id_idx ON products (brand_id);
CREATE INDEX products_food_type_id_idx ON products (food_type_id);

CREATE TABLE product_life_stages (
  product_id integer CONSTRAINT product_life_stages_product_id_products_id_fk REFERENCES products ON DELETE CASCADE,
  stage      life_stage,
  CONSTRAINT product_life_stages_product_id_stage_pk PRIMARY KEY (product_id, stage)
);

CREATE TABLE benefits (
  id   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug varchar(100) NOT NULL CONSTRAINT benefits_slug_unique UNIQUE,
  name varchar(200) NOT NULL
);

CREATE TABLE product_benefits (
  product_id integer CONSTRAINT product_benefits_product_id_products_id_fk REFERENCES products ON DELETE CASCADE,
  benefit_id integer CONSTRAINT product_benefits_benefit_id_benefits_id_fk REFERENCES benefits,
  CONSTRAINT product_benefits_product_id_benefit_id_pk PRIMARY KEY (product_id, benefit_id)
);

-- One row per flavour × strength × size, each with its own price and stock.
CREATE TABLE product_variants (
  id               integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  product_id       integer NOT NULL CONSTRAINT product_variants_product_id_products_id_fk REFERENCES products ON DELETE CASCADE,
  sku              varchar(100) NOT NULL CONSTRAINT product_variants_sku_unique UNIQUE,
  flavour          varchar(50),
  strength         varchar(50),
  size_label       varchar(50) NOT NULL,
  weight_g         integer CONSTRAINT product_variants_weight_check CHECK (weight_g > 0),
  pack_count       integer NOT NULL DEFAULT 1 CONSTRAINT product_variants_pack_count_check CHECK (pack_count > 0),
  price_cents      integer NOT NULL CONSTRAINT product_variants_price_check CHECK (price_cents >= 0),
  list_price_cents integer CONSTRAINT product_variants_list_price_check CHECK (list_price_cents >= price_cents),  -- shown struck through
  stock            integer NOT NULL DEFAULT 0 CONSTRAINT product_variants_stock_check CHECK (stock >= 0),
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT product_variants_unique UNIQUE NULLS NOT DISTINCT (product_id, flavour, strength, size_label)
);

CREATE TABLE offers (
  id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title           varchar(200) NOT NULL,
  kind            offer_kind NOT NULL,
  value           integer NOT NULL CONSTRAINT offers_value_check CHECK (value >= 0),  -- percent, or cents for flat_off
  buy_qty         integer,
  get_qty         integer,
  min_order_cents integer CONSTRAINT offers_min_order_check CHECK (min_order_cents >= 0),
  starts_at       timestamptz NOT NULL DEFAULT now(),
  ends_at         timestamptz,
  is_active       boolean NOT NULL DEFAULT true,
  CONSTRAINT offers_percent_check CHECK (kind NOT IN ('percent_off', 'subscribe_save') OR value BETWEEN 1 AND 100),
  CONSTRAINT offers_qty_check CHECK (buy_qty > 0 AND get_qty > 0),
  CONSTRAINT offers_dates_check CHECK (ends_at > starts_at)
);

-- An offer covers a whole product, or just one variant.
CREATE TABLE offer_items (
  offer_id   integer NOT NULL CONSTRAINT offer_items_offer_id_offers_id_fk REFERENCES offers ON DELETE CASCADE,
  product_id integer CONSTRAINT offer_items_product_id_products_id_fk REFERENCES products ON DELETE CASCADE,
  variant_id integer CONSTRAINT offer_items_variant_id_product_variants_id_fk REFERENCES product_variants ON DELETE CASCADE,
  CONSTRAINT offer_items_unique UNIQUE NULLS NOT DISTINCT (offer_id, product_id, variant_id),
  CONSTRAINT offer_items_target_check CHECK (product_id IS NOT NULL OR variant_id IS NOT NULL)
);

-- ---------- Pharmacy, litter and toy details (one row per product) ----------

CREATE TABLE pharmacy_details (
  product_id            integer PRIMARY KEY CONSTRAINT pharmacy_details_product_id_products_id_fk REFERENCES products ON DELETE CASCADE,
  form                  product_form NOT NULL,
  active_ingredients    text,
  dosage_instructions   text NOT NULL,
  storage_instructions  text,
  prescription_required boolean NOT NULL DEFAULT false
);

CREATE TABLE litter_details (
  product_id            integer PRIMARY KEY CONSTRAINT litter_details_product_id_products_id_fk REFERENCES products ON DELETE CASCADE,
  scent                 varchar(50),
  usage_instructions    text,
  disposal_instructions text,
  is_flushable          boolean NOT NULL DEFAULT false,
  is_biodegradable      boolean NOT NULL DEFAULT false,
  lasts_days            integer CONSTRAINT litter_details_lasts_days_check CHECK (lasts_days > 0)
);

CREATE TABLE litter_features (
  product_id integer CONSTRAINT litter_features_product_id_products_id_fk REFERENCES products ON DELETE CASCADE,
  feature    litter_feature,
  CONSTRAINT litter_features_product_id_feature_pk PRIMARY KEY (product_id, feature)
);

CREATE TABLE litter_materials (
  product_id integer CONSTRAINT litter_materials_product_id_products_id_fk REFERENCES products ON DELETE CASCADE,
  material   litter_material,
  CONSTRAINT litter_materials_product_id_material_pk PRIMARY KEY (product_id, material)
);

CREATE TABLE toy_details (
  product_id      integer PRIMARY KEY CONSTRAINT toy_details_product_id_products_id_fk REFERENCES products ON DELETE CASCADE,
  play_style      play_style,
  instructions    text,
  has_catnip      boolean NOT NULL DEFAULT false,
  needs_batteries boolean NOT NULL DEFAULT false
);

CREATE TABLE toy_materials (
  product_id integer CONSTRAINT toy_materials_product_id_products_id_fk REFERENCES products ON DELETE CASCADE,
  material   toy_material,
  CONSTRAINT toy_materials_product_id_material_pk PRIMARY KEY (product_id, material)
);

-- ---------- People and cats ----------

CREATE TABLE users (
  id         integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       varchar(200) NOT NULL,
  email      varchar(254) NOT NULL,
  phone      varchar(30),
  address    text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- One account per email, whatever the capitals.
CREATE UNIQUE INDEX users_email_unique ON users (lower(email));

CREATE TABLE cats (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id     integer NOT NULL CONSTRAINT cats_user_id_users_id_fk REFERENCES users,
  name        varchar(100) NOT NULL,
  birthday    date,
  weight_kg   numeric(4, 2) CONSTRAINT cats_weight_check CHECK (weight_kg > 0),
  coat        char(7) CONSTRAINT cats_coat_check CHECK (coat ~ '^#[0-9A-Fa-f]{6}$'),  -- coat colour
  is_neutered boolean,
  avoids      varchar(200),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cats_user_id_idx ON cats (user_id);

-- ---------- Doctors and bookings ----------

CREATE TABLE doctors (
  id               integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug             varchar(100) NOT NULL CONSTRAINT doctors_slug_unique UNIQUE,
  name             varchar(200) NOT NULL,
  description      text NOT NULL,
  specialty        varchar(100),
  photo_url        text,
  years_experience integer,
  is_active        boolean NOT NULL DEFAULT true
);

CREATE TABLE visit_types (
  id           integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  slug         varchar(100) NOT NULL CONSTRAINT visit_types_slug_unique UNIQUE,  -- clinic | home | video
  name         varchar(200) NOT NULL,
  info         varchar(200),
  mode         visit_mode NOT NULL,
  fee_cents    integer NOT NULL CONSTRAINT visit_types_fee_check CHECK (fee_cents >= 0),
  duration_min integer NOT NULL DEFAULT 30 CONSTRAINT visit_types_duration_check CHECK (duration_min > 0)
);

-- A slot is booked when an appointment points to it (appointments.slot_id is unique).
-- Cancelling a visit clears its slot_id, so the time can be booked again.
CREATE TABLE doctor_slots (
  id            integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  doctor_id     integer NOT NULL CONSTRAINT doctor_slots_doctor_id_doctors_id_fk REFERENCES doctors ON DELETE CASCADE,
  visit_type_id integer CONSTRAINT doctor_slots_visit_type_id_visit_types_id_fk REFERENCES visit_types,  -- NULL = any type
  starts_at     timestamptz NOT NULL,
  ends_at       timestamptz NOT NULL,
  CONSTRAINT doctor_slots_doctor_starts_unique UNIQUE (doctor_id, starts_at),
  CONSTRAINT doctor_slots_time_check CHECK (ends_at > starts_at)
);

CREATE TABLE appointments (
  id               integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ref              varchar(20) NOT NULL CONSTRAINT appointments_ref_unique UNIQUE,
  user_id          integer NOT NULL CONSTRAINT appointments_user_id_users_id_fk REFERENCES users,
  cat_id           integer NOT NULL CONSTRAINT appointments_cat_id_cats_id_fk REFERENCES cats,
  doctor_id        integer NOT NULL CONSTRAINT appointments_doctor_id_doctors_id_fk REFERENCES doctors,
  visit_type_id    integer NOT NULL CONSTRAINT appointments_visit_type_id_visit_types_id_fk REFERENCES visit_types,
  slot_id          integer CONSTRAINT appointments_slot_id_unique UNIQUE
                           CONSTRAINT appointments_slot_id_doctor_slots_id_fk REFERENCES doctor_slots,
  starts_at        timestamptz NOT NULL,
  ends_at          timestamptz NOT NULL,
  status           appointment_status NOT NULL DEFAULT 'booked',
  reason           varchar(100) NOT NULL,
  concerns         text,
  home_address     text,
  meeting_url      text,
  fee_cents        integer NOT NULL,  -- copied at booking
  discount_cents   integer NOT NULL DEFAULT 0,
  offer_id         integer CONSTRAINT appointments_offer_id_offers_id_fk REFERENCES offers,
  cancelled_at     timestamptz,
  cancelled_by     cancelled_by,
  cancel_reason    text,
  refund_cents     integer,
  rescheduled_from integer CONSTRAINT appointments_rescheduled_from_appointments_id_fk REFERENCES appointments,
  created_at       timestamptz NOT NULL DEFAULT now(),
  updated_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT appointments_time_check CHECK (ends_at > starts_at),
  CONSTRAINT appointments_money_check CHECK (fee_cents >= 0 AND discount_cents >= 0 AND refund_cents >= 0),
  -- Cancelled exactly when it has a cancellation time.
  CONSTRAINT appointments_cancel_check CHECK ((status = 'cancelled') = (cancelled_at IS NOT NULL))
);
CREATE INDEX appointments_user_id_idx ON appointments (user_id);
CREATE INDEX appointments_cat_id_idx ON appointments (cat_id);
CREATE INDEX appointments_doctor_id_idx ON appointments (doctor_id);

-- Medicines added at booking, priced at booking time.
CREATE TABLE appointment_medicines (
  appointment_id integer CONSTRAINT appointment_medicines_appointment_id_appointments_id_fk REFERENCES appointments ON DELETE CASCADE,
  variant_id     integer CONSTRAINT appointment_medicines_variant_id_product_variants_id_fk REFERENCES product_variants,
  qty            integer NOT NULL DEFAULT 1 CONSTRAINT appointment_medicines_qty_check CHECK (qty > 0),
  price_cents    integer NOT NULL CONSTRAINT appointment_medicines_price_check CHECK (price_cents >= 0),
  CONSTRAINT appointment_medicines_appointment_id_variant_id_pk PRIMARY KEY (appointment_id, variant_id)
);

-- fee + medicines booked with the visit − discount, worked out when read.
CREATE VIEW appointment_totals AS
SELECT a.id             AS appointment_id,
       a.fee_cents,
       coalesce(sum(m.price_cents * m.qty), 0)::int AS medicines_cents,
       a.discount_cents,
       (a.fee_cents + coalesce(sum(m.price_cents * m.qty), 0) - a.discount_cents)::int AS total_cents
FROM appointments a
LEFT JOIN appointment_medicines m ON m.appointment_id = a.id
GROUP BY a.id;

-- Prescriptions: written by a billi doctor after a visit, or uploaded by the owner.
CREATE TABLE prescriptions (
  id             integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cat_id         integer NOT NULL CONSTRAINT prescriptions_cat_id_cats_id_fk REFERENCES cats,
  source         prescription_source NOT NULL,
  appointment_id integer CONSTRAINT prescriptions_appointment_id_appointments_id_fk REFERENCES appointments,
  doctor_id      integer CONSTRAINT prescriptions_doctor_id_doctors_id_fk REFERENCES doctors,
  outside_vet    varchar(200),
  file_url       text,
  notes          text,
  issued_on      date NOT NULL,
  valid_until    date,
  status         prescription_status NOT NULL DEFAULT 'pending_review',
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT prescriptions_dates_check CHECK (valid_until >= issued_on)
);
CREATE INDEX prescriptions_cat_id_idx ON prescriptions (cat_id);

CREATE TABLE prescription_items (
  id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  prescription_id integer NOT NULL CONSTRAINT prescription_items_prescription_id_prescriptions_id_fk REFERENCES prescriptions ON DELETE CASCADE,
  product_id      integer CONSTRAINT prescription_items_product_id_products_id_fk REFERENCES products,
  medicine_name   varchar(200) NOT NULL,
  strength        varchar(50),
  dosage          text NOT NULL,
  duration_days   integer,
  quantity        integer,
  refills         integer NOT NULL DEFAULT 0,
  CONSTRAINT prescription_items_numbers_check CHECK (duration_days > 0 AND quantity > 0 AND refills >= 0)
);
CREATE INDEX prescription_items_prescription_id_idx ON prescription_items (prescription_id);
