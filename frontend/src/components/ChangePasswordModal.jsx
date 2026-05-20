import { useState } from "react";
import { api, formatApiErrorDetail } from "../lib/api";
import { X, LockKey, Eye, EyeSlash, CheckCircle } from "@phosphor-icons/react";

export default function ChangePasswordModal({ onClose }) {
  const [form, setForm] = useState({ current_password: "", new_password: "", confirm_password: "" });
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.new_password.length < 6) {
      setError("New password must be at least 6 characters.");
      return;
    }
    if (form.new_password !== form.confirm_password) {
      setError("New password and confirmation do not match.");
      return;
    }
    setBusy(true);
    try {
      await api.post("/auth/change-password", {
        current_password: form.current_password,
        new_password: form.new_password,
      });
      setSuccess(true);
      setForm({ current_password: "", new_password: "", confirm_password: "" });
      setTimeout(onClose, 1600);
    } catch (err) {
      setError(formatApiErrorDetail(err.response?.data?.detail) || err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
      data-testid="change-password-modal">
      <div
        className="bg-white w-full max-w-md border-2 border-zinc-950"
        onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <LockKey size={18} weight="bold" />
            <h2 className="font-heading font-bold text-lg">Change Password</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 hover:bg-zinc-100"
            aria-label="Close"
            data-testid="cp-close-button">
            <X size={18} weight="bold" />
          </button>
        </div>

        <form onSubmit={submit} className="p-5 space-y-4">
          {success ? (
            <div className="border border-emerald-500 bg-emerald-50 text-emerald-800 px-4 py-3 text-sm flex items-center gap-2"
              data-testid="cp-success">
              <CheckCircle size={18} weight="fill" />
              Password updated. You can use the new password next time.
            </div>
          ) : (
            <>
              <div>
                <label className="text-xs uppercase tracking-widest text-zinc-600 block mb-1">
                  Current Password
                </label>
                <input
                  type={showPw ? "text" : "password"}
                  className="input-flat w-full"
                  value={form.current_password}
                  onChange={(e) => setForm({ ...form, current_password: e.target.value })}
                  required
                  autoComplete="current-password"
                  data-testid="cp-current-input"
                />
              </div>

              <div>
                <label className="text-xs uppercase tracking-widest text-zinc-600 block mb-1">
                  New Password <span className="text-zinc-400">(min 6 chars)</span>
                </label>
                <input
                  type={showPw ? "text" : "password"}
                  className="input-flat w-full"
                  value={form.new_password}
                  onChange={(e) => setForm({ ...form, new_password: e.target.value })}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  data-testid="cp-new-input"
                />
              </div>

              <div>
                <label className="text-xs uppercase tracking-widest text-zinc-600 block mb-1">
                  Confirm New Password
                </label>
                <input
                  type={showPw ? "text" : "password"}
                  className="input-flat w-full"
                  value={form.confirm_password}
                  onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
                  required
                  autoComplete="new-password"
                  data-testid="cp-confirm-input"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowPw(!showPw)}
                className="text-xs uppercase tracking-widest text-zinc-500 hover:text-zinc-900 flex items-center gap-1"
                data-testid="cp-toggle-visibility">
                {showPw ? <EyeSlash size={14} weight="bold" /> : <Eye size={14} weight="bold" />}
                {showPw ? "Hide" : "Show"} passwords
              </button>

              {error && (
                <div className="border border-red-500 bg-red-50 text-red-700 px-3 py-2 text-sm"
                  data-testid="cp-error">
                  {error}
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-secondary flex-1"
                  data-testid="cp-cancel-button">
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="btn-primary flex-1 disabled:opacity-50"
                  data-testid="cp-submit-button">
                  {busy ? "Updating…" : "Update Password"}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
