import ExportButton from "@/components/portal/ExportButton";

interface FinancialPageHeaderProps {
  title: string;
  fiscalYear: string;
  itemCount?: number;
  itemLabel?: string;
  description: string;
  exportData?: Record<string, string>[];
  exportFilename?: string;
  breadcrumb?: string;
  meta?: string; // e.g. "4 fiscal years · $7.0M total"
}

export default function FinancialPageHeader({
  title,
  fiscalYear,
  itemCount,
  itemLabel = "line items",
  description,
  exportData,
  exportFilename,
  breadcrumb = "OpenBook / Financial Explorer",
  meta,
}: FinancialPageHeaderProps) {
  const subtitle = meta
    ? meta
    : itemCount !== undefined
    ? `FY${fiscalYear} published budget · ${itemCount.toLocaleString()} ${itemLabel}`
    : fiscalYear ? `FY${fiscalYear} · Published financial data` : "Financial data not yet published";

  return (
    <div className="ob-financial-hero">
      {/* Breadcrumb */}
      <p className="ob-eyebrow">
        {breadcrumb}
      </p>

      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div className="space-y-2">
          <h1
            className="text-4xl sm:text-5xl font-bold tracking-tight text-gray-900"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {title}
          </h1>
          <p className="ob-period">{subtitle}</p>
          <p className="text-base text-gray-600 max-w-xl leading-relaxed mt-1">
            {description}
          </p>
        </div>

        {exportData && exportFilename && (
          <div className="flex-shrink-0">
            <ExportButton data={exportData} filename={exportFilename} />
          </div>
        )}
      </div>
    </div>
  );
}
