import { NextResponse } from "next/server";
import { gateApi } from "@/lib/modules/server";
import { getActor } from "@/lib/capital/actor";
import type { BudgetActor } from "@/lib/budget/core";
import { DeptError, loadRoles } from "./service";

/** Runs a handler behind the Department pages switch and turns our errors into clean JSON. */
export async function deptGuarded(fn: (actor: BudgetActor) => Promise<Response>): Promise<Response> {
  try {
    const blocked = await gateApi("departments");
    if (blocked) return blocked;
    const actor = await getActor();
    if (!actor) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    return await fn(actor.kind === "staff" ? { ...actor, budgetRoles: await loadRoles(actor.id) } : actor);
  } catch (e) {
    if (e instanceof DeptError) return NextResponse.json({ error: e.message, details: e.details }, { status: e.status });
    console.error("Departments API error:", e);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
