"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

interface Preview { ok: boolean; committed?: boolean; rows: number; errors: string[]; departments?: { department: string; matched: boolean; positions: number }[]; unmatched?: string[]; baselineYear?: string; created?: number; updated?: number }

export default function PersonnelAdminPage() {
  const [cycle, setCycle] = useState<{ id: string; fiscalYear: string; baselineYear: string } | null>(null);
  const [csv, setCsv] = useState(""); const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [createMissing, setCreateMissing] = useState(false);
  const [msg, setMsg] = useState(""); const [err, setErr] = useState<string[]>([]);
  const [cola, setCola] = useState("2.5"); const [step, setStep] = useState("");

  useEffect(() => { fetch("/api/budget", { cache: "no-store" }).then(r => r.json()).then(d => setCycle(d.cycle)).catch(() => {}); }, []);

  const post = async (url: string, body: unknown) => {
    setErr([]); setMsg("");
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json();
    if (!r.ok) { setErr([d.error || "Something went wrong.", ...(d.details || [])]); return null; }
    return d;
  };
  const pick = async (f: File | undefined) => { if (!f) return; setFileName(f.name); const t = await f.text(); setCsv(t); setPreview(null); setMsg(""); };
  const runPreview = async () => { if (!cycle) return; const d = await post("/api/budget/personnel/import", { csv, cycleId: cycle.id }); if (d) setPreview(d); };
  const commit = async () => {
    if (!cycle) return; const d = await post("/api/budget/personnel/import", { csv, cycleId: cycle.id, commit: true, createMissing });
    if (d) { setPreview(null); setCsv(""); setFileName(""); setMsg(`Loaded ${d.rows} positions as the FY${d.baselineYear} adopted staffing (${d.created} new, ${d.updated} updated).`); }
  };
  const adjust = async () => {
    if (!cycle) return; if (!confirm(`Set every FY${cycle.fiscalYear} requested rate to the FY${cycle.baselineYear} rate plus ${cola}%${step ? ` and a ${step}% step increase` : ""}? This replaces any rates already requested.`)) return;
    const d = await post("/api/budget/personnel/adjust", { cycleId: cycle.id, colaPct: cola, stepPct: step });
    if (d) setMsg(`Updated the FY${cycle.fiscalYear} rate on ${d.changed} positions.`);
  };

  const box = "rounded-lg border border-gray-200 bg-white p-5 mb-6";
  return (
    <div className="max-w-5xl">
      <Link href="/admin/budget" className="text-sm text-teal-800 underline">← Budget requests</Link>
      <div className="ob-work-hero my-4"><p className="ob-eyebrow">Operating budget / Personnel</p><h1 className="text-3xl font-bold mt-2 mb-1">Positions and pay</h1><p className="text-sm text-gray-600">{cycle ? `FY${cycle.fiscalYear} planning · FY${cycle.baselineYear} adopted staffing baseline` : "No active budget cycle"}</p></div>
      <p className="text-sm text-gray-600 mb-6">Load the adopted positions from a spreadsheet, then apply a pay increase to build next year&apos;s requested rates. Positions are listed by title only; no employee names are stored. Pay by position appears on public department pages when Personnel budgeting is On.</p>
      {!cycle && <p className="text-sm bg-amber-50 border border-amber-200 rounded p-3 mb-6">Create a budget cycle first (Budget requests). The positions file is loaded as the adopted year of that cycle.</p>}
      {msg && <p role="status" className="text-sm bg-emerald-50 border border-emerald-200 text-emerald-900 rounded p-3 mb-4">{msg}</p>}
      {err.length > 0 && <div role="alert" className="text-sm bg-red-50 border border-red-200 text-red-800 rounded p-3 mb-4"><ul className="list-disc ml-5">{err.map((e, i) => <li key={i}>{e}</li>)}</ul></div>}

      <section className={box} aria-labelledby="imp">
        <h2 id="imp" className="font-semibold mb-1">1. Import adopted positions{cycle ? ` (FY${cycle.baselineYear})` : ""}</h2>
        <p className="text-sm text-gray-600 mb-3">A CSV with columns for Department, Position title and annual salary. Optional: Group/Union, Grade, Step, FTE (blank means 1) and Other pay. Re-importing updates matching positions rather than duplicating them.</p>
        <input type="file" accept=".csv,text/csv" aria-label="Positions CSV file" onChange={e => pick(e.target.files?.[0])} />
        {fileName && <p className="text-xs text-gray-500 mt-1">{fileName}</p>}
        <div className="mt-3"><button type="button" disabled={!csv || !cycle} onClick={runPreview} className="px-3 py-2 text-sm font-semibold rounded border border-teal-700 text-teal-800 disabled:opacity-40">Check the file</button></div>
        {preview && (
          <div className="mt-4 text-sm">
            <p className="font-medium">{preview.rows} positions found.</p>
            {preview.errors.length > 0 && <ul className="list-disc ml-5 text-red-800 my-2">{preview.errors.slice(0, 12).map((e, i) => <li key={i}>{e}</li>)}</ul>}
            <table className="my-2 w-full"><thead className="text-xs text-gray-600"><tr><th className="text-left">Department in file</th><th className="text-right">Positions</th><th className="text-left pl-4">Match</th></tr></thead>
              <tbody>{preview.departments?.map(d => <tr key={d.department} className="border-t border-gray-100"><td>{d.department}</td><td className="text-right">{d.positions}</td><td className="pl-4">{d.matched ? "Existing department" : "No match"}</td></tr>)}</tbody></table>
            {!!preview.unmatched?.length && <label className="flex items-center gap-2 my-2"><input type="checkbox" checked={createMissing} onChange={e => setCreateMissing(e.target.checked)} />Create the {preview.unmatched.length} department(s) with no match (check spelling first, so you don&apos;t create duplicates)</label>}
            <button type="button" onClick={commit} disabled={preview.errors.length > 0 || (!!preview.unmatched?.length && !createMissing)} className="px-3 py-2 text-sm font-semibold rounded bg-teal-700 text-white disabled:opacity-40">Load these positions</button>
          </div>
        )}
      </section>

      <section className={box} aria-labelledby="adj">
        <h2 id="adj" className="font-semibold mb-1">2. Apply a pay increase{cycle ? ` (FY${cycle.baselineYear} → FY${cycle.fiscalYear})` : ""}</h2>
        <p className="text-sm text-gray-600 mb-3">Sets each position&apos;s requested rate to its adopted rate plus the percentages below. Contract-specific rates can then be adjusted position by position on each department&apos;s Positions tab.</p>
        <div className="flex flex-wrap gap-4 items-end">
          <label className="text-sm">Cost-of-living %<input className="block mt-1 border border-gray-300 rounded px-2 py-1 w-28" value={cola} onChange={e => setCola(e.target.value)} inputMode="decimal" /></label>
          <label className="text-sm">Step increase % (optional)<input className="block mt-1 border border-gray-300 rounded px-2 py-1 w-28" value={step} onChange={e => setStep(e.target.value)} inputMode="decimal" /></label>
          <button type="button" disabled={!cycle} onClick={adjust} className="px-3 py-2 text-sm font-semibold rounded border border-teal-700 text-teal-800 disabled:opacity-40">Apply to all positions</button>
        </div>
      </section>
    </div>
  );
}
