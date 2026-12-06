export const dynamic = "force-dynamic";
import { gatePage } from "@/lib/modules/server";

// Public Checkbook page follows the Open Checkbook feature switch.
export default async function Layout({ children }: { children: React.ReactNode }) {
  await gatePage("checkbook");
  return <>{children}</>;
}
