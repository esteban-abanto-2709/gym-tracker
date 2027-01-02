"use client";

import { useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { X } from "lucide-react";
import { useInstall } from "@/hooks/useInstall";
import { useAuth } from "@/lib/auth-context";
import { readDaySession } from "@/lib/daySession";
import { dismissInstall, promptInstall } from "@/lib/install";
import { Button } from "@/components/base/button";
import { surfaceClass } from "@/components/base/surface";
import { cn } from "@/lib/utils";
import { InstallSheet } from "./InstallSheet";

export function InstallCard() {
  const t = useTranslations("install");
  const { user } = useAuth();
  const { phone, dismissed, canPrompt } = useInstall();
  const [open, setOpen] = useState(false);

  if (!phone || dismissed || !user || readDaySession(user.id)) return null;

  return (
    <section aria-label={t("title")} className={cn(surfaceClass, "p-4")}>
      <div className="flex items-start gap-3">
        <Image
          src="/icon-192"
          alt=""
          width={44}
          height={44}
          unoptimized
          className="shrink-0 rounded-xl border border-border"
        />
        <div className="min-w-0 flex-1">
          <p className="font-bold text-foreground leading-tight">
            {t("title")}
          </p>
          <p className="mt-1 text-sm text-muted-foreground text-pretty">
            {t("hint")}
          </p>
        </div>
        <button
          type="button"
          onClick={dismissInstall}
          aria-label={t("dismiss")}
          className="shrink-0 p-2 -m-2 text-muted-foreground hover:text-foreground active:scale-90 transition-all"
        >
          <X className="w-5 h-5" />
        </button>
      </div>
      <Button
        type="button"
        size="lg"
        onClick={canPrompt ? promptInstall : () => setOpen(true)}
        className="mt-3 w-full"
      >
        {t(canPrompt ? "install" : "showSteps")}
      </Button>

      {open && <InstallSheet phone={phone} onClose={() => setOpen(false)} />}
    </section>
  );
}
