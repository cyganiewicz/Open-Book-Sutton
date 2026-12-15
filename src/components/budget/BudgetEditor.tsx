"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { needsJustification, pct } from "@/lib/budget/core";

interface Line { id: string; accountNumber: string; description: string; baselineAmount: number; requestedAmount: number; recommendedAmount: number | null; justification: string; isNew: boolean }
interface Caps { isAdmin: boolean; canEditRequests: boolean; canAddLines: boolean; canDeleteAnyLine: boolean; canEditStructure: boolean; canEditRecommended: boolean; canSubmit: boolean; canReturn: boolean; canRecommend: boolean; canReopen: boolean; readOnlyReason: string | null }
interface Sub {
  id: string; departmentName: string; status: string; narrative: string; adminNote: string; submittedAt: string | null;
  cycle: { fiscalYear: string; baselineYear: string; status: string; deadline: string | null; instructions: string };
  caps: Caps; lines: Line[];
}
interface Draft { requested: string; recommended: string; justification: string }
type Filter = "all" | "changed" | "explain" | "unchanged";

const STATUS: Record<string, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-gray-100 text-gray-700" },
  submitted: { label: "Submitted", cls: "bg-blue-100 text-blue-800" },
  returned: { label: "Returned for changes", cls: "bg-amber-100 text-amber-900" },
  recommended: { label: "Recommended", cls: "bg-emerald-100 text-emerald-800" },
};
const REASONS = ["Contract or step increase", "Inflation / price increase", "New or expanded service", "Reduced need", "One-time cost", "Other"];
const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const num = (s: string): number | null => { const t = s.replace(/[$,\s]/g, ""); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null; };
const pctText = (v: number, base: number) => { const p = pct(v, base); return p === null ? (v === 0 ? "–" : "new") : `${p > 0 ? "+" : ""}${p.toFixed(1)}%`; };
const fromLine = (l: Line): Draft => ({ requested: String(l.requestedAmount), recommended: l.recommendedAmount === null ? "" : String(l.recommendedAmount), justification: l.justification });

export default function BudgetEditor({ id, mode }: { id: string; mode: "admin" | "staff" }) {
  const [sub, setSub] = useState<Sub | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [narrative, setNarrative] = useState("");
  const [adminNote, setAdminNote] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  // The lines in a filtered view are fixed when you pick the filter, so a row doesn't vanish while you are typing in it
  const [frozen, setFrozen] = useState<Set<string> | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const [failedKey, setFailedKey] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [add, setAdd] = useState({ accountNumber: "", description: "", requested: "", justification: "" });
  const [pctInput, setPctInput] = useState("");
  const tableRef = useRef<HTMLDivElement>(null);

  const absorb = useCallback((s: Sub) => {
    setSub(s);
    setDrafts(prev => Object.fromEntries(s.lines.map(l => [l.id, prev[l.id] ?? fromLine(l)])));
  }, []);

  useEffect(() => {
    fetch(`/api/budget/submissions/${id}`).then(async r => {
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not load this request.");
      setSub(d); setDrafts(Object.fromEntries((d as Sub).lines.map(l => [l.id, fromLine(l)]))); setNarrative(d.narrative); setAdminNote(d.adminNote);
    }).catch(e => setError([e.message])).finally(() => setLoading(false));
  }, [id]);

  const base = mode === "admin" ? "/admin/budget" : "/staff/budget";
  const caps = sub?.caps;
  const editable = !!caps && (caps.canEditRequests || caps.canEditRecommended);

  // What differs from the server, compared as numbers so "$525,000" and 525000 count as the same
  const patches = useMemo(() => {
    if (!sub || !caps) return [] as Record<string, unknown>[];
    const out: Record<string, unknown>[] = [];
    for (const l of sub.lines) {
      const d = drafts[l.id]; if (!d) continue;
      const e: Record<string, unknown> = { id: l.id };
      if (caps.canEditRequests) {
        const n = num(d.requested);
        if (n !== null && n >= 0 && n !== l.requestedAmount) e.requestedAmount = n;
        if (d.justification !== l.justification) e.justification = d.justification;
      }
      if (caps.canEditRecommended) {
        if (d.recommended.trim() === "") { if (l.recommendedAmount !== null) e.recommendedAmount = null; }
        else { const n = num(d.recommended); if (n !== null && n >= 0 && n !== l.recommendedAmount) e.recommendedAmount = n; }
      }
      if (Object.keys(e).length > 1) out.push(e);
    }
    return out;
  }, [sub, drafts, caps]);
  const textDirty = !!sub && !!caps && ((caps.canEditRequests && narrative !== sub.narrative) || (caps.isAdmin && adminNote !== sub.adminNote));
  const dirty = patches.length > 0 || textDirty;
  const pendingKey = JSON.stringify([patches, textDirty ? [narrative, adminNote] : null]);

  const save = useCallback(async (): Promise<boolean> => {
    if (!sub || !caps) return true;
    setSaving(true);
    try {
      const res = await fetch(`/api/budget/submissions/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...(caps.canEditRequests ? { narrative } : {}), ...(caps.isAdmin ? { adminNote } : {}), lines: patches }) });
      const d = await res.json();
      if (!res.ok) { setFailedKey(pendingKey); setError([d.error || "Could not save.", ...(d.details ?? [])]); return false; }
      setError([]); absorb(d); setSavedAt(new Date()); return true;
    } catch { setFailedKey(pendingKey); setError(["Could not reach the server. Your changes are still on this page; they'll save when the connection returns."]); return false; }
    finally { setSaving(false); }
  }, [sub, caps, id, narrative, adminNote, patches, pendingKey, absorb]);

  // Autosave shortly after you stop typing
  useEffect(() => {
    if (!dirty || !editable || saving || busy || pendingKey === failedKey) return;
    const t = setTimeout(() => { void save(); }, 1200);
    return () => clearTimeout(t);
  }, [dirty, editable, saving, busy, pendingKey, failedKey, save]);

  async function act(action: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true); setError([]); setNotice("");
    try {
      if (dirty && !(await save())) return;
      const res = await fetch(`/api/budget/submissions/${id}/action`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, note: adminNote }) });
      const d = await res.json();
      if (!res.ok) { setError([d.error || "That didn't work.", ...(d.details ?? [])]); return; }
      absorb(d); setNotice(action === "submit" ? "Submitted. The Town Manager's office has been notified and will review it." : "Done.");
    } finally { setBusy(false); }
  }

  async function lineOp(lines: Record<string, unknown>[], okMsg?: string): Promise<boolean> {
    setBusy(true); setError([]); setNotice("");
    try {
      if (dirty && !(await save())) return false;
      const res = await fetch(`/api/budget/submissions/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lines }) });
      const d = await res.json();
      if (!res.ok) { setError([d.error || "That didn't work.", ...(d.details ?? [])]); return false; }
      absorb(d); if (okMsg) setNotice(okMsg); return true;
    } finally { setBusy(false); }
  }

  // ── derived view ──────────────────────────────────────────────────────────
  const rows = useMemo(() => (sub?.lines ?? []).map(l => {
    const d = drafts[l.id] ?? fromLine(l);
    const parsed = num(d.requested);
    const rq = parsed ?? l.requestedAmount;
    const rc = d.recommended.trim() !== "" ? (num(d.recommended) ?? rq) : (l.recommendedAmount ?? rq);
    return { l, d, rq, rc, invalid: parsed === null || parsed < 0, changed: rq !== l.baselineAmount, explain: needsJustification({ baselineAmount: l.baselineAmount, requestedAmount: rq, justification: d.justification }) };
  }), [sub, drafts]);

  const counts = useMemo(() => ({ all: rows.length, changed: rows.filter(r => r.changed).length, explain: rows.filter(r => r.explain).length, unchanged: rows.filter(r => !r.changed).length }), [rows]);
  const matches = useCallback((k: Filter, r: { changed: boolean; explain: boolean }) => k === "all" || (k === "changed" && r.changed) || (k === "explain" && r.explain) || (k === "unchanged" && !r.changed), []);
  const chooseFilter = (k: Filter) => { setFilter(k); setFrozen(k === "all" ? null : new Set(rows.filter(r => matches(k, r)).map(r => r.l.id))); };
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(r => (filter === "all" || (frozen ? frozen.has(r.l.id) : matches(filter, r))) && (!q || r.l.accountNumber.toLowerCase().includes(q) || r.l.description.toLowerCase().includes(q)));
  }, [rows, filter, frozen, query, matches]);
  const sums = useMemo(() => ({ base: rows.reduce((t, r) => t + r.l.baselineAmount, 0), req: rows.reduce((t, r) => t + r.rq, 0), rec: rows.reduce((t, r) => t + r.rc, 0) }), [rows]);

  const setDraft = (lid: string, patch: Partial<Draft>) => setDrafts(x => ({ ...x, [lid]: { ...x[lid], ...patch } }));

  function levelFund() {
    if (!window.confirm("Set every line you can edit back to last year's amount?")) return;
    setDrafts(x => Object.fromEntries(Object.entries(x).map(([k, d]) => { const l = sub!.lines.find(z => z.id === k)!; return [k, { ...d, requested: String(l.baselineAmount) }]; })));
  }
  function applyPercent() {
    const p = num(pctInput); if (p === null) { setError(["Enter a percentage like 3 or -2.5."]); return; }
    if (!window.confirm(`Change ${visible.length} line${visible.length === 1 ? "" : "s"} by ${p}% from last year's amount? (Only the lines currently shown.)`)) return;
    setError([]);
    setDrafts(x => { const n = { ...x }; for (const r of visible) n[r.l.id] = { ...n[r.l.id], requested: String(Math.round(r.l.baselineAmount * (1 + p / 100))) }; return n; });
  }
  function nextRow(idx: number) { (tableRef.current?.querySelector(`[data-req-row="${idx + 1}"]`) as HTMLInputElement | null)?.focus(); }

  if (loading) return <p className="text-sm text-gray-500">Loading…</p>;
  if (!sub || !caps) return <div className="space-y-3"><p role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-4 py-3">{error[0] || "Not found."}</p><Link href={base} className="text-sm text-blue-600 hover:underline">← Back to budget requests</Link></div>;

  const st = STATUS[sub.status] ?? STATUS.draft;
  const canEdit = caps.canEditRequests;
  const inp = "w-full border border-gray-300 rounded-md px-2 py-1 text-sm text-right tabular-nums disabled:bg-gray-50 disabled:text-gray-500";
  const saveText = saving ? "Saving…" : dirty && pendingKey === failedKey ? "Not saved" : dirty ? "Unsaved changes…" : savedAt ? `All changes saved at ${savedAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}` : "";
  const steps = [
    { n: 1, title: "Review your lines", done: true, text: `${counts.changed} changed · ${counts.unchanged} at last year's amount` },
    { n: 2, title: "Explain larger changes", done: counts.explain === 0, text: counts.explain === 0 ? "Nothing needs an explanation" : `${counts.explain} need${counts.explain === 1 ? "s" : ""} an explanation`, action: counts.explain ? () => chooseFilter("explain") : undefined },
    { n: 3, title: "Add your narrative", done: narrative.trim().length > 0, text: narrative.trim() ? "Added" : "Recommended, not required" },
    { n: 4, title: "Submit for review", done: sub.status === "submitted" || sub.status === "recommended", text: sub.status === "submitted" ? "Submitted" : sub.status === "recommended" ? "Recommended" : "When you're ready" },
  ];

  return (
    <div className="space-y-5 ob-budget-editor">
      <div className="ob-work-hero">
        <Link href={base} className="text-sm text-blue-600 hover:underline">← Budget requests</Link>
        <div className="flex flex-wrap items-center gap-3 mt-1">
          <h1 className="text-2xl font-semibold tracking-tight">{sub.departmentName}</h1>
          <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${st.cls}`}>{st.label}</span>
          {saveText && <span aria-live="polite" className="text-xs text-gray-500">{saveText}</span>}
        </div>
        <p className="text-sm text-gray-500 mt-1">FY{sub.cycle.fiscalYear} operating budget request, starting from the FY{sub.cycle.baselineYear} adopted budget{sub.cycle.deadline ? ` · due ${new Date(sub.cycle.deadline + "T12:00:00").toLocaleDateString("en-US", { dateStyle: "medium" })}` : ""}.</p>
      </div>

      {sub.cycle.instructions && <div className="text-sm bg-blue-50 border border-blue-200 text-blue-900 rounded-lg px-4 py-3 whitespace-pre-wrap">{sub.cycle.instructions}</div>}
      {caps.readOnlyReason && !caps.isAdmin && <p role="status" className="text-sm bg-gray-50 border border-gray-200 text-gray-700 rounded-lg px-4 py-3">{caps.readOnlyReason}</p>}
      {sub.status === "returned" && sub.adminNote && <p role="status" className="text-sm bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-4 py-3"><strong>Returned with a note:</strong> {sub.adminNote}</p>}
      {error.length > 0 && <div role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-4 py-3"><p>{error[0]}</p>{error.length > 1 && <ul className="list-disc pl-5 mt-1">{error.slice(1).map((e, i) => <li key={i}>{e}</li>)}</ul>}</div>}
      {notice && <p role="status" className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">{notice}</p>}

      {canEdit && mode === "staff" && (
        <ol className="grid sm:grid-cols-4 gap-3" aria-label="Progress">
          {steps.map(s => (
            <li key={s.n} className={`rounded-xl border px-4 py-3 ${s.done ? "bg-emerald-50 border-emerald-200" : "bg-white border-gray-200"}`}>
              <p className="text-sm font-semibold text-gray-900"><span aria-hidden className={`inline-flex items-center justify-center w-5 h-5 mr-2 rounded-full text-xs ${s.done ? "bg-emerald-600 text-white" : "bg-gray-200 text-gray-700"}`}>{s.done ? "✓" : s.n}</span>{s.title}</p>
              <p className="text-xs text-gray-600 mt-1">{s.text}{s.action && <> · <button type="button" onClick={s.action} className="text-blue-700 underline">Show them</button></>}</p>
            </li>
          ))}
        </ol>
      )}

      <div className="grid sm:grid-cols-3 gap-3">
        {[{ l: `FY${sub.cycle.baselineYear} adopted`, v: money(sums.base), s: "" }, { l: `FY${sub.cycle.fiscalYear} requested`, v: money(sums.req), s: `${money(sums.req - sums.base)} (${pctText(sums.req, sums.base)})` }, ...(mode === "admin" ? [{ l: "Recommended", v: money(sums.rec), s: `${money(sums.rec - sums.base)} (${pctText(sums.rec, sums.base)})` }] : [])].map(c => (
          <div key={c.l} className="bg-white border border-gray-200 rounded-xl px-4 py-3"><p className="text-xs uppercase tracking-wide text-gray-500">{c.l}</p><p className="text-xl font-semibold tabular-nums">{c.v}</p>{c.s && <p className="text-xs text-gray-500 tabular-nums">{c.s}</p>}</div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Show lines" className="inline-flex rounded-lg border border-gray-300 overflow-hidden text-sm">
          {([["all", "All"], ["changed", "Changed"], ["explain", "Need explanation"], ["unchanged", "Unchanged"]] as [Filter, string][]).map(([k, label]) => (
            <button key={k} type="button" aria-pressed={filter === k} onClick={() => chooseFilter(k)} className={`px-3 py-1.5 border-r last:border-r-0 border-gray-300 ${filter === k ? "bg-gray-900 text-white" : "bg-white text-gray-700 hover:bg-gray-50"}`}>{label} <span className={filter === k ? "text-gray-300" : "text-gray-500"}>{counts[k]}</span></button>
          ))}
        </div>
        <input type="search" aria-label="Search account lines" placeholder="Search accounts…" value={query} onChange={e => setQuery(e.target.value)} className="border border-gray-300 rounded-md px-3 py-1.5 text-sm w-52" />
        {canEdit && (
          <div className="flex flex-wrap items-center gap-2 ml-auto">
            <label className="text-xs text-gray-600 flex items-center gap-1">Change shown lines by
              <input aria-label="Percent change" className="w-16 border border-gray-300 rounded-md px-2 py-1 text-sm text-right" placeholder="3" inputMode="decimal" value={pctInput} onChange={e => setPctInput(e.target.value)} />%
            </label>
            <button type="button" onClick={applyPercent} disabled={!pctInput.trim()} className="px-2.5 py-1.5 rounded-lg text-xs border border-gray-300 disabled:opacity-40">Apply</button>
            <button type="button" onClick={levelFund} className="px-2.5 py-1.5 rounded-lg text-xs border border-gray-300">Reset all to last year</button>
          </div>
        )}
      </div>

      <div ref={tableRef} className="ob-work-ledger bg-white border border-gray-200 rounded-xl overflow-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Budget request by account line</caption>
          <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
            <tr>
              <th scope="col" className="text-left px-3 py-2">Account</th>
              <th scope="col" className="text-left px-3 py-2">Description</th>
              <th scope="col" className="text-right px-3 py-2">FY{sub.cycle.baselineYear}</th>
              <th scope="col" className="text-right px-3 py-2 w-36">FY{sub.cycle.fiscalYear} request</th>
              <th scope="col" className="text-right px-3 py-2">Change</th>
              <th scope="col" className="text-left px-3 py-2 min-w-64">Why</th>
              {mode === "admin" && <th scope="col" className="text-right px-3 py-2 w-36">Recommended</th>}
              <th scope="col" className="px-2 py-2"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {visible.length === 0 && <tr><td colSpan={8} className="px-4 py-6 text-center text-gray-500">{rows.length === 0 ? "No lines yet." : "No lines match this filter."}</td></tr>}
            {visible.map((r, idx) => {
              const { l, d } = r;
              const canRemove = caps.canDeleteAnyLine || (canEdit && l.isNew);
              const delta = r.rq - l.baselineAmount;
              return (
                <tr key={l.id} className={r.explain ? "bg-amber-50/50" : l.isNew ? "bg-emerald-50/40" : ""}>
                  <td className="px-3 py-2 whitespace-nowrap font-mono text-xs align-top">{l.accountNumber}{l.isNew && <span className="ml-1 text-emerald-700">new</span>}</td>
                  <td className="px-3 py-2 align-top">{l.description}</td>
                  <td className="px-3 py-2 text-right tabular-nums align-top">{money(l.baselineAmount)}</td>
                  <td className="px-3 py-2 align-top">
                    <input aria-label={`${l.accountNumber} request`} aria-invalid={r.invalid} data-req-row={idx} className={`${inp} ${r.invalid ? "border-red-500" : ""}`} inputMode="decimal" value={d.requested} disabled={!canEdit}
                      onChange={e => setDraft(l.id, { requested: e.target.value })} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); nextRow(idx); } }} />
                    {r.invalid && <p className="text-xs text-red-700 mt-0.5">Enter a dollar amount</p>}
                  </td>
                  <td className={`px-3 py-2 text-right tabular-nums text-xs whitespace-nowrap align-top ${delta > 0 ? "text-red-700" : delta < 0 ? "text-emerald-700" : "text-gray-500"}`}>{delta === 0 ? "–" : <>{delta > 0 ? "+" : "−"}{money(Math.abs(delta))}<br />{pctText(r.rq, l.baselineAmount)}</>}</td>
                  <td className="px-3 py-2 align-top">
                    <input aria-label={`${l.accountNumber} justification`} className="w-full border border-gray-300 rounded-md px-2 py-1 text-sm disabled:bg-gray-50" placeholder={r.explain ? "Explain this change (required to submit)" : r.changed ? "Optional note" : ""} value={d.justification} disabled={!canEdit} onChange={e => setDraft(l.id, { justification: e.target.value })} />
                    {canEdit && r.changed && !d.justification.trim() && (
                      <div className="mt-1 flex flex-wrap gap-1">{REASONS.map(x => <button key={x} type="button" onClick={() => setDraft(l.id, { justification: x })} className="px-2 py-0.5 rounded-full border border-gray-300 text-xs text-gray-700 hover:bg-gray-50">{x}</button>)}</div>
                    )}
                  </td>
                  {mode === "admin" && <td className="px-3 py-2 align-top"><input aria-label={`${l.accountNumber} recommended`} className={inp} inputMode="decimal" placeholder={String(r.rq)} value={d.recommended} disabled={!caps.canEditRecommended} onChange={e => setDraft(l.id, { recommended: e.target.value })} /></td>}
                  <td className="px-2 py-2 align-top whitespace-nowrap">
                    {canEdit && r.changed && <button type="button" title="Reset to last year" aria-label={`Reset ${l.accountNumber} to last year`} onClick={() => setDraft(l.id, { requested: String(l.baselineAmount) })} className="text-xs text-gray-600 hover:underline mr-2">Reset</button>}
                    {canRemove && <button type="button" className="text-xs text-red-700 hover:underline" disabled={busy} onClick={() => { if (window.confirm(`Remove ${l.accountNumber}?`)) void lineOp([{ id: l.id, delete: true }]); }}>Remove</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="bg-gray-50 font-semibold">
            <tr>
              <td className="px-3 py-2" colSpan={2}>Total{filter !== "all" || query ? " (all lines)" : ""}</td>
              <td className="px-3 py-2 text-right tabular-nums">{money(sums.base)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{money(sums.req)}</td>
              <td className="px-3 py-2 text-right tabular-nums text-xs">{pctText(sums.req, sums.base)}</td>
              <td colSpan={mode === "admin" ? 3 : 2} />
            </tr>
          </tfoot>
        </table>
        {caps.canAddLines && (
          <div className="px-3 py-3 border-t border-gray-100">
            {!showAdd ? <button type="button" className="text-sm text-blue-600 hover:underline" onClick={() => setShowAdd(true)}>+ Add a line that isn&apos;t in last year&apos;s budget</button> : (
              <form className="grid sm:grid-cols-5 gap-2 items-end" onSubmit={async e => {
                e.preventDefault();
                const ok = await lineOp([{ accountNumber: add.accountNumber, description: add.description, requestedAmount: add.requested || "0", justification: add.justification }], "Line added.");
                if (ok) { setAdd({ accountNumber: "", description: "", requested: "", justification: "" }); setShowAdd(false); }
              }}>
                <label className="text-xs text-gray-600">Account number<input aria-label="New account number" required className="mt-1 w-full border border-gray-300 rounded-md px-2 py-1.5 text-sm font-mono" placeholder="010-000-00000" value={add.accountNumber} onChange={e => setAdd(a => ({ ...a, accountNumber: e.target.value }))} /></label>
                <label className="text-xs text-gray-600 sm:col-span-2">What is it for?<input aria-label="New line description" required className="mt-1 w-full border border-gray-300 rounded-md px-2 py-1.5 text-sm" value={add.description} onChange={e => setAdd(a => ({ ...a, description: e.target.value }))} /></label>
                <label className="text-xs text-gray-600">Amount requested<input aria-label="New line request" className={`mt-1 ${inp} py-1.5`} inputMode="decimal" value={add.requested} onChange={e => setAdd(a => ({ ...a, requested: e.target.value }))} /></label>
                <div className="flex gap-2"><button type="submit" disabled={busy} className="px-3 py-1.5 rounded-lg text-sm font-medium bg-gray-900 text-white disabled:opacity-40">Add line</button><button type="button" onClick={() => setShowAdd(false)} className="px-3 py-1.5 rounded-lg text-sm border border-gray-300">Cancel</button></div>
                <label className="text-xs text-gray-600 sm:col-span-5">Why is it needed?<input aria-label="New line justification" className="mt-1 w-full border border-gray-300 rounded-md px-2 py-1.5 text-sm" value={add.justification} onChange={e => setAdd(a => ({ ...a, justification: e.target.value }))} /></label>
              </form>
            )}
          </div>
        )}
      </div>

      <div>
        <label htmlFor="narr" className="block text-sm font-medium text-gray-800">Department narrative</label>
        <p className="text-xs text-gray-500">Priorities, major changes and anything the reviewer should know.</p>
        <textarea id="narr" rows={4} className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-sm disabled:bg-gray-50" value={narrative} disabled={!canEdit} onChange={e => setNarrative(e.target.value)} />
      </div>
      {caps.isAdmin && (
        <div>
          <label htmlFor="note" className="block text-sm font-medium text-gray-800">Note to the department</label>
          <p className="text-xs text-gray-500">Shown to the department if you return the request, and included in the email.</p>
          <textarea id="note" rows={2} className="mt-1 w-full border border-gray-300 rounded-md px-3 py-2 text-sm" value={adminNote} onChange={e => setAdminNote(e.target.value)} />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 sticky bottom-0 bg-white/95 border-t border-gray-200 py-3">
        {editable && <button type="button" onClick={() => void save()} disabled={busy || saving || !dirty} className="px-4 py-2 rounded-lg text-sm font-medium bg-gray-900 text-white disabled:opacity-40">{saving ? "Saving…" : "Save now"}</button>}
        {caps.canSubmit && <button type="button" onClick={() => act("submit", counts.explain ? undefined : "Submit this request for review? You won't be able to edit it unless it is returned to you.")} disabled={busy || saving || (counts.explain > 0 && !caps.isAdmin)} className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white disabled:opacity-40">Submit for review</button>}
        {caps.canSubmit && counts.explain > 0 && !caps.isAdmin && <button type="button" onClick={() => chooseFilter("explain")} className="text-sm text-amber-800 underline">{counts.explain} line{counts.explain === 1 ? " needs" : "s need"} an explanation before you can submit</button>}
        {caps.canReturn && <button type="button" onClick={() => act("return")} disabled={busy} className="px-4 py-2 rounded-lg text-sm font-medium border border-amber-400 text-amber-900 bg-amber-50">Return for changes</button>}
        {caps.canRecommend && <button type="button" onClick={() => act("recommend", "Mark this request as recommended? Lines without a recommended amount will be recommended as requested.")} disabled={busy} className="px-4 py-2 rounded-lg text-sm font-medium bg-emerald-600 text-white disabled:opacity-40">Recommend</button>}
        {caps.canReopen && <button type="button" onClick={() => act("reopen")} disabled={busy} className="px-4 py-2 rounded-lg text-sm font-medium border border-gray-300 text-gray-700">Reopen</button>}
      </div>
    </div>
  );
}
