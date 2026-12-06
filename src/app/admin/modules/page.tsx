"use client";

import { useEffect, useState } from "react";
import HelpBox from "@/components/admin/HelpBox";

interface Mod { key: string; label: string; description: string; defaultMode: string }
interface Mode { key: string; label: string; help: string }

export default function ModulesPage() {
  const [mods, setMods] = useState<Mod[]>([]);
  const [modes, setModes] = useState<Mode[]>([]);
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    fetch("/api/admin/modules").then(async r => {
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not load features.");
      setMods(d.modules); setModes(d.modes); setSaved(d.settings); setDraft(d.settings);
    }).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, []);

  const dirty = mods.some(m => draft[m.key] !== saved[m.key]);

  async function save() {
    setSaving(true); setError(""); setNotice("");
    try {
      const r = await fetch("/api/admin/modules", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ changes: draft }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Could not save.");
      setSaved(d.settings); setDraft(d.settings); setNotice("Saved. The menus and pages update right away.");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not save."); }
    finally { setSaving(false); }
  }

  if (loading) return <p className="text-sm text-gray-500">Loading…</p>;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Features</h1>
        <p className="text-sm text-gray-500 mt-1">Choose which parts of OpenBook are live. New features arrive switched <strong>Off</strong>, so nothing changes for residents or staff until you decide.</p>
      </div>

      <HelpBox title="How the three settings work">
        <ul className="list-disc pl-5 space-y-1">
          {modes.map(m => <li key={m.key}><strong>{m.label}.</strong> {m.help}</li>)}
        </ul>
        <p className="mt-2">Use <strong>Admins only</strong> to try a new feature with real data while you are signed in. Residents and department staff will not see it.</p>
      </HelpBox>

      {error && <p role="alert" className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg px-4 py-3">{error}</p>}
      {notice && <p role="status" className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">{notice}</p>}

      <ul className="space-y-3">
        {mods.map(m => (
          <li key={m.key}>
            <fieldset className="bg-white border border-gray-200 rounded-2xl p-5">
              <legend className="sr-only">{m.label}</legend>
              <h2 className="font-semibold text-gray-900">{m.label}</h2>
              <p className="text-sm text-gray-600 mt-0.5">{m.description}</p>
              <div className="mt-3 inline-flex rounded-lg border border-gray-300 overflow-hidden" role="radiogroup" aria-label={`${m.label} setting`}>
                {modes.map(mode => {
                  const on = draft[m.key] === mode.key;
                  return (
                    <label key={mode.key} className={`px-4 py-2 text-sm cursor-pointer border-r last:border-r-0 border-gray-300 ${on ? "bg-gray-900 text-white" : "bg-white text-gray-700 hover:bg-gray-50"}`}>
                      <input type="radio" className="sr-only" name={m.key} value={mode.key} checked={on} onChange={() => setDraft(d => ({ ...d, [m.key]: mode.key }))} />
                      {mode.label}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </li>
        ))}
      </ul>

      <div className="flex items-center gap-3">
        <button type="button" onClick={save} disabled={!dirty || saving} className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 text-white disabled:opacity-40">{saving ? "Saving…" : "Save changes"}</button>
        {dirty && <span className="text-sm text-gray-500">You have unsaved changes.</span>}
      </div>
    </div>
  );
}
