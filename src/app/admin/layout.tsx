export const dynamic = "force-dynamic";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import AdminLogoutButton from "@/components/admin/LogoutButton";
import AdminNav from "@/components/admin/AdminNav";
import { MODULE_ADMIN_HREFS, parseModuleSettings } from "@/lib/modules/registry";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();

  // If not authenticated, render children without admin chrome (login/register pages)
  if (!user) {
    return <>{children}</>;
  }

  const town = await prisma.town.findFirst({ select: { slug: true, name: true, moduleSettings: true } });
  const modes = parseModuleSettings(town?.moduleSettings);
  const hiddenHrefs = Object.entries(modes).filter(([, m]) => m === "off").flatMap(([k]) => MODULE_ADMIN_HREFS[k] ?? []);
  const flagged = Object.entries(modes).filter(([, m]) => m === "admin").flatMap(([k]) => MODULE_ADMIN_HREFS[k] ?? []);

  return (
    <div className="ob-workspace min-h-screen flex flex-col">
      <header className="ob-work-header relative border-b border-gray-200 bg-white">
        <div className="max-w-[1600px] mx-auto px-5 py-4 flex items-center justify-between gap-4">
          <Link href="/admin" className="text-lg font-semibold tracking-tight shrink-0">
            OpenBook <span className="text-gray-500 font-normal">Workspace</span>
            <span className="ob-work-town">{town?.name ?? "Administration"}</span>
          </Link>
          <div className="flex items-center gap-3 min-w-0">
            <span className="hidden sm:inline text-sm text-gray-600">{user.name || user.email}</span><AdminLogoutButton />
          </div>
        </div>
      </header>
      <div className="ob-work-body">
        <aside className="ob-work-aside"><AdminNav previewHref={town ? `/${town.slug}` : null} hiddenHrefs={hiddenHrefs} flagged={flagged} /></aside>
        <main id="main-content" className="ob-work-main w-full px-4 sm:px-8 py-8">{children}</main>
      </div>
    </div>
  );
}
