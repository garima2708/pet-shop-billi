// Initial rows of doctor_hours: each doctor's weekly working hours, in clinic time
// (America/Los_Angeles). Free slots for booking are made from these (see
// src/server/availability.ts), so changing hours here and reseeding changes when
// each doctor can be booked. Two ranges on one day leave a break between them.
// Links by natural key (doctor slug, visit type slug); the seed swaps them for ids.

export type DoctorHoursData = {
  doctor: string; // doctors.slug
  days: ("sun" | "mon" | "tue" | "wed" | "thu" | "fri" | "sat")[];
  startsAt: string; // "HH:MM"
  endsAt: string; // "HH:MM"
  slotMinutes?: number; // default 30
  visitType?: string; // visit_types.slug; leave out for any kind of visit
};

const weekdays = ["mon", "tue", "wed", "thu", "fri"] as const;

export const doctorHours: DoctorHoursData[] = [
  { doctor: "dr-priya-raman", days: [...weekdays], startsAt: "09:00", endsAt: "12:00" },
  { doctor: "dr-priya-raman", days: [...weekdays], startsAt: "13:00", endsAt: "17:00" },
  { doctor: "dr-marcus-bell", days: ["tue", "wed", "thu", "fri", "sat"], startsAt: "10:00", endsAt: "18:00" },
  { doctor: "dr-elena-ortiz", days: ["mon", "wed", "fri"], startsAt: "12:00", endsAt: "20:00" },
  { doctor: "dr-maya-chen", days: ["sat", "sun"], startsAt: "09:00", endsAt: "15:00" },
  { doctor: "dr-noah-okafor", days: ["mon", "tue", "wed", "thu"], startsAt: "08:00", endsAt: "14:00" },
  { doctor: "dr-samira-haddad", days: ["wed", "thu", "fri", "sat", "sun"], startsAt: "10:00", endsAt: "16:00" },
];
