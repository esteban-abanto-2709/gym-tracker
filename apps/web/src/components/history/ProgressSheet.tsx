import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { Button } from "@/components/base/button";
import { BottomSheet, SheetHeader } from "@/components/base/sheet";
import { Spinner } from "@/components/base/spinner";
import { HistorySheet } from "@/components/train/HistorySheet";
import type { HistoryGroup } from "@/lib/historyGroups";
import { exerciseProgressQuery } from "@/lib/queries";

export function ProgressSheet({
  group,
  onClose,
}: {
  group: HistoryGroup;
  onClose: () => void;
}) {
  const t = useTranslations("train.progress");
  const tErrors = useTranslations("errors");
  const { data, isFetching, refetch } = useQuery(
    exerciseProgressQuery(group.exerciseId, group.equipmentId, group.routineId),
  );

  if (data && data.sessions.length > 0)
    return (
      <HistorySheet
        kicker={group.name}
        progress={data}
        target={data.target}
        onClose={onClose}
      />
    );

  return (
    <BottomSheet label={t("title")} onClose={onClose}>
      <div className="mx-auto max-w-md">
        <SheetHeader kicker={group.name} title={t("title")} onClose={onClose} />
        <div className="grid min-h-32 place-items-center text-sm text-muted-foreground">
          {data ? (
            <p>{t("empty")}</p>
          ) : isFetching ? (
            <Spinner className="size-10 text-primary" />
          ) : (
            <Button variant="muted" size="md" onClick={() => void refetch()}>
              {tErrors("retry")}
            </Button>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
