"use client";

import { useEffect, useState } from "react";
import BudgetEditor from "./BudgetEditor";
import PositionsPanel from "./PositionsPanel";

/** The budget request page: account lines, plus a Positions tab when Personnel budgeting is switched on. */
export default function BudgetWorkspace({ id, mode }: { id: string; mode: "admin" | "staff" }) {
  const [personnel, setPersonnel] = useState(false);
  const [tab, setTab] = useState<"lines" | "positions">("lines");
  useEffect(() => {
    fetch(`/api/budget/submissions/${id}`, { cache: "no-store" }).then(r => r.json()).then(d => setPersonnel(!!d.personnelEnabled)).catch(() => {});
  }, [id]);
  if (!personnel) return <BudgetEditor id={id} mode={mode} />;
  const tabBtn = (key: "lines" | "positions", label: string) => (
    <button type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
      className={`px-4 py-2 text-sm font-semibold border-b-2 ${tab === key ? "border-teal-700 text-teal-800" : "border-transparent text-gray-500 hover:text-gray-800"}`}>{label}</button>
  );
  return (
    <div>
      <div role="tablist" aria-label="Budget request sections" className="flex gap-2 border-b border-gray-200 mb-5">
        {tabBtn("lines", "Account lines")}{tabBtn("positions", "Positions & staffing")}
      </div>
      {/* both stay mounted so unsaved typing is never lost when switching tabs */}
      <div hidden={tab !== "lines"}><BudgetEditor id={id} mode={mode} /></div>
      <div hidden={tab !== "positions"}><PositionsPanel id={id} mode={mode} /></div>
    </div>
  );
}
