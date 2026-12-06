import { NextResponse } from "next/server";
import { budgetGuarded } from "@/lib/budget/http";
import { assign, copyFromCapital, listPeople, unassign } from "@/lib/budget/people";

export const dynamic = "force-dynamic";

export const GET = () => budgetGuarded(async actor => NextResponse.json(await listPeople(actor)));

export const POST = (req: Request) => budgetGuarded(async actor => {
  const body = await req.json().catch(() => ({}));
  if (body.action === "assign") return NextResponse.json({ result: await assign(actor, body, req) });
  if (body.action === "remove") { await unassign(actor, String(body.departmentId), String(body.staffUserId)); return NextResponse.json({ ok: true }); }
  if (body.action === "copyFromCapital") return NextResponse.json({ result: await copyFromCapital(actor) });
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
});
