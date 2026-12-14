import { WorkoutStart } from "@/components/workout/WorkoutStart";

export default async function WorkoutPage({
  params,
}: {
  params: Promise<{ routineId: string }>;
}) {
  const { routineId } = await params;
  return <WorkoutStart key={routineId} routineId={routineId} />;
}
