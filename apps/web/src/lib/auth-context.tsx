"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "next-themes";
import { RotateCcw, WifiOff } from "lucide-react";
import { Button } from "@/components/base/button";
import { heading } from "@/components/base/heading";
import { Spinner } from "@/components/base/spinner";
import { AppHeader } from "@/components/layout/AppHeader";
import { PageShell } from "@/components/layout/PageShell";
import { isPrivatePath, isPublicPath, routes } from "@/lib/routes";
import { api, ApiError } from "@/lib/api";
import {
  discardPendingSets,
  flushPendingSets,
  setPendingOwner,
} from "@/lib/pendingSets";
import { getQueryClient } from "@/lib/query";
import { readLocaleCookie, writeLocaleCookie } from "@/i18n/locale";
import type { AuthUser } from "@/lib/types";
import { trackAction } from "@/lib/usage";

function nextPath() {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && /^\/(?![/\\])/.test(next) ? next : routes.home();
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (
    email: string,
    username: string,
    password: string,
  ) => Promise<void>;
  loginWithGoogle: (credential: string) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (
    currentPassword: string,
    newPassword: string,
  ) => Promise<void>;
  deleteAccount: (confirmation: {
    password?: string;
    email?: string;
  }) => Promise<void>;
  updateMe: (
    changes: Partial<
      Pick<
        AuthUser,
        | "birthDate"
        | "exerciseLocale"
        | "interfaceLocale"
        | "theme"
        | "newsOpened"
        | "newsSeen"
      >
    >,
  ) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const noRedirect = { redirectOn401: false };

// A 401 on the auth endpoints means "logged out / bad credentials", not
// "redirect", so these calls skip the ApiClient 401 handler.
async function authCall<T>(call: Promise<T>, copy?: ErrorCopy): Promise<T> {
  try {
    return await call;
  } catch (e) {
    throw authError(e instanceof ApiError ? e.status : 0, copy);
  }
}

type ErrorCopy = { fallback: string } & Partial<Record<number, string>>;

function authError(status: number, copy?: ErrorCopy) {
  return new Error(copy?.[status] ?? copy?.fallback ?? "Request failed");
}

let cachedFor: string | null = null;

function owning(user: AuthUser | null) {
  const id = user?.id ?? null;
  setPendingOwner(id);
  if (id !== cachedFor) getQueryClient().clear();
  cachedFor = id;
  return user;
}

export function FullScreenLoader() {
  const t = useTranslations("common");
  return (
    <div className="min-h-dvh flex items-center justify-center text-muted-foreground">
      {t("loading")}
    </div>
  );
}

function SessionCheckFailed({
  retrying,
  onRetry,
}: {
  retrying: boolean;
  onRetry: () => void;
}) {
  const t = useTranslations("errors");
  return (
    <PageShell>
      <AppHeader />
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center text-muted-foreground">
        <WifiOff className="mb-3 size-12 opacity-40" />
        <p
          role="alert"
          className={heading({
            size: "sm",
            className: "mb-6 max-w-md text-balance text-foreground",
          })}
        >
          {t("sessionCheck")}
        </p>
        <Button type="button" size="lg" disabled={retrying} onClick={onRetry}>
          {retrying ? (
            <Spinner className="size-5" />
          ) : (
            <RotateCcw className="size-5" strokeWidth={2.5} />
          )}
          {t("retry")}
        </Button>
      </main>
    </PageShell>
  );
}

type SessionCheck = "first" | "failed" | "retrying" | "done";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [check, setCheck] = useState<SessionCheck>("first");
  const latestCheck = useRef(0);
  const loading = check === "first";
  const unchecked = check === "failed" || check === "retrying";
  const router = useRouter();
  const pathname = usePathname();
  const { setTheme } = useTheme();
  const t = useTranslations("auth.errors");
  const locale = useLocale();

  const settle = useCallback((next: AuthUser | null) => {
    latestCheck.current++;
    setUser(owning(next));
    setCheck("done");
  }, []);

  const checkSession = useCallback(() => {
    const id = ++latestCheck.current;
    api
      .get<AuthUser>(routes.api.auth.me(), noRedirect)
      .then((me) => {
        if (id === latestCheck.current) settle(me);
      })
      .catch((e: unknown) => {
        if (id !== latestCheck.current) return;
        if (e instanceof ApiError && e.status === 401) settle(null);
        else setCheck("failed");
      });
  }, [settle]);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const retryCheck = useCallback(() => {
    setCheck("retrying");
    checkSession();
  }, [checkSession]);

  useEffect(() => {
    if (check !== "failed") return;
    window.addEventListener("online", retryCheck);
    return () => window.removeEventListener("online", retryCheck);
  }, [check, retryCheck]);

  const login = useCallback(
    async (email: string, password: string) => {
      settle(
        await authCall(
          api.post<AuthUser>(
            routes.api.auth.login(),
            { email, password },
            noRedirect,
          ),
          {
            401: t("badCredentials"),
            429: t("tooManyAttempts"),
            fallback: t("loginFailed"),
          },
        ),
      );
    },
    [t, settle],
  );

  const register = useCallback(
    async (email: string, username: string, password: string) => {
      settle(
        await authCall(
          api.post<AuthUser>(
            routes.api.auth.register(),
            { email, username, password, locale },
            noRedirect,
          ),
          {
            400: t("checkData"),
            409: t("emailTaken"),
            429: t("tooManyAttempts"),
            fallback: t("registerFailed"),
          },
        ),
      );
      trackAction("account_created");
    },
    [t, locale, settle],
  );

  const loginWithGoogle = useCallback(
    async (credential: string) => {
      const { isNew, ...account } = await authCall(
        api.post<AuthUser & { isNew?: boolean }>(
          routes.api.auth.google(),
          { credential, locale },
          noRedirect,
        ),
        {
          401: t("googleUnverified"),
          fallback: t("googleFailed"),
        },
      );
      settle(account);
      if (isNew) trackAction("account_created");
    },
    [t, locale, settle],
  );

  const logout = useCallback(async () => {
    await authCall(api.post(routes.api.auth.logout(), {}, noRedirect));
    setUser(owning(null));
    router.replace(routes.login());
  }, [router]);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      setUser(
        await authCall(
          api.patch<AuthUser>(
            routes.api.auth.password(),
            { currentPassword, newPassword },
            noRedirect,
          ),
          {
            403: t("wrongPassword"),
            429: t("tooManyAttempts"),
            fallback: t("changePasswordFailed"),
          },
        ),
      );
    },
    [t],
  );

  const deleteAccount = useCallback(
    async (confirmation: { password?: string; email?: string }) => {
      await authCall(
        api.delete(routes.api.auth.me(), confirmation, noRedirect),
        {
          403: t("confirmMismatch"),
          429: t("tooManyAttempts"),
          fallback: t("deleteFailed"),
        },
      );
      discardPendingSets();
      setUser(owning(null));
      router.replace(routes.login());
    },
    [router, t],
  );

  const updateMe = useCallback(
    async (
      changes: Partial<
        Pick<
          AuthUser,
          | "birthDate"
          | "exerciseLocale"
          | "interfaceLocale"
          | "theme"
          | "newsOpened"
          | "newsSeen"
        >
      >,
    ) => {
      setUser(await api.patch<AuthUser>(routes.api.auth.me(), changes));
      if (changes.exerciseLocale) getQueryClient().invalidateQueries();
    },
    [],
  );

  const accountLocale = user?.interfaceLocale;
  const applyAccountLocale = useEffectEvent(() => {
    if (!accountLocale || readLocaleCookie() === accountLocale) return;
    writeLocaleCookie(accountLocale);
    router.refresh();
  });
  useEffect(() => {
    if (user) applyAccountLocale();
  }, [user, accountLocale]);

  const isPublic = isPublicPath(pathname);
  const isPrivate = isPrivatePath(pathname);
  const checkFailed = unchecked && isPrivate;

  const accountTheme = user?.theme ?? "system";
  const applyAccountTheme = useEffectEvent(() => setTheme(accountTheme));
  useEffect(() => {
    if (!loading && !checkFailed) applyAccountTheme();
  }, [loading, checkFailed, accountTheme]);

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return;
    const send = () => void flushPendingSets();
    send();
    window.addEventListener("online", send);
    return () => window.removeEventListener("online", send);
  }, [userId]);

  useEffect(() => {
    if (loading || checkFailed) return;
    if (!user && isPrivate) {
      router.replace(routes.login());
    } else if (user && isPublic) {
      router.replace(nextPath());
    }
  }, [loading, checkFailed, user, isPublic, isPrivate, router]);

  if (checkFailed)
    return (
      <SessionCheckFailed
        retrying={check === "retrying"}
        onRetry={retryCheck}
      />
    );

  if (
    (isPrivate || isPublic) &&
    (loading || (!user && isPrivate) || (user && isPublic))
  ) {
    return <FullScreenLoader />;
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        loginWithGoogle,
        logout,
        changePassword,
        deleteAccount,
        updateMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
