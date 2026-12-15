import Link from "next/link";
import { abbreviateCurrency, formatCurrency } from "@/lib/format";
import type { SiteText } from "@/lib/site-text";

interface TownData {
  name: string;
  slug: string;
  primaryColor: string;
  logoUrl?: string | null;
  heroImageUrl?: string | null;
  aboutText?: string | null;
  contactEmail?: string | null;
}

interface BudgetData {
  hasData: boolean;
  expYear: string;
  revYear: string;
  latestCapYear: string;
  totalExpenses: number;
  totalRevenues: number;
  totalCapital: number;
  balance: number;
  topFunctions: [string, number][];
  topRevenues: [string, number][];
  topCapDepts: [string, number][];
  lineItemCount: number;
  totalReserves: number;
  reserveYear: string;
  topReserveFunds: [string, number][];
}

function Breakdown({ items, total }: { items: [string, number][]; total: number }) {
  return <div className="ob-breakdown">{items.slice(0, 5).map(([name, value]) => <div key={name} className="ob-breakdown-row"><div><span>{name}</span><strong title={formatCurrency(value)}>{abbreviateCurrency(value)}</strong></div><div className="ob-track"><span style={{width: `${total > 0 ? Math.max(0, Math.min(100, value / total * 100)) : 0}%`}} /></div></div>)}</div>;
}

export default function HomepageClient({ town, data, siteText, budgetSectionBody, capitalLive = true, departmentsLive = false, checkbookLive = false, financeLinks = [] }: { town: TownData; data: BudgetData; siteText: SiteText; budgetSectionBody: string; capitalLive?: boolean; departmentsLive?: boolean; checkbookLive?: boolean; financeLinks?: {label:string;description:string;path:string}[] }) {
  const base = `/${town.slug}`;
  const tiles = [
    {label: "Operating budget", value: data.totalExpenses, year: data.expYear, href: "/expenses"},
    {label: "Budgeted revenue", value: data.totalRevenues, year: data.revYear, href: "/revenues"},
    ...(capitalLive ? [{label: "Capital investments", value: data.totalCapital, year: data.latestCapYear, href: "/capital"}] : []),
    {label: "Reserve funds", value: data.totalReserves, year: data.reserveYear, href: "/financial-health#reserves"},
  ];
  const links = [
    ["01", "Operating budget", "Explore spending by department, function and individual line item.", "/expenses"],
    ["02", "Revenue", "Understand the sources that fund municipal services.", "/revenues"],
    ...(capitalLive ? [["03", "Capital plan", "Explore long-term investments in infrastructure and equipment.", "/capital"]] : []),
    ["04", "Financial health", "Explore reserves, debt service and financial policies.", "/financial-health"],
    ...(checkbookLive ? [["05", "Open checkbook", "Explore published municipal payments.", "/checkbook"]] : []),
    ...(departmentsLive ? [["06", "Departments", "Explore departmental information and budgets.", "/departments"]] : []),
    ...financeLinks.map((m,i)=>[String(i+7).padStart(2,"0"),m.label,m.description,m.path]),
  ];
  return <div className="ob-home">
    <section className="ob-hero">
      <div className="ob-hero-copy"><p className="ob-eyebrow">Town of {town.name} / Financial transparency</p><h1>{siteText.heroHeadline} <em>{siteText.heroAccent}</em> {siteText.heroSuffix}</h1><p className="ob-intro">{town.aboutText || siteText.heroSubtext}</p><div className="flex flex-wrap gap-3"><Link className="ob-action" href={`${base}/expenses`}>{siteText.heroCtaPrimary} <span aria-hidden="true">↗</span></Link>{capitalLive && <Link className="ob-secondary" href={`${base}/capital`}>{siteText.heroCtaSecondary} →</Link>}</div></div>
      <div className="ob-hero-aside">{town.heroImageUrl && <img src={town.heroImageUrl} alt="" className="ob-hero-photo" />}<div className="ob-feature"><p className="ob-eyebrow">The operating budget {data.expYear ? ` / FY${data.expYear}` : ""}</p><div className="ob-big-number" title={data.hasData ? formatCurrency(data.totalExpenses) : undefined}>{data.hasData ? abbreviateCurrency(data.totalExpenses) : "Not available"}</div><p>{data.hasData ? `${data.lineItemCount.toLocaleString()} budget line items to explore` : "Budget data has not yet been published."}</p><Link href={`${base}/expenses`}>Explore the details →</Link></div></div>
    </section>
    <section aria-label="Financial snapshot" className="ob-snapshot">{tiles.map(t => <Link key={t.href} href={base+t.href} className="ob-stat"><span className="ob-stat-label">{t.label} <span aria-hidden="true">↗</span></span><strong title={t.year ? formatCurrency(t.value) : undefined}>{t.year ? abbreviateCurrency(t.value) : "—"}</strong><small>{t.year ? `Fiscal year ${t.year}` : "Data unavailable"}</small></Link>)}</section>
    <section className="ob-section"><div className="ob-section-heading"><div><p className="ob-eyebrow">01 / Explore the finances</p><h2>Find the information you need.</h2></div><p>Start with an overview or drill down into the details.</p></div><div className="ob-link-grid">{links.map(([number,title,desc,path]) => <Link key={path} href={base+path} className="ob-link-card"><span className="ob-index">{number}</span><span aria-hidden="true" className="ob-arrow">↗</span><h3>{title}</h3><p>{desc}</p></Link>)}</div></section>
    {data.hasData && <section className="ob-section"><div className="ob-section-heading"><div><p className="ob-eyebrow">02 / Budget composition</p><h2>{siteText.budgetSectionTitle}</h2></div><p>{budgetSectionBody}</p></div><div className="ob-analysis-grid"><article className="ob-panel"><p className="ob-eyebrow">FY{data.expYear}</p><h3>Where the money goes</h3><Breakdown items={data.topFunctions} total={data.totalExpenses}/><Link href={`${base}/expenses`}>All expenditures →</Link></article><article className="ob-panel"><p className="ob-eyebrow">FY{data.revYear || "—"}</p><h3>Where the money comes from</h3><Breakdown items={data.topRevenues} total={data.totalRevenues}/><Link href={`${base}/revenues`}>All revenue sources →</Link></article></div>{data.revYear && data.revYear === data.expYear && data.totalRevenues > 0 && <div className="ob-balance"><div><strong>Budget comparison · FY{data.expYear}</strong><p>Published budgeted revenue less published budgeted expenditures; not an audited fund balance.</p></div><strong className="tabular-nums">{formatCurrency(data.balance)}</strong></div>}</section>}
    {capitalLive && data.latestCapYear && <section className="ob-section ob-analysis-grid"><article className="ob-panel"><p className="ob-eyebrow">Capital / FY{data.latestCapYear}</p><h2>{siteText.capitalTitle}</h2><p>{siteText.capitalBody}</p><Link href={`${base}/capital`}>View capital plan →</Link></article><article className="ob-panel"><h3>Capital by department</h3><Breakdown items={data.topCapDepts} total={data.totalCapital}/></article></section>}
    {data.reserveYear && <section className="ob-section ob-panel"><p className="ob-eyebrow">Financial reserves / FY{data.reserveYear}</p><h2>Reserve funds</h2><Breakdown items={data.topReserveFunds} total={data.totalReserves}/><Link href={`${base}/financial-health#reserves`}>Explore reserves →</Link></section>}
    <section className="ob-section"><p className="ob-eyebrow">03 / Understand the process</p><h2>{siteText.followTitle}</h2><p>{siteText.followSubtext}</p><div className="ob-process">{[[siteText.followStep1Title,siteText.followStep1Body],[siteText.followStep2Title,siteText.followStep2Body],[siteText.followStep3Title,siteText.followStep3Body],[siteText.followStep4Title,siteText.followStep4Body]].map(([title,body],i)=><article key={i}><span className="ob-index">0{i+1}</span><h3>{title}</h3><p>{body}</p></article>)}</div></section>
    <section className="ob-section"><p className="ob-eyebrow">04 / Public resources</p><h2>{siteText.docsTitle}</h2><p>{siteText.docsSubtext}</p><div className="ob-link-grid">{[["Budget book","Read the detailed budget.","/budget-book"],["Financial documents","Browse published reports and documents.","/documents"],["Questions & answers","Find answers about municipal finances.","/faq"]].map(([title,desc,path])=><Link key={path} href={base+path} className="ob-link-card"><span className="ob-arrow" aria-hidden="true">↗</span><h3>{title}</h3><p>{desc}</p></Link>)}</div></section>
    {town.contactEmail && <section className="ob-balance"><div><strong>Have a question?</strong><p>Contact your municipality about its financial information.</p></div><a href={`mailto:${town.contactEmail}`}>{town.contactEmail}</a></section>}
  </div>;
}
