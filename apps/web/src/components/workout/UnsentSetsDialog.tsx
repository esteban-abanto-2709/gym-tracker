import { useTranslations } from "next-intl";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/base/button";
import { Spinner } from "@/components/base/spinner";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { PendingSet } from "@/lib/pendingSets";

interface UnsentSetsDialogProps {
  sets: PendingSet[] | null;
  sending: boolean;
  onRetry: () => void;
  onLeave: () => void;
  onClose: () => void;
}

export function UnsentSetsDialog({
  sets,
  sending,
  onRetry,
  onLeave,
  onClose,
}: UnsentSetsDialogProps) {
  const t = useTranslations();
  return (
    <AlertDialog
      open={sets != null}
      onOpenChange={(next) => !next && onClose()}
    >
      <AlertDialogContent className="rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display uppercase tracking-tight text-2xl">
            {sending
              ? t("train.unsaved.saving")
              : t("train.unsaved.title", { count: sets?.length ?? 0 })}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="w-full min-w-0 space-y-3">
              <ul
                tabIndex={0}
                aria-label={t("train.unsaved.title", {
                  count: sets?.length ?? 0,
                })}
                className="max-h-40 space-y-1 overflow-y-auto font-mono text-xs text-foreground"
              >
                {sets?.map((set) => (
                  <li key={set.clientId} className="truncate">
                    {set.action === "remove" && `${t("workout.set.undo")}: `}
                    {set.label}
                  </li>
                ))}
              </ul>
              <p>
                {t(sending ? "train.unsaved.sending" : "train.unsaved.failed")}
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-12 rounded-xl">
            {t("train.finish.keepTraining")}
          </AlertDialogCancel>
          <Button type="button" size="md" variant="muted" onClick={onLeave}>
            {t("workout.finish.later")}
          </Button>
          <Button type="button" size="md" onClick={onRetry} disabled={sending}>
            {sending ? (
              <Spinner className="size-5" />
            ) : (
              <RotateCcw className="size-5" strokeWidth={2.5} />
            )}
            {t("errors.retry")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
