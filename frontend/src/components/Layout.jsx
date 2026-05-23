import { Link, useNavigate } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { SignOut, CalendarBlank, User, UsersThree, LockKey } from "@phosphor-icons/react";
import ChangePasswordModal from "./ChangePasswordModal";

export default function Layout({ children }) {
  const { user, logout, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [changePwOpen, setChangePwOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen flex flex-col has-site-bg-content">
      {/* Top banner — Timor-Leste landscape */}
      <div
        className="h-24 md:h-28 bg-cover bg-center relative border-b border-zinc-200"
        style={{ backgroundImage: "url(/timor-banner.jpg)", backgroundPosition: "center 35%" }}
        aria-hidden="true"
        data-testid="layout-top-banner">
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-white/80" />
      </div>
      <header className="border-b border-zinc-200 bg-white/90 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/events" className="flex items-center gap-3" data-testid="brand-home-link">
            <img src="/guestify-logo.png" alt="GuestifyTL" className="h-9 w-auto" />
            <span className="hidden sm:inline-block text-[10px] uppercase tracking-widest text-zinc-500 border border-zinc-200 px-1.5 py-0.5 ml-2">
              {isAdmin ? "Admin Console" : "Team Console"}
            </span>
          </Link>
          {user && user !== false && (
            <div className="flex items-center gap-3">
              {isAdmin && (
                <Link to="/admin/users"
                  className="btn-ghost flex items-center gap-2 text-sm uppercase tracking-wide font-bold"
                  data-testid="admin-users-link">
                  <UsersThree size={16} weight="bold" />
                  <span className="hidden md:inline">Team</span>
                </Link>
              )}
              <div className="hidden sm:flex items-center gap-2 text-sm text-zinc-700">
                <User size={16} weight="bold" />
                <span data-testid="header-user-email">{user.email}</span>
                <span className={`text-[10px] uppercase tracking-widest border px-1.5 py-0.5 ${
                  isAdmin
                    ? "border-zinc-950 bg-zinc-950 text-white"
                    : "border-zinc-300 text-zinc-700"
                }`} data-testid="header-role-badge">
                  {user.role || "user"}
                </span>
              </div>
              <button
                onClick={() => setChangePwOpen(true)}
                className="btn-ghost flex items-center gap-2 text-sm uppercase tracking-wide font-bold"
                title="Change password"
                data-testid="change-password-link">
                <LockKey size={16} weight="bold" />
                <span className="hidden md:inline">Password</span>
              </button>
              <button
                onClick={handleLogout}
                className="btn-secondary flex items-center gap-2"
                data-testid="logout-button"
              >
                <SignOut size={16} weight="bold" />
                <span className="hidden sm:inline">Logout</span>
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="flex-1">{children}</main>
      {/* Footer banner — same Timor-Leste image */}
      <div
        className="h-28 md:h-32 bg-cover relative mt-12"
        style={{ backgroundImage: "url(/timor-banner.jpg)", backgroundPosition: "center 65%" }}
        aria-hidden="true"
        data-testid="layout-footer-banner">
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/80 via-zinc-950/40 to-transparent" />
        <div className="absolute inset-0 flex items-end">
          <div className="max-w-7xl mx-auto w-full px-6 pb-4 text-[10px] uppercase tracking-[0.3em] text-white/90 flex justify-between items-center">
            <span>© {new Date().getFullYear()} Guestify-TL · Timor-Leste</span>
            <span>{isAdmin ? "Admin" : "Team"} Console v1</span>
          </div>
        </div>
      </div>
      {changePwOpen && <ChangePasswordModal onClose={() => setChangePwOpen(false)} />}
    </div>
  );
}
