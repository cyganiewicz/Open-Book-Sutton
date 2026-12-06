import { NextResponse } from "next/server";
import { budgetGuarded } from "@/lib/budget/http";
import { act, type BudgetAction } from "@/lib/budget/service";

export const dynamic = "force-dynamic";

export const POST = (req: Request, { params }: { params: Promise<{ id: string }> }) => budgetGuarded(async actor => {
  const body = await req.json().catch(() => ({}));
  return NextResponse.json(await act(actor, (await params).id, body.action as BudgetAction, body.note));
});
