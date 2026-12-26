// A row of five stars filled to the rating (fractions allowed). Decorative: always
// pair it with the rating in text, which is what screen readers get.
export function Stars({ rating, size = 18 }: { rating: number; size?: number }) {
  const pct = Math.max(0, Math.min(100, (rating / 5) * 100));
  return (
    <span aria-hidden className="relative inline-block leading-none whitespace-nowrap" style={{ fontSize: size, letterSpacing: "0.08em" }}>
      <span className="text-edge">★★★★★</span>
      <span className="absolute inset-y-0 left-0 overflow-hidden text-orange" style={{ width: `${pct}%` }}>
        ★★★★★
      </span>
    </span>
  );
}
