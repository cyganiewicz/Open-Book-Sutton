export const dynamic = "force-dynamic";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { gatePage } from "@/lib/modules/server";

// Public department pages follow the Department pages feature switch (checked for this town).
export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ townSlug: string }> }) {
  const town = await prisma.town.findUnique({ where: { slug: (await params).townSlug }, select: { id: true } });
  if (!town) notFound();
  await gatePage("departments", town.id);
  return <>{children}</>;
}
