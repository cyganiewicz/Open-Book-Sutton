import { NextResponse } from "next/server";
import { personnelGuarded } from "@/lib/budget/http";
import { getPositions, savePositions } from "@/lib/personnel/service";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const GET = (_req: Request, { params }: Ctx) => personnelGuarded(async actor => NextResponse.json(await getPositions(actor, (await params).id)));
export const PATCH = (req: Request, { params }: Ctx) => personnelGuarded(async actor => {
  const body = await req.json().catch(() => ({}));
  return NextResponse.json(await savePositions(actor, (await params).id, body.positions));
});
