export const dynamic = "force-dynamic";
import { gatePage } from "@/lib/modules/server";

// Department pages follow the Department pages feature switch.
export default async function Layout({ children }: { children: React.ReactNode }) {
  await gatePage("departments");
  return <>{children}</>;
}
