-- AlterTable
ALTER TABLE "RoutineItem" ADD COLUMN     "equipmentId" TEXT;

-- AddForeignKey
ALTER TABLE "RoutineItem" ADD CONSTRAINT "RoutineItem_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

UPDATE "RoutineItem" AS ri
SET "equipmentId" = (
  SELECT w."equipmentId"
  FROM "Workout" AS w
  JOIN "Routine" AS r ON r."userId" = w."userId"
  WHERE r."id" = ri."routineId"
    AND w."exerciseId" = ri."exerciseId"
    AND w."equipmentId" IS NOT NULL
  ORDER BY
    (w."routineId" IS NOT DISTINCT FROM ri."routineId") DESC,
    w."createdAt" DESC,
    w."id" DESC
  LIMIT 1
);
