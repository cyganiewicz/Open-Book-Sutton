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
      <h1 className="text-3xl font-bold mb-2">Departments</h1>
      <p className="text-gray-600 mb-8 max-w-2xl">What each department does, what it set out to accomplish, how it is performing, and what it costs.</p>
      {!list.length && <p className="text-gray-500">Department pages are being prepared. Please check back soon.</p>}
      <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {list.map(d => (
          <li key={d.slug}><Link href={`/${town.slug}/departments/${d.slug}`} className="block h-full rounded-lg border border-gray-200 bg-white p-5 hover:border-gray-400">
            <span className="font-semibold text-lg block mb-1">{d.name}</span>
            {d.mission && <span className="text-sm text-gray-600 line-clamp-3">{d.mission}</span>}
          </Link></li>
        ))}
      </ul>
    </div>
  );
}
