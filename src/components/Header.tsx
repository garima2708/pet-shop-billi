import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { CartLink } from "./CartLink";

const nav = [
  { href: "/food", label: "Food" },
  { href: "/litter", label: "Litter and accessories" },
  { href: "/toys", label: "Toys" },
  { href: "/book", label: "Book a doctor" },
  { href: "/pharmacy", label: "Pharmacy" },
  { href: "/ask", label: "Ask Billi" },
];

export function Header() {
  return (
    <header className="border-b border-[#E9ECF0] bg-white">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-8 gap-y-2 px-6 py-4">
        <Link href="/" className="font-display text-[30px] font-extrabold tracking-[-0.03em] text-ink no-underline">
          billi
        </Link>
        <nav aria-label="Main" className="flex flex-auto flex-wrap gap-x-6">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className="py-2.5 font-semibold text-ink no-underline">
              {n.label}
            </Link>
          ))}
        </nav>
        <Suspense fallback={<AccountLinkFallback />}>
          <AccountLink />
        </Suspense>
        <CartLink />
      </div>
    </header>
  );
}

const accountLink = "py-2.5 font-semibold text-ink no-underline";

// Reads the session cookie, so it streams in; the rest of the header is static.
async function AccountLink() {
  const user = await getCurrentUser();
  return user ? (
    <Link href="/account" className={accountLink}>
      My account
    </Link>
  ) : (
    <Link href="/signin" className={accountLink}>
      Sign in
    </Link>
  );
}

function AccountLinkFallback() {
  return (
    <Link href="/account" className={accountLink}>
      My account
    </Link>
  );
}
