-- Budget development: cycles, department submissions, account lines. Additive only.
CREATE TABLE "BudgetCycle" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "townId" TEXT NOT NULL,
    "fiscalYear" TEXT NOT NULL,
    "baselineYear" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "deadline" TEXT,
    "instructions" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BudgetCycle_townId_fkey" FOREIGN KEY ("townId") REFERENCES "Town" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "BudgetCycle_townId_fiscalYear_key" ON "BudgetCycle"("townId", "fiscalYear");

CREATE TABLE "BudgetSubmission" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cycleId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "narrative" TEXT NOT NULL DEFAULT '',
    "adminNote" TEXT NOT NULL DEFAULT '',
    "submittedAt" DATETIME,
    "submittedBy" TEXT,
    "updatedAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BudgetSubmission_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "BudgetCycle" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "BudgetSubmission_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "CapitalDepartment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "BudgetSubmission_cycleId_departmentId_key" ON "BudgetSubmission"("cycleId", "departmentId");
CREATE INDEX "BudgetSubmission_departmentId_idx" ON "BudgetSubmission"("departmentId");

CREATE TABLE "BudgetLine" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "submissionId" TEXT NOT NULL,
    "accountNumber" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "baselineAmount" REAL NOT NULL DEFAULT 0,
    "requestedAmount" REAL NOT NULL DEFAULT 0,
    "recommendedAmount" REAL,
    "justification" TEXT NOT NULL DEFAULT '',
    "isNew" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "BudgetLine_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "BudgetSubmission" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "BudgetLine_submissionId_idx" ON "BudgetLine"("submissionId");
