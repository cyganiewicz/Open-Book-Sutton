"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

interface Row { id: string; name: string; isPublished: boolean; unpublished: boolean; reviewRequested: boolean; canEdit: boolean; completeness: { done: number; total: number; missing: string[] } }

export default function DepartmentList({ mode }: { mode: "admin" | "staff" }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => { fetch("/api/departments", { cache: "no-store" }).then(async r => { const d = await r.json(); r.ok ? setRows(d.departments) : setErr(d.error || "Could not load."); }); }, []);
  const prefix = mode === "admin" ? "/admin/departments" : "/staff/departments";
  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Department pages</h1>
      <p className="text-sm text-gray-600 mb-5 max-w-2xl">{mode === "admin" ? "Each department keeps its own page: mission, services, goals, performance measures. You decide what is published." : "Keep your department's page up to date. The Town Manager's office reviews it before the public sees it."}</p>
      {err && <p role="alert" className="text-sm text-red-800">{err}</p>}
      {!rows && !err && <p role="status" className="text-sm text-gray-500">Loading…</p>}
      {rows && !rows.length && <p className="text-sm text-gray-500">{mode === "admin" ? "No departments yet. They are created when you start a budget cycle or add capital departments." : "You haven't been given access to a department page yet."}</p>}
      {rows && rows.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white"><table className="w-full text-sm"><caption className="sr-only">Department pages</caption>
          <thead className="bg-gray-50 text-xs text-gray-600"><tr><th scope="col" className="text-left p-3">Department</th><th scope="col" className="text-left p-3">Completeness</th><th scope="col" className="text-left p-3">Status</th></tr></thead>
          <tbody>{rows.map(r => (
            <tr key={r.id} className="border-t border-gray-100">
              <th scope="row" className="text-left p-3 font-medium"><Link className="text-teal-800 underline" href={`${prefix}/${r.id}`}>{r.name}</Link></th>
              <td className="p-3">{r.completeness.done} of {r.completeness.total}{r.completeness.missing.length > 0 && <span className="text-xs text-gray-500"> · missing {r.completeness.missing.join(", ").toLowerCase()}</span>}</td>
              <td className="p-3">{r.isPublished ? (r.unpublished ? "Published, newer changes waiting" : "Published") : "Not published"}{r.reviewRequested && <span className="ml-2 text-xs font-semibold text-blue-800">Review requested</span>}{!r.canEdit && <span className="ml-2 text-xs text-gray-500">view only</span>}</td>
            </tr>))}</tbody></table></div>
      )}
    </div>
  );
}
