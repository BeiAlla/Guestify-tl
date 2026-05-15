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
    <div className="min-h-screen grid lg:grid-cols-2 bg-white">
      <div className="hidden lg:flex flex-col justify-between p-12 bg-zinc-950 text-white">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-white flex items-center justify-center">
            <CalendarBlank size={20} color="#09090b" weight="bold" />
          </div>
          <div className="font-heading font-bold text-xl">EventOps</div>
        </div>
        <div className="space-y-6">
          <p className="text-xs uppercase tracking-[0.3em] text-zinc-400">Operator Console</p>
          <h1 className="font-heading text-5xl font-bold leading-tight tracking-tight">
            Run flawless<br/>events. End to end.
          </h1>
          <p className="text-zinc-400 max-w-md leading-relaxed">
            QR check-in, seat & table orchestration, and a single source of truth for your guest list.
          </p>
        </div>
        <div className="text-xs uppercase tracking-widest text-zinc-500 grid grid-cols-3 gap-6 border-t border-zinc-800 pt-6">
          <div><div className="text-white text-2xl font-heading font-bold">QR</div><div className="mt-1">Scan & check-in</div></div>
          <div><div className="text-white text-2xl font-heading font-bold">Seat</div><div className="mt-1">Visual dashboard</div></div>
          <div><div className="text-white text-2xl font-heading font-bold">DB</div><div className="mt-1">Guest registry</div></div>
        </div>
      </div>

      <div className="flex items-center justify-center p-6 lg:p-12">
        <form onSubmit={onSubmit} className="w-full max-w-sm space-y-6" data-testid="login-form">
          <div className="space-y-2">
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

          <div className="text-sm text-zinc-600 text-center">
            No account?{" "}
            <Link to="/register" className="text-zinc-950 font-medium underline underline-offset-4"
              data-testid="link-to-register">Create one</Link>
          </div>
          <div className="text-xs text-zinc-500 text-center border-t border-zinc-200 pt-4">
            Demo: <code className="bg-zinc-100 px-1.5 py-0.5">admin@example.com</code> / <code className="bg-zinc-100 px-1.5 py-0.5">admin123</code>
          </div>
        </form>
      </div>
    </div>
  );
}
