"use client";
import Link from "next/link";
import BudgetPeople from "@/components/budget/BudgetPeople";

export default function BudgetPeoplePage() {
  return (
    <div className="space-y-4">
      <Link href="/admin/budget" className="text-sm text-blue-600 hover:underline">← Budget requests</Link>
      <BudgetPeople />
    </div>
  );
}
