"use client";

import { useSyncExternalStore } from "react";
import {
  canPromptInstall,
  isInstallDismissed,
  isInstalled,
  phoneOf,
  subscribeInstall,
} from "@/lib/install";

export function useInstall() {
  const installed = useSyncExternalStore(
    subscribeInstall,
    isInstalled,
    () => true,
  );
  const dismissed = useSyncExternalStore(
    subscribeInstall,
    isInstallDismissed,
    () => true,
  );
  const canPrompt = useSyncExternalStore(
    subscribeInstall,
    canPromptInstall,
    () => false,
  );
  const phone = installed ? null : phoneOf(navigator.userAgent);
  return { phone, dismissed, canPrompt };
}
