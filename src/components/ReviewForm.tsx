"use client";

import { useActionState, useState } from "react";
import { submitReview, type ReviewFormState } from "@/app/(shop)/product/[slug]/actions";

const LABELS = ["", "Didn't like it", "Not great", "It's okay", "Liked it", "Loved it"];
const MAX_BODY = 4000;

export function ReviewForm({ slug, productName, cats }: { slug: string; productName: string; cats: string[] }) {
  const [state, action, pending] = useActionState<ReviewFormState, FormData>(submitReview, { status: "idle" });
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [body, setBody] = useState("");
  const [title, setTitle] = useState("");
  const [cat, setCat] = useState("");
  const shown = hover || rating;
  const err = state.fieldErrors ?? {};

  if (state.status === "posted") {
    return (
      <div role="status" className="rounded-[14px] bg-sky p-6">
        <h3 className="m-0 text-lg font-bold">Thanks, your review is posted.</h3>
        <p className="mt-1 mb-0 text-muted">Reviews can&apos;t be changed once they&apos;re posted.</p>
      </div>
    );
  }

  return (
    <form action={action} className="rounded-[14px] bg-mist p-6" noValidate>
      <input type="hidden" name="slug" value={slug} />
      <h3 className="m-0 text-lg font-bold">Write a review</h3>
      <p className="mt-1 text-[15px] text-muted">
        Tell other cat owners about {productName}. Once posted, a review can&apos;t be edited.
      </p>

      <fieldset className="mt-5 border-0 p-0" aria-describedby={err.rating ? "rating-error" : undefined}>
        <legend className="mb-2 font-bold">Your rating</legend>
        <div className="flex items-center gap-3">
          <div className="flex" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="cursor-pointer px-0.5 text-[34px] leading-none" onMouseEnter={() => setHover(n)}>
                <input
                  type="radio"
                  name="rating"
                  value={n}
                  checked={rating === n}
                  onChange={() => setRating(n)}
                  className="peer sr-only"
                  required
                />
                <span aria-hidden className={`rounded peer-focus-visible:outline-2 peer-focus-visible:outline-blue ${n <= shown ? "text-orange" : "text-edge"}`}>
                  ★
                </span>
                <span className="sr-only">
                  {n} {n === 1 ? "star" : "stars"}, {LABELS[n]}
                </span>
              </label>
            ))}
          </div>
          <span aria-hidden className="font-semibold text-muted">
            {LABELS[shown]}
          </span>
        </div>
        {err.rating && (
          <p id="rating-error" className="mt-2 mb-0 font-semibold text-rust">
            {err.rating}
          </p>
        )}
      </fieldset>

      {cats.length > 0 && (
        <label className="mt-5 block">
          <span className="mb-2 block font-bold">Which cat tried it? (optional)</span>
          <select name="cat" value={cat} onChange={(e) => setCat(e.target.value)} className="min-h-12 w-full max-w-xs rounded-lg border border-edge bg-white px-3">
            <option value="">Don&apos;t say</option>
            {cats.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
      )}

      <label className="mt-5 block">
        <span className="mb-2 block font-bold">Headline (optional)</span>
        <input
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={120}
          placeholder="Sum it up in a few words"
          aria-invalid={Boolean(err.title)}
          className="min-h-12 w-full rounded-lg border border-edge bg-white px-3"
        />
        {err.title && <span className="mt-2 block font-semibold text-rust">{err.title}</span>}
      </label>

      <label className="mt-5 block">
        <span className="mb-2 block font-bold">Your review</span>
        <textarea
          name="body"
          required
          minLength={10}
          maxLength={MAX_BODY}
          rows={5}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="How did your cat take to it? Anything other owners should know?"
          aria-invalid={Boolean(err.body)}
          aria-describedby="body-count"
          className="w-full rounded-lg border border-edge bg-white p-3"
        />
        <span className="mt-1 flex justify-between text-[14px] text-muted">
          <span className="font-semibold text-rust">{err.body}</span>
          <span id="body-count">
            {body.length.toLocaleString("en-US")} / {MAX_BODY.toLocaleString("en-US")}
          </span>
        </span>
      </label>

      {state.message && (
        <p role="alert" className="mt-4 mb-0 font-semibold text-rust">
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="press mt-5 min-h-12 cursor-pointer rounded-lg bg-blue px-6 font-bold text-white disabled:cursor-wait disabled:opacity-60"
      >
        {pending ? "Posting…" : "Post review"}
      </button>
    </form>
  );
}
