// Rows of the doctors, visit_types and appointments tables. Prices are US cents.
// Working hours are in doctor-hours.ts; free slots are made from them.
import type * as s from "@/db/schema";

export type DoctorData = Omit<(typeof s.doctors)["$inferInsert"], "id">;
export type VisitTypeData = Omit<(typeof s.visitTypes)["$inferInsert"], "id">;
// Links by natural key (owner email, cat name, doctor and visit slugs); the seed swaps them for ids.
export type AppointmentData = Omit<
  (typeof s.appointments)["$inferInsert"],
  "id" | "userId" | "catId" | "doctorId" | "visitTypeId" | "slotId" | "offerId" | "rescheduledFrom" | "createdAt"
> & { owner: string; cat: string; doctor: string; visitType: string };

export const doctors: DoctorData[] = [
  // Fictional vets for the demo booking flow.
  {
    slug: "dr-priya-raman",
    name: "Dr. Priya Raman",
    description:
      "Priya has worked only with cats for over a decade, from kittens' first vaccines to senior check-ups. She's known for unhurried exams and for getting nervous cats through a visit without a fuss.",
    specialty: "General care",
    photoUrl: "/doctors/dr-priya-raman.webp",
    yearsExperience: 12,
  },
  {
    slug: "dr-marcus-bell",
    name: "Dr. Marcus Bell",
    description:
      "Marcus looks after itchy skin, allergies, upset stomachs and diet changes, including prescription diets for kidney and urinary problems.",
    specialty: "Skin and diet",
    photoUrl: "/doctors/dr-marcus-bell.webp",
    yearsExperience: 8,
  },
  {
    slug: "dr-elena-ortiz",
    name: "Dr. Elena Ortiz",
    description:
      "Elena helps with litter box problems, scratching, aggression, over-grooming and stress from a move or a new pet, mostly on video calls so your cat stays at home.",
    specialty: "Behaviour",
    photoUrl: "/doctors/dr-elena-ortiz.webp",
    yearsExperience: 15,
  },
  {
    slug: "dr-maya-chen",
    name: "Dr. Maya Chen",
    description:
      "Maya focuses on preventive care for kittens and adult cats. She helps families plan their cat's first visits, prepare for travel, and build an at-home routine for teeth and coat care.",
    specialty: "Preventive care",
    photoUrl: "/doctors/dr-maya-chen.webp",
    yearsExperience: 9,
  },
  {
    slug: "dr-noah-okafor",
    name: "Dr. Noah Okafor",
    description:
      "Noah works with older cats and their families on mobility, weight changes, and long-term care. He uses follow-up visits to review test results and check how the care plan fits daily life.",
    specialty: "Senior and chronic care",
    photoUrl: "/doctors/dr-noah-okafor.webp",
    yearsExperience: 11,
  },
  {
    slug: "dr-samira-haddad",
    name: "Dr. Samira Haddad",
    description:
      "Samira sees cats with dental and mouth problems. She explains what to expect at a dental exam and works with pet owners on home care and recovery after procedures.",
    specialty: "Dentistry and oral care",
    photoUrl: "/doctors/dr-samira-haddad.webp",
    yearsExperience: 7,
  },
];

// Clinic and video fees follow Chewy Vet Care's listed prices ($89 exam at its
// Atlanta Midtown practice, $49.99 virtual visit). Chewy lists no home visit, so
// that fee is a stand-in at twice the clinic fee.
export const visitTypes: VisitTypeData[] = [
  { slug: "clinic", name: "Clinic visit", info: "Vaccines, tests and check-ups", mode: "offline", feeCents: 8900 },
  { slug: "home", name: "Home visit", info: "For cats who hate the carrier", mode: "offline", feeCents: 17800 },
  { slug: "video", name: "Video call", info: "Diet, behaviour and follow-ups", mode: "online", feeCents: 4999 },
];

export const appointments: AppointmentData[] = [
  {
    ref: "AP-1001",
    owner: "asha@example.com",
    cat: "Miso",
    doctor: "dr-priya-raman",
    visitType: "clinic",
    startsAt: new Date("2026-12-23T11:30:00-08:00"),
    endsAt: new Date("2026-12-23T12:00:00-08:00"),
    reason: "Not eating",
    concerns: "Miso has barely touched his food for two days and is hiding more than usual. Still drinking water.",
    feeCents: 8900,
  },
];
