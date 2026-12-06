-- Department pages (profiles, goals, performance measures) and position-level personnel budgeting. Additive only.
CREATE TABLE "DepartmentProfile" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "townId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "mission" TEXT NOT NULL DEFAULT '',
    "services" TEXT NOT NULL DEFAULT '',
    "headName" TEXT NOT NULL DEFAULT '',
    "headTitle" TEXT NOT NULL DEFAULT '',
    "contactEmail" TEXT NOT NULL DEFAULT '',
    "contactPhone" TEXT NOT NULL DEFAULT '',
    "location" TEXT NOT NULL DEFAULT '',
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "snapshot" TEXT NOT NULL DEFAULT '',
    "publishedAt" DATETIME,
    "publishedBy" TEXT,
    "reviewRequestedAt" DATETIME,
    "updatedBy" TEXT,
    "updatedAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "DepartmentProfile_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "CapitalDepartment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "DepartmentProfile_departmentId_key" ON "DepartmentProfile"("departmentId");
CREATE UNIQUE INDEX "DepartmentProfile_townId_slug_key" ON "DepartmentProfile"("townId", "slug");

CREATE TABLE "DepartmentGoal" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "departmentId" TEXT NOT NULL,
    "fiscalYear" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'goal',
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "townGoal" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'planned',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "DepartmentGoal_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "CapitalDepartment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "DepartmentGoal_departmentId_fiscalYear_idx" ON "DepartmentGoal"("departmentId", "fiscalYear");

CREATE TABLE "PerformanceMeasure" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "departmentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "unit" TEXT NOT NULL DEFAULT 'number',
    "category" TEXT NOT NULL DEFAULT 'workload',
    "betterWhen" TEXT NOT NULL DEFAULT 'none',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "PerformanceMeasure_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "CapitalDepartment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "PerformanceMeasure_departmentId_idx" ON "PerformanceMeasure"("departmentId");

CREATE TABLE "MeasureValue" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "measureId" TEXT NOT NULL,
    "fiscalYear" TEXT NOT NULL,
    "actual" REAL,
    "target" REAL,
    "note" TEXT NOT NULL DEFAULT '',
    CONSTRAINT "MeasureValue_measureId_fkey" FOREIGN KEY ("measureId") REFERENCES "PerformanceMeasure" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "MeasureValue_measureId_fiscalYear_key" ON "MeasureValue"("measureId", "fiscalYear");

CREATE TABLE "Position" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "townId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "payGroup" TEXT NOT NULL DEFAULT '',
    "grade" TEXT NOT NULL DEFAULT '',
    "step" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Position_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "CapitalDepartment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Position_departmentId_idx" ON "Position"("departmentId");

CREATE TABLE "PositionYear" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "positionId" TEXT NOT NULL,
    "fiscalYear" TEXT NOT NULL,
    "fte" REAL NOT NULL DEFAULT 1,
    "rate" REAL NOT NULL DEFAULT 0,
    "otherPay" REAL NOT NULL DEFAULT 0,
    "justification" TEXT NOT NULL DEFAULT '',
    "recFte" REAL,
    "recRate" REAL,
    "recOtherPay" REAL,
    CONSTRAINT "PositionYear_positionId_fkey" FOREIGN KEY ("positionId") REFERENCES "Position" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "PositionYear_positionId_fiscalYear_key" ON "PositionYear"("positionId", "fiscalYear");
