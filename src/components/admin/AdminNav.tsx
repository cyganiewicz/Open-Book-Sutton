"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

interface Item { href: string; label: string }
interface Group { label: string; items: Item[] }
type Entry = Item | Group;
const isGroup = (e: Entry): e is Group => "items" in e;

// One short row instead of fifteen links: things you use daily are top-level, the rest are grouped.
const ALL_ENTRIES: Entry[] = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/budget", label: "Budget development" },
  { href: "/admin/budget/personnel", label: "Personnel planning" },
  { href: "/admin/capital", label: "Capital planning" },
  { href: "/admin/checkbook", label: "Checkbook review" },
  { href: "/admin/departments", label: "Departments" },
  { label: "Budget data", items: [
    { href: "/admin/upload", label: "Upload" }, { href: "/admin/data", label: "Data" },
    { href: "/admin/account-codes", label: "Account codes" }, { href: "/admin/tooltips", label: "Tooltips" },
  ] },
  { label: "Financial planning", items: [
    { href: "/admin/finance/debt", label: "Debt management" },
    { href: "/admin/finance/revenue", label: "Revenue development" },
    { href: "/admin/finance/reserves", label: "Reserves & funds" },
    { href: "/admin/finance/forecasts", label: "Financial forecasting" },
    { href: "/admin/finance/policies", label: "Financial policies" },
    { href: "/admin/finance/calendar", label: "Budget calendar" },
    { href: "/admin/finance/taxes", label: "Tax rate history" },
  ] },
  { label: "Public reporting", items: [
    { href: "/admin/finance/publish", label: "Publication center" }, { href: "/admin/links", label: "Links" }, { href: "/admin/documents", label: "Financial documents" }, { href: "/admin/faqs", label: "FAQs" },
  ] },
  { label: "People", items: [
    { href: "/admin/users", label: "Users & invitations" }, { href: "/admin/email", label: "Email" }, { href: "/admin/requests", label: "Old capital requests" },
  ] },
  { label: "Configuration", items: [
    { href: "/admin/setup", label: "Settings" }, { href: "/admin/modules", label: "Features" }, { href: "/admin/transfer", label: "Transfer" },
  ] },
];

export default function AdminNav({ previewHref, hiddenHrefs = [], flagged = [] }: { previewHref: string | null; hiddenHrefs?: string[]; flagged?: string[] }) {
  // Feature switches: drop menu items for modules that are Off, and tag ones that are Admins-only
  const ENTRIES = ALL_ENTRIES.filter(e => isGroup(e) || !hiddenHrefs.includes(e.href));
  const tag = (href: string) => (flagged.includes(href) ? " (admins only)" : "");
  const pathname = usePathname();
  const [mobile, setMobile] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => { setMobile(false); }, [pathname]);
  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setMobile(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMobile(false); };
    document.addEventListener("mousedown", onDown); document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, []);

  const active = (href: string) => pathname === href || (href !== "/admin" && pathname.startsWith(href + "/") && !(href === "/admin/budget" && pathname.startsWith("/admin/budget/personnel")));
  const linkCls = (on: boolean) => `px-3 py-1.5 rounded-md text-sm whitespace-nowrap transition-colors ${on ? "bg-gray-900 text-white" : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"}`;

  return (
    <div ref={ref} className="ob-admin-nav flex items-center gap-1">
      <nav className="ob-admin-sidebar hidden lg:flex flex-col" aria-label="Admin navigation">
        <p className="ob-nav-heading">Planning & operations</p>
        {ENTRIES.map(e => isGroup(e) ? (
          <div key={e.label} className="ob-nav-group">
            <p className="ob-nav-heading">{e.label}</p>
            {e.items.map(i => <Link key={i.href} href={i.href} className={linkCls(active(i.href))} aria-current={active(i.href) ? "page" : undefined}>{i.label}</Link>)}
          </div>
        ) : <Link key={e.href} href={e.href} className={linkCls(active(e.href))} aria-current={active(e.href) ? "page" : undefined}>{e.label}{tag(e.href)}</Link>)}
        {previewHref && <a href={previewHref} target="_blank" rel="noopener noreferrer" className="ob-preview-link">View public site ↗</a>}
      </nav>

      <button type="button" className="lg:hidden px-3 py-1.5 rounded-md text-sm border border-gray-300 text-gray-700" aria-expanded={mobile} aria-controls="admin-mobile-nav" onClick={() => setMobile(m => !m)}>{mobile ? "Close" : "Menu"}</button>
      {mobile && (
        <nav id="admin-mobile-nav" aria-label="Admin navigation" className="lg:hidden absolute left-0 right-0 top-full bg-white border-b border-gray-200 shadow-md px-4 py-3 z-50 max-h-[75vh] overflow-y-auto">
          {ENTRIES.map(e => isGroup(e) ? (
            <div key={e.label} className="py-1">
              <p className="px-3 pt-2 text-xs font-semibold uppercase tracking-wide text-gray-400">{e.label}</p>
              {e.items.map(i => <Link key={i.href} href={i.href} className={`block ${linkCls(active(i.href))}`}>{i.label}</Link>)}
            </div>
          ) : <Link key={e.href} href={e.href} className={`block ${linkCls(active(e.href))}`}>{e.label}{tag(e.href)}</Link>)}
          {previewHref && <a href={previewHref} target="_blank" rel="noopener noreferrer" className="block px-3 py-2 text-sm font-medium text-blue-600">Preview site ↗</a>}
        </nav>
      )}
    </div>
  );
}
