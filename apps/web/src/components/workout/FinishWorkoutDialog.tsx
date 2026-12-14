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

interface FinishWorkoutDialogProps {
  open: boolean;
  pending: number;
  onClose: () => void;
  onFinish: () => void;
}

export function FinishWorkoutDialog({
  open,
  pending,
  onClose,
  onFinish,
}: FinishWorkoutDialogProps) {
  const t = useTranslations();
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent className="rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display uppercase tracking-tight text-2xl">
            {t("workout.finish.title")}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              <p className="text-base font-bold text-foreground">
                {t("workout.finish.pending", { count: pending })}
              </p>
              <p>{t("train.finish.kept")}</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-12 rounded-xl">
            {t("train.finish.keepTraining")}
          </AlertDialogCancel>
          <Button
            type="button"
            size="md"
            onClick={() => {
              onClose();
              onFinish();
            }}
          >
            {t("workout.finish.action")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
