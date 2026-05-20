import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import { api, formatApiErrorDetail } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useBranding } from "../context/BrandingContext";
import ImageUploadField from "../components/ImageUploadField";
import AudioUploadField from "../components/AudioUploadField";
import { Plus, Trash, X, ShieldCheck, User, PencilSimple, CalendarBlank, Image as ImageIcon, MusicNotes } from "@phosphor-icons/react";

export default function AdminUsers() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "user" });
  const [membershipsFor, setMembershipsFor] = useState(null); // user obj
  const [memberships, setMemberships] = useState([]);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/admin/users");
      setUsers(data);
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    try {
      if (editing) {
        const body = { name: form.name, role: form.role };
        if (form.password) body.password = form.password;
        await api.put(`/admin/users/${editing.id}`, body);
      } else {
        await api.post("/admin/users", form);
      }
      setOpen(false);
      setEditing(null);
      setForm({ name: "", email: "", password: "", role: "user" });
      load();
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const remove = async (u) => {
    if (u.id === me.id) return;
    if (!window.confirm(`Remove ${u.email}? This cannot be undone.`)) return;
    try {
      await api.delete(`/admin/users/${u.id}`);
      load();
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const startEdit = (u) => {
    setEditing(u);
    setForm({ name: u.name, email: u.email, password: "", role: u.role || "user" });
    setOpen(true);
  };

  const openMemberships = async (u) => {
    setMembershipsFor(u);
    setMemberships([]);
    try {
      const { data } = await api.get(`/admin/users/${u.id}/memberships`);
      setMemberships(data);
    } catch (e) {
      setError(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const adminCount = users.filter((u) => u.role === "admin").length;
  const userCount = users.filter((u) => u.role !== "admin").length;

  return (
    <Layout>
      <div className="max-w-5xl mx-auto px-6 py-10">
        <div className="flex items-end justify-between flex-wrap gap-6 mb-8">
          <div>
            <div className="text-xs uppercase tracking-[0.3em] text-zinc-500 mb-2">Admin · Team Management</div>
            <h1 className="font-heading text-4xl md:text-5xl font-bold tracking-tight text-zinc-950">Team Members</h1>
            <p className="text-zinc-600 mt-2">
              {adminCount} admin · {userCount} user · Manage roles & access for your private team.
            </p>
          </div>
          <button onClick={() => { setEditing(null); setForm({ name: "", email: "", password: "", role: "user" }); setOpen(true); }}
            className="btn-primary flex items-center gap-2" data-testid="add-user-button">
            <Plus size={16} weight="bold" /> Add Member
          </button>
        </div>

        {error && (
          <div className="border border-red-500 bg-red-50 text-red-700 px-4 py-3 text-sm mb-6" data-testid="admin-error">{error}</div>
        )}

        <BrandingSection />

        <div className="border border-zinc-200 bg-white">
          <div className="grid grid-cols-12 border-b-2 border-zinc-900 bg-zinc-50 px-4 py-3 text-xs uppercase tracking-wider font-bold">
            <div className="col-span-4">Name</div>
            <div className="col-span-4">Email</div>
            <div className="col-span-2">Role</div>
            <div className="col-span-2 text-right">Actions</div>
          </div>
          {loading ? (
            <div className="p-6 text-sm text-zinc-500 uppercase tracking-widest">Loading…</div>
          ) : users.length === 0 ? (
            <div className="p-6 text-sm text-zinc-500">No team members.</div>
          ) : users.map((u) => (
            <div key={u.id} className="grid grid-cols-12 px-4 py-3 border-b border-zinc-100 items-center hover:bg-zinc-50"
              data-testid={`user-row-${u.id}`}>
              <div className="col-span-4 flex items-center gap-2">
                <div className="w-8 h-8 bg-zinc-100 border border-zinc-300 flex items-center justify-center text-xs font-bold">
                  {u.name?.charAt(0).toUpperCase() || "?"}
                </div>
                <div>
                  <div className="font-medium">{u.name}</div>
                  {u.id === me?.id && (
                    <div className="text-[10px] uppercase tracking-widest text-zinc-500">You</div>
                  )}
                </div>
              </div>
              <div className="col-span-4 text-sm text-zinc-700 truncate" title={u.email}>{u.email}</div>
              <div className="col-span-2">
                {u.role === "admin" ? (
                  <span className="inline-flex items-center gap-1 px-2 py-1 border border-zinc-950 bg-zinc-950 text-white text-xs uppercase tracking-wide font-bold">
                    <ShieldCheck size={12} weight="bold" /> Admin
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-1 border border-zinc-300 text-zinc-700 text-xs uppercase tracking-wide font-bold">
                    <User size={12} weight="bold" /> User
                  </span>
                )}
              </div>
              <div className="col-span-2 text-right">
                {u.role !== "admin" && (
                  <button onClick={() => openMemberships(u)} className="btn-ghost"
                    title="View event memberships" data-testid={`memberships-${u.id}`}>
                    <CalendarBlank size={16} weight="bold" />
                  </button>
                )}
                <button onClick={() => startEdit(u)} className="btn-ghost"
                  title="Edit" data-testid={`edit-user-${u.id}`}>
                  <PencilSimple size={16} weight="bold" />
                </button>
                <button onClick={() => remove(u)} disabled={u.id === me?.id}
                  className="btn-ghost hover:!text-red-600 disabled:opacity-30 disabled:cursor-not-allowed"
                  title={u.id === me?.id ? "Cannot delete yourself" : "Delete"}
                  data-testid={`delete-user-${u.id}`}>
                  <Trash size={16} weight="bold" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="border border-zinc-200 mt-6 p-4 bg-zinc-50 text-xs text-zinc-600 leading-relaxed">
          <div className="font-bold uppercase tracking-widest text-zinc-700 mb-1">Permissions Reference</div>
          <div className="grid md:grid-cols-2 gap-3 mt-2">
            <div>
              <div className="font-bold text-zinc-900">Admin</div>
              <div>Full access: create/edit/delete events, guests, tables. Import & export QR codes. Manage team members.</div>
            </div>
            <div>
              <div className="font-bold text-zinc-900">User</div>
              <div>View all events. QR scan check-in. Update guest status. Assign/unassign seats. Cannot add or delete records.</div>
            </div>
          </div>
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <form onClick={(e) => e.stopPropagation()} onSubmit={submit}
            className="bg-white max-w-md w-full border border-zinc-900 p-6 space-y-4"
            data-testid="user-modal">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-[0.3em] text-zinc-500">{editing ? "Edit" : "New"}</div>
                <h3 className="font-heading text-xl font-bold">{editing ? "Edit Member" : "Add Member"}</h3>
              </div>
              <button type="button" onClick={() => setOpen(false)}><X size={18} weight="bold" /></button>
            </div>
            <div>
              <label className="label-flat">Full Name</label>
              <input required className="input-flat" value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                data-testid="user-name-input" />
            </div>
            <div>
              <label className="label-flat">Email</label>
              <input required type="email" className="input-flat" value={form.email} disabled={!!editing}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                data-testid="user-email-input" />
              {editing && <div className="text-xs text-zinc-500 mt-1">Email cannot be changed</div>}
            </div>
            <div>
              <label className="label-flat">{editing ? "New Password (leave blank to keep current)" : "Password (min 6 chars)"}</label>
              <input type="password" minLength={editing ? undefined : 6} required={!editing}
                className="input-flat" value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                data-testid="user-password-input" />
            </div>
            <div>
              <label className="label-flat">Role</label>
              <div className="flex border border-zinc-300" data-testid="role-toggle">
                {["user", "admin"].map((r) => (
                  <button key={r} type="button"
                    disabled={editing && editing.id === me?.id && r !== "admin"}
                    onClick={() => setForm({ ...form, role: r })}
                    className={`flex-1 px-4 py-2 text-xs uppercase tracking-wider font-bold transition-colors disabled:opacity-50 ${
                      form.role === r ? "bg-zinc-950 text-white" : "bg-white text-zinc-700 hover:bg-zinc-50"
                    }`}
                    data-testid={`role-${r}`}>
                    {r === "admin" ? <ShieldCheck size={14} weight="bold" className="inline mr-1" /> : <User size={14} weight="bold" className="inline mr-1" />}
                    {r}
                  </button>
                ))}
              </div>
              {editing && editing.id === me?.id && (
                <div className="text-xs text-yellow-700 mt-1">You can't demote yourself to user</div>
              )}
            </div>
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setOpen(false)} className="btn-secondary flex-1">Cancel</button>
              <button type="submit" className="btn-primary flex-1" data-testid="submit-user">
                {editing ? "Save" : "Create Member"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Memberships modal */}
      {membershipsFor && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setMembershipsFor(null)}>
          <div onClick={(e) => e.stopPropagation()}
            className="bg-white max-w-lg w-full border border-zinc-900 p-6 space-y-4 max-h-[80vh] overflow-y-auto"
            data-testid="memberships-modal">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs uppercase tracking-widest text-zinc-500">Event Memberships</div>
                <h3 className="font-heading text-xl font-bold">{membershipsFor.name}</h3>
                <div className="text-xs text-zinc-600">{membershipsFor.email}</div>
              </div>
              <button onClick={() => setMembershipsFor(null)}><X size={18} weight="bold" /></button>
            </div>
            {memberships.length === 0 ? (
              <div className="text-sm text-zinc-500 border border-dashed border-zinc-300 p-4 text-center">
                Not assigned to any events yet.
                <div className="text-xs mt-1">Open an event → "Event Team" → Add Member.</div>
              </div>
            ) : (
              <div className="border border-zinc-200 divide-y divide-zinc-100">
                {memberships.map((m) => (
                  <div key={m.event_id} className="px-4 py-3 flex items-center justify-between"
                    data-testid={`membership-row-${m.event_id}`}>
                    <div>
                      <div className="font-medium text-sm">{m.event_name}</div>
                      {m.event_date && (
                        <div className="text-xs text-zinc-500">{m.event_date}</div>
                      )}
                    </div>
                    <span className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] uppercase tracking-wider font-bold ${
                      m.role === "subadmin"
                        ? "border border-zinc-950 bg-zinc-950 text-white"
                        : "border border-zinc-300 text-zinc-700"
                    }`}>
                      {m.role === "subadmin" ? <ShieldCheck size={10} weight="bold" /> : <User size={10} weight="bold" />}
                      {m.role}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="text-xs text-zinc-500 border-t border-zinc-200 pt-3">
              To add/remove this user from events, open the event page and use the "Event Team" section.
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}

function BrandingSection() {
  const { bg, sound, setBg, setSound } = useBranding();
  const [draftBg, setDraftBg] = useState(bg || "");
  const [draftSound, setDraftSound] = useState(sound || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => { setDraftBg(bg || ""); }, [bg]);
  useEffect(() => { setDraftSound(sound || ""); }, [sound]);

  const save = async () => {
    setBusy(true);
    setMsg("");
    try {
      const { data } = await api.put("/branding", {
        background_image_url: draftBg || null,
        welcome_sound_url: draftSound || null,
      });
      setBg(data.background_image_url || null);
      setSound(data.welcome_sound_url || null);
      setMsg("Branding updated.");
    } catch (e) {
      setMsg(formatApiErrorDetail(e.response?.data?.detail) || e.message);
    } finally {
      setBusy(false);
      setTimeout(() => setMsg(""), 3000);
    }
  };

  const dirty = (draftBg || "") !== (bg || "") || (draftSound || "") !== (sound || "");

  return (
    <div className="border-2 border-zinc-900 bg-white p-5 mb-6" data-testid="branding-section">
      <div className="flex items-center gap-2 mb-1">
        <ImageIcon size={18} weight="bold" />
        <h2 className="font-heading text-xl font-bold">Site Branding</h2>
      </div>
      <p className="text-sm text-zinc-600 mb-4">
        Upload a JPG / PNG for site-wide background, and an optional MP3 to play on Live Board when a guest checks in.
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <div className="text-xs uppercase tracking-widest text-zinc-700 font-bold mb-2 flex items-center gap-1">
            <ImageIcon size={14} weight="bold" /> Background Image
          </div>
          <ImageUploadField
            value={draftBg}
            onChange={setDraftBg}
            testid="branding-bg-upload"
            hint="High-res landscape. Max 2 MB."
            maxMB={2}
          />
        </div>
        <div>
          <div className="text-xs uppercase tracking-widest text-zinc-700 font-bold mb-2 flex items-center gap-1">
            <MusicNotes size={14} weight="bold" /> Welcome Sound (Live Board)
          </div>
          <AudioUploadField
            value={draftSound}
            onChange={setDraftSound}
            testid="branding-sound-upload"
            hint="Short MP3/WAV — replaces the voice when a guest checks in."
            maxKB={500}
          />
        </div>
      </div>
      <div className="flex items-center gap-3 mt-4">
        <button
          onClick={save}
          disabled={!dirty || busy}
          className="btn-primary disabled:opacity-40"
          data-testid="branding-save-button">
          {busy ? "Saving…" : dirty ? "Save Branding" : "Saved"}
        </button>
        {msg && <span className="text-sm text-zinc-700">{msg}</span>}
      </div>
    </div>
  );
}

