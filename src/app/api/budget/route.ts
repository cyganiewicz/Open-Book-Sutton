import { NextResponse } from "next/server";
import { budgetGuarded } from "@/lib/budget/http";
import { announceCycle, createCycle, overview, seedCycle, updateCycle } from "@/lib/budget/service";

export const dynamic = "force-dynamic";

export const GET = (req: Request) => budgetGuarded(async actor => NextResponse.json(await overview(actor, new URL(req.url).searchParams.get("cycleId") || undefined)));

// Administrators: start a cycle, change its deadline/status, or add departments found in the baseline budget
export const POST = (req: Request) => budgetGuarded(async actor => {
  const body = await req.json().catch(() => ({}));
  if (body.action === "createCycle") return NextResponse.json({ result: await createCycle(actor, body) });
  if (body.action === "updateCycle") { await updateCycle(actor, String(body.cycleId), body); return NextResponse.json({ ok: true }); }
  if (body.action === "seed") return NextResponse.json({ result: await seedCycle(actor, String(body.cycleId)) });
  if (body.action === "announce") return NextResponse.json({ result: await announceCycle(actor, String(body.cycleId), body.note) });
  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
});
