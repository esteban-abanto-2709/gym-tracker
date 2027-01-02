"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { useTranslations } from "next-intl";
import { useAuth } from "@/lib/auth-context";
import { useMeasurements } from "@/hooks/useMeasurements";
import { useEquipmentName } from "@/hooks/useEquipment";
import { lastDays } from "@/lib/dateRange";
import { buildExport } from "@/lib/exportForAi";
import { notifyError } from "@/lib/notify";
import { api } from "@/lib/api";
import { routes } from "@/lib/routes";
import type { Workout } from "@/lib/types";
import { Copy, Download, Share } from "lucide-react";
import { Button } from "@/components/base/button";
import { DateRangePicker } from "@/components/base/date-range-picker";
import { heading } from "@/components/base/heading";
import { BottomSheet, SheetHeader } from "@/components/base/sheet";

interface ExportSheetProps {
  firstDay: string;
  onClose: () => void;
}

export function ExportSheet({ firstDay, onClose }: ExportSheetProps) {
  const t = useTranslations("export.sheet");
  const tDoc = useTranslations("export.doc");
  const tErrors = useTranslations("errors.load");
  const tCommon = useTranslations("common");
  const equipmentName = useEquipmentName();
  const { user } = useAuth();
  const { measurements, loading } = useMeasurements();
  const [range, setRange] = useState(() => lastDays(30));
  const { from, to } = range;
  const [fetched, setFetched] = useState<{
    key: string;
    workouts: Workout[];
  } | null>(null);
  const rangeKey = `${from}_${to}`;
  const workouts = fetched?.key === rangeKey ? fetched.workouts : null;

  useEffect(() => {
    api
      .get<Workout[]>(routes.api.workouts.range(from, to))
      .then((sets) => setFetched({ key: `${from}_${to}`, workouts: sets }))
      .catch(() => notifyError(tErrors("history")));
  }, [from, to, tErrors]);

  const { markdown, stats } = useMemo(
    () =>
      buildExport({
        workouts: workouts ?? [],
        measurements,
        birthDate: user?.birthDate ?? null,
        from,
        to,
        t: tDoc,
        equipmentName,
      }),
    [workouts, measurements, user?.birthDate, from, to, tDoc, equipmentName],
  );
  const measured = measurements.filter(
    (m) => m.date >= from && m.date <= to,
  ).length;
  const filename = t("filename", { from, to });
  const file = useMemo(
    () => new File([markdown], filename, { type: "text/plain" }),
    [markdown, filename],
  );
  const shareable =
    typeof navigator !== "undefined" &&
    !!navigator.canShare?.({ files: [file] });
  const ready = !loading && workouts !== null && stats.sets > 0;

  const share = async () => {
    if (!shareable) {
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
      return;
    }
    try {
      await navigator.share({ files: [file], title: filename });
    } catch (e) {
      if ((e as Error).name !== "AbortError") {
        notifyError(t("shareError"));
      }
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      toast.success(t("copied"));
    } catch {
      notifyError(t("copyError"));
    }
  };

  return (
    <BottomSheet label={t("title")} onClose={onClose}>
      <div className="max-w-md mx-auto">
        <SheetHeader
          kicker={t("kicker")}
          title={t("title")}
          onClose={onClose}
        />

        <DateRangePicker
          range={range}
          firstDay={firstDay}
          onChange={setRange}
          className="mt-4"
        />

        <div className="mt-4 rounded-2xl bg-muted/60 px-4 py-3">
          {workouts === null ? (
            <p className="py-2 text-sm text-muted-foreground">
              {tCommon("loading")}
            </p>
          ) : stats.sets > 0 ? (
            <>
              <p
                className={heading({
                  className:
                    "text-3xl leading-none text-foreground tabular-nums",
                })}
              >
                {t("sets", { count: stats.sets })}
              </p>
              <p className="mt-1.5 text-sm text-muted-foreground">
                {[
                  t("dayCount", { count: stats.days }),
                  t("exercises", { count: stats.exercises }),
                  measured > 0 && t("measurements", { count: measured }),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </>
          ) : (
            <p className="py-2 text-sm text-muted-foreground">{t("empty")}</p>
          )}
        </div>

        <Button
          type="button"
          onClick={share}
          disabled={!ready}
          className="mt-5 py-3.5 disabled:opacity-40"
        >
          {shareable ? (
            <Share className="w-5 h-5" strokeWidth={2.5} />
          ) : (
            <Download className="w-5 h-5" strokeWidth={2.5} />
          )}
          {t(shareable ? "share" : "download")}
        </Button>
        <button
          type="button"
          onClick={copy}
          disabled={!ready}
          className="mt-1 w-full py-2.5 text-muted-foreground hover:text-foreground font-bold text-sm active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-40"
        >
          <Copy className="w-4 h-4" />
          {t("copy")}
        </button>
      </div>
    </BottomSheet>
  );
}
