"use client";
import { useParams } from "next/navigation";
import BudgetWorkspace from "@/components/budget/BudgetWorkspace";

export default function AdminBudgetReviewPage() {
  const { id } = useParams<{ id: string }>();
  return <BudgetWorkspace id={id} mode="admin" />;
}
