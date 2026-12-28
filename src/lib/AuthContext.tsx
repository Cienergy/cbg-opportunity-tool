import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type DeskUser = { email: string };

type AuthState =
  | { status: "checking" }
  | { status: "signedOut"; configured: boolean }
  | { status: "signedIn"; user: DeskUser };

type AuthCtx = {
  state: AuthState;
  user: DeskUser | null;
  login: (email: string, password: string) => Promise<string | null>;
  logout: () => Promise<void>;
  /** Called when the server answers 401 to a signed-in request. */
  sessionExpired: () => void;
};

const Ctx = createContext<AuthCtx | null>(null);

async function readJson(res: Response): Promise<Record<string, unknown>> {
  try {
    return (await res.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "checking" });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/auth", { credentials: "same-origin" });
        const body = await readJson(res);
        if (cancelled) return;
        const user = body.user as DeskUser | undefined;
        if (res.ok && user?.email) setState({ status: "signedIn", user });
        else setState({ status: "signedOut", configured: body.configured !== false });
      } catch {
        if (!cancelled) setState({ status: "signedOut", configured: true });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    try {
      const res = await fetch("/api/auth?action=login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const body = await readJson(res);
      const user = body.user as DeskUser | undefined;
      if (res.ok && user?.email) {
        setState({ status: "signedIn", user });
        return null;
      }
      if (typeof body.error === "string") return body.error;
      return "Sign-in is not available here. Open the desk from its main address.";
    } catch {
      return "Could not reach the desk. Check your connection and try again.";
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/auth?action=logout", { method: "POST", credentials: "same-origin" });
    } finally {
      setState({ status: "signedOut", configured: true });
    }
  }, []);

  const sessionExpired = useCallback(() => {
    setState((prev) => (prev.status === "signedIn" ? { status: "signedOut", configured: true } : prev));
  }, []);

  const value = useMemo(
    () => ({
      state,
      user: state.status === "signedIn" ? state.user : null,
      login,
      logout,
      sessionExpired,
    }),
    [state, login, logout, sessionExpired]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth outside provider");
  return ctx;
}
