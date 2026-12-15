export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { publicPage } from "@/lib/departments/service";
import DepartmentView from "@/components/departments/DepartmentView";

type P = { params: Promise<{ townSlug: string; deptSlug: string }> };

export async function generateMetadata({ params }: P) {
  const { townSlug, deptSlug } = await params;
  const town = await prisma.town.findUnique({ where: { slug: townSlug }, select: { id: true, name: true } });
  const page = town ? await publicPage(town.id, deptSlug) : null;
  return page ? { title: `${page.content.name} | ${town!.name}`, description: page.content.mission.slice(0, 160) } : { title: "Department" };
}

export default async function DepartmentPage({ params }: P) {
  const { townSlug, deptSlug } = await params;
  const town = await prisma.town.findUnique({ where: { slug: townSlug } });
  if (!town) return notFound();
  const page = await publicPage(town.id, deptSlug);
  if (!page) return notFound();
  return (
    <div className="py-10">
      <Link href={`/${town.slug}/departments`} className="text-sm underline text-gray-600">← All departments</Link>
      <div className="mt-4"><DepartmentView publicMode content={page.content} budget={page.budget} /></div>
      {page.publishedAt && <p className="text-xs text-gray-500 mt-8">Last updated {page.publishedAt.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}.</p>}
    </div>
  );
}
