import { NextResponse } from "next/server";
import { deptGuarded } from "@/lib/departments/http";
import { publishAction } from "@/lib/departments/service";

export const dynamic = "force-dynamic";
export const POST = (req: Request, { params }: { params: Promise<{ deptId: string }> }) => deptGuarded(async actor => {
  const body = await req.json().catch(() => ({}));
  return NextResponse.json(await publishAction(actor, (await params).deptId, String(body.action ?? "")));
});
