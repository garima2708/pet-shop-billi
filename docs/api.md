# billi API

JSON over HTTP: the product catalogue and vet booking times (public), plus a signed-in customer's profile, cats, orders, payments, returns, refunds and vet appointments.

- **Base URL:** `http://localhost:3000` in development.
- **Money:** integer US cents (`2299` means $22.99), in fields ending `Cents`.
- **Times:** ISO 8601 in UTC. Dates are `YYYY-MM-DD`.
- **IDs:**
  - Orders and returns are identified by `ref`: `BL-XXXXXXXX` for an order, `RT-XXXXXXXX` for a return.
  - Cats and order lines use integer `id`s.
- **Payments and refunds are simulated:** they succeed at once and no money moves.
- **Request bodies:** JSON. A POST whose fields are all optional can be sent with no body.

**Contents:** [Authentication](#authentication) · [Errors](#errors) · [Products](#products) · [Profile](#profile) · [Cats](#cats) · [Orders](#orders) · [Returns](#returns) · [Refunds](#refunds) · [Vet appointments](#vet-appointments) · [Gaps](#gaps)

## Authentication

Products, doctors (with hours and free times), visit types and free slots are public. Every other endpoint except sign-up and sign-in needs this header:

```
Authorization: Bearer <token>
```

Cookies are ignored. A token lasts 30 days and ends at sign-out.

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/api/auth/sign-up/email` | `{ name, email, password }` | `{ token, user }` |
| POST | `/api/auth/sign-in/email` | `{ email, password }` | `{ token, user }` |
| POST | `/api/auth/sign-out` | none | `{ success: true }` |
| GET | `/api/auth/get-session` | none | `{ session, user }`, or `null` if the token is invalid |

Rules for these endpoints:
- The password must be 8–128 characters. Emails are stored in lowercase.
- These endpoints come from Better Auth, so their errors look different from the rest of the API: `{ code, message }`. For example:
  - `401 INVALID_EMAIL_OR_PASSWORD` for a wrong email or password.
  - `422 USER_ALREADY_EXISTS…` if the email is taken.
  - `429` when there are too many attempts.
- In these responses `user.id` is a string. Everywhere else, ids are numbers.

```bash
TOKEN=$(curl -s localhost:3000/api/auth/sign-in/email \
  -H 'content-type: application/json' \
  -d '{"email":"asha@example.com","password":"billi-sample-cat"}' | jq -r .token)
curl -s localhost:3000/api/me -H "Authorization: Bearer $TOKEN"
```

The sample customer is `asha@example.com`. The password is `SAMPLE_PASSWORD` from `.env`, or `billi-sample-cat` if that isn't set.

## Errors

Every error from the API's own endpoints (everything except the `/api/auth/*` ones above) looks like this:

```json
{ "error": { "code": "out_of_stock", "message": "Not enough Inaba Churu Chicken Purée (20 × 0.5 oz tubes) in stock.", "fields": { "items.0.sku": "…" } } }
```

`fields` appears only when particular inputs are wrong. Each `message` is written for the customer, so an agent can show it as is.

| Status | `code` | When |
|---|---|---|
| 400 | `invalid_json`, `invalid_query`, `invalid_items`, `unknown_cat`, `prescription_invalid`, `unknown_item`, `unknown_visit_type`, `unknown_medicine`, `address_required`, `bad_request` | The request can't be acted on |
| 401 | `unauthenticated` | The token is missing, invalid or expired |
| 404 | `not_found` | The item doesn't exist, or belongs to another customer |
| 409 | `out_of_stock`, `already_paid`, `not_payable`, `not_cancellable`, `not_returnable`, `return_window_closed`, `too_many`, `nothing_to_refund`, `cat_has_records`, `slot_taken`, `slot_too_soon`, `slot_wrong_visit_type`, `not_changeable`, `too_late_to_change`, `conflict` | The request clashes with the current state |
| 422 | `validation_failed` | Body fields are missing or invalid (see `fields`) |
| 500 | `internal` | Server error |

## Products

Public: no token needed. Stock is live.

### `GET /api/products`
Searches and lists products on sale. All query parameters are optional:

| Parameter | Meaning |
|---|---|
| `q` | Words to search for. Every word must appear in the name, brand, subtype or description; name and brand matches come first. |
| `category` | `food`, `litter`, `toys` or `pharmacy` |
| `foodType` | `wet`, `dry`, `toppers`, `freeze-dried`, `raw`, `trial`, `vet-diet` or `treats` |
| `lifeStage` | `kitten`, `adult` or `senior` |
| `inStock` | `true` for products with at least one variant in stock; `false` for sold-out products |
| `limit`, `offset` | Page size 1–100 (default 20) and starting position (default 0) |

Returns `{ products: [ProductSummary], total, nextOffset }`. For the next page, pass `nextOffset` as `offset`; it is `null` on the last page. Unknown values return `400 invalid_query`.

**ProductSummary:**
```json
{
  "slug": "inaba-churu-chicken-puree", "name": "Inaba Churu Chicken Purée", "brand": "Inaba",
  "category": "food", "foodType": "treats", "subtype": "Lickable", "isVetDiet": false, "prescriptionRequired": false,
  "imageUrl": "/products/inaba-churu-chicken-puree.webp", "url": "/product/inaba-churu-chicken-puree",
  "rating": { "average": 4.6, "count": 5 }, "priceFromCents": 1098, "inStock": true,
  "variants": [ { "sku": "inaba-churu-chicken-puree", "flavour": null, "strength": null, "size": "20 × 0.5 oz tubes",
                  "priceCents": 1098, "listPriceCents": null, "stock": 31, "inStock": true } ]
}
```
- **`variants[].sku` is what an order needs.** Pick the variant with the right size, flavour or strength.
- `imageUrl` and `url` are relative to the base URL. `rating.average` is `null` when there are no reviews.
- `listPriceCents`, when higher than `priceCents`, is the price before the sale.

### `GET /api/products/{slug}`
Returns one product: everything in ProductSummary, plus the fields below. Unknown products return `404`.

| Field | Meaning |
|---|---|
| `description` | Short paragraph about the product |
| `ingredients` | Ingredients and analysis (food) or materials |
| `feedingInstructions` | Feeding guide, or how to use it |
| `texture` | Food only, e.g. `pate`, `kibble` |
| `form`, `activeIngredients`, `dosageInstructions` | Pharmacy only; `null` otherwise |
| `lifeStages` | e.g. `["kitten", "adult"]` |
| `benefits` | e.g. `["Hairball control"]` |

## Profile

### `GET /api/me`
Returns the customer and their cats.
```json
{ "id": 1, "name": "Asha Verma", "email": "asha@example.com", "phone": "(415) 555-0137",
  "address": "1420 Larkin St, Apt 3B, San Francisco, CA 94109", "createdAt": "…", "cats": [Cat] }
```

### `PATCH /api/me`
Body: any of `{ name, phone, address }`. Returns the customer, without `cats`.

## Cats

A customer can have any number of cats. Each order line can name the cat it's for.

**Cat object:**
```json
{ "id": 1, "name": "Miso", "birthday": "2022-05-08", "weightKg": 4.6, "coat": "#B85A00",
  "isNeutered": true, "avoids": "chicken", "description": "Ginger tabby",
  "livesIndoors": true, "markColour": "#B85A00", "createdAt": "…" }
```

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/api/me/cats` | none | `{ cats: [Cat] }` |
| POST | `/api/me/cats` | Cat fields; only `name` is required | `201` Cat |
| GET | `/api/me/cats/{id}` | none | Cat |
| PATCH | `/api/me/cats/{id}` | any Cat fields | Cat |
| DELETE | `/api/me/cats/{id}` | none | `204` |

Rules for cat fields:
- `birthday` can't be in the future.
- `weightKg` must be greater than 0 and at most 99.99.
- `coat` and `markColour` are hex colours like `#F58A1F`.
- `description` is at most 100 characters; `avoids` is at most 200.

DELETE returns `409 cat_has_records` if the cat has vet visits or prescriptions on file.

## Orders

**Status flow:**
```
pending_payment ─pay─▶ paid ─▶ packed ─▶ shipped ─▶ delivered
       └──────cancel──────┘
              ▼
          cancelled
```
- The customer can cancel only while the order is `pending_payment` or `paid`.
- Nothing moves an order past `paid` yet, because there is no warehouse system. Only the sample orders are `shipped` or `delivered`.

**Pricing:**
- Shipping is 495 cents, and free when the subtotal is 4900 cents or more.
- Tax is 0, and discounts are not applied yet.

**Order body**, for `POST /api/checkout` and `POST /api/orders`:
```json
{
  "items": [ { "sku": "inaba-churu-chicken-puree", "qty": 2, "catId": 1 } ],
  "shipping": { "name": "Asha Verma", "line1": "1420 Larkin St", "line2": "Apt 3B",
                "city": "San Francisco", "state": "CA", "postalCode": "94109", "phone": null },
  "notes": "Leave at the door"
}
```
Rules for the order body:
- Take each `sku` from [Products](#products). `items` has 1–50 lines and each `qty` is 1–99. `catId` is optional and must be one of the customer's cats.
- `state` is a two-letter code and `postalCode` is a 5-digit ZIP code.
- Prescription medicines also need `prescriptionId`, an approved prescription for that medicine. No endpoint lists prescriptions yet (see [Gaps](#gaps)), so for now these items can't be ordered through the API.
- Stock is taken when the order is created and comes back if the order is cancelled.

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/api/checkout` | Order body | `201` Order, already `paid`. Use this to buy. |
| POST | `/api/orders` | Order body | `201` Order in `pending_payment` (place now, pay later) |
| POST | `/api/orders/{ref}/payments` | none | `201 { payment, order }` |
| GET | `/api/orders/{ref}/payments` | none | `{ payments: [Payment] }` |
| GET | `/api/orders?status=&limit=&before=` | none | `{ orders: [OrderSummary], nextBefore }` |
| GET | `/api/orders/{ref}` | none | Order |
| POST | `/api/orders/{ref}/cancel` | `{ reason? }` | Order. A paid order is refunded in full. |

Listing orders:
- `GET /api/orders` returns the newest first.
- `limit` is 1–100 (default 20).
- For the next page, pass the previous response's `nextBefore` as `before`; `nextBefore` is `null` on the last page.
- `status` filters by one order status.
- **OrderSummary:** `{ ref, status, totalCents, itemCount, createdAt }`.

**Order object:**
```json
{
  "ref": "BL-1986", "status": "delivered",
  "subtotalCents": 3397, "discountCents": 0, "shippingCents": 495, "taxCents": 0, "totalCents": 3892,
  "shipping": { "name": "…", "line1": "…", "line2": "…", "city": "…", "state": "CA", "postalCode": "94109", "phone": null },
  "notes": null, "carrier": "UPS", "trackingNumber": "1Z999AA119860000",
  "createdAt": "…", "paidAt": "…", "shippedAt": "…", "deliveredAt": "…", "cancelledAt": null, "cancelReason": null,
  "items": [ { "id": 6, "sku": "inaba-churu-chicken-puree", "productName": "Inaba Churu Chicken Purée",
               "variantLabel": "20 × 0.5 oz tubes", "unitPriceCents": 1098, "qty": 1, "lineTotalCents": 1098,
               "cat": { "id": 1, "name": "Miso" }, "returnableQty": 1 } ],
  "payments": [ { "id": 3, "status": "succeeded", "amountCents": 3892, "currency": "USD", "createdAt": "…" } ],
  "refunds":  [ { "id": 1, "amountCents": 1098, "reason": "Return RT-…", "status": "succeeded", "createdAt": "…" } ],
  "returns":  [ { "ref": "RT-…", "reason": "cat_did_not_like", "createdAt": "…" } ]
}
```
`items[].id` is the `orderItemId` a return needs. `returnableQty` is how many of that line can still be returned; it is 0 unless the order is delivered.

## Returns

A customer can return items from a `delivered` order within 30 days of delivery. **There is no approval step:** the return is refunded at once. The refund is the returned lines' price, less their share of any discount; shipping isn't refunded.

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/api/returns` | see below | `201` Return |
| GET | `/api/returns` | none | `{ returns: [{ ref, orderRef, reason, createdAt }] }` |
| GET | `/api/returns/{ref}` | none | Return |

```json
{ "orderRef": "BL-1986", "reason": "cat_did_not_like", "details": "Miso ignored it",
  "items": [ { "orderItemId": 6, "qty": 1 } ] }
```
- `reason` is one of `damaged`, `wrong_item`, `not_as_described`, `cat_did_not_like`, `expired` or `other`.
- `details` is at most 1000 characters.

**Return object:**
```json
{ "ref": "RT-RMJQCA4W", "orderRef": "BL-1986", "reason": "cat_did_not_like", "details": "Miso ignored it",
  "createdAt": "…",
  "items": [ { "orderItemId": 6, "productName": "Inaba Churu Chicken Purée", "variantLabel": "20 × 0.5 oz tubes",
               "unitPriceCents": 1098, "qty": 1 } ],
  "refunds": [ { "id": 1, "amountCents": 1098, "status": "succeeded", "processedAt": "…" } ] }
```
Errors:
- `409 not_returnable`: the order isn't delivered.
- `409 return_window_closed`: more than 30 days have passed since delivery.
- `409 too_many`: more than `returnableQty`.

## Refunds

Refunds are created automatically, by cancelling a paid order or by a return.

### `GET /api/refunds`
Returns every refund on the customer's orders, newest first.
```json
{ "refunds": [ { "id": 1, "amountCents": 1098, "reason": "Return RT-RMJQCA4W", "status": "succeeded",
                 "failureReason": null, "createdAt": "…", "processedAt": "…",
                 "orderRef": "BL-1986", "returnRef": "RT-RMJQCA4W" } ] }
```
`returnRef` is `null` for a refund that came from a cancellation.

## Vet appointments

Each appointment books one of a doctor's free slots for one of the customer's cats.

**Availability:**
- Each doctor has weekly working hours in clinic time (`America/Los_Angeles`). Bookable slots, 30 minutes by default, are made from those hours for the next **14 days**.
- A slot is free until someone books it, and becomes free again if that visit is cancelled.
- To find a time, either:
  - start from a date: `GET /api/doctors?date=` lists who is free that day; or
  - start from a doctor: `GET /api/doctors/{slug}` gives their hours and every free slot.

  Then book a slot `id` with `POST /api/appointments`.

**Rules:**
- Book, change or cancel up to **2 hours** before the visit.
- **No payment is taken.** The visit fee (`feeCents`) is fixed at booking and paid at the visit.
- **Home visits** need an address. If `homeAddress` is left out, the customer's saved address is used; with neither, the request returns `400 address_required`.
- **Medicines** (pharmacy SKUs only) are noted for the doctor, who checks they suit the cat. They are not charged or taken from stock.

**Status flow:** `booked` → `confirmed` → `completed`, `no_show` or `cancelled`. Only `booked` and `confirmed` visits can be changed or cancelled.

### Choosing a time (public)

| Method | Path | Returns |
|---|---|---|
| GET | `/api/doctors?date=&visitType=` | `{ doctors: [Doctor] }`, see below |
| GET | `/api/doctors/{slug}?visitType=` | Doctor with `freeSlots`, see below |
| GET | `/api/visit-types` | `{ visitTypes: [{ slug, name, info, mode, feeCents, durationMin }] }` |
| GET | `/api/slots?doctor=&visitType=&from=&to=&limit=` | `{ slots: [{ id, startsAt, endsAt, doctor: { slug, name } }] }` |

#### `GET /api/doctors`
Lists active doctors with their working hours.
- **Without `date`:** every doctor, each with `nextFreeAt`, their earliest free time in the next 14 days (`null` if none).
- **With `date`** (`YYYY-MM-DD`, clinic date): only doctors with a free time that day, each with `freeSlots` (how many) and `firstFreeAt`.
- **`visitType`** (a visit type slug) counts only times open to that kind of visit.

```json
{ "doctors": [ {
  "slug": "dr-priya-raman", "name": "Dr. Priya Raman", "specialty": "General care",
  "description": "…", "yearsExperience": 12, "photoUrl": "/doctors/dr-priya-raman.webp",
  "hours": [
    { "weekday": "mon", "startsAt": "09:00", "endsAt": "12:00", "slotMinutes": 30, "visitType": null },
    { "weekday": "mon", "startsAt": "13:00", "endsAt": "17:00", "slotMinutes": 30, "visitType": null }
  ],
  "hoursSummary": "Mon–Fri 9am–12pm, 1pm–5pm",
  "timeZone": "America/Los_Angeles",
  "nextFreeAt": "2026-12-28T17:00:00.000Z"
} ] }
```
- `hours` lists each working range, Monday first. `weekday` is `mon`…`sun`. Times are clinic time in 24-hour `HH:MM`.
- `visitType` limits a range to one kind of visit; `null` means any.
- `hoursSummary` is the same hours as readable text, the way the website shows them.
- With `date`, `nextFreeAt` is replaced by `"freeSlots": 14, "firstFreeAt": "…"`.

Errors:
- `400 invalid_query` when `date` isn't `YYYY-MM-DD`.
- `404 not_found` for an unknown `visitType`.

#### `GET /api/doctors/{slug}`
Returns one doctor: everything above except `nextFreeAt`, plus `freeSlots`, every free slot in the next 14 days, soonest first. `visitType` filters the slots as above. Unknown doctors return `404`.
```json
{ "slug": "dr-maya-chen", "name": "Dr. Maya Chen", "hoursSummary": "Sat, Sun 9am–3pm", "…": "…",
  "freeSlots": [ { "id": 25, "startsAt": "2026-12-26T17:00:00.000Z", "endsAt": "2026-12-26T17:30:00.000Z", "visitType": null } ] }
```

#### `GET /api/slots`

Visit types:

| `slug` | Fee | `mode` |
|---|---|---|
| `clinic` | $89.00 | `offline` |
| `home` | $178.00 | `offline` |
| `video` | $49.99 | `online` |

Returns free slots across doctors, soonest first:
- `doctor` is a doctor `slug`, and `visitType` a visit type `slug`.
- `from` and `to` are ISO times with a time zone. `from` can't be earlier than 2 hours from now; `to` defaults to 14 days after `from`.
- `limit` is 1–200 (default 50).
- Times follow each doctor's working hours, as listed by `GET /api/doctors`.

### Booking and managing (token needed)

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/api/appointments` | see below | `201` Appointment |
| GET | `/api/appointments?upcoming=true` | none | `{ appointments: [AppointmentSummary] }` |
| GET | `/api/appointments/{ref}` | none | Appointment |
| PATCH | `/api/appointments/{ref}` | any fields of the booking body | Appointment |
| POST | `/api/appointments/{ref}/cancel` | `{ reason? }` or no body | Appointment, now `cancelled` |

**Booking body:**
```json
{ "slotId": 97, "visitType": "clinic", "catId": 1, "reason": "Itching or skin",
  "concerns": "Scratching her neck for a week", "homeAddress": null,
  "medicines": [ { "sku": "frontline-plus-for-cats", "qty": 1 } ] }
```
- `reason` is required, at most 100 characters. The website offers: Not eating, Vomiting, Itching or skin, Fleas or ticks, Ears, Cold symptoms, Diet and weight, Vaccination, Behaviour, Check-up.
- `concerns` is at most 2000 characters.
- `medicines` holds up to 10 items, each with `qty` 1–10.

**Changing a booking** (PATCH):
- Send only the fields to change. The booking keeps its `ref`.
- A new `slotId` moves the visit and frees the old time. A slot from another doctor also changes the doctor.
- `medicines`, if sent, replaces the whole list.
- Changing `visitType` updates `feeCents`.

**Listing:** `upcoming=true` returns `booked` and `confirmed` visits that haven't started, soonest first. Without it, every visit is returned, latest first.

**Cancelling** frees the slot at once.

**AppointmentSummary:**
```json
{ "ref": "AP-QZMUCTEC", "status": "booked", "startsAt": "2026-12-26T18:00:00.000Z", "endsAt": "2026-12-26T18:30:00.000Z",
  "reason": "Itching or skin", "feeCents": 8900,
  "doctor": { "slug": "dr-priya-raman", "name": "Dr. Priya Raman" },
  "visitType": { "slug": "clinic", "name": "Clinic visit", "mode": "offline" },
  "cat": { "id": 1, "name": "Miso" } }
```

**Appointment** adds these fields to AppointmentSummary:
```json
{ "concerns": "…", "homeAddress": null, "meetingUrl": null, "cancelledAt": null, "cancelReason": null,
  "createdAt": "…", "updatedAt": "…", "canChange": true,
  "medicines": [ { "sku": "frontline-plus-for-cats", "productName": "Frontline Plus for Cats", "size": "3 doses", "qty": 1, "priceCents": 4098 } ] }
```
- `canChange` tells whether the visit can still be changed or cancelled.
- `meetingUrl` is not set yet for video calls.

Errors:

| Error | When |
|---|---|
| `409 slot_taken` | Someone else booked the time first; pick another slot |
| `409 slot_too_soon` | The slot starts less than 2 hours from now |
| `409 too_late_to_change` | The visit starts in less than 2 hours |
| `409 not_changeable` | The visit is cancelled, completed or missed |
| `400 unknown_cat` | The cat isn't on the customer's account |
| `400 unknown_medicine` | The SKU isn't a pharmacy item |
| `404 not_found` | Unknown slot or appointment |

## Gaps

| Need | Why |
|---|---|
| **Prescriptions** (`GET /api/me/prescriptions`) | Ordering prescription medicines needs a `prescriptionId`, and no endpoint lists them. Products with `prescriptionRequired: true` can't be ordered through the API yet. |
| **Video call links** | `meetingUrl` is never set |
