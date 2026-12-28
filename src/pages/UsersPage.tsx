import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  Check,
  Copy,
  KeyRound,
  LoaderCircle,
  MoreHorizontal,
  Pencil,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  UserRoundCheck,
  UserRoundX,
  X,
} from "lucide-react";
import { KpiTiles, Panel } from "../components/Dashboard";
import { useAuth, type DeskRole, type DeskUser } from "../lib/AuthContext";
import { displayName, formatDate, initials, postJson, readJson } from "../lib/account";
import { cn } from "../lib/utils";

type UserEvent = { id: number; actor: string | null; action: string; target: string | null; detail: string | null; at: string };

type Dialog =
  | { kind: "add" }
  | { kind: "rename"; user: DeskUser }
  | { kind: "reset"; user: DeskUser }
  | { kind: "remove"; user: DeskUser }
  | { kind: "reveal"; user: DeskUser; password: string; reason: "added" | "reset" };

const INPUT =
  "w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-navy outline-none transition placeholder:text-muted/60 focus:border-leaf focus:ring-4 focus:ring-leaf/15";
const PRIMARY =
  "inline-flex items-center justify-center gap-2 rounded-full bg-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-2 disabled:cursor-not-allowed disabled:opacity-55";
const SECONDARY =
  "inline-flex items-center justify-center gap-2 rounded-full border border-line bg-white px-4 py-2.5 text-sm font-semibold text-navy transition hover:border-leaf/50";

function timeAgo(iso: string | null | undefined) {
  if (!iso) return "Never";
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} d ago`;
  return formatDate(iso);
}

export function RoleBadge({ role, owner }: { role: DeskRole; owner?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold",
        role === "admin" ? "bg-navy text-white" : "bg-mist text-navy"
      )}
    >
      {role === "admin" ? <ShieldCheck className="h-3 w-3" /> : null}
      {owner ? "Owner" : role === "admin" ? "Admin" : "Member"}
    </span>
  );
}

function StatusPill({ user }: { user: DeskUser }) {
  const [label, cls] =
    user.status === "disabled"
      ? ["Disabled", "bg-pass-bg text-pass"]
      : user.mustChangePassword
        ? ["Awaiting first sign-in", "bg-watch-bg text-watch"]
        : ["Active", "bg-invest-bg text-invest"];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold", cls)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {label}
    </span>
  );
}

function Avatar({ user }: { user: DeskUser }) {
  return (
    <span
      className={cn(
        "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-semibold",
        user.status === "disabled" ? "bg-mist/60 text-muted" : user.role === "admin" ? "bg-navy text-white" : "bg-mist text-navy"
      )}
    >
      {initials(user)}
    </span>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const panel = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    panel.current?.querySelector<HTMLElement>("input, button[data-autofocus]")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-[#0e1a13]/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4" onMouseDown={onClose}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        className="animate-rise w-full max-w-md rounded-t-[24px] border border-line/80 bg-card p-5 shadow-[0_28px_64px_rgba(18,32,24,0.25)] sm:rounded-[24px]"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-display text-lg font-semibold tracking-tight text-navy">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-muted hover:bg-mist hover:text-navy">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

function ErrorText({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-xl bg-pass-bg px-3 py-2 text-sm text-pass">
      {children}
    </p>
  );
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-xl border border-line/80 bg-white px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{label}</div>
        <div className="truncate font-mono text-sm text-navy" data-testid={`copy-${label.toLowerCase().replace(/\s+/g, "-")}`}>
          {value}
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          void navigator.clipboard?.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-leaf hover:bg-mist"
      >
        {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

function RowMenu({ items }: { items: { label: string; icon: typeof Pencil; onClick: () => void; danger?: boolean }[] }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-label="Member actions"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition hover:bg-mist hover:text-navy"
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 top-9 z-30 w-52 overflow-hidden rounded-xl border border-line/80 bg-card py-1 shadow-[0_16px_36px_rgba(18,32,24,0.16)]">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                item.onClick();
              }}
              className={cn(
                "flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition hover:bg-mist/70",
                item.danger ? "text-pass" : "text-navy"
              )}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function eventText(event: UserEvent, nameOf: (email: string | null) => string) {
  const actor = nameOf(event.actor);
  const target = nameOf(event.target);
  switch (event.action) {
    case "added":
      return `${actor} added ${target} as ${event.detail === "admin" ? "an admin" : "a member"}`;
    case "role_changed":
      return `${actor} made ${target} ${event.detail === "admin" ? "an admin" : "a member"}`;
    case "disabled":
      return `${actor} disabled ${target}`;
    case "enabled":
      return `${actor} re-enabled ${target}`;
    case "renamed":
      return `${actor} renamed ${event.target ?? "a member"} to ${event.detail ?? ""}`;
    case "password_reset":
      return `${actor} reset ${target}'s password`;
    case "removed":
      return `${actor} removed ${target}`;
    case "signed_in":
      return `${target} signed in`;
    case "changed_password":
      return `${target} set a new password`;
    default:
      return `${actor} · ${event.action}`;
  }
}

function AddMemberForm({ onDone, onCancel }: { onDone: (user: DeskUser, password: string | null) => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<DeskRole>("member");
  const [setOwn, setSetOwn] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { res, body } = await postJson("/api/users?action=create", {
        name: name.trim(),
        email: email.trim(),
        role,
        password: setOwn ? password : undefined,
      });
      if (!res.ok) {
        setError(typeof body.error === "string" ? body.error : "Couldn't add the member.");
        return;
      }
      onDone(body.user as DeskUser, (body.temporaryPassword as string | null) ?? null);
    } catch {
      setError("Could not reach the desk.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="space-y-3.5" onSubmit={submit} noValidate>
      <label className="block">
        <span className="text-xs font-semibold text-muted">Full name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Riya Shah" className={`mt-1 ${INPUT}`} />
      </label>
      <label className="block">
        <span className="text-xs font-semibold text-muted">Email</span>
        <input
          type="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="riya@cienergy.in"
          className={`mt-1 ${INPUT}`}
        />
      </label>
      <fieldset>
        <legend className="text-xs font-semibold text-muted">Role</legend>
        <div className="mt-1 grid grid-cols-2 gap-2">
          {(
            [
              ["member", "Member", "Uses every module"],
              ["admin", "Admin", "Also manages users"],
            ] as const
          ).map(([value, label, hint]) => (
            <button
              key={value}
              type="button"
              aria-pressed={role === value}
              onClick={() => setRole(value)}
              className={cn(
                "rounded-xl border px-3 py-2.5 text-left transition",
                role === value ? "border-navy bg-navy text-white" : "border-line bg-white text-navy hover:border-leaf/50"
              )}
            >
              <div className="text-sm font-semibold">{label}</div>
              <div className={cn("text-[11px]", role === value ? "text-white/75" : "text-muted")}>{hint}</div>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="text-xs font-semibold text-muted">First password</legend>
        <label className="flex items-center gap-2 text-sm text-navy">
          <input type="radio" name="pw" checked={!setOwn} onChange={() => setSetOwn(false)} className="accent-[#3d7a55]" />
          Generate a temporary password
        </label>
        <label className="flex items-center gap-2 text-sm text-navy">
          <input type="radio" name="pw" checked={setOwn} onChange={() => setSetOwn(true)} className="accent-[#3d7a55]" />
          Set one now
        </label>
        {setOwn ? (
          <input
            type="text"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="off"
            placeholder="At least 10 characters"
            className={INPUT}
          />
        ) : null}
        <p className="text-xs text-muted">They'll choose their own password the first time they sign in.</p>
      </fieldset>
      {error ? <ErrorText>{error}</ErrorText> : null}
      <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} className={SECONDARY}>
          Cancel
        </button>
        <button type="submit" disabled={busy || !name.trim() || !email.trim() || (setOwn && password.length < 10)} className={PRIMARY}>
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
          Add member
        </button>
      </div>
    </form>
  );
}

function RenameForm({ user, onSave, onCancel }: { user: DeskUser; onSave: (name: string) => Promise<string | null>; onCancel: () => void }) {
  const [name, setName] = useState(user.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="space-y-3.5"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const message = await onSave(name.trim());
        setBusy(false);
        if (message) setError(message);
      }}
    >
      <label className="block">
        <span className="text-xs font-semibold text-muted">Full name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={`mt-1 ${INPUT}`} />
      </label>
      {error ? <ErrorText>{error}</ErrorText> : null}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} className={SECONDARY}>
          Cancel
        </button>
        <button type="submit" disabled={busy || !name.trim()} className={PRIMARY}>
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
          Save
        </button>
      </div>
    </form>
  );
}

function ConfirmBody({
  message,
  confirmLabel,
  danger,
  onConfirm,
  onCancel,
}: {
  message: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  onConfirm: () => Promise<string | null>;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="space-y-4">
      <div className="text-sm leading-relaxed text-navy">{message}</div>
      {error ? <ErrorText>{error}</ErrorText> : null}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onCancel} className={SECONDARY}>
          Cancel
        </button>
        <button
          type="button"
          data-autofocus
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const message = await onConfirm();
            setBusy(false);
            if (message) setError(message);
          }}
          className={cn(PRIMARY, danger && "bg-pass hover:bg-[#7f3030]")}
        >
          {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
          {confirmLabel}
        </button>
      </div>
    </div>
  );
}

async function fetchMembers(): Promise<
  { expired?: boolean; error?: string; users: DeskUser[]; events: UserEvent[] }
> {
  try {
    const res = await fetch("/api/users", { credentials: "same-origin" });
    const body = await readJson(res);
    if (res.status === 401) return { expired: true, users: [], events: [] };
    if (!res.ok) return { error: typeof body.error === "string" ? body.error : "Couldn't load members.", users: [], events: [] };
    return { users: body.users as DeskUser[], events: body.events as UserEvent[] };
  } catch {
    return { error: "Could not reach the desk.", users: [], events: [] };
  }
}

export function UsersPage() {
  const { user: me, sessionExpired } = useAuth();
  const [users, setUsers] = useState<DeskUser[] | null>(null);
  const [events, setEvents] = useState<UserEvent[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | DeskRole>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "pending" | "disabled">("all");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [now] = useState(() => Date.now());
  const closeDialog = useCallback(() => setDialog(null), []);

  const load = useCallback(
    () =>
      fetchMembers().then((result) => {
        if (result.expired) return sessionExpired();
        if (result.error) return setLoadError(result.error);
        setUsers(result.users);
        setEvents(result.events);
        setLoadError(null);
      }),
    [sessionExpired]
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast]);

  const act = useCallback(
    async (action: string, payload: Record<string, unknown>) => {
      try {
        const { res, body } = await postJson(`/api/users?action=${action}`, payload);
        if (res.status === 401) {
          sessionExpired();
          return { error: "Your session ended." };
        }
        if (!res.ok) return { error: typeof body.error === "string" ? body.error : "That didn't work." };
        void load();
        return { body };
      } catch {
        return { error: "Could not reach the desk." };
      }
    },
    [load, sessionExpired]
  );

  const nameOf = useCallback(
    (email: string | null) => {
      if (!email) return "Someone";
      if (email === me?.email) return "You";
      const found = users?.find((u) => u.email === email);
      return found ? displayName(found) : email;
    },
    [users, me?.email]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (users ?? []).filter((u) => {
      if (q && !`${u.name} ${u.email}`.toLowerCase().includes(q)) return false;
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (statusFilter === "disabled" && u.status !== "disabled") return false;
      if (statusFilter === "active" && (u.status !== "active" || u.mustChangePassword)) return false;
      if (statusFilter === "pending" && (u.status !== "active" || !u.mustChangePassword)) return false;
      return true;
    });
  }, [users, query, roleFilter, statusFilter]);

  const list = users ?? [];
  const activeCount = list.filter((u) => u.status === "active").length;
  const recent = list.filter((u) => u.lastLoginAt && now - new Date(u.lastLoginAt).getTime() < 30 * 86400000).length;

  const changeRole = async (target: DeskUser, role: DeskRole) => {
    const { error } = await act("update", { id: target.id, role });
    setToast(error ?? `${displayName(target)} is now ${role === "admin" ? "an admin" : "a member"}. They'll sign in again.`);
  };

  const toggleStatus = async (target: DeskUser) => {
    const status = target.status === "active" ? "disabled" : "active";
    const { error } = await act("update", { id: target.id, status });
    setToast(error ?? (status === "disabled" ? `${displayName(target)} can no longer sign in.` : `${displayName(target)} can sign in again.`));
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[1.7rem] font-semibold tracking-tight text-navy">Users & access</h1>
          <p className="mt-0.5 text-sm text-muted">Add members, set roles, and control who can sign in to the desk.</p>
        </div>
        <button type="button" onClick={() => setDialog({ kind: "add" })} className={PRIMARY}>
          <UserPlus className="h-4 w-4" />
          Add member
        </button>
      </div>

      <KpiTiles
        items={[
          { label: "Members", value: users ? String(list.length) : "—", hint: `${activeCount} can sign in` },
          { label: "Admins", value: users ? String(list.filter((u) => u.role === "admin").length) : "—", hint: "Manage users" },
          {
            label: "Signed in · 30 days",
            value: users ? String(recent) : "—",
            tone: "good",
            hint: `${list.filter((u) => u.status === "active" && u.mustChangePassword).length} awaiting first sign-in`,
          },
          {
            label: "Disabled",
            value: users ? String(list.filter((u) => u.status === "disabled").length) : "—",
            tone: list.some((u) => u.status === "disabled") ? "warn" : undefined,
            hint: "Kept for re-enabling",
          },
        ]}
      />

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0 rounded-2xl border border-line/80 bg-card/90">
          <div className="flex flex-col gap-2 border-b border-line/70 p-3 sm:flex-row sm:items-center">
            <label className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search name or email"
                aria-label="Search members"
                className={`${INPUT} pl-9`}
              />
            </label>
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <select aria-label="Filter by role" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)} className={`${INPUT} sm:w-auto`}>
                <option value="all">All roles</option>
                <option value="admin">Admins</option>
                <option value="member">Members</option>
              </select>
              <select aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className={`${INPUT} sm:w-auto`}>
                <option value="all">Any status</option>
                <option value="active">Active</option>
                <option value="pending">Awaiting first sign-in</option>
                <option value="disabled">Disabled</option>
              </select>
            </div>
          </div>

          <div className="hidden grid-cols-[minmax(0,1fr)_120px_170px_110px_40px] gap-3 border-b border-line/60 px-4 py-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted md:grid">
            <span>Member</span>
            <span>Role</span>
            <span>Status</span>
            <span>Last sign-in</span>
            <span className="sr-only">Actions</span>
          </div>

          {loadError ? (
            <div className="p-4">
              <ErrorText>{loadError}</ErrorText>
            </div>
          ) : users == null ? (
            <div className="flex items-center justify-center gap-2 p-10 text-sm text-muted">
              <LoaderCircle className="h-4 w-4 animate-spin" />
              Loading members…
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted">No members match.</div>
          ) : (
            <ul className="divide-y divide-line/60">
              {filtered.map((u) => {
                const self = u.id === me?.id;
                const locked = u.isOwner;
                return (
                  <li
                    key={u.id}
                    data-member={u.email}
                    className={cn(
                      "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_120px_170px_110px_40px]",
                      u.status === "disabled" && "bg-mist/25"
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <Avatar user={u} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 truncate text-sm font-semibold text-navy">
                          <span className="truncate">{displayName(u)}</span>
                          {self ? <span className="shrink-0 text-[11px] font-medium text-muted">(you)</span> : null}
                        </div>
                        <div className="truncate text-xs text-muted">{u.email}</div>
                      </div>
                    </div>
                    <div className="col-start-2 row-start-1 md:hidden">
                      {locked || self ? null : (
                        <RowMenu
                          items={[
                            { label: "Rename", icon: Pencil, onClick: () => setDialog({ kind: "rename", user: u }) },
                            { label: "Reset password", icon: KeyRound, onClick: () => setDialog({ kind: "reset", user: u }) },
                            u.status === "active"
                              ? { label: "Disable access", icon: UserRoundX, onClick: () => void toggleStatus(u) }
                              : { label: "Re-enable access", icon: UserRoundCheck, onClick: () => void toggleStatus(u) },
                            { label: "Remove member", icon: Trash2, danger: true, onClick: () => setDialog({ kind: "remove", user: u }) },
                          ]}
                        />
                      )}
                    </div>
                    <div className="col-span-2 flex flex-wrap items-center gap-2 pl-12 md:contents">
                      <div>
                        {locked || self ? (
                          <RoleBadge role={u.role} owner={u.isOwner} />
                        ) : (
                          <select
                            aria-label={`Role for ${displayName(u)}`}
                            value={u.role}
                            onChange={(e) => void changeRole(u, e.target.value as DeskRole)}
                            className="rounded-lg border border-line bg-white px-2 py-1 text-xs font-semibold text-navy outline-none focus:border-leaf"
                          >
                            <option value="member">Member</option>
                            <option value="admin">Admin</option>
                          </select>
                        )}
                      </div>
                      <div>
                        <StatusPill user={u} />
                      </div>
                      <div className="text-xs text-muted" title={u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString("en-IN") : undefined}>
                        <span className="md:hidden">Last sign-in </span>
                        {timeAgo(u.lastLoginAt)}
                      </div>
                    </div>
                    <div className="hidden md:block">
                      {locked || self ? null : (
                        <RowMenu
                          items={[
                            { label: "Rename", icon: Pencil, onClick: () => setDialog({ kind: "rename", user: u }) },
                            { label: "Reset password", icon: KeyRound, onClick: () => setDialog({ kind: "reset", user: u }) },
                            u.status === "active"
                              ? { label: "Disable access", icon: UserRoundX, onClick: () => void toggleStatus(u) }
                              : { label: "Re-enable access", icon: UserRoundCheck, onClick: () => void toggleStatus(u) },
                            { label: "Remove member", icon: Trash2, danger: true, onClick: () => setDialog({ kind: "remove", user: u }) },
                          ]}
                        />
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {users && users.some((u) => u.isOwner) ? (
            <p className="border-t border-line/60 px-4 py-2.5 text-[11px] text-muted">
              The owner account comes from the app's DESK_ADMIN_EMAIL and DESK_ADMIN_PASSWORD secrets and always keeps admin access.
            </p>
          ) : null}
        </section>

        <Panel title="Recent activity" subtitle="Sign-ins and changes to members." className="min-w-0 self-start">
          {events.length === 0 ? (
            <p className="text-sm text-muted">Nothing yet.</p>
          ) : (
            <ol className="max-h-[28rem] space-y-2.5 overflow-y-auto pr-1">
              {events.map((event) => (
                <li key={event.id} className="flex gap-2.5 text-xs">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-leaf" aria-hidden />
                  <div className="min-w-0">
                    <div className="text-navy">{eventText(event, nameOf)}</div>
                    <div className="text-muted">{timeAgo(event.at)}</div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>

      {dialog?.kind === "add" ? (
        <Modal title="Add a member" onClose={closeDialog}>
          <AddMemberForm
            onCancel={closeDialog}
            onDone={(user, password) => {
              void load();
              if (password) setDialog({ kind: "reveal", user, password, reason: "added" });
              else {
                setDialog(null);
                setToast(`${displayName(user)} was added.`);
              }
            }}
          />
        </Modal>
      ) : null}

      {dialog?.kind === "rename" ? (
        <Modal title={`Rename ${displayName(dialog.user)}`} onClose={closeDialog}>
          <RenameForm
            user={dialog.user}
            onCancel={closeDialog}
            onSave={async (name) => {
              const { error } = await act("update", { id: dialog.user.id, name });
              if (error) return error;
              setDialog(null);
              setToast("Name saved.");
              return null;
            }}
          />
        </Modal>
      ) : null}

      {dialog?.kind === "reset" ? (
        <Modal title="Reset password" onClose={closeDialog}>
          <ConfirmBody
            message={
              <>
                <span className="font-semibold">{displayName(dialog.user)}</span> will be signed out and get a new temporary password. They
                choose their own at the next sign-in.
              </>
            }
            confirmLabel="Reset password"
            onCancel={closeDialog}
            onConfirm={async () => {
              const { error, body } = await act("reset", { id: dialog.user.id });
              if (error) return error;
              setDialog({ kind: "reveal", user: body!.user as DeskUser, password: body!.temporaryPassword as string, reason: "reset" });
              return null;
            }}
          />
        </Modal>
      ) : null}

      {dialog?.kind === "remove" ? (
        <Modal title="Remove member" onClose={closeDialog}>
          <ConfirmBody
            danger
            message={
              <>
                Remove <span className="font-semibold">{displayName(dialog.user)}</span> ({dialog.user.email})? They're signed out at once.
                To pause access instead, use Disable access.
              </>
            }
            confirmLabel="Remove"
            onCancel={closeDialog}
            onConfirm={async () => {
              const { error } = await act("delete", { id: dialog.user.id });
              if (error) return error;
              setDialog(null);
              setToast(`${displayName(dialog.user)} was removed.`);
              return null;
            }}
          />
        </Modal>
      ) : null}

      {dialog?.kind === "reveal" ? (
        <Modal title={dialog.reason === "added" ? "Member added" : "Password reset"} onClose={closeDialog}>
          <div className="space-y-3">
            <p className="text-sm text-navy">
              Share these sign-in details with <span className="font-semibold">{displayName(dialog.user)}</span>. The password is shown only
              once; they'll replace it when they sign in.
            </p>
            <CopyRow label="Email" value={dialog.user.email} />
            <CopyRow label="Temporary password" value={dialog.password} />
            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
              <button
                type="button"
                className={SECONDARY}
                onClick={() => void navigator.clipboard?.writeText(`Email: ${dialog.user.email}\nTemporary password: ${dialog.password}`)}
              >
                <Copy className="h-4 w-4" />
                Copy both
              </button>
              <button type="button" data-autofocus className={PRIMARY} onClick={closeDialog}>
                Done
              </button>
            </div>
          </div>
        </Modal>
      ) : null}

      {toast ? (
        <div role="status" className="fixed bottom-4 left-1/2 z-[70] w-[min(92vw,28rem)] -translate-x-1/2 rounded-xl bg-navy px-4 py-3 text-sm text-white shadow-[0_16px_36px_rgba(18,32,24,0.3)]">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
