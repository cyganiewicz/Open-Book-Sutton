"use client";

import { Doughnut } from "react-chartjs-2";
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
} from "chart.js";
import type { ChartData } from "@/types";

ChartJS.register(ArcElement, Tooltip, Legend);

const COLORS = [
  "#087f6b", "#275d95", "#b77937", "#9a4160", "#6b55a2",
  "#0891b2", "#be185d", "#2563eb", "#65a30d", "#ea580c",
  "#6366f1", "#14b8a6", "#f59e0b", "#ef4444", "#8b5cf6",
];

export default function PieChart({
  data,
  title,
  townColor,
}: {
  data: ChartData;
  title?: string;
  townColor?: string;
}) {
  const colors = townColor
    ? [townColor, ...COLORS.filter((c) => c !== townColor)]
    : COLORS;

  const chartData = {
    labels: data.labels,
    datasets: [
      {
        data: data.values,
        backgroundColor: data.labels.map((_,i)=>colors[i%colors.length]),
        borderWidth: 2,
        borderColor: "#fff",
        hoverOffset: 4,
      },
    ],
  };

  const total = data.values.reduce((a, b) => a + b, 0);
  const summary = data.labels
    .map(
      (label, i) =>
        `${label}: $${data.values[i].toLocaleString()} (${(total ? (data.values[i] / total) * 100 : 0).toFixed(0)}%)`
    )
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
      {data.values.some(v=>v<0)||total<=0?<p className="text-sm">A proportion chart is not appropriate for these amounts. See exact values below.</p>:<div className="max-w-[280px] mx-auto">
        <Doughnut
          data={chartData}
          options={{
            responsive: true,
            maintainAspectRatio: true,
            cutout: "65%",
            animation: false,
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
                  label: (ctx) => {
                    const val = ctx.parsed;
                    const total = ctx.dataset.data.reduce(
                      (a: number, b: number) => a + b,
                      0
                    );
                    const pct = (total ? (val / total) * 100 : 0).toFixed(1);
                    return ` ${ctx.label}: $${val.toLocaleString()} (${pct}%)`;
                  },
                },
              },
            },
          }}
        />
      </div>}
      <details className="ob-data-details"><summary>View exact chart values</summary><div className="overflow-x-auto"><table><thead><tr><th scope="col">Category</th><th scope="col">Amount</th></tr></thead><tbody>{data.labels.map((label,i)=><tr key={i}><th scope="row">{label}</th><td>{data.values[i].toLocaleString("en-US",{style:"currency",currency:"USD"})}</td></tr>)}</tbody></table></div></details>
    </div>
  );
}
