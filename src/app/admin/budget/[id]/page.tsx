"use client";
import { useParams } from "next/navigation";
import BudgetEditor from "@/components/budget/BudgetEditor";

export default function AdminBudgetReviewPage() {
  const { id } = useParams<{ id: string }>();
  return <BudgetEditor id={id} mode="admin" />;
}
