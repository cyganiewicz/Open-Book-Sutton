-- Per-town feature switches (Off / Admins only / On). Empty = every module uses its built-in default.
ALTER TABLE "Town" ADD COLUMN "moduleSettings" TEXT NOT NULL DEFAULT '';
