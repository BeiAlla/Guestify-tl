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
      <header className="border-b border-zinc-200 bg-white/90 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link to="/events" className="flex items-center gap-3" data-testid="brand-home-link">
            <div className="w-8 h-8 bg-zinc-950 flex items-center justify-center">
              <CalendarBlank size={18} color="#ffffff" weight="bold" />
            </div>
            <div className="font-heading font-bold text-lg tracking-tight">Guestify-TL</div>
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
      <footer className="border-t border-zinc-200 py-6 mt-12">
        <div className="max-w-7xl mx-auto px-6 text-xs uppercase tracking-widest text-zinc-500 flex justify-between">
          <span>© {new Date().getFullYear()} Guestify-TL</span>
          <span>{isAdmin ? "Admin" : "Team"} Console v1</span>
        </div>
      </footer>
      {changePwOpen && <ChangePasswordModal onClose={() => setChangePwOpen(false)} />}
    </div>
  );
}
