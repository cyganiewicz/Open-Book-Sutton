export const dynamic = "force-dynamic";
import { gatePage } from "@/lib/modules/server";

export default async function Layout({ children }: { children: React.ReactNode }) {
  await gatePage("personnel");
  return <>{children}</>;
}
