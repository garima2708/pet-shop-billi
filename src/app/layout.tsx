import type { Metadata } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import { CartProvider } from "@/components/cart";
import { Header } from "@/components/Header";
import "./globals.css";

const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  weight: ["500", "700", "800"],
});

export const metadata: Metadata = {
  title: { default: "billi, everything for your cat", template: "%s | billi" },
  description: "Food, treats, litter, toys, medicine and a doctor who only sees cats.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${figtree.variable} ${bricolage.variable} antialiased`}>
      <body className="flex min-h-screen flex-col font-sans">
        <CartProvider>
          <Header />
          {children}
        </CartProvider>
      </body>
    </html>
  );
}
