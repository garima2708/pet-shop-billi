// billi database. Mirrors the schemas approved on 22 Dec 2026 (food, pharmacy,
// doctors and bookings, litter, toys) and the review that followed. Prices are US
// dollar cents. Columns are camelCase here and snake_case in Postgres.
//
// Conventions: ids are identity columns; short values are varchar(n), long free
// text is text; colours are char(7) "#RRGGBB"; every column that points to another
// table and is searched on has an index; checks keep impossible values out.
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  char,
  check,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  pgView,
  primaryKey,
  smallint,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

const id = () => integer().primaryKey().generatedAlwaysAsIdentity();
const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();
// Set by Drizzle on every update made through the app.
const updatedAt = () =>
  timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
const slug = () => varchar({ length: 100 }).notNull().unique();
const name = () => varchar({ length: 200 }).notNull();
const hexColour = (column: AnyPgColumn) => sql`${column} ~ '^#[0-9A-Fa-f]{6}$'`;

// ---------- Shared catalogue ----------

export const brands = pgTable("brands", {
  id: id(),
  slug: slug(),
  name: name(),
  logoUrl: text(),
});

export const foodTypes = pgTable("food_types", {
  id: id(),
  slug: slug(),
  name: name(),
  description: text().notNull(),
  greatFor: varchar({ length: 200 }),
  imageUrl: text(),
  imageCredit: varchar({ length: 200 }),
  artKind: varchar({ length: 30 }), // DRAFT 26 Dec: drawing shown until a photo is set
  artTone: char({ length: 7 }), // DRAFT 26 Dec
  sortOrder: integer().notNull().default(0),
});

export const productCategory = pgEnum("product_category", ["food", "litter", "toys", "pharmacy"]);

// DRAFT 26 Dec 2026, awaiting approval. One row per category: the copy and drawing
// each category page and the home page show.
export const categories = pgTable(
  "categories",
  {
    slug: productCategory().primaryKey(),
    name: varchar({ length: 100 }).notNull(), // nav label: "Litter and accessories"
    title: varchar({ length: 100 }).notNull(), // page heading: "Cat food"
    blurb: varchar({ length: 300 }).notNull(),
    shelfBlurb: varchar({ length: 100 }).notNull(), // short line on the home page's category tiles
    filterLabel: varchar({ length: 50 }).notNull(),
    artKind: varchar({ length: 30 }).notNull(),
    artTone: char({ length: 7 }).notNull(),
    sortOrder: integer().notNull().default(0),
  },
  (t) => [check("categories_art_tone_check", hexColour(t.artTone))],
);
export const lifeStage = pgEnum("life_stage", ["kitten", "adult", "senior"]);
export const texture = pgEnum("texture", [
  "kibble", "pate", "chunks_in_gravy", "shreds", "flakes", "mousse", "broth", "freeze_dried", "raw", "puree",
]);

export const products = pgTable(
  "products",
  {
    id: id(),
    slug: slug(),
    name: name(),
    brandId: integer().notNull().references(() => brands.id),
    category: productCategory().notNull(), // treats are food, food type "treats"
    foodTypeId: integer().references(() => foodTypes.id),
    texture: texture(),
    description: text().notNull(),
    ingredients: text(),
    feedingInstructions: text(),
    imageUrl: text(),
    subtype: varchar({ length: 50 }), // filter chip: "Litter boxes", "Fleas and ticks", "Crunchy"…
    artKind: varchar({ length: 30 }), // drawing shown when there is no photo: bag, can, tub…
    artTone: char({ length: 7 }), // drawing colour, e.g. #F58A1F
    isVetDiet: boolean().notNull().default(false),
    isActive: boolean().notNull().default(true),
    // DRAFT 26 Dec: where the product details come from, shown on the product page.
    sourceName: varchar({ length: 100 }),
    sourceUrl: text(),
    labelImageUrls: text().array(), // photos of the ingredient label
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("products_brand_id_idx").on(t.brandId),
    index("products_food_type_id_idx").on(t.foodTypeId),
    check("products_art_tone_check", hexColour(t.artTone)),
  ],
);

// DRAFT 26 Dec 2026, awaiting approval. Hand-picked product lists shown around the
// site, by name: "home-food", "home-toys", "booking-medicines", "ask-food"…
export const productPicks = pgTable(
  "product_picks",
  {
    list: varchar({ length: 50 }).notNull(),
    productId: integer().notNull().references(() => products.id, { onDelete: "cascade" }),
    position: smallint().notNull(),
  },
  (t) => [primaryKey({ columns: [t.list, t.productId] }), unique("product_picks_position_unique").on(t.list, t.position)],
);

export const productLifeStages = pgTable(
  "product_life_stages",
  {
    productId: integer().references(() => products.id, { onDelete: "cascade" }),
    stage: lifeStage(),
  },
  (t) => [primaryKey({ columns: [t.productId, t.stage] })],
);

export const benefits = pgTable("benefits", {
  id: id(),
  slug: slug(),
  name: name(),
});

export const productBenefits = pgTable(
  "product_benefits",
  {
    productId: integer().references(() => products.id, { onDelete: "cascade" }),
    benefitId: integer().references(() => benefits.id),
  },
  (t) => [primaryKey({ columns: [t.productId, t.benefitId] })],
);

export const productVariants = pgTable(
  "product_variants",
  {
    id: id(),
    productId: integer().notNull().references(() => products.id, { onDelete: "cascade" }),
    sku: varchar({ length: 100 }).notNull().unique(),
    flavour: varchar({ length: 50 }),
    strength: varchar({ length: 50 }),
    sizeLabel: varchar({ length: 50 }).notNull(),
    weightG: integer(),
    packCount: integer().notNull().default(1),
    priceCents: integer().notNull(),
    listPriceCents: integer(), // shown struck through when higher than the price
    stock: integer().notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("product_variants_price_check", sql`${t.priceCents} >= 0`),
    check("product_variants_list_price_check", sql`${t.listPriceCents} >= ${t.priceCents}`),
    check("product_variants_stock_check", sql`${t.stock} >= 0`),
    check("product_variants_pack_count_check", sql`${t.packCount} > 0`),
    check("product_variants_weight_check", sql`${t.weightG} > 0`),
    unique("product_variants_unique").on(t.productId, t.flavour, t.strength, t.sizeLabel).nullsNotDistinct(),
  ],
);

export const offerKind = pgEnum("offer_kind", ["percent_off", "flat_off", "buy_x_get_y", "subscribe_save"]);

export const offers = pgTable(
  "offers",
  {
    id: id(),
    title: varchar({ length: 200 }).notNull(),
    kind: offerKind().notNull(),
    value: integer().notNull(), // percent, or cents for flat_off
    buyQty: integer(),
    getQty: integer(),
    minOrderCents: integer(),
    startsAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    endsAt: timestamp({ withTimezone: true }),
    isActive: boolean().notNull().default(true),
  },
  (t) => [
    check("offers_value_check", sql`${t.value} >= 0`),
    check("offers_percent_check", sql`${t.kind} NOT IN ('percent_off', 'subscribe_save') OR ${t.value} BETWEEN 1 AND 100`),
    check("offers_qty_check", sql`${t.buyQty} > 0 AND ${t.getQty} > 0`),
    check("offers_min_order_check", sql`${t.minOrderCents} >= 0`),
    check("offers_dates_check", sql`${t.endsAt} > ${t.startsAt}`),
  ],
);

export const offerItems = pgTable(
  "offer_items",
  {
    offerId: integer().notNull().references(() => offers.id, { onDelete: "cascade" }),
    productId: integer().references(() => products.id, { onDelete: "cascade" }),
    variantId: integer().references(() => productVariants.id, { onDelete: "cascade" }),
  },
  (t) => [
    check("offer_items_target_check", sql`${t.productId} IS NOT NULL OR ${t.variantId} IS NOT NULL`),
    unique("offer_items_unique").on(t.offerId, t.productId, t.variantId).nullsNotDistinct(),
  ],
);

// ---------- Pharmacy ----------

export const productForm = pgEnum("product_form", [
  "tablet", "capsule", "chewable", "liquid", "drops", "spot_on", "spray", "powder", "gel", "ointment",
  "shampoo", "injection", "collar",
]);

export const pharmacyDetails = pgTable("pharmacy_details", {
  productId: integer().primaryKey().references(() => products.id, { onDelete: "cascade" }),
  form: productForm().notNull(),
  activeIngredients: text(),
  dosageInstructions: text().notNull(),
  storageInstructions: text(),
  prescriptionRequired: boolean().notNull().default(false),
});

// ---------- Litter ----------

export const litterFeature = pgEnum("litter_feature", [
  "clumping", "scented", "unscented", "natural", "lightweight", "crystal",
]);
export const litterMaterial = pgEnum("litter_material", [
  "clay", "tofu", "corn", "wood", "wheat", "walnut", "grass", "cassava", "pine", "crystal", "natural_pebbles",
]);

export const litterDetails = pgTable(
  "litter_details",
  {
    productId: integer().primaryKey().references(() => products.id, { onDelete: "cascade" }),
    scent: varchar({ length: 50 }),
    usageInstructions: text(),
    disposalInstructions: text(),
    isFlushable: boolean().notNull().default(false),
    isBiodegradable: boolean().notNull().default(false),
    lastsDays: integer(),
  },
  (t) => [check("litter_details_lasts_days_check", sql`${t.lastsDays} > 0`)],
);

export const litterFeatures = pgTable(
  "litter_features",
  {
    productId: integer().references(() => products.id, { onDelete: "cascade" }),
    feature: litterFeature(),
  },
  (t) => [primaryKey({ columns: [t.productId, t.feature] })],
);

export const litterMaterials = pgTable(
  "litter_materials",
  {
    productId: integer().references(() => products.id, { onDelete: "cascade" }),
    material: litterMaterial(),
  },
  (t) => [primaryKey({ columns: [t.productId, t.material] })],
);

// ---------- Toys ----------

export const toyMaterial = pgEnum("toy_material", [
  "plush", "fabric", "felt", "wool", "cotton_rope", "sisal", "feather", "rubber", "silicone", "plastic",
  "wood", "cardboard", "paper", "metal",
]);
export const playStyle = pgEnum("play_style", ["chase", "bite", "hide", "scratch", "puzzle"]);

export const toyDetails = pgTable("toy_details", {
  productId: integer().primaryKey().references(() => products.id, { onDelete: "cascade" }),
  playStyle: playStyle(),
  instructions: text(),
  hasCatnip: boolean().notNull().default(false),
  needsBatteries: boolean().notNull().default(false),
});

export const toyMaterials = pgTable(
  "toy_materials",
  {
    productId: integer().references(() => products.id, { onDelete: "cascade" }),
    material: toyMaterial(),
  },
  (t) => [primaryKey({ columns: [t.productId, t.material] })],
);

// ---------- People and cats ----------

export const users = pgTable(
  "users",
  {
    id: id(),
    name: name(),
    email: varchar({ length: 254 }).notNull(),
    phone: varchar({ length: 30 }),
    address: text(),
    // DRAFT 26 Dec 2026: Better Auth columns. Passwords live in accounts.password.
    emailVerified: boolean().notNull().default(false),
    image: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  // One account per email, whatever the capitals.
  (t) => [uniqueIndex("users_email_unique").on(sql`lower(${t.email})`)],
);

// ---------- Sign-in (Better Auth) ----------
// DRAFT 26 Dec 2026, awaiting approval. The tables Better Auth needs, in this file's
// conventions (plural names, identity ids). See src/lib/auth.ts.

// One row per signed-in browser or API client. `token` is the cookie value and the
// API's bearer access token.
export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: integer().notNull().references(() => users.id, { onDelete: "cascade" }),
    token: varchar({ length: 255 }).notNull().unique(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    ipAddress: varchar({ length: 45 }),
    userAgent: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

// How a user signs in. For email and password, provider_id is "credential" and
// `password` holds the hash; other providers can be added later.
export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    userId: integer().notNull().references(() => users.id, { onDelete: "cascade" }),
    providerId: varchar({ length: 50 }).notNull(),
    accountId: varchar({ length: 255 }).notNull(),
    password: text(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: timestamp({ withTimezone: true }),
    refreshTokenExpiresAt: timestamp({ withTimezone: true }),
    scope: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("accounts_user_id_idx").on(t.userId), unique("accounts_provider_account_unique").on(t.providerId, t.accountId)],
);

// Short-lived codes (password reset, email verification) once those are turned on.
export const verifications = pgTable(
  "verifications",
  {
    id: id(),
    identifier: varchar({ length: 255 }).notNull(),
    value: text().notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

export const cats = pgTable(
  "cats",
  {
    id: id(),
    userId: integer().notNull().references(() => users.id),
    name: varchar({ length: 100 }).notNull(),
    birthday: date(),
    weightKg: numeric({ precision: 4, scale: 2 }),
    coat: char({ length: 7 }), // coat colour, e.g. #F58A1F
    isNeutered: boolean(),
    avoids: varchar({ length: 200 }),
    // DRAFT 26 Dec 2026: the profile the account page shows.
    description: varchar({ length: 100 }), // "Ginger tabby"
    livesIndoors: boolean(),
    markColour: char({ length: 7 }), // stripes/patches in the cat drawing
    usualFoodId: integer().references(() => products.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("cats_user_id_idx").on(t.userId),
    check("cats_weight_check", sql`${t.weightKg} > 0`),
    check("cats_coat_check", hexColour(t.coat)),
    check("cats_mark_check", hexColour(t.markColour)),
  ],
);

// DRAFT 26 Dec 2026, awaiting approval. A cat's health record: check-ups done and
// vaccines, deworming and other care that is due. Spaying/neutering is cats.is_neutered.
export const careKind = pgEnum("care_kind", ["checkup", "vaccine", "deworming", "flea_tick", "dental", "other"]);

export const catCareEvents = pgTable(
  "cat_care_events",
  {
    id: id(),
    catId: integer().notNull().references(() => cats.id, { onDelete: "cascade" }),
    kind: careKind().notNull(),
    name: varchar({ length: 100 }).notNull(), // "Rabies vaccine", "Second vaccine"
    doneOn: date(),
    dueOn: date(),
    notes: text(),
    createdAt: createdAt(),
  },
  (t) => [
    index("cat_care_events_cat_id_idx").on(t.catId),
    check("cat_care_events_date_check", sql`${t.doneOn} IS NOT NULL OR ${t.dueOn} IS NOT NULL`),
  ],
);

// DRAFT 26 Dec 2026, awaiting approval. Medicines a cat is on, with the next dose.
export const catMedicines = pgTable(
  "cat_medicines",
  {
    id: id(),
    catId: integer().notNull().references(() => cats.id, { onDelete: "cascade" }),
    productId: integer().references(() => products.id, { onDelete: "set null" }),
    name: varchar({ length: 200 }).notNull(), // "Flea and tick drops"
    nextDoseOn: date(),
    isActive: boolean().notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("cat_medicines_cat_id_idx").on(t.catId)],
);

// ---------- Doctors and bookings ----------

export const doctors = pgTable("doctors", {
  id: id(),
  slug: slug(),
  name: name(),
  description: text().notNull(),
  specialty: varchar({ length: 100 }),
  photoUrl: text(),
  yearsExperience: integer(),
  isActive: boolean().notNull().default(true),
});

export const visitMode = pgEnum("visit_mode", ["online", "offline"]);

export const visitTypes = pgTable(
  "visit_types",
  {
    id: id(),
    slug: slug(), // clinic | home | video
    name: name(),
    info: varchar({ length: 200 }),
    mode: visitMode().notNull(),
    feeCents: integer().notNull(),
    durationMin: integer().notNull().default(30),
  },
  (t) => [
    check("visit_types_fee_check", sql`${t.feeCents} >= 0`),
    check("visit_types_duration_check", sql`${t.durationMin} > 0`),
  ],
);

// Each doctor's weekly working hours, in clinic time (America/Los_Angeles). Free
// slots (doctor_slots) are made from these for the next 14 days; see
// src/server/availability.ts. Two rows on one day make a break between them.
export const doctorHours = pgTable(
  "doctor_hours",
  {
    id: id(),
    doctorId: integer().notNull().references(() => doctors.id, { onDelete: "cascade" }),
    weekday: smallint().notNull(), // 0 = Sunday … 6 = Saturday
    startsAt: time().notNull(),
    endsAt: time().notNull(),
    slotMinutes: smallint().notNull().default(30),
    visitTypeId: integer().references(() => visitTypes.id), // NULL = any kind of visit
  },
  (t) => [
    unique("doctor_hours_doctor_weekday_starts_unique").on(t.doctorId, t.weekday, t.startsAt),
    check("doctor_hours_weekday_check", sql`${t.weekday} BETWEEN 0 AND 6`),
    check("doctor_hours_time_check", sql`${t.endsAt} > ${t.startsAt}`),
    check("doctor_hours_slot_minutes_check", sql`${t.slotMinutes} > 0`),
  ],
);

// A slot is booked when an appointment points to it (appointments.slot_id is unique).
// Cancelling a visit clears its slot_id, so the time can be booked again.
export const doctorSlots = pgTable(
  "doctor_slots",
  {
    id: id(),
    doctorId: integer().notNull().references(() => doctors.id, { onDelete: "cascade" }),
    visitTypeId: integer().references(() => visitTypes.id), // NULL = any type
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [
    unique("doctor_slots_doctor_starts_unique").on(t.doctorId, t.startsAt),
    check("doctor_slots_time_check", sql`${t.endsAt} > ${t.startsAt}`),
  ],
);

export const appointmentStatus = pgEnum("appointment_status", ["booked", "confirmed", "completed", "cancelled", "no_show"]);
export const cancelledBy = pgEnum("cancelled_by", ["customer", "doctor", "billi"]);

export const appointments = pgTable(
  "appointments",
  {
    id: id(),
    ref: varchar({ length: 20 }).notNull().unique(),
    userId: integer().notNull().references(() => users.id),
    catId: integer().notNull().references(() => cats.id),
    doctorId: integer().notNull().references(() => doctors.id),
    visitTypeId: integer().notNull().references(() => visitTypes.id),
    slotId: integer().unique("appointments_slot_id_unique").references(() => doctorSlots.id),
    startsAt: timestamp({ withTimezone: true }).notNull(),
    endsAt: timestamp({ withTimezone: true }).notNull(),
    status: appointmentStatus().notNull().default("booked"),

    reason: varchar({ length: 100 }).notNull(),
    concerns: text(),

    homeAddress: text(),
    meetingUrl: text(),

    feeCents: integer().notNull(), // copied at booking
    discountCents: integer().notNull().default(0),
    offerId: integer().references(() => offers.id),
    // Total: see appointment_totals below.

    cancelledAt: timestamp({ withTimezone: true }),
    cancelledBy: cancelledBy(),
    cancelReason: text(),
    refundCents: integer(),

    rescheduledFrom: integer().references((): AnyPgColumn => appointments.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("appointments_user_id_idx").on(t.userId),
    index("appointments_cat_id_idx").on(t.catId),
    index("appointments_doctor_id_idx").on(t.doctorId),
    check("appointments_time_check", sql`${t.endsAt} > ${t.startsAt}`),
    check("appointments_money_check", sql`${t.feeCents} >= 0 AND ${t.discountCents} >= 0 AND ${t.refundCents} >= 0`),
    // Cancelled exactly when it has a cancellation time.
    check("appointments_cancel_check", sql`(${t.status} = 'cancelled') = (${t.cancelledAt} IS NOT NULL)`),
  ],
);

export const appointmentMedicines = pgTable(
  "appointment_medicines",
  {
    appointmentId: integer().references(() => appointments.id, { onDelete: "cascade" }),
    variantId: integer().references(() => productVariants.id),
    qty: integer().notNull().default(1),
    priceCents: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.appointmentId, t.variantId] }),
    check("appointment_medicines_qty_check", sql`${t.qty} > 0`),
    check("appointment_medicines_price_check", sql`${t.priceCents} >= 0`),
  ],
);

export const prescriptionSource = pgEnum("prescription_source", ["billi_doctor", "uploaded"]);
export const prescriptionStatus = pgEnum("prescription_status", ["pending_review", "approved", "rejected", "expired"]);

export const prescriptions = pgTable(
  "prescriptions",
  {
    id: id(),
    catId: integer().notNull().references(() => cats.id),
    source: prescriptionSource().notNull(),
    appointmentId: integer().references(() => appointments.id),
    doctorId: integer().references(() => doctors.id),
    outsideVet: varchar({ length: 200 }),
    fileUrl: text(),
    notes: text(),
    issuedOn: date().notNull(),
    validUntil: date(),
    status: prescriptionStatus().notNull().default("pending_review"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("prescriptions_cat_id_idx").on(t.catId),
    check("prescriptions_dates_check", sql`${t.validUntil} >= ${t.issuedOn}`),
  ],
);

export const prescriptionItems = pgTable(
  "prescription_items",
  {
    id: id(),
    prescriptionId: integer().notNull().references(() => prescriptions.id, { onDelete: "cascade" }),
    productId: integer().references(() => products.id),
    medicineName: varchar({ length: 200 }).notNull(),
    strength: varchar({ length: 50 }),
    dosage: text().notNull(),
    durationDays: integer(),
    quantity: integer(),
    refills: integer().notNull().default(0),
  },
  (t) => [
    index("prescription_items_prescription_id_idx").on(t.prescriptionId),
    check("prescription_items_numbers_check", sql`${t.durationDays} > 0 AND ${t.quantity} > 0 AND ${t.refills} >= 0`),
  ],
);

// fee + medicines booked with the visit − discount, worked out when read.
export const appointmentTotals = pgView("appointment_totals").as((qb) =>
  qb
    .select({
      appointmentId: sql<number>`${appointments.id}`.as("appointment_id"),
      feeCents: sql<number>`${appointments.feeCents}`.as("fee_cents"),
      medicinesCents: sql<number>`coalesce(sum(${appointmentMedicines.priceCents} * ${appointmentMedicines.qty}), 0)::int`.as("medicines_cents"),
      discountCents: sql<number>`${appointments.discountCents}`.as("discount_cents"),
      totalCents: sql<number>`(${appointments.feeCents} + coalesce(sum(${appointmentMedicines.priceCents} * ${appointmentMedicines.qty}), 0) - ${appointments.discountCents})::int`.as("total_cents"),
    })
    .from(appointments)
    .leftJoin(appointmentMedicines, sql`${appointmentMedicines.appointmentId} = ${appointments.id}`)
    .groupBy(appointments.id),
);

// ---------- Reviews ----------
// Approved 24 Dec 2026. One review per customer per product, and a review can't be
// edited once posted, so there is no updated_at: the app only ever inserts.

export const reviewStatus = pgEnum("review_status", ["published", "hidden"]);

export const productReviews = pgTable(
  "product_reviews",
  {
    id: id(),
    productId: integer().notNull().references(() => products.id, { onDelete: "cascade" }),
    userId: integer().notNull().references(() => users.id),
    catId: integer().references(() => cats.id, { onDelete: "set null" }),
    authorName: varchar({ length: 100 }).notNull(), // shown, e.g. "Asha V."
    rating: smallint().notNull(),
    title: varchar({ length: 120 }),
    body: text().notNull(),
    verifiedPurchase: boolean().notNull().default(false),
    status: reviewStatus().notNull().default("published"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("product_reviews_one_per_customer").on(t.productId, t.userId),
    index("product_reviews_product_idx").on(t.productId, t.status, t.createdAt.desc()),
    check("product_reviews_rating_check", sql`${t.rating} BETWEEN 1 AND 5`),
    check("product_reviews_body_check", sql`char_length(${t.body}) BETWEEN 10 AND 4000`),
  ],
);

// ---------- Orders, payments, returns and refunds ----------
// DRAFT, 26 Dec 2026: not yet approved, no migration generated. Money is USD cents.
// Order lines copy name, size and price at purchase, so later catalogue changes
// never rewrite an old order.

export const orderStatus = pgEnum("order_status", [
  "pending_payment", "paid", "packed", "shipped", "delivered", "cancelled",
]);

export const orders = pgTable(
  "orders",
  {
    id: id(),
    ref: varchar({ length: 20 }).notNull().unique(), // shown to customers, e.g. "BL-7K2M9QXA"
    userId: integer().notNull().references(() => users.id),
    status: orderStatus().notNull().default("pending_payment"),

    subtotalCents: integer().notNull(),
    discountCents: integer().notNull().default(0),
    shippingCents: integer().notNull().default(0),
    taxCents: integer().notNull().default(0),
    totalCents: integer().notNull(),
    offerId: integer().references(() => offers.id),

    // Ship-to, copied at checkout.
    shipName: varchar({ length: 200 }).notNull(),
    shipLine1: varchar({ length: 200 }).notNull(),
    shipLine2: varchar({ length: 200 }),
    shipCity: varchar({ length: 100 }).notNull(),
    shipState: char({ length: 2 }).notNull(), // US state code
    shipPostalCode: varchar({ length: 10 }).notNull(),
    shipPhone: varchar({ length: 30 }),
    notes: varchar({ length: 500 }),

    carrier: varchar({ length: 50 }),
    trackingNumber: varchar({ length: 100 }),

    paidAt: timestamp({ withTimezone: true }),
    shippedAt: timestamp({ withTimezone: true }),
    deliveredAt: timestamp({ withTimezone: true }),
    cancelledAt: timestamp({ withTimezone: true }),
    cancelReason: varchar({ length: 500 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("orders_user_id_idx").on(t.userId, t.createdAt.desc()),
    index("orders_status_idx").on(t.status),
    check("orders_money_check", sql`${t.subtotalCents} >= 0 AND ${t.discountCents} >= 0 AND ${t.shippingCents} >= 0 AND ${t.taxCents} >= 0`),
    check("orders_total_check", sql`${t.totalCents} = ${t.subtotalCents} - ${t.discountCents} + ${t.shippingCents} + ${t.taxCents} AND ${t.totalCents} >= 0`),
    check("orders_state_check", sql`${t.shipState} ~ '^[A-Z]{2}$'`),
    check("orders_postal_code_check", sql`${t.shipPostalCode} ~ '^[0-9]{5}(-[0-9]{4})?$'`),
    check("orders_cancel_check", sql`(${t.status} = 'cancelled') = (${t.cancelledAt} IS NOT NULL)`),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: id(),
    orderId: integer().notNull().references(() => orders.id, { onDelete: "cascade" }),
    variantId: integer().notNull().references(() => productVariants.id),
    catId: integer().references(() => cats.id, { onDelete: "set null" }), // which cat it's for, optional
    prescriptionId: integer().references(() => prescriptions.id), // for prescription medicines
    sku: varchar({ length: 100 }).notNull(),
    productName: varchar({ length: 200 }).notNull(),
    variantLabel: varchar({ length: 200 }).notNull(), // "Salmon, 3.15 lb"
    unitPriceCents: integer().notNull(),
    qty: integer().notNull(),
  },
  (t) => [
    index("order_items_order_id_idx").on(t.orderId),
    index("order_items_variant_id_idx").on(t.variantId),
    check("order_items_qty_check", sql`${t.qty} > 0`),
    check("order_items_price_check", sql`${t.unitPriceCents} >= 0`),
  ],
);

export const paymentStatus = pgEnum("payment_status", ["pending", "succeeded", "failed"]);

// No real payment yet: pressing Pay records a "simulated" payment that succeeds at
// once. A real gateway later fills provider_ref and can use pending and failed.
export const payments = pgTable(
  "payments",
  {
    id: id(),
    orderId: integer().notNull().references(() => orders.id),
    provider: varchar({ length: 30 }).notNull(), // "simulated" for now
    providerRef: varchar({ length: 100 }),
    status: paymentStatus().notNull().default("pending"),
    amountCents: integer().notNull(),
    currency: char({ length: 3 }).notNull().default("USD"),
    failureReason: varchar({ length: 200 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("payments_order_id_idx").on(t.orderId),
    // At most one successful payment per order.
    uniqueIndex("payments_one_success_per_order").on(t.orderId).where(sql`${t.status} = 'succeeded'`),
    check("payments_amount_check", sql`${t.amountCents} > 0`),
  ],
);

export const returnReason = pgEnum("return_reason", [
  "damaged", "wrong_item", "not_as_described", "cat_did_not_like", "expired", "other",
]);

// A customer sending back items from a delivered order. There is no back office, so
// a return is refunded as soon as it is made (see refunds; the refund row has the status).
export const returns = pgTable(
  "returns",
  {
    id: id(),
    ref: varchar({ length: 20 }).notNull().unique(), // "RT-…"
    orderId: integer().notNull().references(() => orders.id),
    userId: integer().notNull().references(() => users.id),
    reason: returnReason().notNull(),
    details: varchar({ length: 1000 }),
    createdAt: createdAt(),
  },
  (t) => [
    index("returns_order_id_idx").on(t.orderId),
    index("returns_user_id_idx").on(t.userId, t.createdAt.desc()),
  ],
);

export const returnItems = pgTable(
  "return_items",
  {
    returnId: integer().references(() => returns.id, { onDelete: "cascade" }),
    orderItemId: integer().references(() => orderItems.id),
    qty: integer().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.returnId, t.orderItemId] }),
    index("return_items_order_item_id_idx").on(t.orderItemId),
    check("return_items_qty_check", sql`${t.qty} > 0`),
  ],
);

export const refundStatus = pgEnum("refund_status", ["pending", "succeeded", "failed"]);

// Money back against one successful payment: for a return or a cancelled order. The app keeps the sum of refunds within the payment.
export const refunds = pgTable(
  "refunds",
  {
    id: id(),
    paymentId: integer().notNull().references(() => payments.id),
    orderId: integer().notNull().references(() => orders.id),
    returnId: integer().references(() => returns.id),
    amountCents: integer().notNull(),
    reason: varchar({ length: 500 }).notNull(),
    status: refundStatus().notNull().default("pending"),
    providerRef: varchar({ length: 100 }),
    failureReason: varchar({ length: 200 }),
    createdAt: createdAt(),
    processedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index("refunds_order_id_idx").on(t.orderId),
    index("refunds_payment_id_idx").on(t.paymentId),
    uniqueIndex("refunds_one_per_return").on(t.returnId).where(sql`${t.status} <> 'failed'`),
    check("refunds_amount_check", sql`${t.amountCents} > 0`),
  ],
);
