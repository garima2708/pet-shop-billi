import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthForm } from "@/components/AuthForm";
import { getCurrentUser, safeNext } from "@/lib/auth";

export const metadata: Metadata = { title: "Create an account" };

export default function Page({ searchParams }: PageProps<"/signup">) {
  return (
    <main className="mx-auto max-w-[1280px] px-6 pt-12 pb-20">
      <h1 className="m-0 font-display text-[clamp(44px,5.4vw,72px)] leading-none font-extrabold tracking-[-0.04em]">Create your account</h1>
      <p className="mt-4 max-w-[560px] text-xl text-muted">Order food and medicine, keep track of deliveries and every cat you look after.</p>
      <Suspense fallback={<div className="mt-8 h-[420px] max-w-[480px] rounded-[14px] bg-mist" aria-label="Loading" />}>
        <Form searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

// Reads the request (cookie and ?next=), so it streams in behind Suspense.
async function Form({ searchParams }: Pick<PageProps<"/signup">, "searchParams">) {
  const next = safeNext((await searchParams).next);
  if (await getCurrentUser()) redirect(next);
  return <AuthForm mode="signup" next={next} />;
}
