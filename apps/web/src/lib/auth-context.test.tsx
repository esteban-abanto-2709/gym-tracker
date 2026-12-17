import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { useState } from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithIntl } from "@/i18n/testing";
import { AuthProvider, useAuth } from "./auth-context";
import {
  type PendingSet,
  addPendingSets,
  readPendingSets,
  setPendingOwner,
} from "./pendingSets";
import { getQueryClient } from "./query";

const replace = vi.fn();
const refresh = vi.fn();
const setTheme = vi.fn();
let pathname = "/";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh }),
  usePathname: () => pathname,
}));

vi.mock("next-themes", () => ({
  useTheme: () => ({ setTheme: (theme: string) => setTheme(theme) }),
}));

const meResponds = (
  loggedIn: boolean,
  theme = "system",
  interfaceLocale: string | null = null,
) =>
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: loggedIn,
      status: loggedIn ? 200 : 401,
      json: () =>
        Promise.resolve(
          loggedIn
            ? { id: "u1", theme, interfaceLocale }
            : { message: "Unauthorized" },
        ),
    }),
  );

const renderAt = (path: string) => {
  pathname = path;
  return renderWithIntl(
    <AuthProvider>
      <p>contenido</p>
    </AuthProvider>,
  );
};

describe("AuthProvider guard", () => {
  beforeEach(() => replace.mockReset());
  afterEach(() => vi.unstubAllGlobals());

  it("shows the privacy page without a session", async () => {
    meResponds(false);
    renderAt("/privacidad");
    expect(await screen.findByText("contenido")).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it("shows the privacy page with a session", async () => {
    meResponds(true);
    renderAt("/privacidad");
    expect(await screen.findByText("contenido")).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it("lets a logged-out user stay on the home page to see the landing", async () => {
    meResponds(false);
    renderAt("/");
    expect(await screen.findByText("contenido")).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it.each(["/", "/privacidad"])(
    "renders %s before the session answers, so the server HTML has content",
    (path) => {
      vi.stubGlobal(
        "fetch",
        vi.fn(() => new Promise(() => {})),
      );
      renderAt(path);
      expect(screen.getByText("contenido")).toBeTruthy();
    },
  );

  it("waits for the session on a private page", () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise(() => {})),
    );
    renderAt("/perfil");
    expect(screen.queryByText("contenido")).toBeNull();
  });

  it.each(["/explore", "/explore/routines/push"])(
    "lets a logged-out user browse %s",
    async (path) => {
      meResponds(false);
      renderAt(path);
      expect(await screen.findByText("contenido")).toBeTruthy();
      expect(replace).not.toHaveBeenCalled();
    },
  );

  it.each(["/no-existe", "/perfilx"])(
    "lets a logged-out user reach the 404 on %s",
    async (path) => {
      meResponds(false);
      renderAt(path);
      expect(await screen.findByText("contenido")).toBeTruthy();
      expect(replace).not.toHaveBeenCalled();
    },
  );

  it("still guards nested private pages", async () => {
    meResponds(false);
    renderAt("/perfil/ajustes");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
  });

  it.each([
    ["?next=%2Fexplore%2Froutines%2Fpush", "/explore/routines/push"],
    ["?next=%2F%2Fevil.example", "/"],
    ["?next=%2F%5Cevil.example", "/"],
    ["?next=https%3A%2F%2Fevil.example", "/"],
    ["", "/"],
  ])("after signing in with %s goes to %s", async (search, target) => {
    window.history.replaceState(null, "", `/login${search}`);
    meResponds(true);
    renderAt("/login");
    await waitFor(() => expect(replace).toHaveBeenCalledWith(target));
    window.history.replaceState(null, "", "/");
  });

  it("still sends a logged-out user from a private page to login", async () => {
    meResponds(false);
    renderAt("/perfil");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByText("contenido")).toBeNull();
  });
});

describe("AuthProvider session check", () => {
  const respond = (status: number, body: object) =>
    ({
      ok: status === 200,
      status,
      json: () => Promise.resolve(body),
    }) as Response;
  const me = () => Promise.resolve(respond(200, { id: "u1", theme: "light" }));
  const unauthorized = () =>
    Promise.resolve(respond(401, { message: "Unauthorized" }));
  const badGateway = () =>
    Promise.resolve({
      ok: false,
      status: 502,
      json: () => Promise.reject(new SyntaxError("Unexpected token")),
    } as Response);
  const networkError = () => Promise.reject(new TypeError("Failed to fetch"));

  const meAnswers = (...answers: (() => Promise<Response>)[]) => {
    const fetchMock = vi.fn<() => Promise<Response>>();
    answers.forEach((answer) => fetchMock.mockImplementationOnce(answer));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  };

  const ERROR =
    "No pudimos comprobar tu sesión. Revisa tu conexión y vuelve a intentarlo.";
  const retry = () =>
    screen.getByRole<HTMLButtonElement>("button", { name: /Reintentar/ });

  beforeEach(() => {
    replace.mockReset();
    setTheme.mockReset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    setPendingOwner(null);
    localStorage.clear();
  });

  it("sends a 401 on a private page to login", async () => {
    meAnswers(unauthorized);
    renderAt("/workout/r1");
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByText(ERROR)).toBeNull();
  });

  it.each([
    ["a network error", networkError],
    ["a 502", badGateway],
  ])("keeps a private page and shows the error on %s", async (_, answer) => {
    meAnswers(answer);
    renderAt("/workout/r1");
    expect(await screen.findByText(ERROR)).toBeTruthy();
    expect(screen.queryByText("contenido")).toBeNull();
    expect(replace).not.toHaveBeenCalled();
    expect(setTheme).not.toHaveBeenCalled();
  });

  it("shows the page when the retry succeeds, asking only once", async () => {
    let answer: (response: Response) => void = () => {};
    const fetchMock = meAnswers(
      networkError,
      () => new Promise((resolve) => (answer = resolve)),
    );
    renderAt("/workout/r1");
    await screen.findByText(ERROR);

    fireEvent.click(retry());
    expect(retry().disabled).toBe(true);
    fireEvent.click(retry());
    fireEvent(window, new Event("online"));
    expect(fetchMock).toHaveBeenCalledTimes(2);

    answer(await me());
    expect(await screen.findByText("contenido")).toBeTruthy();
    expect(screen.queryByText(ERROR)).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });

  it("goes to login when the retry gets a 401", async () => {
    meAnswers(networkError, unauthorized);
    renderAt("/workout/r1");
    await screen.findByText(ERROR);
    fireEvent.click(retry());
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/login"));
    expect(screen.queryByText(ERROR)).toBeNull();
  });

  it("keeps the error when the retry fails again", async () => {
    const fetchMock = meAnswers(networkError, badGateway);
    renderAt("/workout/r1");
    await screen.findByText(ERROR);
    fireEvent.click(retry());
    await waitFor(() => expect(retry().disabled).toBe(false));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText(ERROR)).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();
  });

  it("retries by itself when the connection returns", async () => {
    meAnswers(networkError, me);
    renderAt("/workout/r1");
    await screen.findByText(ERROR);
    fireEvent(window, new Event("online"));
    expect(await screen.findByText("contenido")).toBeTruthy();
  });

  it.each(["/login", "/register", "/privacidad", "/explore", "/"])(
    "shows %s as a guest on a network error",
    async (path) => {
      meAnswers(networkError);
      renderAt(path);
      await waitFor(() => expect(setTheme).toHaveBeenCalledWith("system"));
      expect(screen.getByText("contenido")).toBeTruthy();
      expect(screen.queryByText(ERROR)).toBeNull();
      expect(replace).not.toHaveBeenCalled();
    },
  );

  it("signing in clears the failure and ignores a late 401", async () => {
    function SignIn() {
      const { user, login } = useAuth();
      return (
        <button onClick={() => login("a@b.c", "12345678")}>
          {user ? "dentro" : "entrar"}
        </button>
      );
    }
    let answer: (response: Response) => void = () => {};
    meAnswers(
      networkError,
      () => new Promise((resolve) => (answer = resolve)),
      me,
    );
    pathname = "/explore";
    const ui = () => (
      <AuthProvider>
        <SignIn />
      </AuthProvider>
    );
    const { rerender } = renderWithIntl(ui());
    await waitFor(() => expect(setTheme).toHaveBeenCalledWith("system"));
    fireEvent(window, new Event("online"));
    fireEvent.click(screen.getByText("entrar"));
    await screen.findByText("dentro");

    answer(await unauthorized());
    await new Promise((resolve) => setTimeout(resolve));
    pathname = "/workout/r1";
    rerender(ui());
    expect(screen.getByText("dentro")).toBeTruthy();
    expect(screen.queryByText(ERROR)).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });

  it("a failure that is not a 401 keeps the pending sets' owner and the cache", async () => {
    setPendingOwner("u1");
    addPendingSets([{ clientId: "c-1", label: "Press banca" } as PendingSet]);
    getQueryClient().setQueryData(["routines"], [{ id: "r-1" }]);
    meAnswers(badGateway);
    renderAt("/workout/r1");
    await screen.findByText(ERROR);
    expect(readPendingSets()).toHaveLength(1);
    expect(getQueryClient().getQueryData(["routines"])).toBeTruthy();
  });
});

describe("AuthProvider theme", () => {
  beforeEach(() => setTheme.mockReset());
  afterEach(() => vi.unstubAllGlobals());

  it("applies the theme saved in the account", async () => {
    meResponds(true, "light");
    renderAt("/perfil");
    await waitFor(() => expect(setTheme).toHaveBeenCalledWith("light"));
  });

  it("follows the system without a session", async () => {
    meResponds(false);
    renderAt("/login");
    await waitFor(() => expect(setTheme).toHaveBeenCalledWith("system"));
  });

  it("does not reapply the account theme when the provider re-renders", async () => {
    meResponds(true, "light");
    const { rerender } = renderAt("/perfil");
    await screen.findByText("contenido");
    rerender(
      <AuthProvider>
        <p>contenido</p>
      </AuthProvider>,
    );
    expect(setTheme).toHaveBeenCalledTimes(1);
  });
});

describe("AuthProvider errors", () => {
  afterEach(() => vi.unstubAllGlobals());

  function LoginAttempt() {
    const { login } = useAuth();
    const [error, setError] = useState("");
    return (
      <button
        onClick={() =>
          login("a@b.c", "12345678").catch((e: Error) => setError(e.message))
        }
      >
        {error || "entrar"}
      </button>
    );
  }

  it.each([
    [401, "Correo o contraseña incorrectos."],
    [429, "Demasiados intentos. Espera un minuto y vuelve a probar."],
    [500, "No se pudo ingresar."],
  ])(
    "shows Spanish copy for a %i on login, not the API message",
    async (status, copy) => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: false,
          status,
          json: () => Promise.resolve({ message: "Invalid credentials" }),
        }),
      );
      pathname = "/login";
      renderWithIntl(
        <AuthProvider>
          <LoginAttempt />
        </AuthProvider>,
      );
      fireEvent.click(await screen.findByText("entrar"));
      expect(await screen.findByText(copy)).toBeTruthy();
    },
  );
});

describe("AuthProvider cached data", () => {
  afterEach(() => vi.unstubAllGlobals());

  function LanguagePicker() {
    const { updateMe } = useAuth();
    return (
      <button onClick={() => updateMe({ exerciseLocale: "es" })}>
        español
      </button>
    );
  }

  it("reloads cached data after changing the exercise language", async () => {
    meResponds(true);
    pathname = "/perfil";
    renderWithIntl(
      <AuthProvider>
        <LanguagePicker />
      </AuthProvider>,
    );
    await screen.findByText("español");
    getQueryClient().setQueryData(["exercises"], [{ id: "ex-1" }]);

    fireEvent.click(screen.getByText("español"));

    await waitFor(() =>
      expect(getQueryClient().getQueryState(["exercises"])?.isInvalidated).toBe(
        true,
      ),
    );
  });
});

function SignUp() {
  const { register } = useAuth();
  return (
    <button onClick={() => register("a@b.c", "ab", "password1")}>crear</button>
  );
}

describe("AuthProvider interface language", () => {
  beforeEach(() => {
    refresh.mockReset();
    document.cookie = "locale=; path=/; max-age=0";
  });
  afterEach(() => vi.unstubAllGlobals());

  it("brings the account language to this device and re-renders with it", async () => {
    meResponds(true, "system", "es");
    renderAt("/perfil");
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(document.cookie).toContain("locale=es");
  });

  it("signs up with the language the device is showing", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: () => Promise.resolve({ message: "Unauthorized" }),
      }),
    );
    pathname = "/register";
    renderWithIntl(
      <AuthProvider>
        <SignUp />
      </AuthProvider>,
    );
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ id: "u1", interfaceLocale: "es" }),
    } as Response);
    fireEvent.click(await screen.findByText("crear"));

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(
          ([url, init]) =>
            String(url).endsWith("/auth/register") &&
            JSON.parse(String(init?.body)).locale === "es",
        ),
      ).toBe(true),
    );
  });

  it("does nothing when the device already matches the account", async () => {
    document.cookie = "locale=en; path=/";
    meResponds(true, "system", "en");
    renderAt("/perfil");
    expect(await screen.findByText("contenido")).toBeTruthy();
    expect(refresh).not.toHaveBeenCalled();
  });
});

function GoogleSignIn() {
  const { loginWithGoogle } = useAuth();
  return <button onClick={() => loginWithGoogle("credential")}>google</button>;
}

describe("AuthProvider usage", () => {
  const sendBeacon = vi.fn();
  afterEach(() => {
    vi.unstubAllGlobals();
    window.history.replaceState(null, "", "/");
  });

  it.each([
    ["signing up", <SignUp key="a" />, "crear", {}, 1],
    [
      "a new Google account",
      <GoogleSignIn key="b" />,
      "google",
      { isNew: true },
      1,
    ],
    ["a known Google account", <GoogleSignIn key="c" />, "google", {}, 0],
  ])("counts accounts created: %s", async (_, form, button, extra, times) => {
    meResponds(false);
    vi.stubGlobal("navigator", { sendBeacon });
    pathname = "/register";
    window.history.replaceState(null, "", "/register?next=%2Fexplore");
    renderWithIntl(<AuthProvider>{form}</AuthProvider>);
    const start = await screen.findByText(button);
    await waitFor(() => expect(setTheme).toHaveBeenCalled());
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ id: "u1", ...extra }),
    } as Response);
    replace.mockReset();
    fireEvent.click(start);

    await waitFor(() => expect(replace).toHaveBeenCalled());
    expect(sendBeacon.mock.calls).toEqual(
      Array(times).fill([
        "/usage",
        JSON.stringify({ screen: "/register", action: "account_created" }),
      ]),
    );
  });
});

describe("AuthProvider pending sets", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setPendingOwner(null);
  });

  const set = { clientId: "c-1", label: "Press banca" } as PendingSet;
  const ownQueue = () => localStorage.getItem("gymtrack-pending-sets:u1");

  function Account() {
    const { logout, deleteAccount } = useAuth();
    return (
      <>
        <button onClick={() => logout()}>salir</button>
        <button onClick={() => deleteAccount({ email: "a@b.c" })}>
          borrar
        </button>
      </>
    );
  }

  const signedIn = () => {
    meResponds(true);
    pathname = "/perfil";
    renderWithIntl(
      <AuthProvider>
        <Account />
      </AuthProvider>,
    );
  };

  it("keeps the queue under the signed-in account", async () => {
    signedIn();
    await screen.findByText("salir");
    addPendingSets([set]);
    expect(ownQueue()).not.toBeNull();
    expect(localStorage.getItem("gymtrack-pending-sets")).toBeNull();
  });

  it("sends what was left pending on load and when the signal returns", async () => {
    localStorage.setItem("gymtrack-pending-sets:u1", JSON.stringify([set]));
    signedIn();
    await waitFor(() => expect(ownQueue()).toBeNull());

    addPendingSets([set]);
    expect(ownQueue()).not.toBeNull();
    fireEvent(window, new Event("online"));
    await waitFor(() => expect(ownQueue()).toBeNull());
  });

  it("signing out keeps the account's sets but stops reading them", async () => {
    signedIn();
    await screen.findByText("salir");
    addPendingSets([set]);
    fireEvent.click(screen.getByText("salir"));
    await waitFor(() => expect(readPendingSets()).toEqual([]));
    expect(ownQueue()).not.toBeNull();
  });

  it("signing out forgets the account's cached data", async () => {
    signedIn();
    await screen.findByText("salir");
    getQueryClient().setQueryData(["routines"], [{ id: "r-1" }]);
    fireEvent.click(screen.getByText("salir"));
    await waitFor(() =>
      expect(getQueryClient().getQueryData(["routines"])).toBeUndefined(),
    );
  });

  it("deleting the account discards its pending sets", async () => {
    signedIn();
    await screen.findByText("borrar");
    addPendingSets([set]);
    fireEvent.click(screen.getByText("borrar"));
    await waitFor(() => expect(ownQueue()).toBeNull());
  });
});
