import { FinancialTrend } from "@/components/portal/PublicStory";
import { CATEGORIES, GOAL_STATUSES, formatValue, trend, type Content } from "@/lib/departments/core";

type Measure = Content["measures"][number];
const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const TREND_TEXT: Record<string, string> = { improving: "Improving", declining: "Needs attention", steady: "Steady", unknown: "" };
const TREND_COLOR: Record<string, string> = { improving: "#047857", declining: "#b45309", steady: "#475569", unknown: "#475569" };

/** A small line chart as plain SVG so it renders on the server, prints well and needs no script. The data table below it is the accessible version. */
export function MeasureChart({ m }: { m: Measure }) {
  const pts = m.values.filter(v => v.actual !== null || v.target !== null);
  if (pts.length < 2) return null;
  const W = 520, H = 190, L = 56, R = 16, T = 14, B = 30;
  const all = pts.flatMap(p => [p.actual, p.target]).filter((v): v is number => v !== null);
  let lo = Math.min(...all), hi = Math.max(...all);
  if (lo === hi) { lo -= 1; hi += 1; }
  const pad = (hi - lo) * 0.12; lo = lo >= 0 && lo - pad < 0 ? 0 : lo - pad; hi += pad;
  const x = (i: number) => L + (i * (W - L - R)) / (pts.length - 1);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (H - T - B);
  const line = (k: "actual" | "target") => pts.map((p, i) => (p[k] === null ? null : `${x(i).toFixed(1)},${y(p[k] as number).toFixed(1)}`)).filter(Boolean).join(" ");
  const ticks = [lo, (lo + hi) / 2, hi];
  const desc = `${m.name} by fiscal year: ${pts.map(p => `FY${p.fiscalYear} ${formatValue(m.unit, p.actual)}`).join(", ")}.`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={desc} style={{ width: "100%", maxWidth: 560, height: "auto" }}>
      {ticks.map((t, i) => (<g key={i}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeWidth="1" /><text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#475569">{formatValue(m.unit, Math.round(t * 10) / 10)}</text></g>))}
      {pts.map((p, i) => <text key={p.fiscalYear} x={x(i)} y={H - 10} textAnchor="middle" fontSize="11" fill="#475569">FY{p.fiscalYear}</text>)}
      {pts.some(p => p.target !== null) && <polyline points={line("target")} fill="none" stroke="#94a3b8" strokeWidth="2" strokeDasharray="6 4" />}
      <polyline points={line("actual")} fill="none" stroke="#0f766e" strokeWidth="2.5" />
      {pts.map((p, i) => p.actual !== null && <circle key={p.fiscalYear} cx={x(i)} cy={y(p.actual)} r="4" fill="#0f766e" />)}
    </svg>
  );
}

export default function DepartmentView({ content: c, budget, publicMode = false }: { publicMode?: boolean; content: Content; budget: { fiscalYear: string; budget: number | null; actual: number | null }[] }) {
  const years = [...new Set(c.goals.map(g => g.fiscalYear))].sort().reverse();
  const section = publicMode ? "ob-department-section mb-10" : "mb-10";
  const h2 = "text-xl font-bold mb-3";
  return (
    <div>
      <header className={publicMode ? "ob-financial-hero mb-8" : "mb-8"}>{publicMode && <p className="ob-eyebrow">Public service profile</p>}
        <h1 className="text-3xl font-bold mb-2">{c.name}</h1>
        {c.mission && <p className="text-lg text-gray-700 max-w-3xl">{c.mission}</p>}
        {(c.headName || c.contactEmail || c.contactPhone || c.location) && (
          <dl className="mt-4 grid sm:grid-cols-2 gap-x-8 gap-y-1 text-sm max-w-2xl">
            {c.headName && <><dt className="text-gray-500">{c.headTitle || "Department head"}</dt><dd>{c.headName}</dd></>}
            {c.contactEmail && <><dt className="text-gray-500">Email</dt><dd><a className="underline" href={`mailto:${c.contactEmail}`}>{c.contactEmail}</a></dd></>}
            {c.contactPhone && <><dt className="text-gray-500">Phone</dt><dd>{c.contactPhone}</dd></>}
            {c.location && <><dt className="text-gray-500">Location / hours</dt><dd>{c.location}</dd></>}
          </dl>
        )}
      </header>

      {c.services && <section className={section} aria-labelledby="svc"><h2 id="svc" className={h2}>Services</h2><p className="whitespace-pre-line max-w-3xl">{c.services}</p></section>}

      {publicMode && budget.length > 0 && <FinancialTrend rows={budget.map(b=>({year:b.fiscalYear,budget:b.budget,actual:b.actual}))} title="Department funding over time" />}
      {budget.length > 0 && (
        <section className={section} aria-labelledby="bud"><h2 id="bud" className={h2}>Budget summary</h2>
          <div className="overflow-x-auto"><table className="text-sm min-w-[24rem]"><caption className="sr-only">Operating budget by fiscal year</caption>
            <thead><tr className="text-left text-gray-600"><th scope="col" className="pr-6 py-1">Fiscal year</th><th scope="col" className="pr-6 text-right">Budget</th><th scope="col" className="pr-6 text-right">Actual</th><th scope="col" className="text-right">Change in budget</th></tr></thead>
            <tbody>{[...budget].reverse().map((b, i, arr) => { const prev = arr[i + 1]; const ch = b.budget !== null && prev?.budget ? ((b.budget - prev.budget) / prev.budget) * 100 : null; return (
              <tr key={b.fiscalYear} className="border-t border-gray-100"><th scope="row" className="text-left font-medium pr-6 py-1">FY{b.fiscalYear}</th><td className="text-right pr-6">{b.budget === null ? "–" : money(b.budget)}</td><td className="text-right pr-6">{b.actual === null ? "–" : money(b.actual)}</td><td className="text-right">{ch === null ? "–" : `${ch > 0 ? "+" : ""}${ch.toFixed(1)}%`}</td></tr>); })}</tbody></table></div>
        </section>
      )}

      {c.staffing && (
        <section className={section} aria-labelledby="staff"><h2 id="staff" className={h2}>Staffing ({c.staffing.label})</h2>
          <div className="overflow-x-auto"><table className="text-sm min-w-[28rem]"><caption className="sr-only">Positions, full-time equivalents and annual pay rates</caption>
            <thead><tr className="text-left text-gray-600"><th scope="col" className="pr-6 py-1">Position</th><th scope="col" className="pr-6">Group</th><th scope="col" className="pr-6 text-right">FTE</th><th scope="col" className="pr-6 text-right">Annual rate (full time)</th><th scope="col" className="text-right">Budgeted cost</th></tr></thead>
            <tbody>{c.staffing.positions.map((p, i) => (<tr key={i} className="border-t border-gray-100"><th scope="row" className="text-left font-medium pr-6 py-1">{p.title}</th><td className="pr-6">{p.payGroup || "–"}</td><td className="text-right pr-6">{p.fte}</td><td className="text-right pr-6">{money(p.rate)}</td><td className="text-right">{money(p.fte * p.rate + p.otherPay)}</td></tr>))}</tbody>
            <tfoot><tr className="border-t-2 border-gray-300 font-semibold"><th scope="row" className="text-left py-1">Total</th><td /><td className="text-right pr-6">{Math.round(c.staffing.positions.reduce((t, p) => t + p.fte, 0) * 100) / 100}</td><td /><td className="text-right">{money(c.staffing.positions.reduce((t, p) => t + p.fte * p.rate + p.otherPay, 0))}</td></tr></tfoot></table></div>
        </section>
      )}

      {c.goals.length > 0 && (
        <section className={section} aria-labelledby="goals"><h2 id="goals" className={h2}>Goals and accomplishments</h2>
          {years.map(y => (
            <div key={y} className="mb-6"><h3 className="font-semibold mb-2">FY{y}</h3>
              {(["goal", "accomplishment"] as const).map(kind => { const list = c.goals.filter(g => g.fiscalYear === y && g.kind === kind); return list.length ? (
                <div key={kind} className="mb-3"><h4 className="text-sm uppercase tracking-wide text-gray-500 mb-1">{kind === "goal" ? "Goals" : "Accomplishments"}</h4>
                  <ul className="space-y-2">{list.map((g, i) => (<li key={i} className="text-sm"><span className="font-medium">{g.title}</span>{kind === "goal" && <span className="text-xs text-gray-500"> · {GOAL_STATUSES.find(s => s.key === g.status)?.label}</span>}{g.description && <p className="text-gray-700">{g.description}</p>}{g.townGoal && <p className="text-xs text-gray-500">Supports town goal: {g.townGoal}</p>}</li>))}</ul></div>) : null; })}
            </div>))}
        </section>
      )}

      {c.measures.length > 0 && (
        <section className={section} aria-labelledby="perf"><h2 id="perf" className={h2}>Performance measures</h2>
          <div className="grid lg:grid-cols-2 gap-6">
            {c.measures.map((m, i) => { const t = trend(m.values, m.betterWhen); const vals = m.values.filter(v => v.actual !== null || v.target !== null); return (
              <article key={i} className="rounded-lg border border-gray-200 p-4">
                <h3 className="font-semibold">{m.name}</h3>
                <p className="text-xs text-gray-500 mb-2">{CATEGORIES.find(k => k.key === m.category)?.label}{TREND_TEXT[t] && <> · <span style={{ color: TREND_COLOR[t], fontWeight: 600 }}>{TREND_TEXT[t]}</span></>}</p>
                {m.description && <p className="text-sm text-gray-700 mb-2">{m.description}</p>}
                <MeasureChart m={m} />
                {vals.length > 0 && <table className="text-xs mt-2"><caption className="sr-only">{m.name} data</caption><thead><tr className="text-left text-gray-600"><th scope="col" className="pr-4">Year</th><th scope="col" className="pr-4 text-right">Actual</th><th scope="col" className="text-right">Target</th></tr></thead>
                  <tbody>{vals.map(v => <tr key={v.fiscalYear}><th scope="row" className="text-left font-normal pr-4">FY{v.fiscalYear}</th><td className="text-right pr-4">{formatValue(m.unit, v.actual)}</td><td className="text-right">{formatValue(m.unit, v.target)}</td></tr>)}</tbody></table>}
              </article>); })}
          </div>
        </section>
      )}
    </div>
  );
}
