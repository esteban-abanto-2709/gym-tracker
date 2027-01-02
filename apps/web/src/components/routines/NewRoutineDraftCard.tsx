import Link from "next/link";
import { ListChecks, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/base/button";
import { surfaceClass } from "@/components/base/surface";
import { UnsavedLabel } from "@/components/routines/UnsavedLabel";
import type { RoutineDraft } from "@/lib/routineDraft";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";

export function NewRoutineDraftCard({ draft }: { draft: RoutineDraft }) {
  const t = useTranslations("routines");

  return (
    <Link
      href={routes.routineNew()}
      className={cn(
        surfaceClass,
        "flex items-center justify-between gap-3 border-dashed p-3 pl-6 transition-colors hover:border-primary/50",
      )}
    >
      <span className="min-w-0">
        <UnsavedLabel>{t("unsavedNew")}</UnsavedLabel>
        <span className="block truncate text-lg font-bold leading-tight">
          {draft.name.trim() || t("new")}
        </span>
        <span className="mt-1.5 inline-flex items-center gap-1.5 kicker text-4xs text-muted-foreground">
          <ListChecks className="size-3.5" />
          {t("exercises", { count: draft.items.length })}
        </span>
      </span>
      <span className={buttonVariants({ variant: "muted", size: "icon" })}>
        <Pencil className="size-4" />
      </span>
    </Link>
  );
}
