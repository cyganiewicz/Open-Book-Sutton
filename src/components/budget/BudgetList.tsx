"use client";

import Link from "next/link";
import BudgetScenario from "./BudgetScenario";
import { useCallback, useEffect, useState } from "react";

interface Row { id: string; departmentName: string; status: string; submittedAt: string | null; lineCount: number; baseline: number; requested: number; recommended: number; requestedChange: number; requestedPct: number | null }
interface Cycle { id: string; fiscalYear: string; baselineYear: string; status: string; deadline: string | null; instructions: string }
interface Data { cycle: Cycle | null; cycles: { id: string; fiscalYear: string }[]; baselineYears: string[]; rows: Row[]; open: boolean }

const STATUS: Record<string, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-gray-100 text-gray-700" },
  submitted: { label: "Submitted", cls: "bg-blue-100 text-blue-800" },
  returned: { label: "Returned", cls: "bg-amber-100 text-amber-900" },
  recommended: { label: "Recommended", cls: "bg-emerald-100 text-emerald-800" },
};
const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export default function BudgetList({ mode }: { mode: "admin" | "staff" }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState("all");
  const [sort, setSort] = useState("name");
  const [selectedCycle, setSelectedCycle] = useState("");
  const [newCycle, setNewCycle] = useState(false);
  const [fy, setFy] = useState(""); const [base, setBase] = useState(""); const [deadline, setDeadline] = useState(""); const [instr, setInstr] = useState("");

  const load = useCallback(async () => {
    try {
    const r = await fetch(`/api/budget${selectedCycle ? `?cycleId=${encodeURIComponent(selectedCycle)}` : ""}`, { cache: "no-store" }); const d = await r.json();
    if (!r.ok) { setError(d.error || "Could not load budget requests."); return; }
    setData(d); setBase(b => b || d.baselineYears?.[0] || "");
    setFy(f => f || (d.baselineYears?.[0] ? String(Number(d.baselineYears[0]) + 1) : ""));
    setError("");
    } catch { setError("Could not load budget requests. Please retry."); }
  }, [selectedCycle]);
  useEffect(() => { load(); }, [load]);

  async function post(body: Record<string, unknown>, ok: (r: Record<string, number>) => string) {
    setBusy(true); setError(""); setNotice("");
    try {
      const r = await fetch("/api/budget", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok) { setError(d.error || "That didn't work."); return; }
      setNotice(ok(d.result ?? {}));
      if (body.action === "createCycle") { setNewCycle(false); if (selectedCycle) { setData(null); setSelectedCycle(""); } else await load(); } else await load();
    } catch { setError("The request could not be completed. Reload to confirm the current status before retrying."); } finally { setBusy(false); }
  }

  if (!data) return error ? <div role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-4 py-3">{error} <button type="button" className="underline" onClick={()=>{if(selectedCycle)setSelectedCycle("");else load();}}>Retry latest cycle</button></div> : <p className="text-sm text-gray-500">Loading…</p>;
  const c = data.cycle;
  const totals = data.rows.reduce((t, r) => ({ b: t.b + r.baseline, q: t.q + r.requested, c: t.c + r.recommended }), { b: 0, q: 0, c: 0 });
  const counts = data.rows.reduce<Record<string, number>>((m, r) => ({ ...m, [r.status]: (m[r.status] ?? 0) + 1 }), {});

  const visible = data.rows.filter(r => (stage === "all" || r.status === stage) && r.departmentName.toLowerCase().includes(search.trim().toLowerCase())).sort((a,b) => sort === "change" ? b.requestedChange-a.requestedChange : sort === "requested" ? b.requested-a.requested : a.departmentName.localeCompare(b.departmentName));
  return (
    <div className="space-y-6 ob-budget-workspace">
      <div className="ob-work-hero">
        <p className="ob-eyebrow">Operating budget / {mode === "admin" ? "Development" : "Department submissions"}</p>
        <h1 className="text-3xl font-semibold tracking-tight">{mode === "admin" ? "Budget development" : "My budget requests"}</h1>
        <p className="text-sm text-gray-500 mt-1">{c ? `FY${c.fiscalYear} operating budget · starting from the FY${c.baselineYear} adopted budget${c.deadline ? ` · due ${new Date(c.deadline + "T12:00:00").toLocaleDateString("en-US", { dateStyle: "medium" })}` : ""}` : "No budget cycle has been started yet."}</p>
      </div>
      {mode === "admin" && c && (
        <div className="flex flex-wrap gap-2 items-center">
          <label className="text-sm font-medium">Budget cycle <select className="ob-work-input ml-2" value={selectedCycle || c.id} disabled={busy} onChange={e => {setData(null); setSelectedCycle(e.target.value);}}>{data.cycles.map(x => <option key={x.id} value={x.id}>FY{x.fiscalYear}</option>)}</select></label>
          <button type="button" disabled={busy} onClick={()=>setNewCycle(v=>!v)} className="px-3 py-1.5 rounded-lg text-sm border border-gray-300 bg-white">{newCycle?"Cancel new cycle":"+ New budget cycle"}</button>
          <Link href="/admin/budget/people" className="px-3 py-1.5 rounded-lg text-sm font-medium bg-gray-900 text-white">Manage who works on each budget</Link>
          <button type="button" disabled={busy} onClick={() => { if (window.confirm("Email every department preparer that the budget is open?")) post({ action: "announce", cycleId: c.id }, r => `Emailed ${r.sent} of ${r.recipients} preparers.`); }} className="px-3 py-1.5 rounded-lg text-sm border border-gray-300 text-gray-800">Email preparers: budget is open</button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-4 py-3">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">{notice}</p>}

      {mode === "admin" && (!c || newCycle) && (
        <section className="bg-white border border-gray-200 rounded-xl p-5 space-y-4 max-w-2xl" aria-labelledby="start-h">
          <h2 id="start-h" className="font-semibold">Start a budget cycle</h2>
          {data.baselineYears.length === 0 ? (
            <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">There is no adopted expense budget to start from yet. Upload one under Budget data → Upload (category: expenses, with a budget year), then come back.</p>
          ) : (
            <>
              <p className="text-sm text-gray-600">OpenBook creates a request for every department in the adopted budget you choose, with each account line set to last year&apos;s amount. Department heads then adjust it.</p>
              <div className="grid sm:grid-cols-2 gap-4">
                <label className="text-sm">Start from the adopted budget of
                  <select className="mt-1 w-full border border-gray-300 rounded-md px-2 py-2" value={base} onChange={e => setBase(e.target.value)}>{data.baselineYears.map(y => <option key={y} value={y}>FY{y}</option>)}</select>
                </label>
                <label className="text-sm">Build the budget for fiscal year
                  <input className="mt-1 w-full border border-gray-300 rounded-md px-2 py-2" value={fy} onChange={e => setFy(e.target.value)} inputMode="numeric" maxLength={4} />
                </label>
                <label className="text-sm">Departments must finish by (optional)
                  <input type="date" className="mt-1 w-full border border-gray-300 rounded-md px-2 py-2" value={deadline} onChange={e => setDeadline(e.target.value)} />
                </label>
              </div>
              <label className="text-sm block">Instructions shown to departments (optional)
                <textarea rows={3} className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2" value={instr} onChange={e => setInstr(e.target.value)} placeholder="Level-service requests only unless you can document a need…" />
              </label>
              <button type="button" disabled={busy} onClick={() => post({ action: "createCycle", fiscalYear: fy, baselineYear: base, deadline, instructions: instr }, r => `Created ${r.created} department requests with ${r.lineCount} account lines.`)} className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white disabled:opacity-40">{busy ? "Creating…" : "Create FY" + fy + " cycle"}</button>
            </>
          )}
        </section>
      )}

      {c && (
        <>
          <div className="grid sm:grid-cols-4 gap-3">
            {[{ l: `FY${c.baselineYear} adopted`, v: money(totals.b) }, { l: `FY${c.fiscalYear} requested`, v: money(totals.q) }, { l: "Change", v: `${money(totals.q - totals.b)}${totals.b ? ` (${(((totals.q - totals.b) / totals.b) * 100).toFixed(1)}%)` : ""}` }, ...(mode === "admin" ? [{ l: "Working recommendation", v: money(totals.c) }] : [])].map(x => (
              <div key={x.l} className="bg-white border border-gray-200 rounded-xl px-4 py-3"><p className="text-xs uppercase tracking-wide text-gray-500">{x.l}</p><p className="text-lg font-semibold tabular-nums">{x.v}</p></div>
            ))}
          </div>
          <section className="ob-work-panel">
            <div className="ob-work-section-heading"><div><h2>Submission pipeline</h2><p>{data.rows.length} {mode === "admin" ? "department requests" : "assigned requests"} · {data.open ? "Submissions open" : "Submissions closed"}</p></div><strong>{counts.recommended ?? 0} recommended</strong></div>
            <div className="ob-work-progress" aria-hidden="true">{Object.keys(STATUS).map((k,i) => <span key={k} style={{width:`${(counts[k] ?? 0)/Math.max(1,data.rows.length)*100}%`,background:["#a8b9b5","#3978a5","#c28b37","#087f6b"][i]}} />)}</div>
            <div className="ob-work-status-grid">{Object.keys(STATUS).map(k => <button type="button" key={k} aria-pressed={stage===k} onClick={() => setStage(stage===k?"all":k)}><span>{STATUS[k].label}</span><strong>{counts[k] ?? 0}</strong></button>)}</div>
          </section>
          {mode === "admin" && <BudgetScenario key={c.id} baseline={totals.b} requested={totals.q} working={totals.c}/>}
          <div className="ob-work-section-heading"><div><h2>Department requests</h2><p>Showing {visible.length} of {data.rows.length} requests. Summary totals above include all departments.</p></div></div>
          <div className="ob-work-filters">
            <label>Find department<input className="ob-work-input" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search departments"/></label>
            <label>Status<select className="ob-work-input" value={stage} onChange={e=>setStage(e.target.value)}><option value="all">All statuses</option>{Object.keys(STATUS).map(k=><option key={k} value={k}>{STATUS[k].label}</option>)}</select></label>
            <label>Sort by<select className="ob-work-input" value={sort} onChange={e=>setSort(e.target.value)}><option value="name">Department name</option><option value="change">Largest dollar increase</option><option value="requested">Largest request</option></select></label>
          </div>
          <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Department budget requests</caption>
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500"><tr>
                <th scope="col" className="text-left px-4 py-2">Department</th><th scope="col" className="text-left px-4 py-2">Status</th>
                <th scope="col" className="text-right px-4 py-2">FY{c.baselineYear}</th><th scope="col" className="text-right px-4 py-2">Requested</th><th scope="col" className="text-right px-4 py-2">Change</th>
                {mode === "admin" && <th scope="col" className="text-right px-4 py-2">Working recommendation</th>}
              </tr></thead>
              <tbody className="divide-y divide-gray-100">
                {visible.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-500">{data.rows.length ? "No requests match your filters." : mode === "admin" ? "No departments yet." : "You don't have a budget request in this cycle. If you expected one, contact the Town Manager's office."}</td></tr>}
                {visible.map(r => (
                  <tr key={r.id} className="hover:bg-gray-50">
                    <td className="px-4 py-2"><Link className="text-blue-700 hover:underline font-medium" href={`/${mode}/budget/${r.id}`}>{r.departmentName}</Link></td>
                    <td className="px-4 py-2"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${(STATUS[r.status] ?? STATUS.draft).cls}`}>{(STATUS[r.status] ?? STATUS.draft).label}</span></td>
                    <td className="px-4 py-2 text-right tabular-nums">{money(r.baseline)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{money(r.requested)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{money(r.requestedChange)}{r.requestedPct !== null ? ` (${r.requestedPct}%)` : ""}</td>
                    {mode === "admin" && <td className="px-4 py-2 text-right tabular-nums">{money(r.recommended)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {mode === "admin" && (
            <section className="bg-white border border-gray-200 rounded-xl p-5 space-y-3" aria-labelledby="cyc-h">
              <h2 id="cyc-h" className="font-semibold">Cycle settings</h2>
              <div className="flex flex-wrap items-end gap-4">
                <label className="text-sm">Deadline
                  <input type="date" className="mt-1 block border border-gray-300 rounded-md px-2 py-1.5" defaultValue={c.deadline ?? ""} onBlur={e => e.target.value !== (c.deadline ?? "") && post({ action: "updateCycle", cycleId: c.id, deadline: e.target.value }, () => "Deadline saved.")} />
                </label>
                <button type="button" disabled={busy} onClick={() => post({ action: "updateCycle", cycleId: c.id, status: c.status === "open" ? "closed" : "open" }, () => (c.status === "open" ? "Closed. Departments can no longer edit." : "Reopened for departments."))} className="px-3 py-1.5 rounded-lg text-sm border border-gray-300 text-gray-800">{c.status === "open" ? "Close to departments" : "Reopen to departments"}</button>
                <button type="button" disabled={busy} onClick={() => post({ action: "seed", cycleId: c.id }, r => `Added ${r.created} new department requests (${r.skipped} already existed, nothing overwritten).`)} className="px-3 py-1.5 rounded-lg text-sm border border-gray-300 text-gray-800">Add departments from the adopted budget</button>
              </div>
              <p className="text-xs text-gray-500">Status: {c.status === "open" ? "open for departments" : "closed to departments (administrators can still edit)"}. Budget preparers and viewers are assigned through Manage who works on each budget.</p>
            </section>
          )}
        </>
      )}
    </div>
  );
}
