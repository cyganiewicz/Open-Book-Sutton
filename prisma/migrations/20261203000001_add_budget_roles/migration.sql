-- Budget roles per department (Preparer / Viewer) and assignments carried on invitations. Additive only.
CREATE TABLE "BudgetDepartmentMember" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "departmentId" TEXT NOT NULL,
    "staffUserId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'preparer',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BudgetDepartmentMember_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "CapitalDepartment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "BudgetDepartmentMember_staffUserId_fkey" FOREIGN KEY ("staffUserId") REFERENCES "StaffUser" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "BudgetDepartmentMember_departmentId_staffUserId_key" ON "BudgetDepartmentMember"("departmentId", "staffUserId");
CREATE INDEX "BudgetDepartmentMember_staffUserId_idx" ON "BudgetDepartmentMember"("staffUserId");

ALTER TABLE "StaffInvite" ADD COLUMN "presets" TEXT NOT NULL DEFAULT '';
