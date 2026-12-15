"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect, useRef } from "react";

interface PortalHeaderProps {
  townName: string;
  townSlug: string;
  primaryColor: string;
  logoUrl?: string | null;
  /** Nav paths to leave out, e.g. ["/capital"] when that feature switch is not On for the public. */
  hiddenPaths?: string[];
}

const PRIMARY_LABELS = ["Overview", "Operating budget", "Revenue & taxes", "Capital investments", "Financial health", "Financial outlook"];
import { TRANSPARENCY } from "@/lib/transparency";
const NAV_ITEMS = [
  ...TRANSPARENCY.filter(m=>m.key==="outlook").map(m=>({label:m.label,path:`/finance/${m.key}`})),
  { label: "Overview", path: "" },
  { label: "Operating budget", path: "/expenses" },
  { label: "Revenue & taxes", path: "/revenues" },
  { label: "Capital investments", path: "/capital" },
  { label: "Financial health", path: "/financial-health" },
  { label: "Open checkbook", path: "/checkbook" },
  { label: "Departments", path: "/departments" },
  { label: "Documents", path: "/documents" },
  { label: "Budget Book", path: "/budget-book" },
  { label: "FAQ", path: "/faq" },
];

const PRIMARY = (hidden: string[]) => NAV_ITEMS.filter(i => PRIMARY_LABELS.includes(i.label) && !hidden.includes(i.path)).sort((a,b)=>PRIMARY_LABELS.indexOf(a.label)-PRIMARY_LABELS.indexOf(b.label));
const MORE = (hidden: string[]) => NAV_ITEMS.filter(i => !PRIMARY_LABELS.includes(i.label) && !hidden.includes(i.path));

export default function PortalHeader({
  townName,
  townSlug,
  primaryColor,
  logoUrl,
  hiddenPaths = [],
}: PortalHeaderProps) {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setMoreOpen(false); }, [pathname]);
  useEffect(() => {
    const onDown = (e: MouseEvent) => { if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMoreOpen(false); };
    document.addEventListener("mousedown", onDown); document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, []);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const isActive = (path: string) => {
    const fullPath = `/${townSlug}${path}`;
    if (path === "") return pathname === `/${townSlug}`;
    return pathname.startsWith(fullPath);
  };

  const isOverview = false; // consistent light navigation across public pages

  return (
    <>
      <header
        className={`ob-public-header sticky top-0 z-50 transition-all duration-300 ${
          scrolled || !isOverview
            ? "bg-white/95 backdrop-blur-md border-b border-gray-200 shadow-sm"
            : "border-b border-white/10"
        }`}
        style={!scrolled && isOverview ? { backgroundColor: "#1B3A2D" } : {}}
        role="banner"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between h-20">
            {/* Brand */}
            <Link
              href={`/${townSlug}`}
              className="flex items-center gap-3 shrink-0 group"
              aria-label={`OpenBook ${townName} home`}
            >
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={`${townName} seal`}
                  className="h-9 w-9 object-contain rounded-full"
                />
              ) : (
                <div className="h-9 w-9 rounded-full flex items-center justify-center"
                  style={{ backgroundColor: primaryColor }}>
                  <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21" />
                  </svg>
                </div>
              )}
              <div className="leading-tight">
                <p className={`font-bold text-sm tracking-tight transition-colors ${
                  scrolled || !isOverview ? "text-gray-900" : "text-white"
                }`}>OpenBook</p>
                <p className={`text-xs font-medium tracking-wider uppercase transition-colors ${
                  scrolled || !isOverview ? "text-gray-400" : "text-white/60"
                }`} style={{ fontSize: "0.6rem", letterSpacing: "0.12em" }}>{townName} · Public finance</p>
              </div>
            </Link>

            {/* Desktop nav */}
            <nav className="hidden xl:flex items-center gap-0.5" aria-label="Main navigation">
              {PRIMARY(hiddenPaths).map((item) => (
                <Link
                  key={item.label}
                  href={`/${townSlug}${item.path}`}
                  className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all duration-150 ${
                    isActive(item.path)
                      ? scrolled || !isOverview
                        ? "text-white"
                        : "bg-white/20 text-white"
                      : scrolled || !isOverview
                        ? "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
                        : "text-white/80 hover:text-white hover:bg-white/10"
                  }`}
                  style={isActive(item.path) && (scrolled || !isOverview) ? { backgroundColor: primaryColor } : {}}
                  aria-current={isActive(item.path) ? "page" : undefined}
                >
                  {item.label}
                </Link>
              ))}
              <div className="relative" ref={moreRef}>
                {(() => {
                  const moreActive = MORE(hiddenPaths).some(i => isActive(i.path));
                  return (
                    <button
                      type="button"
                      aria-haspopup="menu"
                      aria-expanded={moreOpen}
                      onClick={() => setMoreOpen(o => !o)}
                      className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all duration-150 ${
                        moreActive
                          ? scrolled || !isOverview ? "text-white" : "bg-white/20 text-white"
                          : scrolled || !isOverview ? "text-gray-600 hover:text-gray-900 hover:bg-gray-100" : "text-white/80 hover:text-white hover:bg-white/10"
                      }`}
                      style={moreActive && (scrolled || !isOverview) ? { backgroundColor: primaryColor } : {}}
                    >
                      More <span aria-hidden="true" className="text-[10px]">▾</span>
                    </button>
                  );
                })()}
                {moreOpen && (
                  <div role="menu" className="absolute right-0 mt-1 w-48 rounded-lg border border-gray-200 bg-white shadow-lg py-1 z-50">
                    {MORE(hiddenPaths).map(item => (
                      <Link key={item.label} href={`/${townSlug}${item.path}`} role="menuitem"
                        className={`block px-4 py-2 text-sm ${isActive(item.path) ? "bg-gray-100 font-semibold text-gray-900" : "text-gray-700 hover:bg-gray-50"}`}
                        aria-current={isActive(item.path) ? "page" : undefined}>
                        {item.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </nav>

            {/* Mobile hamburger */}
            <button
              onClick={() => setMobileOpen(o => !o)}
              className={`xl:hidden p-2 rounded-md transition-colors ${
                scrolled || !isOverview
                  ? "text-gray-600 hover:bg-gray-100"
                  : "text-white hover:bg-white/10"
              }`}
              aria-label="Toggle navigation"
              aria-expanded={mobileOpen}
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                {mobileOpen
                  ? <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  : <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
                }
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile nav drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 xl:hidden" onClick={() => setMobileOpen(false)}>
          <div className="absolute inset-0 bg-black/20" />
          <nav
            className="absolute top-0 right-0 h-full overflow-y-auto w-72 bg-white shadow-xl flex flex-col pt-20 px-4"
            onClick={e => e.stopPropagation()}
            aria-label="Mobile navigation"
          >
            <button
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-600"
              aria-label="Close navigation"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <div className="flex items-center gap-2 mb-6 pb-4 border-b border-gray-100">
              {logoUrl && <img src={logoUrl} alt="" className="h-8 w-8 object-contain rounded-full" />}
              <div>
                <p className="font-bold text-sm text-gray-900">{townName}</p>
                <p className="text-xs text-gray-400 uppercase tracking-wider" style={{ fontSize: "0.6rem" }}>{townName} · Public finance</p>
              </div>
            </div>
            {[...PRIMARY(hiddenPaths),...MORE(hiddenPaths)].map((item) => (
              <Link
                key={item.label}
                href={`/${townSlug}${item.path}`}
                onClick={() => setMobileOpen(false)}
                className={`px-3 py-2.5 rounded-lg text-sm font-medium mb-1 transition-colors ${
                  isActive(item.path)
                    ? "text-white"
                    : "text-gray-700 hover:bg-gray-50"
                }`}
                style={isActive(item.path) ? { backgroundColor: primaryColor } : {}}
                aria-current={isActive(item.path) ? "page" : undefined}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </>
  );
}
