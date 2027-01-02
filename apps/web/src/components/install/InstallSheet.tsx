import { useTranslations } from "next-intl";
import {
  Check,
  Ellipsis,
  EllipsisVertical,
  type LucideIcon,
  MonitorDown,
  Share,
  SquarePlus,
} from "lucide-react";
import { BottomSheet, SheetHeader } from "@/components/base/sheet";
import type { Phone } from "@/lib/install";

const STEP_ICONS: Record<Phone, [LucideIcon, LucideIcon, LucideIcon]> = {
  "ios-safari": [Ellipsis, SquarePlus, Check],
  "ios-other": [Share, SquarePlus, Check],
  android: [EllipsisVertical, MonitorDown, Check],
};

const STEPS = ["open", "add", "confirm"] as const;

export function InstallSheet({
  phone,
  onClose,
}: {
  phone: Phone;
  onClose: () => void;
}) {
  const t = useTranslations("install");

  return (
    <BottomSheet label={t("title")} onClose={onClose}>
      <div className="max-w-md mx-auto">
        <SheetHeader title={t("title")} onClose={onClose} />

        <ol className="mt-4">
          {STEPS.map((step, index) => {
            const Icon = STEP_ICONS[phone][index];
            return (
              <li
                key={step}
                className="flex items-center gap-4 border-t-2 border-input py-3.5"
              >
                <span className="shrink-0 w-11 h-11 rounded-xl bg-secondary grid place-items-center text-primary">
                  <Icon className="w-5 h-5" strokeWidth={2.5} aria-hidden />
                </span>
                <p className="text-foreground text-pretty">
                  {t.rich(`steps.${phone}.${step}`, {
                    b: (chunks) => <b className="font-bold">{chunks}</b>,
                  })}
                </p>
              </li>
            );
          })}
        </ol>

        {phone !== "android" && (
          <p className="border-t-2 border-input pt-3.5 text-sm text-muted-foreground text-pretty">
            {t("signInAgain")}
          </p>
        )}
      </div>
    </BottomSheet>
  );
}
