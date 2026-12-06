import { NextResponse } from "next/server";
import { deptGuarded } from "@/lib/departments/http";
import { getEditor, mutate } from "@/lib/departments/service";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ deptId: string }> };

export const GET = (_req: Request, { params }: Ctx) => deptGuarded(async actor => NextResponse.json(await getEditor(actor, (await params).deptId)));
export const POST = (req: Request, { params }: Ctx) => deptGuarded(async actor => NextResponse.json(await mutate(actor, (await params).deptId, await req.json().catch(() => ({})))));
