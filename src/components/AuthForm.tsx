"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signInAction, signUpAction, type AuthFormState } from "@/app/(shop)/account/actions";

const input = "min-h-14 w-full rounded-lg bg-white px-4 text-lg shadow-[inset_0_0_0_1px_#8A94A1] aria-invalid:shadow-[inset_0_0_0_2px_#B85A00]";

function Field({
  name,
  label,
  hint,
  error,
  ...props
}: { name: string; label: string; hint?: string; error?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const describedBy = [hint && `${name}-hint`, error && `${name}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <label className="block">
      <span className="mb-2 block font-bold">{label}</span>
      {hint && (
        <span id={`${name}-hint`} className="-mt-1 mb-2 block text-[15px] text-muted">
          {hint}
        </span>
      )}
      <input name={name} aria-invalid={error ? true : undefined} aria-describedby={describedBy} className={input} {...props} />
      {error && (
        <span id={`${name}-error`} className="mt-2 block font-semibold text-rust">
          {error}
        </span>
      )}
    </label>
  );
}

export function AuthForm({ mode, next }: { mode: "signin" | "signup"; next: string }) {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(mode === "signin" ? signInAction : signUpAction, {});
  const err = state.fieldErrors ?? {};
  const v = state.values ?? {};
  const other = mode === "signin" ? "/signup" : "/signin";
  const otherHref = next === "/account" ? other : `${other}?next=${encodeURIComponent(next)}`;

  return (
    <form action={action} noValidate className="mt-8 flex max-w-[480px] flex-col gap-5">
      <input type="hidden" name="next" value={next} />
      {state.error && (
        <p role="alert" className="m-0 rounded-lg bg-[#FFF1E3] px-4 py-3 font-semibold text-rust">
          {state.error}
        </p>
      )}
      {mode === "signup" && <Field name="name" label="Your name" autoComplete="name" required defaultValue={v.name} error={err.name} />}
      <Field name="email" label="Email" type="email" autoComplete="email" required defaultValue={v.email} error={err.email} />
      <Field
        name="password"
        label="Password"
        type="password"
        autoComplete={mode === "signin" ? "current-password" : "new-password"}
        hint={mode === "signup" ? "At least 8 characters." : undefined}
        required
        minLength={mode === "signup" ? 8 : undefined}
        error={err.password}
      />
      {mode === "signup" && (
        <Field name="catName" label="Your cat's name (optional)" hint="You can add more cats from your account." defaultValue={v.catName} error={err.catName} />
      )}
      <button type="submit" disabled={pending} className="press mt-2 min-h-14 cursor-pointer rounded-lg bg-blue text-lg font-bold text-white disabled:opacity-60">
        {pending ? (mode === "signin" ? "Signing in…" : "Creating your account…") : mode === "signin" ? "Sign in" : "Create account"}
      </button>
      <p className="m-0 text-muted">
        {mode === "signin" ? "New to billi? " : "Already have an account? "}
        <Link href={otherHref} className="font-bold">
          {mode === "signin" ? "Create an account" : "Sign in"}
        </Link>
      </p>
    </form>
  );
}
