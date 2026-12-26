import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthForm } from "@/components/AuthForm";
import { getCurrentUser, safeNext } from "@/lib/auth";

export const metadata: Metadata = { title: "Sign in" };

export default function Page({ searchParams }: PageProps<"/signin">) {
  return (
    <main className="mx-auto max-w-[1280px] px-6 pt-12 pb-20">
      <h1 className="m-0 font-display text-[clamp(44px,5.4vw,72px)] leading-none font-extrabold tracking-[-0.04em]">Welcome back</h1>
      <p className="mt-4 max-w-[560px] text-xl text-muted">Sign in to check out, see your orders and look after your cats.</p>
      <Suspense fallback={<div className="mt-8 h-[420px] max-w-[480px] rounded-[14px] bg-mist" aria-label="Loading" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// Reads the request (cookie and ?next=), so it streams in behind Suspense.
async function Form({ searchParams }: Pick<PageProps<"/signin">, "searchParams">) {
  const next = safeNext((await searchParams).next);
  if (await getCurrentUser()) redirect(next);
  return <AuthForm mode="signin" next={next} />;
}
