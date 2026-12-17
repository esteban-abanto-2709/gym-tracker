"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";
import { LANDING, screenOf, trackScreen } from "@/lib/usage";

export function UsageTracker() {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const screen = pathname === "/" && !user ? LANDING : screenOf(pathname);

  useEffect(() => {
    if (!loading && screen) trackScreen(screen);
  }, [loading, screen]);

  return null;
}
