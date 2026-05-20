import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { CalendarBlank, ArrowRight } from "@phosphor-icons/react";

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (password.length < 6) return setError("Password must be at least 6 characters.");
    setLoading(true);
    const r = await register(name, email, password);
    setLoading(false);
    if (r.ok) navigate("/events");
    else setError(r.error || "Registration failed");
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white">
      <div className="hidden lg:flex flex-col justify-between p-12 bg-zinc-950 text-white">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-white flex items-center justify-center">
            <CalendarBlank size={20} color="#09090b" weight="bold" />
          </div>
          <div className="font-heading font-bold text-xl">Guestify-TL</div>
        </div>
        <div className="space-y-6">
          <p className="text-xs uppercase tracking-[0.3em] text-zinc-400">New Operator</p>
          <h1 className="font-heading text-5xl font-bold leading-tight tracking-tight">
            Set up your<br/>first event in minutes.
          </h1>
          <p className="text-zinc-400 max-w-md leading-relaxed">
            Create your account, add guests, generate QR passes, and start scanning at the door.
          </p>
        </div>
        <div className="text-xs uppercase tracking-widest text-zinc-500 border-t border-zinc-800 pt-6">
          Free to start • No credit card required
        </div>
      </div>

      <div className="flex items-center justify-center p-6 lg:p-12">
        <form onSubmit={onSubmit} className="w-full max-w-sm space-y-6" data-testid="register-form">
          <div className="space-y-2">
            <div className="text-xs uppercase tracking-[0.3em] text-zinc-500">Sign up</div>
            <h2 className="font-heading text-3xl font-bold tracking-tight">Create account</h2>
            <p className="text-sm text-zinc-600">Build your organizer console.</p>
          </div>

          {error && (
            <div className="border border-red-500 bg-red-50 text-red-700 px-4 py-3 text-sm" data-testid="register-error">
              {error}
            </div>
          )}

          <div>
            <label className="label-flat">Full Name</label>
            <input type="text" required className="input-flat"
              value={name} onChange={(e) => setName(e.target.value)}
              data-testid="register-name-input" />
          </div>
          <div>
            <label className="label-flat">Email</label>
            <input type="email" required className="input-flat"
              value={email} onChange={(e) => setEmail(e.target.value)}
              data-testid="register-email-input" />
          </div>
          <div>
            <label className="label-flat">Password</label>
            <input type="password" required className="input-flat"
              value={password} onChange={(e) => setPassword(e.target.value)}
              data-testid="register-password-input" />
          </div>

          <button type="submit" disabled={loading}
            className="btn-primary w-full flex items-center justify-center gap-2"
            data-testid="register-submit-button">
            {loading ? "Creating…" : <>Create account <ArrowRight size={16} weight="bold" /></>}
          </button>

          <div className="text-sm text-zinc-600 text-center">
            Already have an account?{" "}
            <Link to="/login" className="text-zinc-950 font-medium underline underline-offset-4"
              data-testid="link-to-login">Sign in</Link>
          </div>
        </form>
      </div>
    </div>
  );
}
