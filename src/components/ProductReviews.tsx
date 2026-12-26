// "Ratings and reviews" on the product page: summary, the customer's own review or
// the form to write one, then every published review.
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { getProductReviews } from "@/lib/reviews";
import { listCats } from "@/server/users";
import { ReviewCard, ReviewList } from "./ReviewList";
import { ReviewForm } from "./ReviewForm";
import { Stars } from "./Stars";

// Reads the session, so it must stay behind the product page's <Suspense>.
export async function ProductReviews({ slug, productName }: { slug: string; productName: string }) {
  const [{ summary, reviews, reviewIdByUser }, user] = await Promise.all([getProductReviews(slug), getCurrentUser()]);
  const mine = user && reviewIdByUser[user.id] ? (reviews.find((r) => r.id === reviewIdByUser[user.id]) ?? null) : null;
  const myCats = user ? (await listCats(user.id)).map((c) => c.name) : [];

  return (
    <section id="reviews" aria-labelledby="reviews-title" className="mt-16 scroll-mt-24 border-t border-line pt-10">
      <h2 id="reviews-title" className="m-0 font-display text-[clamp(28px,3vw,36px)] font-extrabold tracking-[-0.02em]">
        Ratings and reviews
      </h2>

      <div className="mt-8 flex flex-wrap items-start gap-10">
        <div className="min-w-0 flex-[1_1_280px]">
          {summary.count ? (
            <>
              <p className="m-0 flex items-baseline gap-3">
                <span className="font-display text-6xl font-extrabold">{summary.average.toFixed(1)}</span>
                <span className="text-muted">out of 5</span>
              </p>
              <p className="mt-2 flex items-center gap-2">
                <Stars rating={summary.average} size={22} />
                <span className="text-muted">
                  {summary.count} {summary.count === 1 ? "review" : "reviews"}
                </span>
              </p>
              <ul className="mt-6 grid gap-2 p-0" aria-label="Reviews by star rating">
                {([5, 4, 3, 2, 1] as const).map((n) => {
                  const c = summary.byRating[n];
                  const pct = summary.count ? Math.round((c / summary.count) * 100) : 0;
                  return (
                    <li key={n} className="flex list-none items-center gap-3 text-[15px]">
                      <span className="w-12 shrink-0">{n} star</span>
                      <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-mist" aria-hidden>
                        <span className="block h-full rounded-full bg-orange" style={{ width: `${pct}%` }} />
                      </span>
                      <span className="w-10 shrink-0 text-right text-muted">
                        {c}
                        <span className="sr-only"> {c === 1 ? "review" : "reviews"}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          ) : (
            <p className="m-0 text-lg text-muted">No reviews yet. Be the first to say what your cat thinks.</p>
          )}
        </div>

        <div className="min-w-0 flex-[2_1_480px]">
          {mine ? (
            <div className="rounded-[14px] bg-sky p-6">
              <h3 className="m-0 text-lg font-bold">Your review</h3>
              <p className="mt-1 mb-4 text-[15px] text-muted">Thanks for sharing. Reviews can&apos;t be changed once they&apos;re posted.</p>
              <ReviewCard review={mine} />
            </div>
          ) : user ? (
            <ReviewForm slug={slug} productName={productName} cats={myCats} />
          ) : (
            <div className="rounded-[14px] bg-mist p-6">
              <h3 className="m-0 text-lg font-bold">Write a review</h3>
              <p className="mt-1 mb-4 text-[15px] text-muted">Sign in to tell other cat owners what your cat thought of {productName}.</p>
              <Link href={`/signin?next=${encodeURIComponent(`/product/${slug}#reviews`)}`} className="press inline-block rounded-lg bg-blue px-6 py-3 font-bold text-white no-underline hover:text-white">
                Sign in to review
              </Link>
            </div>
          )}
        </div>
      </div>

      {reviews.length > 0 && <ReviewList reviews={reviews} />}
    </section>
  );
}

// The small "★ 4.6 (12 reviews)" link under the product name.
export async function RatingSummaryLink({ slug }: { slug: string }) {
  const { summary } = await getProductReviews(slug);
  if (!summary.count) {
    return (
      <a href="#reviews" className="mt-3 inline-block text-[15px] font-semibold">
        Be the first to review
      </a>
    );
  }
  return (
    <a href="#reviews" className="mt-3 inline-flex items-center gap-2 text-[15px] text-ink no-underline hover:underline">
      <Stars rating={summary.average} />
      <span className="font-semibold">{summary.average.toFixed(1)}</span>
      <span className="text-muted">
        ({summary.count} {summary.count === 1 ? "review" : "reviews"})
      </span>
    </a>
  );
}
