import { NextResponse } from "next/server";
import { deptGuarded } from "@/lib/departments/http";
import { listDepartments } from "@/lib/departments/service";

export const dynamic = "force-dynamic";
export const GET = () => deptGuarded(async actor => NextResponse.json({ departments: await listDepartments(actor) }));
