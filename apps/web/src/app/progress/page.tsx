import { Suspense } from "react";
import { ProgressList } from "@/components/progress/ProgressList";

export default function ProgressPage() {
  return (
    <Suspense>
      <ProgressList />
    </Suspense>
  );
}
