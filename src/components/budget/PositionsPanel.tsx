"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { positionCost } from "@/lib/personnel/core";

interface Row {
  id: string; title: string; payGroup: string; grade: string; step: string;
  baseline: { fte: number; rate: number; otherPay: number } | null;
  requested: { fte: number; rate: number; otherPay: number; justification: string };
  recommended: { fte: number; rate: number; otherPay: number } | null;
}
interface Caps { isAdmin: boolean; canEditRequests: boolean; canAddLines: boolean; canDeleteAnyLine: boolean; canEditStructure: boolean; canEditRecommended: boolean; readOnlyReason: string | null }
interface Data {
  submissionId: string; cycleId: string; departmentName: string; fiscalYear: string; baselineYear: string; caps: Caps; rows: Row[];
  summary: { baseline: { fte: number; cost: number }; requested: { fte: number; cost: number }; recommended: { fte: number; cost: number }; requestedChange: number; recommendedChange: number };
  needExplanation: string[]; salaryAccountTotal: number; hasSalaryAccounts: boolean;
}
interface Draft { fte: string; rate: string; otherPay: string; justification: string; recFte: string; recRate: string; recOtherPay: string }

const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const num = (s: string): number | null => { const t = s.replace(/[$,\s]/g, ""); return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null; };
const fromRow = (r: Row): Draft => ({ fte: String(r.requested.fte), rate: String(r.requested.rate), otherPay: String(r.requested.otherPay), justification: r.requested.justification, recFte: r.recommended ? String(r.recommended.fte) : "", recRate: r.recommended ? String(r.recommended.rate) : "", recOtherPay: r.recommended ? String(r.recommended.otherPay) : "" });
const same = (a: string, b: string) => { const x = num(a), y = num(b); return x !== null && y !== null ? x === y : a.trim() === b.trim(); };

export default function PositionsPanel({ id, mode }: { id: string; mode: "admin" | "staff" }) {
  const [data, setData] = useState<Data | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState("");
  const [adding, setAdding] = useState(false);
  const [nu, setNu] = useState({ title: "", payGroup: "", grade: "", step: "", fte: "1", rate: "", otherPay: "", justification: "" });
  const failedKey = useRef("");
  const base = `/api/budget/submissions/${id}/positions`;

  const apply = (d: Data) => { setData(d); setDrafts(Object.fromEntries(d.rows.map(r => [r.id, fromRow(r)]))); };
  const load = useCallback(async () => {
    const r = await fetch(base, { cache: "no-store" });
    const d = await r.json();
    if (!r.ok) { setErrors([d.error || "Could not load positions."]); return; }
    apply(d);
  }, [base]);
  useEffect(() => { load(); }, [load]);

  const caps = data?.caps;
  const editable = !!caps && (caps.canEditRequests || caps.canEditRecommended);

  const pending = useMemo(() => {
    if (!data) return [];
    const out: Record<string, unknown>[] = [];
    for (const r of data.rows) {
      const d = drafts[r.id], o = fromRow(r); if (!d) continue;
      const e: Record<string, unknown> = { id: r.id };
      (["fte", "rate", "otherPay", "justification", "recFte", "recRate", "recOtherPay"] as const).forEach(k => {
        if (k === "rate" && !caps?.canEditStructure) return;
        if ((k === "recFte" || k === "recRate" || k === "recOtherPay") && !caps?.canEditRecommended) return;
        if (!same(d[k], o[k])) e[k] = d[k];
      });
      if (Object.keys(e).length > 1) out.push(e);
    }
    return out;
  }, [data, drafts, caps]);

  const save = useCallback(async (edits: Record<string, unknown>[]) => {
    if (!edits.length) return true;
    setSaving(true); setErrors([]);
    const r = await fetch(base, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ positions: edits }) });
    const d = await r.json(); setSaving(false);
    if (!r.ok) { setErrors([d.error || "Could not save.", ...(d.details || [])]); return false; }
    apply(d); setSaved("Saved"); setTimeout(() => setSaved(""), 2000); return true;
  }, [base]);

  // autosave after a pause; a failed attempt isn't retried until something changes
  useEffect(() => {
    if (!editable || !pending.length) return;
    const key = JSON.stringify(pending);
    if (key === failedKey.current) return;
    const t = setTimeout(async () => { if (!(await save(pending))) failedKey.current = key; }, 1200);
    return () => clearTimeout(t);
  }, [pending, editable, save]);

  const set = (rid: string, k: keyof Draft, v: string) => setDrafts(p => ({ ...p, [rid]: { ...p[rid], [k]: v } }));
  const remove = async (r: Row) => { if (confirm(`Remove ${r.title}?`)) await save([{ id: r.id, delete: true }]); };
  const addNew = async () => {
    if (await save([nu])) { setAdding(false); setNu({ title: "", payGroup: "", grade: "", step: "", fte: "1", rate: "", otherPay: "", justification: "" }); }
  };

  if (!data) return <p className="text-sm text-gray-500" role="status">{errors[0] || "Loading positions…"}</p>;
  const s = data.summary;
  const input = "w-full border border-gray-300 rounded px-2 py-1 text-sm text-right disabled:bg-gray-50 disabled:text-gray-500";
  const unmatched = data.hasSalaryAccounts && Math.abs(s.requested.cost - data.salaryAccountTotal) > 1;

  return (
    <div>
      <div className="grid sm:grid-cols-4 gap-3 mb-4">
        {[["Adopted FY" + data.baselineYear, `${s.baseline.fte} FTE`, money(s.baseline.cost)], ["Requested FY" + data.fiscalYear, `${s.requested.fte} FTE`, money(s.requested.cost)], ["Change requested", "", `${s.requestedChange >= 0 ? "+" : ""}${money(s.requestedChange)}`], ["Recommended", `${s.recommended.fte} FTE`, money(s.recommended.cost)]].map(([a, b, c]) => (
          <div key={a} className="rounded-lg border border-gray-200 bg-white p-3"><div className="text-xs text-gray-500">{a}</div><div className="text-lg font-semibold">{c}</div><div className="text-xs text-gray-500">{b}</div></div>
        ))}
      </div>
      {unmatched && <p className="text-sm bg-amber-50 border border-amber-200 text-amber-900 rounded p-3 mb-4">Positions total {money(s.requested.cost)}, but the salary and wage lines on the Account lines tab total {money(data.salaryAccountTotal)}. They don&apos;t have to match exactly (overtime and benefits may sit in other lines), but it is worth a look before you submit.</p>}
      {data.needExplanation.length > 0 && editable && <p className="text-sm bg-blue-50 border border-blue-200 text-blue-900 rounded p-3 mb-4">Add a short explanation for: {data.needExplanation.join(", ")}. Any position with a change or that is new needs one before you submit.</p>}
      {caps?.readOnlyReason && <p className="text-sm bg-gray-50 border border-gray-200 text-gray-700 rounded p-3 mb-4">{caps.readOnlyReason}</p>}
      {errors.length > 0 && <div role="alert" className="text-sm bg-red-50 border border-red-200 text-red-800 rounded p-3 mb-4"><ul className="list-disc ml-5">{errors.map((e, i) => <li key={i}>{e}</li>)}</ul></div>}

      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full text-sm">
          <caption className="sr-only">Positions for {data.departmentName}</caption>
          <thead className="bg-gray-50 text-xs text-gray-600"><tr>
            <th scope="col" className="text-left p-2">Position</th><th scope="col" className="p-2">Adopted</th><th scope="col" className="p-2 w-20">FTE</th>
            <th scope="col" className="p-2 w-32">Annual rate</th><th scope="col" className="p-2 w-28">Other pay</th><th scope="col" className="p-2">FY{data.fiscalYear} cost</th>
            {caps?.canEditRecommended && <th scope="col" className="p-2 w-44">Recommended (FTE / rate / other)</th>}
            <th scope="col" className="text-left p-2 min-w-[14rem]">Explanation</th><th className="p-2"><span className="sr-only">Remove</span></th>
          </tr></thead>
          <tbody>
            {data.rows.map(r => {
              const d = drafts[r.id] ?? fromRow(r);
              const cost = positionCost(num(d.fte) ?? 0, num(d.rate) ?? 0, num(d.otherPay) ?? 0);
              const canDel = caps && (caps.canDeleteAnyLine || (caps.canEditRequests && r.baseline === null));
              return (
                <tr key={r.id} className="border-t border-gray-100 align-top">
                  <th scope="row" className="text-left p-2 font-medium">{r.title}<div className="text-xs font-normal text-gray-500">{[r.payGroup, r.grade && `Grade ${r.grade}`, r.step && `Step ${r.step}`].filter(Boolean).join(" · ") || (r.baseline ? "" : "New position")}</div></th>
                  <td className="p-2 text-right text-xs text-gray-600 whitespace-nowrap">{r.baseline ? <>{r.baseline.fte} FTE<br />{money(positionCost(r.baseline.fte, r.baseline.rate, r.baseline.otherPay))}</> : "–"}</td>
                  <td className="p-2"><input aria-label={`${r.title} FTE`} className={input} inputMode="decimal" value={d.fte} disabled={!caps?.canEditRequests} onChange={e => set(r.id, "fte", e.target.value)} /></td>
                  <td className="p-2"><input aria-label={`${r.title} annual rate`} className={input} inputMode="decimal" value={d.rate} disabled={!caps?.canEditStructure} onChange={e => set(r.id, "rate", e.target.value)} /></td>
                  <td className="p-2"><input aria-label={`${r.title} other pay`} className={input} inputMode="decimal" value={d.otherPay} disabled={!caps?.canEditRequests} onChange={e => set(r.id, "otherPay", e.target.value)} /></td>
                  <td className="p-2 text-right font-semibold whitespace-nowrap">{money(cost)}</td>
                  {caps?.canEditRecommended && <td className="p-2"><div className="flex gap-1">
                    {(["recFte", "recRate", "recOtherPay"] as const).map(k => <input key={k} aria-label={`${r.title} recommended ${k.slice(3)}`} className={input} inputMode="decimal" placeholder="as req." value={d[k]} onChange={e => set(r.id, k, e.target.value)} />)}
                  </div></td>}
                  <td className="p-2"><textarea aria-label={`${r.title} explanation`} rows={2} className="w-full border border-gray-300 rounded px-2 py-1 text-sm disabled:bg-gray-50" value={d.justification} disabled={!caps?.canEditRequests} onChange={e => set(r.id, "justification", e.target.value)} /></td>
                  <td className="p-2">{canDel && editable && <button type="button" onClick={() => remove(r)} className="text-xs text-red-700 hover:underline" aria-label={`Remove ${r.title}`}>Remove</button>}</td>
                </tr>
              );
            })}
            {!data.rows.length && <tr><td colSpan={9} className="p-6 text-center text-gray-500">No positions yet for this department.{mode === "admin" ? " Import them from a spreadsheet, or add one below." : " Ask the Town Manager's office to load the adopted positions."}</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-3 mt-4">
        {caps?.canAddLines && !adding && <button type="button" onClick={() => setAdding(true)} className="px-3 py-2 text-sm font-semibold rounded border border-teal-700 text-teal-800 hover:bg-teal-50">Request a new position</button>}
        {mode === "admin" && <Link href="/admin/budget/personnel" className="text-sm text-teal-800 underline">Import positions or apply a pay increase to all rates</Link>}
        <span className="text-sm text-gray-500" role="status" aria-live="polite">{saving ? "Saving…" : saved}</span>
      </div>

      {adding && caps?.canAddLines && (
        <form onSubmit={e => { e.preventDefault(); addNew(); }} className="mt-4 rounded-lg border border-gray-200 bg-white p-4 grid sm:grid-cols-4 gap-3">
          <h3 className="sm:col-span-4 font-semibold">Request a new position</h3>
          {([["title", "Position title"], ["payGroup", "Pay group / union"], ["grade", "Grade"], ["step", "Step"], ["fte", "FTE"], ["rate", "Annual rate (full time)"], ["otherPay", "Other pay"]] as const).map(([k, label]) => (
            <label key={k} className="text-sm">{label}<input className="mt-1 w-full border border-gray-300 rounded px-2 py-1" value={nu[k]} onChange={e => setNu({ ...nu, [k]: e.target.value })} required={k === "title"} /></label>
          ))}
          <label className="text-sm sm:col-span-4">Why is this position needed?<textarea rows={2} className="mt-1 w-full border border-gray-300 rounded px-2 py-1" value={nu.justification} onChange={e => setNu({ ...nu, justification: e.target.value })} /></label>
          <div className="sm:col-span-4 flex gap-2"><button className="px-3 py-2 text-sm font-semibold rounded bg-teal-700 text-white">Add position</button><button type="button" onClick={() => setAdding(false)} className="px-3 py-2 text-sm rounded border border-gray-300">Cancel</button></div>
        </form>
      )}
    </div>
  );
}
