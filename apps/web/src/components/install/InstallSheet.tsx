import { useTranslations } from "next-intl";
import { BottomSheet, SheetHeader } from "@/components/base/sheet";
import type { Phone } from "@/lib/install";
import { InstallSteps } from "./InstallSteps";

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
        <InstallSteps phone={phone} />
        {phone !== "android" && (
          <p className="border-t-2 border-input pt-3.5 text-sm text-muted-foreground text-pretty">
            {t("signInAgain")}
          </p>
        )}
      </div>
    </BottomSheet>
  );
}
