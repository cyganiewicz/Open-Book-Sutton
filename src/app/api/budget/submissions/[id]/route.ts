import { NextResponse } from "next/server";
import { budgetGuarded } from "@/lib/budget/http";
import { getSubmission, saveSubmission } from "@/lib/budget/service";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const GET = (_req: Request, { params }: Ctx) => budgetGuarded(async actor => NextResponse.json(await getSubmission(actor, (await params).id)));
export const PATCH = (req: Request, { params }: Ctx) => budgetGuarded(async actor => {
  const body = await req.json().catch(() => ({}));
  return NextResponse.json(await saveSubmission(actor, (await params).id, body));
});
