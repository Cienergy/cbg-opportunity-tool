import { useState, type FormEvent } from "react";
import { Check, KeyRound, LoaderCircle, ShieldCheck, UserRound } from "lucide-react";
import { Panel } from "../components/Dashboard";
import { useAuth } from "../lib/AuthContext";
import { displayName, formatDate, initials } from "../lib/account";
import { PasswordInput } from "./LoginPage";
import { RoleBadge } from "./UsersPage";

const INPUT =
  "w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm text-navy outline-none transition focus:border-leaf focus:ring-4 focus:ring-leaf/15";

function SaveButton({ busy, disabled, children }: { busy: boolean; disabled?: boolean; children: string }) {
  return (
    <button
      type="submit"
      disabled={busy || disabled}
      className="inline-flex items-center justify-center gap-2 rounded-full bg-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-2 disabled:cursor-not-allowed disabled:opacity-55"
    >
      {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
      {children}
    </button>
  );
}

function Notice({ tone, children }: { tone: "good" | "bad"; children: string }) {
  return (
    <p
      role={tone === "bad" ? "alert" : "status"}
      className={
        tone === "bad"
          ? "rounded-xl bg-pass-bg px-3 py-2 text-sm text-pass"
          : "flex items-center gap-1.5 rounded-xl bg-invest-bg px-3 py-2 text-sm text-invest"
      }
    >
      {tone === "good" ? <Check className="h-4 w-4" /> : null}
      {children}
    </p>
  );
}

export function AccountPage() {
  const { user, updateProfile, changePassword } = useAuth();
  const [name, setName] = useState(user?.name ?? "");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileNote, setProfileNote] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwNote, setPwNote] = useState<{ tone: "good" | "bad"; text: string } | null>(null);

  if (!user) return null;

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setProfileBusy(true);
    const error = await updateProfile(name.trim());
    setProfileBusy(false);
    setProfileNote(error ? { tone: "bad", text: error } : { tone: "good", text: "Name saved." });
  };

  const savePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (next !== confirm) {
      setPwNote({ tone: "bad", text: "The two new passwords don't match." });
      return;
    }
    setPwBusy(true);
    const error = await changePassword(current, next);
    setPwBusy(false);
    if (error) {
      setPwNote({ tone: "bad", text: error });
      return;
    }
    setCurrent("");
    setNext("");
    setConfirm("");
    setPwNote({ tone: "good", text: "Password changed. Other devices were signed out." });
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <section className="flex flex-wrap items-center gap-4 rounded-[24px] border border-line/80 bg-card/90 px-5 py-5">
        <span className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-navy font-display text-xl font-semibold text-white">
          {initials(user)}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-2xl font-semibold tracking-tight text-navy">{displayName(user)}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
            <span className="truncate">{user.email}</span>
            <RoleBadge role={user.role} owner={user.isOwner} />
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
          <dt className="text-muted">Member since</dt>
          <dd className="font-medium text-navy">{formatDate(user.createdAt)}</dd>
          <dt className="text-muted">Last sign-in</dt>
          <dd className="font-medium text-navy">{formatDate(user.lastLoginAt)}</dd>
        </dl>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title={<span className="inline-flex items-center gap-2"><UserRound className="h-4 w-4" />Profile</span>} subtitle="How your name appears to administrators.">
          <form className="space-y-3" onSubmit={saveProfile}>
            <label className="block">
              <span className="text-xs font-semibold text-muted">Name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={`mt-1 ${INPUT}`} />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-muted">Email</span>
              <input value={user.email} readOnly disabled className={`mt-1 ${INPUT} bg-mist/40 text-muted`} />
              <span className="mt-1 block text-xs text-muted">An administrator can change who has access.</span>
            </label>
            {profileNote ? <Notice tone={profileNote.tone}>{profileNote.text}</Notice> : null}
            <SaveButton busy={profileBusy} disabled={!name.trim() || name.trim() === user.name}>
              Save name
            </SaveButton>
          </form>
        </Panel>

        <Panel title={<span className="inline-flex items-center gap-2"><KeyRound className="h-4 w-4" />Password</span>} subtitle="Changing it signs you out on other devices.">
          {user.isOwner ? (
            <div className="flex gap-3 rounded-xl border border-line/80 bg-mist/40 px-3.5 py-3 text-sm text-navy">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-leaf" />
              <p>
                This is the owner account. Its password is the <span className="font-semibold">DESK_ADMIN_PASSWORD</span> app
                secret; change it in the app's secrets.
              </p>
            </div>
          ) : (
            <form className="space-y-3" onSubmit={savePassword}>
              <label className="block">
                <span className="text-xs font-semibold text-muted">Current password</span>
                <PasswordInput name="current" autoComplete="current-password" value={current} onChange={setCurrent} className="mt-1" />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-muted">New password</span>
                <PasswordInput name="new" autoComplete="new-password" value={next} onChange={setNext} className="mt-1" />
                <span className="mt-1 block text-xs text-muted">At least 10 characters.</span>
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-muted">Confirm new password</span>
                <PasswordInput name="confirm" autoComplete="new-password" value={confirm} onChange={setConfirm} className="mt-1" />
              </label>
              {pwNote ? <Notice tone={pwNote.tone}>{pwNote.text}</Notice> : null}
              <SaveButton busy={pwBusy} disabled={!current || next.length < 10 || !confirm}>
                Change password
              </SaveButton>
            </form>
          )}
        </Panel>
      </div>
    </div>
  );
}
