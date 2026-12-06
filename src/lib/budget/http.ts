import { NextResponse } from "next/server";
import { gateApi } from "@/lib/modules/server";
import { getActor } from "@/lib/capital/actor";
import { prisma } from "@/lib/db";
import type { BudgetActor, BudgetRole } from "./core";
import { BudgetError } from "./service";

/** Runs a handler behind the Budget feature switch and turns our errors into clean JSON (never leaks internals). */
export async function budgetGuarded(fn: (actor: BudgetActor) => Promise<Response>): Promise<Response> {
  try {
    const blocked = await gateApi("budget");
    if (blocked) return blocked;
    const actor = await getActor();
    if (!actor) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
    let budgetActor: BudgetActor = actor;
    if (actor.kind === "staff") {
      const roles = await prisma.budgetDepartmentMember.findMany({ where: { staffUserId: actor.id }, select: { departmentId: true, role: true } });
      budgetActor = { ...actor, budgetRoles: Object.fromEntries(roles.map(r => [r.departmentId, r.role as BudgetRole])) };
    }
    return await fn(budgetActor);
  } catch (e) {
    if (e instanceof BudgetError) return NextResponse.json({ error: e.message, details: e.details }, { status: e.status });
    console.error("Budget API error:", e);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}

/** Budget guard plus the Personnel feature switch. */
export async function personnelGuarded(fn: (actor: BudgetActor) => Promise<Response>): Promise<Response> {
  return budgetGuarded(async actor => {
    const blocked = await gateApi("personnel", actor.townId);
    return blocked ?? fn(actor);
  });
}
