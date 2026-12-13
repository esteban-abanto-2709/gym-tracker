-- AlterTable
ALTER TABLE "PublicationRoutineItem" ADD COLUMN     "equipmentId" TEXT;

-- AddForeignKey
ALTER TABLE "PublicationRoutineItem" ADD CONSTRAINT "PublicationRoutineItem_equipmentId_fkey" FOREIGN KEY ("equipmentId") REFERENCES "Equipment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
