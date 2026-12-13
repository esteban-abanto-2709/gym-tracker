import { ReactNode } from "react";
import { themeColors } from "@/components/base/theme-colors";
import { cn } from "@/lib/utils";

interface PageShellProps {
  children: ReactNode;
  variant?: "default" | "history";
  className?: string;
}

export function PageShell({
  children,
  variant = "default",
  className,
}: PageShellProps) {
  return (
    <div
      className={cn(
        "min-h-dvh pb-[env(safe-area-inset-bottom)] bg-background flex flex-col relative overflow-hidden font-sans",
        className,
      )}
    >
      {/* Background Pattern */}
      <div className="absolute inset-0 opacity-[0.03] pointer-events-none">
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `repeating-linear-gradient(
              45deg,
              transparent,
              transparent 35px,
              ${themeColors.foreground} 35px,
              ${themeColors.foreground} 36px
            )`,
          }}
        />
      </div>

      {/* Gradient Orb(s) */}
      {variant === "history" ? (
        <>
          <div
            className="absolute top-0 right-0 w-[400px] h-[400px] rounded-full opacity-10 blur-3xl pointer-events-none"
            style={{
              background: `radial-gradient(circle, ${themeColors.brandStart}, transparent)`,
            }}
          />
          <div
            className="absolute bottom-0 left-0 w-[400px] h-[400px] rounded-full opacity-5 blur-3xl pointer-events-none"
            style={{
              background: `radial-gradient(circle, ${themeColors.brandEnd}, transparent)`,
            }}
          />
        </>
      ) : (
        <div
          className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-[600px] rounded-full opacity-20 blur-3xl pointer-events-none"
          style={{
            background: `radial-gradient(circle, ${themeColors.brandStart}, ${themeColors.brandEnd})`,
          }}
        />
      )}

      {children}
    </div>
  );
}
