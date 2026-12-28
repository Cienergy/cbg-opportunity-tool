import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { postJson, readJson } from "./account";

export type DeskRole = "admin" | "member";

export type DeskUser = {
  id: number;
  email: string;
  name: string;
  role: DeskRole;
  status: "active" | "disabled";
  mustChangePassword: boolean;
  isOwner: boolean;
  createdAt: string | null;
  createdBy: string | null;
  lastLoginAt: string | null;
};

type AuthState =
  | { status: "checking" }
  | { status: "signedOut"; configured: boolean }
  | { status: "signedIn"; user: DeskUser };

type AuthCtx = {
  state: AuthState;
  user: DeskUser | null;
  login: (email: string, password: string) => Promise<string | null>;
  logout: () => Promise<void>;
  changePassword: (current: string, next: string) => Promise<string | null>;
  updateProfile: (name: string) => Promise<string | null>;
  /** Called when the server answers 401 to a signed-in request. */
  sessionExpired: () => void;
};

const Ctx = createContext<AuthCtx | null>(null);

const OFFLINE = "Could not reach the desk. Check your connection and try again.";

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
      const { res, body } = await postJson("/api/auth?action=login", { email, password });
      const user = body.user as DeskUser | undefined;
      if (res.ok && user?.email) {
        setState({ status: "signedIn", user });
        return null;
      }
      if (typeof body.error === "string") return body.error;
      return "Sign-in is not available here. Open the desk from its main address.";
    } catch {
      return OFFLINE;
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

  const applyUserResult = useCallback(
    (res: Response, body: Record<string, unknown>) => {
      const user = body.user as DeskUser | undefined;
      if (res.ok && user?.email) {
        setState({ status: "signedIn", user });
        return null;
      }
      if (res.status === 401) sessionExpired();
      return typeof body.error === "string" ? body.error : "That didn't save. Try again.";
    },
    [sessionExpired]
  );

  const changePassword = useCallback(
    async (current: string, next: string) => {
      try {
        const { res, body } = await postJson("/api/auth?action=password", { current, next });
        return applyUserResult(res, body);
      } catch {
        return OFFLINE;
      }
    },
    [applyUserResult]
  );

  const updateProfile = useCallback(
    async (name: string) => {
      try {
        const { res, body } = await postJson("/api/auth?action=profile", { name });
        return applyUserResult(res, body);
      } catch {
        return OFFLINE;
      }
    },
    [applyUserResult]
  );

  const value = useMemo(
    () => ({
      state,
      user: state.status === "signedIn" ? state.user : null,
      login,
      logout,
      changePassword,
      updateProfile,
      sessionExpired,
    }),
    [state, login, logout, changePassword, updateProfile, sessionExpired]
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth outside provider");
  return ctx;
}
