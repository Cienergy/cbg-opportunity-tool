import { useState, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, LoaderCircle, LockKeyhole } from "lucide-react";
import { useAuth } from "../lib/AuthContext";
import heroFields from "../assets/home/hero-fields.webp";

export function LoginPage({ configured }: { configured: boolean }) {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
    <div className="canopy-grain flex min-h-screen flex-col bg-[#f4faf6] text-ink lg:flex-row">
      <section className="relative isolate flex min-h-[15rem] flex-col justify-end overflow-hidden bg-[#122018] px-6 pb-7 pt-10 text-[#f4faf6] sm:min-h-[19rem] sm:px-10 lg:min-h-screen lg:w-[56%] lg:px-14 lg:pb-14">
        <img
          src={heroFields}
          alt=""
          className="absolute inset-0 h-full w-full object-cover object-[68%_center]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#102018] via-[#102018]/70 to-[#102018]/20 lg:bg-gradient-to-r lg:from-[#102018]/92 lg:via-[#102018]/60 lg:to-[#102018]/15" aria-hidden />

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
          <img
            src={`${import.meta.env.BASE_URL}cienergy-logo.png`}
            alt="Cienergy"
            className="h-9 w-auto"
          />
          <h2 className="mt-8 font-display text-[1.9rem] font-semibold leading-tight tracking-tight text-navy">
            Sign in
          </h2>
          <p className="mt-1.5 text-sm text-muted">Use the desk account Cienergy gave you.</p>

          {!configured ? (
            <div className="mt-6 rounded-2xl border border-watch/30 bg-watch-bg px-4 py-3 text-sm text-[#5f4826]">
              No desk accounts are set up yet. Add them as the <span className="font-semibold">DESK_LOGINS</span> app secret.
            </div>
          ) : null}

          <form className="mt-7 space-y-4" onSubmit={submit} noValidate>
            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Email</span>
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
                className="mt-1.5 w-full rounded-xl border border-line bg-white px-3.5 py-3 text-[15px] text-navy shadow-[0_1px_0_rgba(20,36,26,0.04)] outline-none transition placeholder:text-muted/60 focus:border-leaf focus:ring-4 focus:ring-leaf/15"
              />
            </label>

            <label className="block">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Password</span>
              <span className="relative mt-1.5 block">
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-line bg-white py-3 pl-3.5 pr-11 text-[15px] text-navy shadow-[0_1px_0_rgba(20,36,26,0.04)] outline-none transition focus:border-leaf focus:ring-4 focus:ring-leaf/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-muted hover:text-navy focus-visible:outline focus-visible:outline-2 focus-visible:outline-leaf"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </span>
            </label>

            {error ? (
              <p role="alert" className="rounded-xl bg-pass-bg px-3.5 py-2.5 text-sm text-pass">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={busy || !email.trim() || !password}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-navy px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-navy-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-leaf disabled:cursor-not-allowed disabled:opacity-55"
            >
              {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null}
              {busy ? "Signing in…" : "Sign in"}
              {busy ? null : <ArrowRight className="h-4 w-4" />}
            </button>
          </form>

          <p className="mt-8 flex items-center gap-2 text-xs text-muted">
            <LockKeyhole className="h-3.5 w-3.5" />
            Need access? Ask your Cienergy administrator for an account.
          </p>
        </div>
      </section>
    </div>
  );
}
