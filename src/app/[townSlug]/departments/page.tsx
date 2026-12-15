import PublicFilter from "@/components/portal/PublicFilter";
export const dynamic = "force-dynamic";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { publicList } from "@/lib/departments/service";

export async function generateMetadata({ params }: { params: Promise<{ townSlug: string }> }) {
  const town = await prisma.town.findUnique({ where: { slug: (await params).townSlug }, select: { name: true } });
  return { title: `Departments${town ? ` | ${town.name}` : ""}` };
}

export default async function DepartmentsIndex({ params }: { params: Promise<{ townSlug: string }> }) {
  const { townSlug } = await params;
  const town = await prisma.town.findUnique({ where: { slug: townSlug } });
  if (!town) return notFound();
  const list = await publicList(town.id);
  return (
    <div className="py-10">
      <header className="ob-financial-hero"><p className="ob-eyebrow">OpenBook / Public services</p><h1>Services & departments</h1><p>Connect public resources to the services, goals and results they support.</p></header>
      <PublicFilter label="Find a department">
      {!list.length && <p className="text-gray-500">Department pages are being prepared. Please check back soon.</p>}
      <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {list.map(d => (
          <li data-ob-filter-item key={d.slug}><Link href={`/${town.slug}/departments/${d.slug}`} className="ob-dept-card block h-full rounded-lg border border-gray-200 bg-white p-5 hover:border-gray-400">
            <span className="font-semibold text-lg block mb-1">{d.name}</span>
            {d.mission && <span className="text-sm text-gray-600 line-clamp-3">{d.mission}</span>}
          <span className="ob-dept-link">Explore department →</span></Link></li>
        ))}
      </ul>
      </PublicFilter>
    </div>
  );
}
