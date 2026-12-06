"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

interface Line { id: string; accountNumber: string; description: string; baselineAmount: number; requestedAmount: number; recommendedAmount: number | null; justification: string; isNew: boolean }
interface Caps { isAdmin: boolean; canEditRequests: boolean; canAddLines: boolean; canDeleteAnyLine: boolean; canEditStructure: boolean; canEditRecommended: boolean; canSubmit: boolean; canReturn: boolean; canRecommend: boolean; canReopen: boolean; readOnlyReason: string | null }
interface Sub {
  id: string; departmentName: string; status: string; narrative: string; adminNote: string; submittedAt: string | null;
  cycle: { fiscalYear: string; baselineYear: string; status: string; deadline: string | null; instructions: string };
  caps: Caps; lines: Line[];
}
interface Draft { requested: string; recommended: string; justification: string }
interface NewLine { key: number; accountNumber: string; description: string; requested: string; justification: string }

const STATUS: Record<string, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-gray-100 text-gray-700" },
  submitted: { label: "Submitted", cls: "bg-blue-100 text-blue-800" },
  returned: { label: "Returned for changes", cls: "bg-amber-100 text-amber-900" },
  recommended: { label: "Recommended", cls: "bg-emerald-100 text-emerald-800" },
};
const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const num = (s: string): number | null => { const t = s.replace(/[$,\s]/g, ""); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null; };
const pctText = (v: number, base: number) => (base === 0 ? (v === 0 ? "–" : "new") : `${(((v - base) / Math.abs(base)) * 100).toFixed(1)}%`);

export default function BudgetEditor({ id, mode }: { id: string; mode: "admin" | "staff" }) {
  const [sub, setSub] = useState<Sub | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [narrative, setNarrative] = useState("");
  const [adminNote, setAdminNote] = useState("");
  const [added, setAdded] = useState<NewLine[]>([]);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [key, setKey] = useState(1);

  const apply = useCallback((s: Sub) => {
    setSub(s);
    setDrafts(Object.fromEntries(s.lines.map(l => [l.id, { requested: String(l.requestedAmount), recommended: l.recommendedAmount === null ? "" : String(l.recommendedAmount), justification: l.justification }])));
    setNarrative(s.narrative); setAdminNote(s.adminNote); setAdded([]); setRemoved(new Set());
  }, []);

  useEffect(() => {
    fetch(`/api/budget/submissions/${id}`).then(async r => {
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not load this request.");
      apply(d);
    }).catch(e => setError([e.message])).finally(() => setLoading(false));
  }, [id, apply]);

  const base = mode === "admin" ? "/admin/budget" : "/staff/budget";
  const caps = sub?.caps;

  const changes = useMemo(() => {
    if (!sub) return [];
    const out: Record<string, unknown>[] = [];
    for (const l of sub.lines) {
      if (removed.has(l.id)) { out.push({ id: l.id, delete: true }); continue; }
      const d = drafts[l.id]; if (!d) continue;
      const e: Record<string, unknown> = { id: l.id };
      if (d.requested !== String(l.requestedAmount)) e.requestedAmount = d.requested;
      if (d.justification !== l.justification) e.justification = d.justification;
      if (caps?.canEditRecommended && d.recommended !== (l.recommendedAmount === null ? "" : String(l.recommendedAmount))) e.recommendedAmount = d.recommended === "" ? null : d.recommended;
      if (Object.keys(e).length > 1) out.push(e);
    }
    for (const n of added) if (n.accountNumber.trim() || n.description.trim() || n.requested.trim()) out.push({ accountNumber: n.accountNumber, description: n.description, requestedAmount: n.requested, justification: n.justification });
    return out;
  }, [sub, drafts, added, removed, caps]);
  const dirty = changes.length > 0 || (sub ? narrative !== sub.narrative || adminNote !== sub.adminNote : false);

  const live = useMemo(() => {
    if (!sub) return { base: 0, req: 0, rec: 0 };
    let b = 0, r = 0, c = 0;
    for (const l of sub.lines) {
      if (removed.has(l.id)) continue;
      const d = drafts[l.id]; const rq = d ? (num(d.requested) ?? l.requestedAmount) : l.requestedAmount;
      const rc = d && d.recommended !== "" ? (num(d.recommended) ?? rq) : (l.recommendedAmount ?? rq);
      b += l.baselineAmount; r += rq; c += rc;
    }
    for (const n of added) { const v = num(n.requested) ?? 0; r += v; c += v; }
    return { base: b, req: r, rec: c };
  }, [sub, drafts, added, removed]);

  async function save(): Promise<boolean> {
    setBusy(true); setError([]); setNotice("");
    try {
      const res = await fetch(`/api/budget/submissions/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ narrative, ...(caps?.isAdmin ? { adminNote } : {}), lines: changes }) });
      const d = await res.json();
      if (!res.ok) { setError([d.error || "Could not save.", ...(d.details ?? [])]); return false; }
      apply(d); setNotice("Saved."); return true;
    } catch { setError(["Could not reach the server. Your changes are still on this page; try again."]); return false; }
    finally { setBusy(false); }
  }

  async function act(action: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    if (dirty && !(await save())) return;
    setBusy(true); setError([]); setNotice("");
    try {
      const res = await fetch(`/api/budget/submissions/${id}/action`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, note: adminNote }) });
      const d = await res.json();
      if (!res.ok) { setError([d.error || "That didn't work.", ...(d.details ?? [])]); return; }
      apply(d); setNotice(action === "submit" ? "Submitted. The Town Manager's office will review it." : "Done.");
    } finally { setBusy(false); }
  }

  if (loading) return <p className="text-sm text-gray-500">Loading…</p>;
  if (!sub || !caps) return <div className="space-y-3"><p role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-4 py-3">{error[0] || "Not found."}</p><Link href={base} className="text-sm text-blue-600 hover:underline">← Back to budget requests</Link></div>;

  const st = STATUS[sub.status] ?? STATUS.draft;
  const canEdit = caps.canEditRequests;
  const inp = "w-full border border-gray-300 rounded-md px-2 py-1 text-sm text-right tabular-nums disabled:bg-gray-50 disabled:text-gray-500";

  return (
    <div className="space-y-5">
      <div>
        <Link href={base} className="text-sm text-blue-600 hover:underline">← Budget requests</Link>
        <div className="flex flex-wrap items-center gap-3 mt-1">
          <h1 className="text-2xl font-semibold tracking-tight">{sub.departmentName}</h1>
          <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${st.cls}`}>{st.label}</span>
        </div>
        <p className="text-sm text-gray-500 mt-1">FY{sub.cycle.fiscalYear} operating budget request, starting from the FY{sub.cycle.baselineYear} adopted budget{sub.cycle.deadline ? ` · due ${new Date(sub.cycle.deadline + "T12:00:00").toLocaleDateString("en-US", { dateStyle: "medium" })}` : ""}.</p>
      </div>

      {sub.cycle.instructions && <div className="text-sm bg-blue-50 border border-blue-200 text-blue-900 rounded-lg px-4 py-3 whitespace-pre-wrap">{sub.cycle.instructions}</div>}
      {caps.readOnlyReason && !caps.isAdmin && <p role="status" className="text-sm bg-gray-50 border border-gray-200 text-gray-700 rounded-lg px-4 py-3">{caps.readOnlyReason}</p>}
      {sub.status === "returned" && sub.adminNote && <p role="status" className="text-sm bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-4 py-3"><strong>Returned with a note:</strong> {sub.adminNote}</p>}
      {error.length > 0 && <div role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-4 py-3"><p>{error[0]}</p>{error.length > 1 && <ul className="list-disc pl-5 mt-1">{error.slice(1).map((e, i) => <li key={i}>{e}</li>)}</ul>}</div>}
      {notice && <p role="status" className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">{notice}</p>}

      <div className="grid sm:grid-cols-3 gap-3">
        {[{ l: `FY${sub.cycle.baselineYear} adopted`, v: money(live.base), s: "" }, { l: `FY${sub.cycle.fiscalYear} requested`, v: money(live.req), s: `${money(live.req - live.base)} (${pctText(live.req, live.base)})` }, ...(mode === "admin" ? [{ l: "Recommended", v: money(live.rec), s: `${money(live.rec - live.base)} (${pctText(live.rec, live.base)})` }] : [])].map(c => (
          <div key={c.l} className="bg-white border border-gray-200 rounded-xl px-4 py-3"><p className="text-xs uppercase tracking-wide text-gray-500">{c.l}</p><p className="text-xl font-semibold tabular-nums">{c.v}</p>{c.s && <p className="text-xs text-gray-500 tabular-nums">{c.s}</p>}</div>
        ))}
      </div>

      <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Budget request by account line</caption>
          <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th scope="col" className="text-left px-3 py-2">Account</th>
              <th scope="col" className="text-left px-3 py-2">Description</th>
              <th scope="col" className="text-right px-3 py-2">FY{sub.cycle.baselineYear}</th>
              <th scope="col" className="text-right px-3 py-2 w-36">FY{sub.cycle.fiscalYear} request</th>
              <th scope="col" className="text-right px-3 py-2">Change</th>
              <th scope="col" className="text-left px-3 py-2 min-w-56">Justification</th>
              {mode === "admin" && <th scope="col" className="text-right px-3 py-2 w-36">Recommended</th>}
              <th scope="col" className="px-2 py-2"><span className="sr-only">Remove</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {sub.lines.filter(l => !removed.has(l.id)).map(l => {
              const d = drafts[l.id]; const rq = num(d?.requested ?? "") ?? l.requestedAmount;
              const big = Math.abs(rq - l.baselineAmount) >= 1000 && (l.baselineAmount === 0 || Math.abs((rq - l.baselineAmount) / l.baselineAmount) > 0.1);
              const canRemove = caps.canDeleteAnyLine || (canEdit && l.isNew);
              return (
                <tr key={l.id} className={l.isNew ? "bg-emerald-50/40" : ""}>
                  <td className="px-3 py-2 whitespace-nowrap font-mono text-xs">{l.accountNumber}{l.isNew && <span className="ml-1 text-emerald-700">new</span>}</td>
                  <td className="px-3 py-2">{l.description}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(l.baselineAmount)}</td>
                  <td className="px-3 py-2"><input aria-label={`${l.accountNumber} request`} className={inp} inputMode="decimal" value={d?.requested ?? ""} disabled={!canEdit} onChange={e => setDrafts(x => ({ ...x, [l.id]: { ...x[l.id], requested: e.target.value } }))} /></td>
                  <td className="px-3 py-2 text-right tabular-nums text-xs text-gray-600 whitespace-nowrap">{money(rq - l.baselineAmount)}<br />{pctText(rq, l.baselineAmount)}</td>
                  <td className="px-3 py-2"><input aria-label={`${l.accountNumber} justification`} className="w-full border border-gray-300 rounded-md px-2 py-1 text-sm disabled:bg-gray-50" placeholder={big ? "Explain this change (required to submit)" : ""} value={d?.justification ?? ""} disabled={!canEdit} onChange={e => setDrafts(x => ({ ...x, [l.id]: { ...x[l.id], justification: e.target.value } }))} /></td>
                  {mode === "admin" && <td className="px-3 py-2"><input aria-label={`${l.accountNumber} recommended`} className={inp} inputMode="decimal" placeholder={String(rq)} value={d?.recommended ?? ""} disabled={!caps.canEditRecommended} onChange={e => setDrafts(x => ({ ...x, [l.id]: { ...x[l.id], recommended: e.target.value } }))} /></td>}
                  <td className="px-2 py-2">{canRemove && <button type="button" className="text-xs text-red-700 hover:underline" onClick={() => setRemoved(s => new Set(s).add(l.id))}>Remove</button>}</td>
                </tr>
              );
            })}
            {added.map(n => (
              <tr key={n.key} className="bg-emerald-50/40">
                <td className="px-3 py-2"><input aria-label="New account number" className="w-full border border-gray-300 rounded-md px-2 py-1 text-sm font-mono" placeholder="010-000-00000" value={n.accountNumber} onChange={e => setAdded(a => a.map(x => x.key === n.key ? { ...x, accountNumber: e.target.value } : x))} /></td>
                <td className="px-3 py-2"><input aria-label="New line description" className="w-full border border-gray-300 rounded-md px-2 py-1 text-sm" placeholder="What is this for?" value={n.description} onChange={e => setAdded(a => a.map(x => x.key === n.key ? { ...x, description: e.target.value } : x))} /></td>
                <td className="px-3 py-2 text-right text-gray-400">$0</td>
                <td className="px-3 py-2"><input aria-label="New line request" className={inp} inputMode="decimal" value={n.requested} onChange={e => setAdded(a => a.map(x => x.key === n.key ? { ...x, requested: e.target.value } : x))} /></td>
                <td />
                <td className="px-3 py-2"><input aria-label="New line justification" className="w-full border border-gray-300 rounded-md px-2 py-1 text-sm" value={n.justification} onChange={e => setAdded(a => a.map(x => x.key === n.key ? { ...x, justification: e.target.value } : x))} /></td>
                {mode === "admin" && <td />}
                <td className="px-2 py-2"><button type="button" className="text-xs text-red-700 hover:underline" onClick={() => setAdded(a => a.filter(x => x.key !== n.key))}>Remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {caps.canAddLines && <div className="px-3 py-2 border-t border-gray-100"><button type="button" className="text-sm text-blue-600 hover:underline" onClick={() => { setAdded(a => [...a, { key, accountNumber: "", description: "", requested: "", justification: "" }]); setKey(k => k + 1); }}>+ Add a line that isn't in last year's budget</button></div>}
      </div>

      <div>
        <label htmlFor="narr" className="block text-sm font-medium text-gray-800">Department narrative</label>
        <p className="text-xs text-gray-500">Priorities, major changes and anything the reviewer should know.</p>
        <textarea id="narr" rows={4} className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-sm disabled:bg-gray-50" value={narrative} disabled={!canEdit} onChange={e => setNarrative(e.target.value)} />
      </div>
      {caps.isAdmin && (
        <div>
          <label htmlFor="note" className="block text-sm font-medium text-gray-800">Note to the department</label>
          <p className="text-xs text-gray-500">Shown to the department head if you return the request.</p>
          <textarea id="note" rows={2} className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-sm" value={adminNote} onChange={e => setAdminNote(e.target.value)} />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 sticky bottom-0 bg-white/95 border-t border-gray-200 py-3">
        {(canEdit || caps.canEditRecommended) && <button type="button" onClick={save} disabled={busy || !dirty} className="px-4 py-2 rounded-lg text-sm font-medium bg-gray-900 text-white disabled:opacity-40">{busy ? "Working…" : "Save changes"}</button>}
        {caps.canSubmit && <button type="button" onClick={() => act("submit", "Submit this request for review? You won't be able to edit it unless it is returned to you.")} disabled={busy} className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white disabled:opacity-40">Submit for review</button>}
        {caps.canReturn && <button type="button" onClick={() => act("return")} disabled={busy} className="px-4 py-2 rounded-lg text-sm font-medium border border-amber-400 text-amber-900 bg-amber-50">Return for changes</button>}
        {caps.canRecommend && <button type="button" onClick={() => act("recommend", "Mark this request as recommended? Lines without a recommended amount will be recommended as requested.")} disabled={busy} className="px-4 py-2 rounded-lg text-sm font-medium bg-emerald-600 text-white disabled:opacity-40">Recommend</button>}
        {caps.canReopen && <button type="button" onClick={() => act("reopen")} disabled={busy} className="px-4 py-2 rounded-lg text-sm font-medium border border-gray-300 text-gray-700">Reopen</button>}
        {dirty && <span className="text-sm text-gray-500">Unsaved changes</span>}
      </div>
    </div>
  );
}
