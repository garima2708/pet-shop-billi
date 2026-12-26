import type { Metadata } from "next";
import { Suspense } from "react";
import { AskBilliFromUrl } from "@/components/AskBilli";
import { getAskData } from "@/lib/account";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Ask Billi" };

// The chat on its own page. The question arrives in the link (?q=…), and the facts
// the chat uses (your cats and orders, fees, free times) are loaded per request.
export default function AskPage() {
  return (
    <main>
      <Suspense fallback={<div className="h-[calc(100svh-80px)]" aria-label="Opening chat" />}>
        <AskChat />
      </Suspense>
    </main>
  );
}

async function AskChat() {
  const user = await getCurrentUser();
  return <AskBilliFromUrl data={await getAskData(user?.id ?? null)} />;
}
