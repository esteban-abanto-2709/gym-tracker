import { useTranslations } from "next-intl";
import { Button } from "@/components/base/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface OtherRoutineDialogProps {
  name: string;
  onContinue: () => void;
  onStart: () => void;
}

export function OtherRoutineDialog({
  name,
  onContinue,
  onStart,
}: OtherRoutineDialogProps) {
  const t = useTranslations();
  return (
    <AlertDialog open>
      <AlertDialogContent className="rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display uppercase tracking-tight text-2xl">
            {t("workout.other.title")}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("train.finish.kept")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-12 rounded-xl" onClick={onStart}>
            {t("workout.other.start")}
          </AlertDialogCancel>
          <Button type="button" size="md" onClick={onContinue}>
            {t("workout.other.continue", { name })}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
