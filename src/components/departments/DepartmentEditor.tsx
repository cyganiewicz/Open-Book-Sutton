"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BETTER_WHEN, CATEGORIES, GOAL_KINDS, GOAL_STATUSES, UNITS, formatValue, trend } from "@/lib/departments/core";
import DepartmentView from "./DepartmentView";

interface Goal { id: string; fiscalYear: string; kind: string; title: string; description: string; townGoal: string; status: string }
interface Measure { id: string; name: string; description: string; unit: string; category: string; betterWhen: string; values: { fiscalYear: string; actual: number | null; target: number | null; note: string }[] }
interface Editor {
  department: { id: string; name: string }; caps: { canEdit: boolean; isAdmin: boolean };
  profile: { slug: string; mission: string; services: string; headName: string; headTitle: string; contactEmail: string; contactPhone: string; location: string };
  goals: Goal[]; measures: Measure[]; preview: Parameters<typeof DepartmentView>[0]["content"];
  completeness: { done: number; total: number; missing: string[] };
  status: { isPublished: boolean; publishedAt: string | null; reviewRequested: boolean; unpublished: boolean };
  years: string[]; publicModeOn: boolean;
}
type Tab = "overview" | "goals" | "measures" | "preview";
const TABS: [Tab, string][] = [["overview", "Overview"], ["goals", "Goals & accomplishments"], ["measures", "Performance measures"], ["preview", "Preview & publish"]];
const field = "mt-1 w-full border border-gray-300 rounded px-3 py-2 text-sm disabled:bg-gray-50";

export default function DepartmentEditor({ deptId, mode }: { deptId: string; mode: "admin" | "staff" }) {
  const [ed, setEd] = useState<Editor | null>(null);
  const [tab, setTab] = useState<Tab>("overview");
  const [profile, setProfile] = useState<Editor["profile"] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const base = `/api/departments/${deptId}`;

  const take = useCallback((d: Editor, keepProfile = false) => { setEd(d); if (!keepProfile) setProfile(d.profile); }, []);
  useEffect(() => { fetch(base, { cache: "no-store" }).then(async r => { const d = await r.json(); if (!r.ok) setErrors([d.error || "Could not load."]); else take(d); }); }, [base, take]);

  const call = async (url: string, body: unknown, ok?: string, keepProfile = true) => {
    setBusy(true); setErrors([]); setMsg("");
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json(); setBusy(false);
    if (!r.ok) { setErrors([d.error || "Something went wrong.", ...(d.details || [])]); return false; }
    take(d, keepProfile); if (ok) { setMsg(ok); setTimeout(() => setMsg(""), 3000); } return true;
  };

  if (!ed || !profile) return <p className="text-sm text-gray-500" role="status">{errors[0] || "Loading…"}</p>;
  const can = ed.caps.canEdit;
  const listHref = mode === "admin" ? "/admin/departments" : "/staff/departments";
  const dirty = JSON.stringify(profile) !== JSON.stringify(ed.profile);

  return (
    <div>
      <Link href={listHref} className="text-sm text-teal-800 underline">← Department pages</Link>
      <div className="flex flex-wrap items-center gap-3 mt-2 mb-1">
        <h1 className="text-2xl font-bold">{ed.department.name}</h1>
        <span className={`text-xs font-semibold rounded-full px-2 py-1 ${ed.status.isPublished ? (ed.status.unpublished ? "bg-amber-100 text-amber-900" : "bg-emerald-100 text-emerald-800") : "bg-gray-100 text-gray-700"}`}>
          {ed.status.isPublished ? (ed.status.unpublished ? "Published · changes not yet published" : "Published") : "Not published"}
        </span>
      </div>
      <p className="text-sm text-gray-600 mb-4">Nothing here is public until an administrator publishes it. {!can && "You have view-only access."}</p>
      {errors.length > 0 && <div role="alert" className="text-sm bg-red-50 border border-red-200 text-red-800 rounded p-3 mb-4"><ul className="list-disc ml-5">{errors.map((e, i) => <li key={i}>{e}</li>)}</ul></div>}
      {msg && <p role="status" className="text-sm bg-emerald-50 border border-emerald-200 text-emerald-900 rounded p-3 mb-4">{msg}</p>}

      <div role="tablist" aria-label="Department page sections" className="flex flex-wrap gap-1 border-b border-gray-200 mb-5">
        {TABS.map(([k, label]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`px-4 py-2 text-sm font-semibold border-b-2 ${tab === k ? "border-teal-700 text-teal-800" : "border-transparent text-gray-500 hover:text-gray-800"}`}>{label}</button>)}
      </div>

      {tab === "overview" && (
        <form className="max-w-2xl space-y-4" onSubmit={e => { e.preventDefault(); call(base, { op: "saveProfile", profile }, "Saved", false); }}>
          <label className="block text-sm font-medium">Mission<span className="font-normal text-gray-500"> (one or two sentences)</span>
            <textarea rows={3} className={field} value={profile.mission} disabled={!can} onChange={e => setProfile({ ...profile, mission: e.target.value })} /></label>
          <label className="block text-sm font-medium">Services provided<span className="font-normal text-gray-500"> (what residents can count on this department for)</span>
            <textarea rows={7} className={field} value={profile.services} disabled={!can} onChange={e => setProfile({ ...profile, services: e.target.value })} /></label>
          <div className="grid sm:grid-cols-2 gap-4">
            {([["headName", "Department head"], ["headTitle", "Title"], ["contactEmail", "Public contact email"], ["contactPhone", "Public phone"], ["location", "Location / hours"]] as const).map(([k, l]) => (
              <label key={k} className="block text-sm font-medium">{l}<input className={field} value={profile[k]} disabled={!can} onChange={e => setProfile({ ...profile, [k]: e.target.value })} /></label>
            ))}
          </div>
          {can && <button disabled={busy || !dirty} className="px-4 py-2 text-sm font-semibold rounded bg-teal-700 text-white disabled:opacity-40">Save overview</button>}
        </form>
      )}

      {tab === "goals" && <GoalsTab ed={ed} can={can} call={(b, m) => call(base, b, m)} busy={busy} />}
      {tab === "measures" && <MeasuresTab ed={ed} can={can} call={(b, m) => call(base, b, m)} busy={busy} />}

      {tab === "preview" && (
        <div>
          <div className="rounded-lg border border-gray-200 bg-white p-4 mb-5 text-sm">
            <p className="font-semibold mb-1">Page completeness: {ed.completeness.done} of {ed.completeness.total} sections</p>
            {ed.completeness.missing.length > 0 ? <p className="text-gray-600">Still missing: {ed.completeness.missing.join(", ")}.</p> : <p className="text-emerald-800">Every section a department page should have is filled in.</p>}
            {!ed.publicModeOn && <p className="text-amber-900 mt-2">Department pages are not switched On for the public yet (Admin → Features), so even a published page isn&apos;t visible to residents.</p>}
            <div className="flex flex-wrap gap-2 mt-3">
              {mode === "staff" && can && <button disabled={busy} onClick={() => call(`${base}/publish`, { action: "request_review" }, "Sent. The Town Manager's office has been asked to review this page.")} className="px-3 py-2 text-sm font-semibold rounded bg-teal-700 text-white">{ed.status.reviewRequested ? "Remind the reviewer" : "Ask for review"}</button>}
              {mode === "admin" && <>
                <button disabled={busy} onClick={() => call(`${base}/publish`, { action: "publish" }, "Published. The public page now shows this version.")} className="px-3 py-2 text-sm font-semibold rounded bg-teal-700 text-white">{ed.status.isPublished ? "Publish changes" : "Publish page"}</button>
                {ed.status.isPublished && <button disabled={busy} onClick={() => call(`${base}/publish`, { action: "unpublish" }, "Unpublished.")} className="px-3 py-2 text-sm rounded border border-gray-300">Unpublish</button>}
                {ed.status.reviewRequested && <span className="text-sm text-blue-800 self-center">The department asked for review.</span>}
              </>}
              {ed.status.isPublished && mode === "admin" && <span className="text-xs text-gray-500 self-center">Public address: /…/departments/{ed.profile.slug}</span>}
            </div>
          </div>
          <p className="text-xs uppercase tracking-wide text-gray-500 mb-2">Preview of the working copy</p>
          <div className="rounded-lg border border-gray-200 bg-white p-5"><DepartmentView content={ed.preview} budget={[]} /></div>
        </div>
      )}
    </div>
  );
}

type Call = (b: Record<string, unknown>, m?: string) => Promise<boolean>;

function GoalsTab({ ed, can, call, busy }: { ed: Editor; can: boolean; call: Call; busy: boolean }) {
  const blank = { fiscalYear: ed.years[1] ?? ed.years[0], kind: "goal", title: "", description: "", townGoal: "", status: "planned" };
  const [form, setForm] = useState<typeof blank & { id?: string }>(blank);
  const editing = !!form.id;
  const submit = async (e: React.FormEvent) => { e.preventDefault(); if (await call({ op: editing ? "updateGoal" : "addGoal", id: form.id, goal: form }, editing ? "Updated" : "Added")) setForm({ ...blank, fiscalYear: form.fiscalYear, kind: form.kind }); };
  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <div>
        {!ed.goals.length && <p className="text-sm text-gray-500">No goals or accomplishments yet.</p>}
        <ul className="space-y-2">
          {ed.goals.map(g => (
            <li key={g.id} className="rounded-lg border border-gray-200 bg-white p-3 text-sm">
              <div className="flex justify-between gap-2"><span className="font-semibold">{g.title}</span><span className="text-xs text-gray-500 whitespace-nowrap">FY{g.fiscalYear} · {g.kind === "goal" ? "Goal" : "Accomplishment"} · {GOAL_STATUSES.find(s => s.key === g.status)?.label}</span></div>
              {g.description && <p className="text-gray-600 mt-1">{g.description}</p>}
              {g.townGoal && <p className="text-xs text-gray-500 mt-1">Supports: {g.townGoal}</p>}
              {can && <div className="mt-2 flex gap-3 text-xs"><button type="button" className="text-teal-800 underline" onClick={() => setForm({ ...g })}>Edit</button><button type="button" className="text-red-700 underline" onClick={() => confirm(`Delete "${g.title}"?`) && call({ op: "deleteGoal", id: g.id }, "Deleted")}>Delete</button></div>}
            </li>
          ))}
        </ul>
      </div>
      {can && (
        <form onSubmit={submit} className="rounded-lg border border-gray-200 bg-white p-4 space-y-3 h-fit">
          <h2 className="font-semibold">{editing ? "Edit" : "Add a goal or accomplishment"}</h2>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm">Type<select className={field} value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value })}>{GOAL_KINDS.map(k => <option key={k.key} value={k.key}>{k.label}</option>)}</select></label>
            <label className="text-sm">Fiscal year<select className={field} value={form.fiscalYear} onChange={e => setForm({ ...form, fiscalYear: e.target.value })}>{ed.years.map(y => <option key={y}>{y}</option>)}</select></label>
          </div>
          <label className="block text-sm">Title<input className={field} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} required /></label>
          <label className="block text-sm">Description<textarea rows={3} className={field} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm">Status<select className={field} value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>{GOAL_STATUSES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
            <label className="text-sm">Town goal it supports<input className={field} value={form.townGoal} onChange={e => setForm({ ...form, townGoal: e.target.value })} /></label>
          </div>
          <div className="flex gap-2"><button disabled={busy} className="px-3 py-2 text-sm font-semibold rounded bg-teal-700 text-white">{editing ? "Save changes" : "Add"}</button>{editing && <button type="button" className="px-3 py-2 text-sm rounded border border-gray-300" onClick={() => setForm(blank)}>Cancel</button>}</div>
        </form>
      )}
    </div>
  );
}

function MeasuresTab({ ed, can, call, busy }: { ed: Editor; can: boolean; call: Call; busy: boolean }) {
  const blank = { name: "", description: "", unit: "number", category: "workload", betterWhen: "up" };
  const [form, setForm] = useState(blank);
  const years = ed.years.slice(0, 6).reverse();
  const [vals, setVals] = useState<Record<string, Record<string, { actual: string; target: string }>>>({});
  useEffect(() => {
    setVals(Object.fromEntries(ed.measures.map(m => [m.id, Object.fromEntries(years.map(y => { const v = m.values.find(x => x.fiscalYear === y); return [y, { actual: v?.actual == null ? "" : String(v.actual), target: v?.target == null ? "" : String(v.target) }]; }))])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ed.measures]);
  const setV = (mid: string, y: string, k: "actual" | "target", v: string) => setVals(p => ({ ...p, [mid]: { ...p[mid], [y]: { ...p[mid]?.[y], [k]: v } } }));
  return (
    <div>
      <p className="text-sm text-gray-600 mb-4 max-w-3xl">Track a few measures that show what the department does and how well. Enter the actual result for each completed year and, if there is one, the target. The public page charts them and shows the trend.</p>
      <div className="space-y-5">
        {ed.measures.map(m => {
          const t = trend(m.values, m.betterWhen);
          return (
            <section key={m.id} className="rounded-lg border border-gray-200 bg-white p-4" aria-label={m.name}>
              <div className="flex justify-between gap-3"><h2 className="font-semibold">{m.name}</h2><span className="text-xs text-gray-500">{CATEGORIES.find(c => c.key === m.category)?.label} · {UNITS.find(u => u.key === m.unit)?.label}{t !== "unknown" ? ` · ${t}` : ""}</span></div>
              {m.description && <p className="text-sm text-gray-600">{m.description}</p>}
              <div className="overflow-x-auto mt-3"><table className="text-sm"><thead className="text-xs text-gray-600"><tr><th className="text-left pr-3"><span className="sr-only">Row</span></th>{years.map(y => <th key={y} scope="col" className="px-1 font-medium">FY{y}</th>)}</tr></thead>
                <tbody>{(["actual", "target"] as const).map(k => <tr key={k}><th scope="row" className="text-left pr-3 font-medium">{k === "actual" ? "Actual" : "Target"}</th>{years.map(y => <td key={y} className="px-1 py-1"><input aria-label={`${m.name} ${k} FY${y}`} className="w-24 border border-gray-300 rounded px-2 py-1 text-right disabled:bg-gray-50" disabled={!can} inputMode="decimal" value={vals[m.id]?.[y]?.[k] ?? ""} onChange={e => setV(m.id, y, k, e.target.value)} /></td>)}</tr>)}</tbody></table></div>
              {can && <div className="flex gap-3 mt-3 text-sm">
                <button type="button" disabled={busy} className="px-3 py-1.5 font-semibold rounded bg-teal-700 text-white" onClick={() => call({ op: "saveValues", measureId: m.id, values: years.map(y => ({ fiscalYear: y, ...vals[m.id]?.[y] })) }, `Saved ${m.name}`)}>Save values</button>
                <button type="button" className="text-red-700 underline" onClick={() => confirm(`Delete "${m.name}" and its history?`) && call({ op: "deleteMeasure", id: m.id }, "Deleted")}>Delete measure</button>
                <span className="text-xs text-gray-500 self-center">Latest: {formatValue(m.unit, [...m.values].reverse().find(v => v.actual !== null)?.actual)}</span>
              </div>}
            </section>
          );
        })}
      </div>
      {can && (
        <form className="rounded-lg border border-gray-200 bg-white p-4 mt-6 max-w-2xl grid sm:grid-cols-2 gap-3" onSubmit={async e => { e.preventDefault(); if (await call({ op: "addMeasure", measure: form }, "Measure added")) setForm(blank); }}>
          <h2 className="font-semibold sm:col-span-2">Add a performance measure</h2>
          <label className="text-sm sm:col-span-2">Name<input className={field} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. Potholes repaired within 5 days" required /></label>
          <label className="text-sm sm:col-span-2">What it shows<input className={field} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
          <label className="text-sm">Kind of measure<select className={field} value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>{CATEGORIES.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
          <label className="text-sm">Unit<select className={field} value={form.unit} onChange={e => setForm({ ...form, unit: e.target.value })}>{UNITS.map(u => <option key={u.key} value={u.key}>{u.label}</option>)}</select></label>
          <label className="text-sm">What is good?<select className={field} value={form.betterWhen} onChange={e => setForm({ ...form, betterWhen: e.target.value })}>{BETTER_WHEN.map(b => <option key={b.key} value={b.key}>{b.label}</option>)}</select></label>
          <div className="self-end"><button disabled={busy} className="px-3 py-2 text-sm font-semibold rounded bg-teal-700 text-white">Add measure</button></div>
        </form>
      )}
    </div>
  );
}
