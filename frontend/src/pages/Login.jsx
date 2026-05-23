import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { CalendarBlank, ArrowRight } from "@phosphor-icons/react";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const r = await login(email, password);
    setLoading(false);
    if (r.ok) navigate("/events");
    else setError(r.error || "Login failed");
  };

  return (
    <div
      className="min-h-screen flex flex-col relative bg-cover bg-center"
      style={{ backgroundImage: "url(/timor-banner.jpg)" }}>
      {/* Dark overlay for readability */}
      <div className="absolute inset-0 bg-zinc-950/55" aria-hidden="true" />
      <div className="absolute inset-0 bg-gradient-to-br from-zinc-950/30 via-zinc-950/10 to-zinc-950/60" aria-hidden="true" />

      <div className="relative z-10 flex-1 flex flex-col">
        <div className="flex-1 grid lg:grid-cols-2">
          <div className="hidden lg:flex flex-col justify-between p-12 text-white">
            <div className="flex items-center gap-3">
              <img src="/guestify-logo.png" alt="GuestifyTL" className="h-12 w-auto bg-white/95 p-1.5" />
            </div>
            <div className="space-y-6">
              <p className="text-xs uppercase tracking-[0.3em] text-zinc-300">Operator Console · Timor-Leste</p>
              <h1 className="font-heading text-5xl font-bold leading-tight tracking-tight drop-shadow-[0_2px_24px_rgba(0,0,0,0.6)]">
                Run flawless<br/>events. End to end.
              </h1>
              <p className="text-zinc-200 max-w-md leading-relaxed drop-shadow-[0_1px_8px_rgba(0,0,0,0.6)]">
                QR check-in, seat & table orchestration, and a single source of truth for your guest list.
              </p>
            </div>
            <div className="text-xs uppercase tracking-widest text-zinc-300 grid grid-cols-3 gap-6 border-t border-white/20 pt-6">
              <div><div className="text-white text-2xl font-heading font-bold">QR</div><div className="mt-1">Scan & check-in</div></div>
              <div><div className="text-white text-2xl font-heading font-bold">Seat</div><div className="mt-1">Visual dashboard</div></div>
              <div><div className="text-white text-2xl font-heading font-bold">DB</div><div className="mt-1">Guest registry</div></div>
            </div>
          </div>

          <div className="flex items-center justify-center p-6 lg:p-12">
            <form onSubmit={onSubmit}
              className="w-full max-w-sm space-y-6 bg-white/95 backdrop-blur-md p-8 border-2 border-white/30 shadow-[8px_8px_0_0_rgba(0,0,0,0.25)]"
              data-testid="login-form">
              <div className="flex justify-center mb-1">
                <img src="/guestify-logo.png" alt="GuestifyTL"
                  className="w-56 h-auto" data-testid="login-logo-desktop" />
              </div>
              <div className="space-y-2 text-center">
                <div className="text-xs uppercase tracking-[0.3em] text-zinc-500">Sign in</div>
                <h2 className="font-heading text-3xl font-bold tracking-tight">Welcome back</h2>
                <p className="text-sm text-zinc-600">Access your organizer console.</p>
              </div>

              {error && (
                <div className="border border-red-500 bg-red-50 text-red-700 px-4 py-3 text-sm" data-testid="login-error">
                  {error}
                </div>
              )}

              <div>
                <label className="label-flat">Email</label>
                <input
                  type="email" required
                  className="input-flat"
                  value={email} onChange={(e) => setEmail(e.target.value)}
                  data-testid="login-email-input"
                />
              </div>
              <div>
                <label className="label-flat">Password</label>
                <input
                  type="password" required
                  className="input-flat"
                  value={password} onChange={(e) => setPassword(e.target.value)}
                  data-testid="login-password-input"
                />
              </div>

              <button type="submit" disabled={loading}
                className="btn-primary w-full flex items-center justify-center gap-2"
                data-testid="login-submit-button">
                {loading ? "Signing in…" : <>Sign in <ArrowRight size={16} weight="bold" /></>}
              </button>

              <div className="text-sm text-zinc-600 text-center border-t border-zinc-200 pt-4">
                <div className="text-xs uppercase tracking-widest text-zinc-500 mb-2">Private System · Team Access Only</div>
                <div className="text-xs">Need an account? Contact your admin.</div>
              </div>
            </form>
          </div>
        </div>
        <div className="text-center text-[10px] uppercase tracking-[0.3em] text-white/80 pb-4 px-6">
          © {new Date().getFullYear()} Guestify-TL · Timor-Leste
        </div>
      </div>
    </div>
  );
}
