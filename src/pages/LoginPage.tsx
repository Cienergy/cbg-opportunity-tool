import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, Eye, EyeOff, KeyRound, LoaderCircle, LockKeyhole, LogOut } from "lucide-react";
import { useAuth } from "../lib/AuthContext";
import { displayName } from "../lib/account";
import heroFields from "../assets/home/hero-fields.webp";

const FIELD =
  "w-full rounded-xl border border-line bg-white px-3.5 py-3 text-[15px] text-navy shadow-[0_1px_0_rgba(20,36,26,0.04)] outline-none transition placeholder:text-muted/60 focus:border-leaf focus:ring-4 focus:ring-leaf/15";

function AuthShell({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="canopy-grain flex min-h-screen flex-col bg-[#f4faf6] text-ink lg:flex-row">
      <section className="relative isolate flex min-h-[15rem] flex-col justify-end overflow-hidden bg-[#122018] px-6 pb-7 pt-10 text-[#f4faf6] sm:min-h-[19rem] sm:px-10 lg:min-h-screen lg:w-[56%] lg:px-14 lg:pb-14">
        <img src={heroFields} alt="" className="absolute inset-0 h-full w-full object-cover object-[68%_center]" />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#102018] via-[#102018]/70 to-[#102018]/20 lg:bg-gradient-to-r lg:from-[#102018]/92 lg:via-[#102018]/60 lg:to-[#102018]/15"
          aria-hidden
        />
        <div className="relative">
          <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-semibold uppercase tracking-[0.2em] text-[#d5e8dc]">
            <span>Cienergy</span>
            <span className="h-px w-5 bg-[#7cb892]/80" />
            <span>CBG · Pellets</span>
          </div>
          <h1 className="mt-4 max-w-lg font-display text-[2.1rem] font-semibold leading-[0.98] tracking-tight sm:text-[2.6rem] lg:text-[3.4rem]">
            Bioenergy Intelligence Platform
          </h1>
          <p className="mt-4 hidden max-w-md text-[15px] leading-relaxed text-[#d5e8dc] sm:block">
            Feedstock, sites, plant technology, finance, and carbon credits, read from live field data.
          </p>
        </div>
      </section>

      <section className="flex flex-1 items-center justify-center px-5 py-10 sm:px-10 lg:py-14">
        <div className="animate-rise w-full max-w-[400px]">
          <img src={`${import.meta.env.BASE_URL}cienergy-logo.png`} alt="Cienergy" className="h-9 w-auto" />
          {children}
          {footer}
        </div>
      </section>
    </div>
  );
}

function FieldLabel({ children }: { children: ReactNode }) {
  return <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{children}</span>;
}

export function PasswordInput({
  value,
  onChange,
  autoComplete,
  autoFocus,
  name,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  autoFocus?: boolean;
  name: string;
  className?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <span className={`relative block ${className ?? ""}`}>
      <input
        type={show ? "text" : "password"}
        name={name}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${FIELD} pr-11`}
      />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? "Hide password" : "Show password"}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-muted hover:text-navy focus-visible:outline focus-visible:outline-2 focus-visible:outline-leaf"
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </span>
  );
}

function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-xl bg-pass-bg px-3.5 py-2.5 text-sm text-pass">
      {children}
    </p>
  );
}

function SubmitButton({ busy, disabled, label, busyLabel }: { busy: boolean; disabled: boolean; label: string; busyLabel: string }) {
  return (
    <button
      type="submit"
      disabled={busy || disabled}
      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-navy px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-navy-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf disabled:cursor-not-allowed disabled:opacity-55"
    >
      {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
      {busy ? busyLabel : label}
      {busy ? null : <ArrowRight className="h-4 w-4" />}
    </button>
  );
}

export function LoginPage({ configured }: { configured: boolean }) {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const message = await login(email.trim(), password);
    setBusy(false);
    if (message) setError(message);
  };

  return (
    <AuthShell
      footer={
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
          <span className="flex items-center gap-2">
            <LockKeyhole className="h-3.5 w-3.5" />
            Need access? Ask your Cienergy administrator.
          </span>
          <Link to="/" className="inline-flex items-center gap-1 font-semibold text-leaf hover:text-navy">
            <ArrowLeft className="h-3.5 w-3.5" />
            Home
          </Link>
        </div>
      }
    >
      <h2 className="mt-8 font-display text-[1.9rem] font-semibold leading-tight tracking-tight text-navy">Sign in</h2>
      <p className="mt-1.5 text-sm text-muted">Use the desk account Cienergy gave you.</p>

      {!configured ? (
        <div className="mt-6 rounded-2xl border border-watch/30 bg-watch-bg px-4 py-3 text-sm text-[#5f4826]">
          No desk accounts are set up yet. Add <span className="font-semibold">DESK_ADMIN_EMAIL</span> and{" "}
          <span className="font-semibold">DESK_ADMIN_PASSWORD</span> to the app's secrets.
        </div>
      ) : null}

      <form className="mt-7 space-y-4" onSubmit={submit} noValidate>
        <label className="block">
          <FieldLabel>Email</FieldLabel>
          <input
            type="email"
            name="email"
            autoComplete="username"
            inputMode="email"
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@cienergy.in"
            className={`mt-1.5 ${FIELD}`}
          />
        </label>
        <label className="block">
          <FieldLabel>Password</FieldLabel>
          <PasswordInput
            name="password"
            autoComplete="current-password"
            value={password}
            onChange={setPassword}
            className="mt-1.5"
          />
        </label>
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <SubmitButton busy={busy} disabled={!email.trim() || !password} label="Sign in" busyLabel="Signing in…" />
      </form>
    </AuthShell>
  );
}

export function FirstPasswordPage() {
  const { user, changePassword, logout } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mismatch = confirm.length > 0 && next !== confirm;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (next !== confirm) {
      setError("The two new passwords don't match.");
      return;
    }
    setBusy(true);
    setError(null);
    const message = await changePassword(current, next);
    setBusy(false);
    if (message) setError(message);
  };

  return (
    <AuthShell
      footer={
        <button
          type="button"
          onClick={() => void logout()}
          className="mt-8 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-navy"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      }
    >
      <div className="mt-8 inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-mist text-navy">
        <KeyRound className="h-5 w-5" />
      </div>
      <h2 className="mt-4 font-display text-[1.9rem] font-semibold leading-tight tracking-tight text-navy">
        Set your password
      </h2>
      <p className="mt-1.5 text-sm text-muted">
        {user ? `Welcome, ${displayName(user)}. ` : ""}Replace the temporary password before you open the desk.
      </p>

      <form className="mt-7 space-y-4" onSubmit={submit} noValidate>
        <label className="block">
          <FieldLabel>Temporary password</FieldLabel>
          <PasswordInput name="current" autoComplete="current-password" value={current} onChange={setCurrent} autoFocus className="mt-1.5" />
        </label>
        <label className="block">
          <FieldLabel>New password</FieldLabel>
          <PasswordInput name="new" autoComplete="new-password" value={next} onChange={setNext} className="mt-1.5" />
          <span className="mt-1.5 block text-xs text-muted">At least 10 characters.</span>
        </label>
        <label className="block">
          <FieldLabel>Confirm new password</FieldLabel>
          <PasswordInput name="confirm" autoComplete="new-password" value={confirm} onChange={setConfirm} className="mt-1.5" />
          {mismatch ? <span className="mt-1.5 block text-xs text-pass">Doesn't match yet.</span> : null}
        </label>
        {error ? <ErrorNote>{error}</ErrorNote> : null}
        <SubmitButton
          busy={busy}
          disabled={!current || next.length < 10 || mismatch || !confirm}
          label="Save and open the desk"
          busyLabel="Saving…"
        />
      </form>
    </AuthShell>
  );
}
