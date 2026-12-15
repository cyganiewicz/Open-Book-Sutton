export const dynamic = "force-dynamic";
import Link from "next/link";
import { getCurrentStaff } from "@/lib/staff-auth";
import StaffLogoutButton from "@/components/staff/LogoutButton";
import { moduleAllowed } from "@/lib/modules/server";
import { notFound } from "next/navigation";

export default async function StaffLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The staff portal serves capital planning and budget development; it exists while either is available to this visitor.
  const [capitalOn, budgetOn, deptOn] = await Promise.all([moduleAllowed("capital"), moduleAllowed("budget"), moduleAllowed("departments")]);
  if (!capitalOn && !budgetOn && !deptOn) notFound();
  const staff = await getCurrentStaff();

  // If not authenticated, render children without chrome (for login/register pages)
  if (!staff) {
    return <>{children}</>;
  }

  const headerColor = staff.town?.primaryColor || "#0f766e";

  return (
    <div className="ob-workspace min-h-screen flex flex-col">
      <header style={{ backgroundColor: headerColor }} className="ob-staff-header text-white">
        <div className="max-w-[1600px] mx-auto px-5 py-4 flex flex-wrap gap-3 items-center justify-between">
          <Link href="/staff" className="text-lg font-semibold tracking-tight">
            OpenBook <span className="text-white/70 font-normal">Staff Portal</span>
          </Link>
          <nav className="flex flex-wrap items-center gap-4 text-sm" aria-label="Staff navigation">
            <Link href="/staff" className="text-white/90 hover:text-white font-medium">Overview</Link>
            {capitalOn && <Link href="/staff/capital" className="text-white/90 hover:text-white font-medium">
              Capital Projects
            </Link>}
            {budgetOn && <Link href="/staff/budget" className="text-white/90 hover:text-white font-medium">
              Budget
            </Link>}
            {deptOn && <Link href="/staff/departments" className="text-white/90 hover:text-white font-medium">
              Department Pages
            </Link>}
            <span className="hidden sm:inline text-white/60" title={staff.email}>{staff.name}</span>
            <StaffLogoutButton />
          </nav>
        </div>
      </header>
      <main id="main-content" className="flex-1 max-w-[1600px] mx-auto w-full px-4 sm:px-8 py-8">
        {children}
      </main>
    </div>
  );
}
