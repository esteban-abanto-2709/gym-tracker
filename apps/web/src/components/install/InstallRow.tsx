"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Smartphone } from "lucide-react";
import { useInstall } from "@/hooks/useInstall";
import { promptInstall } from "@/lib/install";
import {
  SettingsRowContent,
  settingsRowClass,
} from "@/components/profile/SettingsRow";
import { InstallSheet } from "./InstallSheet";

export function InstallRow() {
  const t = useTranslations("install");
  const { phone, canPrompt } = useInstall();
  const [open, setOpen] = useState(false);

  if (!phone) return null;

  return (
    <>
      <button
        type="button"
        onClick={canPrompt ? promptInstall : () => setOpen(true)}
        className={settingsRowClass}
      >
        <SettingsRowContent
          Icon={Smartphone}
          label={t("title")}
          value={t(canPrompt ? "install" : "showSteps")}
        />
      </button>
      {open && <InstallSheet phone={phone} onClose={() => setOpen(false)} />}
    </>
  );
}
