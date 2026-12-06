export const dynamic = "force-dynamic";
import { redirect } from "next/navigation";
import { moduleAllowed } from "@/lib/modules/server";

// Department heads land on their capital projects, or on budget requests when capital isn't available.
export default async function StaffHome() {
  if (await moduleAllowed("capital")) redirect("/staff/capital");
  if (await moduleAllowed("budget")) redirect("/staff/budget");
  redirect("/staff/departments");
}
