ALTER TABLE "Category" ADD COLUMN "parentId" TEXT;

DROP INDEX "Category_teacherId_lower_name_key";

CREATE UNIQUE INDEX "Category_teacherId_lower_name_root_key"
ON "Category"("teacherId", LOWER("name"))
WHERE "parentId" IS NULL;

CREATE UNIQUE INDEX "Category_teacherId_parentId_lower_name_key"
ON "Category"("teacherId", "parentId", LOWER("name"))
WHERE "parentId" IS NOT NULL;

CREATE INDEX "Category_teacherId_parentId_idx" ON "Category"("teacherId", "parentId");

ALTER TABLE "Category"
ADD CONSTRAINT "Category_parentId_fkey"
FOREIGN KEY ("parentId") REFERENCES "Category"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
