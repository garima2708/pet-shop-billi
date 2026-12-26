import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountView } from "@/components/AccountView";
import { getAccountCats, getAccountOrders } from "@/lib/account";
import { requireCurrentUser } from "@/lib/auth";
import { getUser } from "@/server/users";

export const metadata: Metadata = { title: "My account" };

export default function AccountPage() {
  return (
    <Suspense fallback={<main className="mx-auto h-[900px] max-w-[1280px] px-6 pt-12" aria-label="Loading your account" />}>
      <Account />
    </Suspense>
  );
}

// Signed-in only: sends visitors to /signin and back here afterwards. Everything
// shown comes from Postgres (lib/account.ts).
async function Account() {
  const session = await requireCurrentUser("/account");
  const [user, cats, orders] = await Promise.all([getUser(session.id), getAccountCats(session.id), getAccountOrders(session.id)]);
  return <AccountView user={{ name: user.name, email: user.email, phone: user.phone, address: user.address }} cats={cats} orders={orders} />;
}
