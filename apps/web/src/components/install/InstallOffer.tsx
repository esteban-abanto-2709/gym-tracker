"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { useInstall } from "@/hooks/useInstall";
import { dismissInstall, promptInstall } from "@/lib/install";
import { Button } from "@/components/base/button";
import { heading } from "@/components/base/heading";
import { BottomSheet, SheetHandle, SheetTitle } from "@/components/base/sheet";
import { InstallSteps } from "./InstallSteps";

export function InstallOffer() {
  const t = useTranslations("install");
  const { phone, dismissed, canPrompt } = useInstall();

  if (!phone || dismissed) return null;

  return (
    <BottomSheet label={t("title")} onClose={dismissInstall}>
      <div className="max-w-md mx-auto">
        <SheetHandle />
        <div className="flex items-center gap-4">
          <Image
            src="/icon-192"
            alt=""
            width={52}
            height={52}
            unoptimized
            className="shrink-0 rounded-xl border border-border"
          />
          <div className="min-w-0">
            <SheetTitle
              className={heading({
                size: "sm",
                className: "text-foreground leading-none",
              })}
            >
              {t("title")}
            </SheetTitle>
            <p className="mt-1.5 text-sm text-muted-foreground text-pretty">
              {t("offerHint")}
            </p>
          </div>
        </div>

        {canPrompt ? (
          <Button type="button" onClick={promptInstall} className="mt-5">
            {t("install")}
          </Button>
        ) : (
          <InstallSteps phone={phone} />
        )}

        <button
          type="button"
          onClick={dismissInstall}
          className="mt-2 w-full py-3 text-sm font-semibold text-muted-foreground underline underline-offset-4"
        >
          {t("stay")}
        </button>
      </div>
    </BottomSheet>
  );
}
