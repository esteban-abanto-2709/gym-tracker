"use client";

import { useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { ChevronRight } from "lucide-react";
import { useInstall } from "@/hooks/useInstall";
import { dismissInstall, promptInstall } from "@/lib/install";
import { Button } from "@/components/base/button";
import { heading } from "@/components/base/heading";
import { BottomSheet, SheetHandle, SheetTitle } from "@/components/base/sheet";
import { InstallSteps } from "./InstallSteps";

function AppIcon() {
  return (
    <Image
      src="/icon-192"
      alt=""
      width={48}
      height={48}
      unoptimized
      className="shrink-0 rounded-xl border border-border"
    />
  );
}

export function InstallOffer() {
  const t = useTranslations("install");
  const { phone, dismissed, canPrompt } = useInstall();
  const [reopened, setReopened] = useState(false);

  if (!phone) return null;

  const close = () => {
    setReopened(false);
    dismissInstall();
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setReopened(true)}
        className="flex w-full items-center gap-3 rounded-2xl border-2 border-primary bg-card p-3.5 text-left active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <AppIcon />
        <span className="min-w-0 flex-1">
          <span className="block font-bold text-foreground leading-tight">
            {t("title")}
          </span>
          <span className="block mt-0.5 text-sm text-muted-foreground">
            {t("cardHint")}
          </span>
        </span>
        <ChevronRight
          className="shrink-0 w-5 h-5 text-muted-foreground"
          aria-hidden
        />
      </button>

      {(!dismissed || reopened) && (
        <BottomSheet label={t("title")} onClose={close}>
          <div className="max-w-md mx-auto">
            <SheetHandle />
            <div className="flex items-center gap-4">
              <AppIcon />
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
              onClick={close}
              className="mt-2 w-full py-3 text-sm font-semibold text-muted-foreground underline underline-offset-4"
            >
              {t("stay")}
            </button>
          </div>
        </BottomSheet>
      )}
    </>
  );
}
