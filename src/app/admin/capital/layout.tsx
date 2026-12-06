export const dynamic = "force-dynamic";
import { gatePage } from "@/lib/modules/server";

// Admin capital screens follow the Capital planning feature switch.
export default async function Layout({ children }: { children: React.ReactNode }) {
  await gatePage("capital");
  return <>{children}</>;
}
