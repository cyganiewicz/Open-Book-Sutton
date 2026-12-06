export const dynamic = "force-dynamic";
import { gatePage } from "@/lib/modules/server";

// Budget screens follow the Budget development feature switch.
export default async function Layout({ children }: { children: React.ReactNode }) {
  await gatePage("budget");
  return <>{children}</>;
}
