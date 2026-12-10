import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import {
  Camera,
  Check,
  Clock,
  Eye,
  EyeOff,
  FileText,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Receipt,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  User,
  Wallet,
  Building2,
  CalendarDays,
  BadgeCheck,
} from "lucide-react";
import { Button } from "../../shadcn/components/ui/button";
import { Input } from "../../shadcn/components/ui/input";
import { Label } from "../../shadcn/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "../../shadcn/components/ui/avatar";
import { appToast } from "../../shadcn/components/ui/appToast";
import { useAuth } from "../context/AuthContext";

const API_BASE = import.meta.env.VITE_API_BASE_URL;
const MAX_AVATAR_MB = 5;
const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];

const money = (v) =>
  Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtDate = (d, pattern = "dd MMM yyyy") => {
  if (!d) return "—";
  const x = new Date(d);
  return isNaN(x.getTime()) ? "—" : format(x, pattern);
};
const initialsOf = (name = "") =>
  String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0))
    .join("")
    .toUpperCase() || "U";

/* ─── permissions grouped by module: SALE_CREATE -> Sale: Create ─── */
const ACTION_TONE = {
  CREATE: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  READ: "bg-sky-50 text-sky-700 ring-sky-200",
  EDIT: "bg-amber-50 text-amber-700 ring-amber-200",
  DELETE: "bg-rose-50 text-rose-700 ring-rose-200",
};
const OTHER_TONE = "bg-violet-50 text-violet-700 ring-violet-200";
const title = (s) =>
  String(s)
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
function groupPermissions(permissions = []) {
  const groups = new Map();
  for (const p of permissions) {
    const i = p.lastIndexOf("_");
    const module = i > 0 ? p.slice(0, i) : p;
    const action = i > 0 ? p.slice(i + 1) : "ACCESS";
    if (!groups.has(module)) groups.set(module, []);
    groups.get(module).push(action);
  }
  return [...groups.entries()]
    .map(([module, actions]) => ({ module, label: title(module), actions }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/* ─── password strength ─── */
const RULES = [
  { key: "len", label: "At least 8 characters", test: (p) => p.length >= 8 },
  { key: "mix", label: "Upper and lower case letters", test: (p) => /[a-z]/.test(p) && /[A-Z]/.test(p) },
  { key: "num", label: "A number", test: (p) => /\d/.test(p) },
  { key: "sym", label: "A symbol (optional, stronger)", test: (p) => /[^A-Za-z0-9]/.test(p), optional: true },
];
const strengthOf = (p) => {
  if (!p) return { score: 0, label: "", bar: "bg-slate-200", text: "text-slate-400" };
  const score = RULES.filter((r) => r.test(p)).length + (p.length >= 12 ? 1 : 0);
  if (score <= 1) return { score: 1, label: "Weak", bar: "bg-rose-500", text: "text-rose-600" };
  if (score === 2) return { score: 2, label: "Fair", bar: "bg-amber-500", text: "text-amber-600" };
  if (score === 3) return { score: 3, label: "Good", bar: "bg-sky-500", text: "text-sky-600" };
  return { score: 4, label: "Strong", bar: "bg-emerald-500", text: "text-emerald-600" };
};

/* ─── small building blocks ─── */
const Card = ({ className = "", children }) => (
  <div className={`rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/80 ${className}`}>{children}</div>
);
const CardHead = ({ icon: Icon, title: t, sub, right }) => (
  <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600">
        <Icon className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0">
        <h2 className="truncate text-[15px] font-semibold text-slate-900">{t}</h2>
        {sub && <p className="truncate text-xs text-slate-500">{sub}</p>}
      </div>
    </div>
    {right}
  </div>
);
const InfoRow = ({ icon: Icon, label, children }) => (
  <div className="flex items-start gap-3 py-2.5">
    <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-50 text-slate-500">
      <Icon className="h-4 w-4" />
    </span>
    <div className="min-w-0">
      <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
      <div className="break-words text-sm font-medium text-slate-800">{children}</div>
    </div>
  </div>
);
const Stat = ({ icon: Icon, label, value, sub, tone }) => (
  <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200/80 transition-shadow hover:shadow-md">
    <div className="flex items-center gap-3">
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white shadow-sm ${tone}`}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500">{label}</p>
        <p className="truncate text-xl font-bold leading-tight text-slate-900" data-testid={`stat-${label}`}>
          {value}
        </p>
      </div>
    </div>
    {sub && <p className="mt-2 text-[11px] text-slate-400">{sub}</p>}
  </div>
);

const PwInput = ({ id, label, value, onChange, visible, onToggle, autoComplete }) => (
  <div className="space-y-1.5">
    <Label htmlFor={id} className="text-xs font-medium text-slate-600">
      {label}
    </Label>
    <div className="relative">
      <Input
        id={id}
        type={visible ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        className="h-10 rounded-xl pr-10"
      />
      <button
        type="button"
        onClick={onToggle}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  </div>
);

const TABS = [
  { id: "overview", label: "Overview", icon: Sparkles },
  { id: "personal", label: "Personal info", icon: User },
  { id: "security", label: "Security", icon: ShieldCheck },
];

export default function ProfilePage() {
  const { user, permissions, token: ctxToken, refreshProfile } = useAuth();
  const token = ctxToken || localStorage.getItem("token");
  const headers = useMemo(() => ({ Authorization: `Bearer ${token}` }), [token]);

  const [tab, setTab] = useState("overview");

  // The login response only carries the basics; load the full profile (last sign-in, branch, member since…) once on open.
  useEffect(() => {
    refreshProfile?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ── activity ── */
  const [stats, setStats] = useState(null);
  const [statsError, setStatsError] = useState("");
  useEffect(() => {
    if (!token) return undefined;
    const ctrl = new AbortController();
    fetch(`${API_BASE}/api/auth/profile-stats`, { headers, signal: ctrl.signal })
      .then((r) => r.json())
      .then((j) => {
        if (!j.success) throw new Error(j.error || "Failed to load your activity");
        setStats(j.data);
      })
      .catch((e) => {
        if (e.name !== "AbortError") setStatsError(e.message);
      });
    return () => ctrl.abort();
  }, [token, headers]);

  /* ── personal info ── */
  const [form, setForm] = useState({ fullName: "", phone: "" });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setForm({ fullName: user?.fullName || "", phone: user?.phone || "" });
  }, [user?.fullName, user?.phone]);
  const dirty = form.fullName.trim() !== (user?.fullName || "") || form.phone.trim() !== (user?.phone || "");

  const saveProfile = async () => {
    if (form.fullName.trim().length < 2) {
      appToast.warning("Please enter your full name");
      return;
    }
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append("fullName", form.fullName.trim());
      fd.append("phone", form.phone.trim());
      const res = await fetch(`${API_BASE}/api/auth/profile`, { method: "PUT", headers, body: fd });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || j.success === false) throw new Error(j.error || "Failed to save your profile");
      appToast.success("Profile updated");
      await refreshProfile?.(); // header, name and the token's name follow
    } catch (e) {
      appToast.error(e.message || "Failed to save your profile");
    } finally {
      setSaving(false);
    }
  };

  /* ── profile picture ── */
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [preview, setPreview] = useState(null);

  const sendAvatar = useCallback(
    async (fd, okMessage) => {
      setUploading(true);
      try {
        const res = await fetch(`${API_BASE}/api/auth/profile`, { method: "PUT", headers, body: fd });
        const j = await res.json().catch(() => ({}));
        if (!res.ok || j.success === false) throw new Error(j.error || "Could not update the picture");
        appToast.success(okMessage);
        await refreshProfile?.();
      } finally {
        setUploading(false);
        setPreview(null);
      }
    },
    [headers, refreshProfile],
  );

  const onPickFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!AVATAR_TYPES.includes(file.type)) {
      appToast.warning("Please choose a JPG, PNG or WebP image");
      return;
    }
    if (file.size > MAX_AVATAR_MB * 1024 * 1024) {
      appToast.warning(`The picture must be ${MAX_AVATAR_MB} MB or smaller`);
      return;
    }
    setPreview(URL.createObjectURL(file));
    const fd = new FormData();
    fd.append("avatar", file);
    try {
      await sendAvatar(fd, "Profile picture updated");
    } catch (err) {
      appToast.error(err.message || "Could not update the picture");
    }
  };
  const removeAvatar = async () => {
    const fd = new FormData();
    fd.append("removeAvatar", "true");
    try {
      await sendAvatar(fd, "Profile picture removed");
    } catch (err) {
      appToast.error(err.message || "Could not remove the picture");
    }
  };

  /* ── password ── */
  const [pw, setPw] = useState({ current: "", next: "", confirm: "" });
  const [show, setShow] = useState({ current: false, next: false, confirm: false });
  const [pwSaving, setPwSaving] = useState(false);
  const strength = strengthOf(pw.next);
  const pwReady =
    pw.current && RULES.filter((r) => !r.optional).every((r) => r.test(pw.next)) && pw.next === pw.confirm && pw.next !== pw.current;

  const changePassword = async () => {
    if (pw.next !== pw.confirm) {
      appToast.warning("The new passwords don't match");
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/change-password`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: pw.current, newPassword: pw.next }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || j.success === false) throw new Error(j.error || "Failed to change the password");
      appToast.success("Password changed");
      setPw({ current: "", next: "", confirm: "" });
    } catch (e) {
      appToast.error(e.message || "Failed to change the password");
    } finally {
      setPwSaving(false);
    }
  };

  const groups = useMemo(() => groupPermissions(permissions || []), [permissions]);
  const [showAllAccess, setShowAllAccess] = useState(false);
  const shownGroups = showAllAccess ? groups : groups.slice(0, 6);

  const avatarSrc = preview || user?.avatar || "";
  const roleName = user?.role || "User";
  const branchLabel = user?.branch?.name || user?.branchName || "No branch";

  return (
    <div className="mx-auto w-full space-y-5 pb-10">
      {/* ───────── Hero ───────── */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-600 shadow-lg">
        <div className="pointer-events-none absolute -right-16 -top-20 h-72 w-72 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-sky-300/20 blur-3xl" />
        <div className="pointer-events-none absolute right-24 top-10 hidden h-24 w-24 rotate-12 rounded-3xl border border-white/10 md:block" />

        <div className="relative flex flex-col items-center gap-5 px-6 pb-7 pt-8 text-center sm:flex-row sm:items-end sm:text-left">
          {/* avatar with the camera */}
          <div className="relative shrink-0">
            <Avatar className="h-28 w-28 ring-4 ring-white/80 shadow-xl sm:h-32 sm:w-32">
              <AvatarImage src={avatarSrc} alt={user?.fullName} className="object-cover" />
              <AvatarFallback className="bg-gradient-to-br from-slate-100 to-slate-200 text-3xl font-bold text-indigo-700">
                {initialsOf(user?.fullName)}
              </AvatarFallback>
            </Avatar>
            {uploading && (
              <span className="absolute inset-0 grid place-items-center rounded-full bg-slate-900/55 text-white">
                <Loader2 className="h-7 w-7 animate-spin" />
              </span>
            )}
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              aria-label="Change profile picture"
              data-testid="avatar-camera"
              className="absolute bottom-1 right-1 grid h-9 w-9 place-items-center rounded-full bg-white text-indigo-700 shadow-lg ring-1 ring-slate-200 transition hover:scale-105 hover:bg-indigo-50 disabled:opacity-60"
            >
              <Camera className="h-4 w-4" />
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={onPickFile}
              data-testid="avatar-input"
            />
          </div>

          <div className="min-w-0 flex-1 text-white">
            <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <h1 className="truncate text-2xl font-bold tracking-tight sm:text-3xl" data-testid="profile-name">
                {user?.fullName || "—"}
              </h1>
              {user?.isActive !== false && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-100 ring-1 ring-emerald-300/40">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" /> Active
                </span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold ring-1 ring-white/25 backdrop-blur">
                <BadgeCheck className="h-3.5 w-3.5" /> {roleName}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium ring-1 ring-white/25 backdrop-blur">
                <Building2 className="h-3.5 w-3.5" /> {branchLabel}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium ring-1 ring-white/25 backdrop-blur">
                <Mail className="h-3.5 w-3.5" /> {user?.email || "—"}
              </span>
            </div>
          </div>

          <div className="hidden shrink-0 rounded-2xl bg-white/10 px-5 py-3 text-white ring-1 ring-white/20 backdrop-blur lg:block">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-sky-100">Member since</p>
            <p className="text-lg font-bold">{fmtDate(user?.createdAt, "MMM yyyy")}</p>
            <p className="text-[11px] text-sky-100/80">Last sign-in {user?.lastLoginAt ? fmtDate(user.lastLoginAt, "dd MMM, HH:mm") : "—"}</p>
          </div>
        </div>
      </div>

      {/* ───────── Body ───────── */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* left: account + access */}
        <div className="space-y-5">
          <Card>
            <CardHead icon={User} title="Account" sub="Who you are in the system" />
            <div className="divide-y divide-slate-100 px-5 py-1.5">
              <InfoRow icon={Mail} label="Email">
                {user?.email || "—"}
              </InfoRow>
              <InfoRow icon={Phone} label="Phone">
                {user?.phone || <span className="font-normal text-slate-400">Not added</span>}
              </InfoRow>
              <InfoRow icon={Building2} label="Branch">
                {branchLabel}
                {user?.branch?.code && <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">{user.branch.code}</span>}
              </InfoRow>
              <InfoRow icon={BadgeCheck} label="Role">
                {roleName}
              </InfoRow>
              <InfoRow icon={CalendarDays} label="Member since">
                {fmtDate(user?.createdAt)}
              </InfoRow>
              <InfoRow icon={Clock} label="Last sign-in">
                {user?.lastLoginAt ? fmtDate(user.lastLoginAt, "dd MMM yyyy, HH:mm") : "—"}
              </InfoRow>
            </div>
          </Card>

          <Card>
            <CardHead
              icon={ShieldCheck}
              title="Your access"
              sub={`${(permissions || []).length} permissions · ${groups.length} areas`}
            />
            <div className="space-y-3 px-5 py-4">
              {groups.length === 0 && <p className="text-sm text-slate-400">No permissions assigned.</p>}
              {shownGroups.map((g) => (
                <div key={g.module}>
                  <p className="mb-1 text-xs font-semibold text-slate-600">{g.label}</p>
                  <div className="flex flex-wrap gap-1">
                    {g.actions.map((a) => (
                      <span
                        key={a}
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ring-1 ${ACTION_TONE[a] || OTHER_TONE}`}
                      >
                        {title(a)}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
              {groups.length > 6 && (
                <button
                  type="button"
                  onClick={() => setShowAllAccess((v) => !v)}
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                  data-testid="toggle-access"
                >
                  {showAllAccess ? "Show less" : `Show all ${groups.length} areas`}
                </button>
              )}
            </div>
          </Card>
        </div>

        {/* right: tabs */}
        <div className="min-w-0 space-y-5">
          <div className="flex gap-1 rounded-2xl bg-slate-100/80 p-1 ring-1 ring-slate-200/70" role="tablist">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                data-testid={`tab-${id}`}
                className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-all ${
                  tab === id ? "bg-white text-indigo-700 shadow-sm ring-1 ring-slate-200" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>

          {/* ── Overview ── */}
          {tab === "overview" && (
            <div className="space-y-5" data-testid="panel-overview">
              <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
                <Stat
                  icon={Receipt}
                  label="Invoices this month"
                  value={stats ? stats.invoicesThisMonth : "…"}
                  sub={stats ? `${stats.invoices} in total` : ""}
                  tone="from-sky-500 to-blue-600"
                />
                <Stat
                  icon={TrendingUp}
                  label="Sales this month"
                  value={stats ? money(stats.salesThisMonth) : "…"}
                  sub="SAR, sell price"
                  tone="from-emerald-500 to-teal-600"
                />
                <Stat
                  icon={Wallet}
                  label="Total sales"
                  value={stats ? money(stats.salesTotal) : "…"}
                  sub={stats ? `Profit ${money(stats.profitTotal)}` : ""}
                  tone="from-violet-500 to-purple-600"
                />
                <Stat
                  icon={FileText}
                  label="Refunds & payments"
                  value={stats ? `${stats.refundsProcessed} · ${stats.paymentsRecorded}` : "…"}
                  sub="Refunds processed · payments recorded"
                  tone="from-amber-500 to-orange-600"
                />
              </div>

              <Card>
                <CardHead icon={Clock} title="Recent invoices" sub="The last invoices you created" />
                <div className="px-2 py-2 sm:px-3">
                  {statsError && <p className="px-3 py-6 text-center text-sm text-rose-500">{statsError}</p>}
                  {!statsError && !stats && <p className="px-3 py-6 text-center text-sm text-slate-400">Loading your activity…</p>}
                  {stats && stats.recent.length === 0 && (
                    <p className="px-3 py-8 text-center text-sm text-slate-400">You haven't created any invoice yet.</p>
                  )}
                  <ul className="divide-y divide-slate-100" data-testid="recent-list">
                    {stats?.recent.map((r) => (
                      <li key={r.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-slate-50">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600">
                          <Receipt className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-mono text-sm font-semibold text-slate-800">{r.invoiceNo}</p>
                          <p className="text-xs text-slate-400">
                            {fmtDate(r.date)} · {r.items} item{r.items === 1 ? "" : "s"}
                            {r.branch && (
                              <span className="ml-1.5 inline-flex items-center gap-0.5">
                                · <MapPin className="h-3 w-3" /> {r.branch}
                              </span>
                            )}
                          </p>
                        </div>
                        <p className="shrink-0 text-sm font-bold tabular-nums text-slate-900">{money(r.total)}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              </Card>
            </div>
          )}

          {/* ── Personal info ── */}
          {tab === "personal" && (
            <div className="space-y-5" data-testid="panel-personal">
              <Card>
                <CardHead icon={Camera} title="Profile picture" sub="JPG, PNG or WebP · up to 5 MB" />
                <div className="flex flex-col items-center gap-4 px-5 py-5 sm:flex-row">
                  <Avatar className="h-20 w-20 shadow-md ring-2 ring-slate-100">
                    <AvatarImage src={avatarSrc} alt="" className="object-cover" />
                    <AvatarFallback className="bg-indigo-50 text-xl font-bold text-indigo-700">{initialsOf(user?.fullName)}</AvatarFallback>
                  </Avatar>
                  <div className="flex flex-1 flex-wrap items-center justify-center gap-2 sm:justify-start">
                    <Button onClick={() => fileRef.current?.click()} disabled={uploading} className="gap-2 rounded-xl">
                      {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                      {user?.avatar ? "Change picture" : "Upload picture"}
                    </Button>
                    {user?.avatar && (
                      <Button
                        variant="outline"
                        onClick={removeAvatar}
                        disabled={uploading}
                        className="gap-2 rounded-xl text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        data-testid="remove-avatar"
                      >
                        <Trash2 className="h-4 w-4" /> Remove
                      </Button>
                    )}
                  </div>
                </div>
              </Card>

              <Card>
                <CardHead
                  icon={User}
                  title="Personal information"
                  sub="Your name and phone are shown across the system"
                  right={
                    dirty ? (
                      <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200">
                        Unsaved changes
                      </span>
                    ) : null
                  }
                />
                <div className="space-y-4 px-5 py-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="fullName" className="text-xs font-medium text-slate-600">
                        Full name
                      </Label>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input
                          id="fullName"
                          value={form.fullName}
                          onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                          className="h-10 rounded-xl pl-9"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="phone" className="text-xs font-medium text-slate-600">
                        Phone number
                      </Label>
                      <div className="relative">
                        <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input
                          id="phone"
                          value={form.phone}
                          onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                          placeholder="+966 5x xxx xxxx"
                          className="h-10 rounded-xl pl-9"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="email" className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                        Email <Lock className="h-3 w-3 text-slate-400" />
                      </Label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <Input id="email" value={user?.email || ""} readOnly disabled className="h-10 rounded-xl bg-slate-50 pl-9" />
                      </div>
                      <p className="text-[11px] text-slate-400">Your sign-in email is managed by an administrator.</p>
                    </div>
                    <div className="space-y-1.5">
                      <Label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                        Role & branch <Lock className="h-3 w-3 text-slate-400" />
                      </Label>
                      <div className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-600">
                        <BadgeCheck className="h-4 w-4 text-slate-400" /> {roleName} · {branchLabel}
                      </div>
                      <p className="text-[11px] text-slate-400">Set by an administrator.</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
                    <Button
                      variant="outline"
                      disabled={!dirty || saving}
                      onClick={() => setForm({ fullName: user?.fullName || "", phone: user?.phone || "" })}
                      className="gap-2 rounded-xl"
                    >
                      <RotateCcw className="h-4 w-4" /> Reset
                    </Button>
                    <Button onClick={saveProfile} disabled={!dirty || saving} className="gap-2 rounded-xl" data-testid="save-profile">
                      {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                      Save changes
                    </Button>
                  </div>
                </div>
              </Card>
            </div>
          )}

          {/* ── Security ── */}
          {tab === "security" && (
            <Card data-testid="panel-security">
              <CardHead icon={KeyRound} title="Change password" sub="Use a password you don't use anywhere else" />
              <div className="grid grid-cols-1 gap-6 px-5 py-5 md:grid-cols-[minmax(0,1fr)_260px]">
                <div className="space-y-4">
                  <PwInput
                    id="currentPassword"
                    label="Current password"
                    value={pw.current}
                    onChange={(v) => setPw((p) => ({ ...p, current: v }))}
                    visible={show.current}
                    onToggle={() => setShow((s) => ({ ...s, current: !s.current }))}
                    autoComplete="current-password"
                  />
                  <div>
                    <PwInput
                      id="newPassword"
                      label="New password"
                      value={pw.next}
                      onChange={(v) => setPw((p) => ({ ...p, next: v }))}
                      visible={show.next}
                      onToggle={() => setShow((s) => ({ ...s, next: !s.next }))}
                      autoComplete="new-password"
                    />
                    <div className="mt-2 flex items-center gap-2">
                      <div className="flex flex-1 gap-1">
                        {[1, 2, 3, 4].map((i) => (
                          <span key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= strength.score ? strength.bar : "bg-slate-200"}`} />
                        ))}
                      </div>
                      <span className={`w-12 text-right text-[11px] font-semibold ${strength.text}`} data-testid="strength">
                        {strength.label}
                      </span>
                    </div>
                  </div>
                  <PwInput
                    id="confirmPassword"
                    label="Confirm new password"
                    value={pw.confirm}
                    onChange={(v) => setPw((p) => ({ ...p, confirm: v }))}
                    visible={show.confirm}
                    onToggle={() => setShow((s) => ({ ...s, confirm: !s.confirm }))}
                    autoComplete="new-password"
                  />
                  {pw.confirm && pw.next !== pw.confirm && <p className="text-xs text-rose-500">The passwords don't match yet.</p>}
                  <div className="flex justify-end pt-1">
                    <Button onClick={changePassword} disabled={!pwReady || pwSaving} className="gap-2 rounded-xl" data-testid="change-password">
                      {pwSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                      Update password
                    </Button>
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-50 p-4 ring-1 ring-slate-200/70">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Your password should have</p>
                  <ul className="space-y-1.5">
                    {RULES.map((r) => {
                      const ok = r.test(pw.next);
                      return (
                        <li key={r.key} className={`flex items-center gap-2 text-xs ${ok ? "text-emerald-700" : "text-slate-500"}`}>
                          <span className={`grid h-4 w-4 place-items-center rounded-full ${ok ? "bg-emerald-500 text-white" : "bg-slate-200 text-transparent"}`}>
                            <Check className="h-3 w-3" />
                          </span>
                          {r.label}
                        </li>
                      );
                    })}
                  </ul>
                  <p className="mt-3 text-[11px] leading-relaxed text-slate-400">
                    After changing it you stay signed in on this device. If you think someone else knows your password, change it now.
                  </p>
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
