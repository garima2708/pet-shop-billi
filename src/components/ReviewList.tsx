"use client";

import { useMemo, useState } from "react";
import type { Review } from "@/lib/reviews";
import { Stars } from "./Stars";

const PAGE = 5;
const SORTS = {
  newest: { label: "Newest", fn: (a: Review, b: Review) => b.createdAt.localeCompare(a.createdAt) },
  highest: { label: "Highest rated", fn: (a: Review, b: Review) => b.rating - a.rating || b.createdAt.localeCompare(a.createdAt) },
  lowest: { label: "Lowest rated", fn: (a: Review, b: Review) => a.rating - b.rating || b.createdAt.localeCompare(a.createdAt) },
} as const;
type Sort = keyof typeof SORTS;

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export function ReviewCard({ review: r }: { review: Review }) {
  return (
    <article className="min-w-0">
      <p className="m-0 flex items-center gap-2">
        <Stars rating={r.rating} />
        <span className="sr-only">{r.rating} out of 5 stars</span>
        {r.title && <strong className="text-[17px]">{r.title}</strong>}
      </p>
      <p className="mt-1.5 text-[15px] text-muted">
        {r.authorName}
        {r.cat && <> · {r.cat}</>} · <time dateTime={r.createdAt}>{dateFormat.format(new Date(r.createdAt))}</time>
        {r.verifiedPurchase && <span className="ml-2 font-semibold text-blue">✓ Verified purchase</span>}
      </p>
      <p className="mt-3 mb-0 whitespace-pre-line">{r.body}</p>
    </article>
  );
}

export function ReviewList({ reviews }: { reviews: Review[] }) {
  const [sort, setSort] = useState<Sort>("newest");
  const [shown, setShown] = useState(PAGE);
  const sorted = useMemo(() => [...reviews].sort(SORTS[sort].fn), [reviews, sort]);

  return (
    <div className="mt-12">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h3 className="m-0 text-xl font-bold">
          {reviews.length} {reviews.length === 1 ? "review" : "reviews"}
        </h3>
        <label className="flex items-center gap-2 text-[15px]">
          Sort by
          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as Sort);
              setShown(PAGE);
            }}
            className="min-h-11 rounded-lg border border-edge bg-white px-3"
          >
            {Object.entries(SORTS).map(([key, s]) => (
              <option key={key} value={key}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <ul className="mt-4 p-0">
        {sorted.slice(0, shown).map((r) => (
          <li key={r.id} className="list-none border-t border-line py-6">
            <ReviewCard review={r} />
          </li>
        ))}
      </ul>

      {shown < sorted.length && (
        <button
          type="button"
          onClick={() => setShown((n) => n + PAGE * 2)}
          className="press min-h-12 cursor-pointer rounded-lg bg-mist px-6 font-bold"
        >
          Show more reviews ({sorted.length - shown} left)
        </button>
      )}
    </div>
  );
}
