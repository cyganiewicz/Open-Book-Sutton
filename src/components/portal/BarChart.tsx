"use client";

import { Bar } from "react-chartjs-2";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Tooltip,
  Legend,
} from "chart.js";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

const COLORS = [
  "#087f6b", "#275d95", "#b77937", "#9a4160", "#6b55a2",
  "#0891b2", "#be185d", "#2563eb", "#65a30d", "#ea580c",
];

interface BarChartProps {
  categories: string[];
  series: { label: string; data: number[] }[];
  title?: string;
  stacked?: boolean;
}

export default function BarChart({
  categories,
  series,
  title,
  stacked = false,
}: BarChartProps) {
  const chartData = {
    labels: categories,
    datasets: series.map((s, i) => ({
      label: s.label,
      data: s.data,
      backgroundColor: COLORS[i % COLORS.length],
      borderRadius: 5,
      maxBarThickness: 48,
    })),
  };

  const summary = series
    .map((s) => {
      const total = s.data.reduce((a, b) => a + b, 0);
      return `${s.label}: $${total.toLocaleString()} total`;
    })
    .join(", ");

  return (
    <div
      className="bg-white border border-gray-200 rounded-lg p-5 transition-colors duration-150 hover:border-gray-300"
      role="figure"
      aria-label={title ? `${title}. ${summary}` : summary}
    >
      {title && (
        <h3 className="text-sm font-display font-medium text-gray-700 mb-4">{title}</h3>
      )}
      <div className="w-full" style={{ aspectRatio: "16/10", minHeight: "200px" }}>
        <Bar
          data={chartData}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            scales: {
              x: {
                stacked,
                grid: { display: false },
                ticks: {
                  font: { size: 11, family: "Atkinson Hyperlegible" },
                },
              },
              y: {
                beginAtZero: true,
                stacked,
                grid: { color: "oklch(0.92 0.005 80)" },
                ticks: {
                  font: { size: 11, family: "Atkinson Hyperlegible" },
                  callback: (value) => {
                    const n = Number(value);
                    if (Math.abs(n) >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
                    if (Math.abs(n) >= 1_000) return `$${(n / 1_000).toFixed(0)}K`;
                    return `$${n}`;
                  },
                },
              },
            },
            plugins: {
              legend: {
                position: "bottom",
                labels: {
                  font: { size: 11, family: "Atkinson Hyperlegible" },
                  padding: 12,
                  usePointStyle: true,
                  pointStyleWidth: 8,
                },
              },
              tooltip: {
                backgroundColor: "rgba(23, 23, 23, 0.92)",
                titleFont: { family: "Atkinson Hyperlegible", size: 12 },
                bodyFont: { family: "Atkinson Hyperlegible", size: 12 },
                padding: 10,
                cornerRadius: 6,
                callbacks: {
                  label: (ctx) =>
                    ` ${ctx.dataset.label}: $${(ctx.parsed.y ?? 0).toLocaleString()}`,
                },
              },
            },
          }}
        />
      </div>
      <details className="ob-data-details"><summary>View exact chart values</summary><div className="overflow-x-auto"><table><thead><tr><th scope="col">Category</th>{series.map(s=><th key={s.label} scope="col">{s.label}</th>)}</tr></thead><tbody>{categories.map((c,i)=><tr key={i}><th scope="row">{c}</th>{series.map(s=><td key={s.label}>{s.data[i]==null?"Not published":s.data[i].toLocaleString("en-US",{style:"currency",currency:"USD"})}</td>)}</tr>)}</tbody></table></div></details>
    </div>
  );
}
