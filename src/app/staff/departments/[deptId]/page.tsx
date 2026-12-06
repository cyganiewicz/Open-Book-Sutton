"use client";
import { useParams } from "next/navigation";
import DepartmentEditor from "@/components/departments/DepartmentEditor";

export default function Page() {
  const { deptId } = useParams<{ deptId: string }>();
  return <DepartmentEditor deptId={deptId} mode="staff" />;
}
