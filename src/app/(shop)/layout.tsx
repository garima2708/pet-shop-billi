import { Footer } from "@/components/Footer";

// Shop pages get the footer. /ask sits outside this group: it shows only the agent.
export default function ShopLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <div className="flex-1">{children}</div>
      <Footer />
    </>
  );
}
