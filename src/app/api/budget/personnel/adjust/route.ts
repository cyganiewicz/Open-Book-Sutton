import { NextResponse } from "next/server";
import { personnelGuarded } from "@/lib/budget/http";
import { applyAdjustment } from "@/lib/personnel/service";

export const dynamic = "force-dynamic";
export const POST = (req: Request) => personnelGuarded(async actor => NextResponse.json(await applyAdjustment(actor, await req.json().catch(() => ({})))));
