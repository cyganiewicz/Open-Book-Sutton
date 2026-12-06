"use client";

import { useCallback, useEffect, useState } from "react";

interface Member { staffUserId: string; name: string; email: string; role: string }
interface Dept { id: string; name: string; members: Member[]; pending: { email: string; role: string }[] }
interface User { id: string; name: string; email: string }

export default function BudgetPeople() {
  const [depts, setDepts] = useState<Dept[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [pick, setPick] = useState<Record<string, { who: string; email: string; role: string }>>({});

  const load = useCallback(async () => {
    const r = await fetch("/api/budget/people"); const d = await r.json();
    if (!r.ok) { setError(d.error || "Could not load people."); return; }
    setDepts(d.departments); setUsers(d.users); setLoaded(true);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function post(body: Record<string, unknown>) {
    setBusy(true); setError(""); setNotice("");
    try {
      const r = await fetch("/api/budget/people", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json();
      if (!r.ok) { setError(d.error || "That didn't work."); return null; }
      await load(); return d.result ?? {};
    } finally { setBusy(false); }
  }

  async function add(dept: Dept) {
    const p = pick[dept.id] ?? { who: "", email: "", role: "preparer" };
    const res = await post({ action: "assign", departmentId: dept.id, role: p.role, ...(p.who && p.who !== "new" ? { staffUserId: p.who } : { email: p.email }) });
    if (!res) return;
    setPick(x => ({ ...x, [dept.id]: { who: "", email: "", role: p.role } }));
    setNotice(res.invited ? (res.emailSent ? `Invitation sent. ${p.email} will get access to ${dept.name} as soon as they create an account.` : `The invitation was saved but the email couldn't be sent (${res.emailError}). Send them this link yourself: ${res.joinUrl}`) : `${res.name} can now work on ${dept.name}'s budget. They've been emailed.`);
  }

  if (!loaded) return error ? <p role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-4 py-3">{error}</p> : <p className="text-sm text-gray-500">Loading…</p>;
  const noPreparer = depts.filter(d => !d.members.some(m => m.role === "preparer"));

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Who works on each budget</h1>
        <p className="text-sm text-gray-500 mt-1">Assign people to each department. This is separate from capital planning access.</p>
      </div>
      <div className="text-sm bg-blue-50 border border-blue-200 text-blue-900 rounded-lg px-4 py-3 space-y-1">
        <p><strong>Preparer</strong>: enters the request and submits it. <strong>Viewer</strong>: can see the request but not change it.</p>
        <p>Type an email address to invite someone new. They get an email, and the assignment applies as soon as they create their account.</p>
      </div>
      {error && <p role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-4 py-3">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 break-words">{notice}</p>}
      {noPreparer.length > 0 && <p className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-4 py-3">{noPreparer.length} of {depts.length} departments have no preparer yet: {noPreparer.map(d => d.name).join(", ")}.</p>}

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy} onClick={async () => { const r = await post({ action: "copyFromCapital" }); if (r) setNotice(r.added ? `Added ${r.added} capital department heads as budget preparers. Nobody was emailed.` : "Everyone who is a capital department head already has budget access."); }} className="px-3 py-1.5 rounded-lg text-sm border border-gray-300 text-gray-800">Make capital department heads preparers</button>
        <span className="text-xs text-gray-500">One click for a fast start. Existing budget roles are never changed.</span>
      </div>

      <ul className="space-y-3">
        {depts.map(d => {
          const p = pick[d.id] ?? { who: "", email: "", role: "preparer" };
          const set = (patch: Partial<typeof p>) => setPick(x => ({ ...x, [d.id]: { ...p, ...patch } }));
          const taken = new Set(d.members.map(m => m.staffUserId));
          return (
            <li key={d.id} className="bg-white border border-gray-200 rounded-xl p-4">
              <h2 className="font-semibold text-gray-900">{d.name}</h2>
              <ul className="mt-2 flex flex-wrap gap-2">
                {d.members.length === 0 && d.pending.length === 0 && <li className="text-sm text-gray-500">No one assigned.</li>}
                {d.members.map(m => (
                  <li key={m.staffUserId} className="inline-flex items-center gap-2 bg-gray-50 border border-gray-200 rounded-full pl-3 pr-1 py-1 text-sm">
                    <span>{m.name} <span className="text-gray-500">· {m.role === "viewer" ? "Viewer" : "Preparer"}</span></span>
                    <button type="button" aria-label={`Remove ${m.name} from ${d.name}`} disabled={busy} onClick={() => post({ action: "remove", departmentId: d.id, staffUserId: m.staffUserId })} className="w-6 h-6 rounded-full text-gray-500 hover:bg-gray-200">×</button>
                  </li>
                ))}
                {d.pending.map(x => <li key={x.email} className="inline-flex items-center bg-amber-50 border border-amber-200 rounded-full px-3 py-1 text-sm text-amber-900">{x.email} · {x.role === "viewer" ? "Viewer" : "Preparer"} · invited</li>)}
              </ul>
              <div className="mt-3 flex flex-wrap items-end gap-2">
                <label className="text-xs text-gray-600">Person
                  <select className="mt-1 block border border-gray-300 rounded-md px-2 py-1.5 text-sm" value={p.who} onChange={e => set({ who: e.target.value })}>
                    <option value="">Choose…</option>
                    {users.filter(u => !taken.has(u.id)).map(u => <option key={u.id} value={u.id}>{u.name} ({u.email})</option>)}
                    <option value="new">Someone new (enter email)…</option>
                  </select>
                </label>
                {p.who === "new" && <label className="text-xs text-gray-600">Email<input type="email" className="mt-1 block border border-gray-300 rounded-md px-2 py-1.5 text-sm" value={p.email} onChange={e => set({ email: e.target.value })} placeholder="name@suttonma.gov" /></label>}
                <label className="text-xs text-gray-600">Role
                  <select className="mt-1 block border border-gray-300 rounded-md px-2 py-1.5 text-sm" value={p.role} onChange={e => set({ role: e.target.value })}><option value="preparer">Preparer</option><option value="viewer">Viewer</option></select>
                </label>
                <button type="button" disabled={busy || !p.who || (p.who === "new" && !p.email.trim())} onClick={() => add(d)} className="px-3 py-1.5 rounded-lg text-sm font-medium bg-gray-900 text-white disabled:opacity-40">{p.who === "new" ? "Send invitation" : "Add"}</button>
              </div>
            </li>
          );
        })}
        {depts.length === 0 && <li className="text-sm text-gray-500">Start a budget cycle first. Departments appear here once their requests exist.</li>}
      </ul>
    </div>
  );
}
