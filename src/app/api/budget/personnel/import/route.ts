import { NextResponse } from "next/server";
import { personnelGuarded } from "@/lib/budget/http";
import { importPositions } from "@/lib/personnel/service";

export const dynamic = "force-dynamic";
export const POST = (req: Request) => personnelGuarded(async actor => NextResponse.json(await importPositions(actor, await req.json().catch(() => ({})))));
