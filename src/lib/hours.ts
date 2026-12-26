// Working hours as people read them, e.g. "Mon–Fri 9am–12pm, 1pm–5pm · Sat 10am–2pm".
// Pure functions, safe anywhere.

export const WEEKDAY_KEYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;
export type WeekdayKey = (typeof WEEKDAY_KEYS)[number];
const DAY_LABEL = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first

export type HoursRow = { weekday: number; startsAt: string; endsAt: string };

// "09:00" or "09:00:00" → "9am"; "13:30" → "1:30pm".
export function clock(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  const suffix = h < 12 ? "am" : "pm";
  const hour = h % 12 === 0 ? 12 : h % 12;
  return `${hour}${m ? `:${String(m).padStart(2, "0")}` : ""}${suffix}`;
}

export function hoursSummary(rows: HoursRow[]) {
  // Each weekday's ranges as one string, then group days that share it.
  const byDay = new Map<number, string>();
  for (const day of WEEK_ORDER) {
    const ranges = rows
      .filter((r) => r.weekday === day)
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .map((r) => `${clock(r.startsAt)}–${clock(r.endsAt)}`);
    if (ranges.length) byDay.set(day, ranges.join(", "));
  }
  const groups = new Map<string, number[]>();
  for (const [day, text] of byDay) groups.set(text, [...(groups.get(text) ?? []), day]);
  return [...groups]
    .map(([text, days]) => `${dayList(days)} ${text}`)
    .join(" · ");
}

// [1,2,3,4,5] → "Mon–Fri"; [1,3,5] → "Mon, Wed, Fri"; runs of 3+ days collapse.
function dayList(days: number[]) {
  const pos = days.map((d) => WEEK_ORDER.indexOf(d)).sort((a, b) => a - b);
  const runs: number[][] = [];
  for (const p of pos) {
    const last = runs.at(-1);
    if (last && p === last.at(-1)! + 1) last.push(p);
    else runs.push([p]);
  }
  return runs
    .flatMap((run) =>
      run.length >= 3
        ? [`${DAY_LABEL[WEEK_ORDER[run[0]]]}–${DAY_LABEL[WEEK_ORDER[run.at(-1)!]]}`]
        : run.map((p) => DAY_LABEL[WEEK_ORDER[p]]),
    )
    .join(", ");
}
