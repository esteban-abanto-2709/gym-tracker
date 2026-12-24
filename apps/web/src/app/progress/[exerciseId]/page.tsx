import { Suspense } from "react";
import { ExerciseCharts } from "@/components/progress/ExerciseCharts";

export default async function ExerciseProgressPage({
  params,
}: {
  params: Promise<{ exerciseId: string }>;
}) {
  const { exerciseId } = await params;
  return (
    <Suspense>
      <ExerciseCharts exerciseId={exerciseId} />
    </Suspense>
  );
}
