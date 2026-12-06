import { NextResponse } from "next/server";
import { gateApi } from "@/lib/modules/server";
import { getActor } from "@/lib/capital/actor";
import type { Actor } from "@/lib/capital/permissions";
import { BudgetError } from "./service";

/** Runs a handler behind the Budget feature switch and turns our errors into clean JSON (never leaks internals). */
export async function budgetGuarded(fn: (actor: Actor) => Promise<Response>): Promise<Response> {
  try {
    const blocked = await gateApi("budget");
    if (blocked) return blocked;
    const actor = await getActor();
    if (!actor) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    return await fn(actor);
  } catch (e) {
    if (e instanceof BudgetError) return NextResponse.json({ error: e.message, details: e.details }, { status: e.status });
    console.error("Budget API error:", e);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
