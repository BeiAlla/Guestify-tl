import { useEffect, useState } from "react";
import { api, formatApiErrorDetail } from "../lib/api";
import { Plus, Trash, X, ShieldCheck, User, UsersThree } from "@phosphor-icons/react";

export default function TeamSection({ eventId, canManage }) {
  const [members, setMembers] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [pickUserId, setPickUserId] = useState("");
  const [pickRole, setPickRole] = useState("user");
  const [error, setError] = useState("");

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const reqs = [api.get(`/events/${eventId}/members`)];
      if (canManage) reqs.push(api.get(`/admin/users`));
      const responses = await Promise.all(reqs);
      setMembers(responses[0].data);
      if (canManage) setUsers(responses[1].data);
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [eventId, canManage]);

  const subadmins = members.filter((m) => m.role === "subadmin");
  const regularUsers = members.filter((m) => m.role === "user");

  const addMember = async (e) => {
    e.preventDefault();
    if (!pickUserId) return;
    setError("");
    try {
      await api.post(`/events/${eventId}/members`, { user_id: pickUserId, role: pickRole });
      setPickUserId("");
      setPickRole("user");
      setOpen(false);
      load();
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const removeMember = async (m) => {
    if (!window.confirm(`Remove ${m.email} from this event?`)) return;
    try {
      await api.delete(`/events/${eventId}/members/${m.user_id}`);
      load();
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const changeRole = async (m, newRole) => {
    try {
      await api.put(`/events/${eventId}/members/${m.user_id}`, { role: newRole });
      load();
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const assignedIds = new Set(members.map((m) => m.user_id));
  const availableUsers = users.filter((u) => !assignedIds.has(u.id) && u.role !== "admin");

  if (loading) return (
    <div className="text-xs uppercase tracking-widest text-zinc-500 anim-fade-up delay-800">
      Loading team…
    </div>
  );

  return (
    <div className="border border-zinc-200 mb-10 anim-fade-up delay-800" data-testid="team-section">
      <div className="bg-zinc-50 border-b border-zinc-200 px-4 py-3 flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <UsersThree size={18} weight="bold" />
          <h3 className="font-heading font-bold text-sm uppercase tracking-wider">Event Team</h3>
          <span className="text-xs text-zinc-500">
            · {subadmins.length} sub-admin · {regularUsers.length} user
          </span>
        </div>
        {canManage && (
          <button onClick={() => setOpen(true)} className="btn-primary !py-1.5 !px-3 text-xs flex items-center gap-1"
            data-testid="add-member-button">
            <Plus size={12} weight="bold" /> Add Member
          </button>
        )}
      </div>
      {error && (
        <div className="border-b border-red-500 bg-red-50 text-red-700 px-4 py-2 text-sm">{error}</div>
      )}
      {members.length === 0 ? (
        <div className="p-4 text-sm text-zinc-500">
          No team members assigned yet. {canManage ? "Click \"Add Member\" to assign sub-admins or users." : "Ask the admin to assign team members."}
        </div>
      ) : (
        <div className="divide-y divide-zinc-100">
          {members.map((m) => (
            <div key={m.user_id} className="px-4 py-3 flex items-center gap-3 hover:bg-zinc-50"
              data-testid={`member-row-${m.user_id}`}>
              <div className="w-8 h-8 bg-zinc-100 border border-zinc-300 flex items-center justify-center text-xs font-bold flex-shrink-0">
                {m.name?.charAt(0).toUpperCase() || "?"}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm truncate">{m.name}</div>
                <div className="text-xs text-zinc-500 truncate">{m.email}</div>
              </div>
              {canManage ? (
                <select value={m.role} onChange={(e) => changeRole(m, e.target.value)}
                  className={`border px-2 py-1 text-xs uppercase tracking-wider font-bold cursor-pointer rounded-none ${
                    m.role === "subadmin"
                      ? "border-zinc-950 bg-zinc-950 text-white"
                      : "border-zinc-300 text-zinc-700 bg-white"
                  }`}
                  data-testid={`member-role-${m.user_id}`}>
                  <option value="user">User</option>
                  <option value="subadmin">Sub-admin</option>
                </select>
              ) : (
                <span className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] uppercase tracking-wider font-bold ${
                  m.role === "subadmin"
                    ? "border border-zinc-950 bg-zinc-950 text-white"
                    : "border border-zinc-300 text-zinc-700"
                }`}>
                  {m.role === "subadmin" ? <ShieldCheck size={10} weight="bold" /> : <User size={10} weight="bold" />}
                  {m.role}
                </span>
              )}
              {canManage && (
                <button onClick={() => removeMember(m)} className="btn-ghost hover:!text-red-600"
                  data-testid={`remove-member-${m.user_id}`}>
                  <Trash size={14} weight="bold" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {open && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={addMember}
            className="bg-white max-w-md w-full border border-zinc-900 p-6 space-y-4" data-testid="add-member-modal">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-xl font-bold">Add Team Member</h3>
              <button type="button" onClick={() => setOpen(false)}><X size={18} weight="bold" /></button>
            </div>
            <div>
              <label className="label-flat">User</label>
              <select value={pickUserId} onChange={(e) => setPickUserId(e.target.value)}
                className="input-flat" required data-testid="pick-user-select">
                <option value="">— Select a user —</option>
                {availableUsers.map((u) => (
                  <option key={u.id} value={u.id}>{u.name} ({u.email})</option>
                ))}
              </select>
              {availableUsers.length === 0 && (
                <div className="text-xs text-yellow-700 mt-1">All non-admin users are already assigned. Add new members in the Team page.</div>
              )}
            </div>
            <div>
              <label className="label-flat">Role for this event</label>
              <div className="flex border border-zinc-300">
                {["user", "subadmin"].map((r) => (
                  <button key={r} type="button" onClick={() => setPickRole(r)}
                    className={`flex-1 px-4 py-2 text-xs uppercase tracking-wider font-bold ${
                      pickRole === r ? "bg-zinc-950 text-white" : "bg-white text-zinc-700 hover:bg-zinc-50"
                    }`}
                    data-testid={`pick-role-${r}`}>
                    {r === "subadmin" ? <ShieldCheck size={12} weight="bold" className="inline mr-1" /> : <User size={12} weight="bold" className="inline mr-1" />}
                    {r === "subadmin" ? "Sub-admin" : "User"}
                  </button>
                ))}
              </div>
              <div className="text-xs text-zinc-500 mt-2">
                {pickRole === "subadmin"
                  ? "Sub-admin: full CRUD on guests, tables, import/export for this event."
                  : "User: scan QR check-in + view seats only. Read-only access."}
              </div>
            </div>
            <button type="submit" className="btn-primary w-full" data-testid="submit-add-member"
              disabled={!pickUserId}>
              Add to Event
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
