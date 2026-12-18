import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Lock,
  KeyRound,
  Loader2,
  ShieldCheck,
  ChevronRight,
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  LogOut,
} from "lucide-react";
import api, { getToken } from "../../config/api";
import {
  clearSession,
  dashboardRoleFor,
  decodeToken,
  mustChangePassword,
  readJSON,
  setMustChangePassword,
} from "../../config/session";

// Backend minimum (services/userService.js changeUserPassword).
const MIN_PASSWORD_LENGTH = 6;

const pickServerMessage = (err) =>
  err?.response?.data?.message || err?.response?.data?.error || "";

const storedRole = () => {
  try {
    const r = localStorage.getItem("role");
    return r === "serviceadmin" ? "service-admin" : r;
  } catch {
    return null;
  }
};

/**
 * Work out who is signed in and how their password is changed:
 *  - "user" accounts (admin / service-admin): POST /api/users/change-password
 *    { currentPassword, newPassword }; a temp-password session (token claim
 *    `pwdReset: true`) may omit currentPassword.
 *  - agency: PUT /api/agency/:id { oldPassword, password } (own record only).
 *  - responder: PUT /api/responderTeam/:id { oldPassword, password } (own team).
 */
const resolveAccount = () => {
  const claims = decodeToken(getToken()) || {};
  const role = (claims.type && dashboardRoleFor(claims)) || storedRole();

  if (role === "admin" || role === "service-admin") {
    return { role, kind: "user", viaTempLogin: claims.pwdReset === true };
  }
  if (role === "agency") {
    const id = claims.id ?? readJSON("agency")?.id;
    return { role, kind: "agency", id, viaTempLogin: false };
  }
  if (role === "responder") {
    let teamId = null;
    try {
      teamId = localStorage.getItem("responderTeamId");
    } catch {
      teamId = null;
    }
    const id = claims.id ?? readJSON("responder")?.id ?? teamId;
    return { role, kind: "responder", id, viaTempLogin: false };
  }
  return { role: null, kind: null, viaTempLogin: false };
};

const inputClass =
  "w-full bg-slate-50 border-2 border-slate-50 rounded-[1.5rem] px-14 py-5 text-base text-slate-900 focus:bg-white focus:border-blue-500 outline-none transition-all placeholder:text-slate-300 font-semibold shadow-sm focus:shadow-blue-100";

const PasswordField = ({
  label,
  name,
  value,
  onChange,
  visible,
  onToggle,
  placeholder,
  autoComplete,
  icon = Lock,
}) => {
  const Icon = icon;
  return (
    <div className="space-y-2">
      <label
        htmlFor={name}
        className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1"
      >
        {label}
      </label>
      <div className="relative group">
        <Icon className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-300 group-focus-within:text-blue-600 transition-colors" />
        <input
          id={name}
          name={name}
          type={visible ? "text" : "password"}
          value={value}
          onChange={onChange}
          className={inputClass}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required
        />
        <button
          type="button"
          onClick={onToggle}
          aria-label={visible ? "Hide password" : "Show password"}
          className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-300 hover:text-blue-600 transition-all p-1 z-20"
        >
          {visible ? <EyeOff size={20} /> : <Eye size={20} />}
        </button>
      </div>
    </div>
  );
};

const ChangePasswordPage = () => {
  const navigate = useNavigate();
  const account = useMemo(resolveAccount, []);
  const forced = mustChangePassword();
  const requireCurrent = !account.viaTempLogin;

  const [form, setForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [show, setShow] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (e) =>
    setForm({ ...form, [e.target.name]: e.target.value });
  const toggle = (name) => setShow((s) => ({ ...s, [name]: !s[name] }));

  const dashboardPath = account.role ? `/dashboard/${account.role}` : "/login";

  const signOut = () => {
    clearSession();
    navigate("/login", { replace: true });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const { currentPassword, newPassword, confirmPassword } = form;
    if (requireCurrent && !currentPassword) {
      return setError("Enter your current password.");
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return setError(
        `New password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
      );
    }
    if (newPassword !== confirmPassword) {
      return setError("New passwords do not match.");
    }
    if (requireCurrent && newPassword === currentPassword) {
      return setError("New password must be different from the current one.");
    }
    if (!account.kind || (account.kind !== "user" && account.id == null)) {
      return setError("Your session could not be verified. Please log in again.");
    }

    setLoading(true);
    try {
      if (account.kind === "user") {
        await api.post(
          "/users/change-password",
          requireCurrent ? { currentPassword, newPassword } : { newPassword },
        );
      } else {
        const path =
          account.kind === "agency"
            ? `/agency/${encodeURIComponent(account.id)}`
            : `/responderTeam/${encodeURIComponent(account.id)}`;
        await api.put(path, {
          oldPassword: currentPassword,
          password: newPassword,
        });
      }

      setMustChangePassword(false);
      if (account.viaTempLogin) {
        // The temp-login token (pwdReset claim) stays valid until it expires and
        // would allow another change without the current password, so drop it
        // and make the user sign in again with the new password.
        clearSession();
        navigate("/login", {
          replace: true,
          state: { notice: "Password changed. Please sign in with your new password." },
        });
        return;
      }
      navigate(dashboardPath, { replace: true });
    } catch (err) {
      const status = err?.response?.status;
      setError(
        pickServerMessage(err) ||
          (status === 401
            ? "Your session has expired. Please log in again."
            : err?.response
              ? `Password change failed (server error ${status}).`
              : "Unable to reach the server. Check your connection and try again."),
      );
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900 flex items-center justify-center p-4 selection:bg-blue-200 overflow-hidden relative">
      <div
        className="absolute inset-0 pointer-events-none opacity-80"
        style={{
          background: `
            radial-gradient(circle at 10% 20%, #dbeafe 0%, transparent 40%),
            radial-gradient(circle at 90% 80%, #eff6ff 0%, transparent 40%)
          `,
        }}
      />

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 w-full max-w-xl shadow-[0_32px_64px_-12px_rgba(0,0,0,0.1)] rounded-[3rem] overflow-hidden bg-white border border-white"
      >
        <div className="p-8 lg:p-14 flex flex-col justify-center bg-white relative">
          <div className="mb-10">
            <div className="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center shadow-xl shadow-blue-200 mb-6">
              <ShieldCheck className="text-white" size={24} />
            </div>
            <h3 className="text-4xl font-black text-slate-900 tracking-tight">
              Change Password
            </h3>
            <p className="text-slate-500 mt-3 font-medium text-lg">
              {forced
                ? "You signed in with a temporary password. Choose a new password to continue."
                : "Update the password for your account."}
            </p>
          </div>

          <AnimatePresence mode="wait">
            {error && (
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                role="alert"
                className="bg-red-50 border border-red-100 p-4 rounded-2xl mb-8 flex items-center gap-3"
              >
                <div className="bg-red-500 p-1 rounded-full">
                  <AlertCircle className="w-4 h-4 text-white shrink-0" />
                </div>
                <p className="text-sm font-bold text-red-600 tracking-tight">
                  {error}
                </p>
              </motion.div>
            )}
          </AnimatePresence>

          <form onSubmit={handleSubmit} className="space-y-6">
            {requireCurrent && (
              <PasswordField
                label="Current Password"
                name="currentPassword"
                value={form.currentPassword}
                onChange={handleChange}
                visible={!!show.currentPassword}
                onToggle={() => toggle("currentPassword")}
                placeholder="Enter current password"
                autoComplete="current-password"
              />
            )}
            <PasswordField
              label="New Password"
              name="newPassword"
              value={form.newPassword}
              onChange={handleChange}
              visible={!!show.newPassword}
              onToggle={() => toggle("newPassword")}
              placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
              autoComplete="new-password"
              icon={KeyRound}
            />
            <PasswordField
              label="Confirm New Password"
              name="confirmPassword"
              value={form.confirmPassword}
              onChange={handleChange}
              visible={!!show.confirmPassword}
              onToggle={() => toggle("confirmPassword")}
              placeholder="Repeat new password"
              autoComplete="new-password"
              icon={KeyRound}
            />

            <motion.button
              type="submit"
              disabled={loading}
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white py-5 rounded-[1.5rem] font-black text-sm uppercase tracking-widest shadow-2xl shadow-blue-200 flex items-center justify-center transition-all disabled:opacity-50 mt-4"
            >
              {loading ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : (
                <span className="flex items-center gap-3">
                  Update Password <ChevronRight size={18} />
                </span>
              )}
            </motion.button>
          </form>

          {forced ? (
            <button
              type="button"
              onClick={signOut}
              className="mt-10 flex items-center gap-2 text-slate-400 hover:text-red-600 transition-all text-xs font-black uppercase tracking-tighter mx-auto relative z-20"
            >
              <LogOut size={14} />
              Sign out
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate(dashboardPath)}
              className="mt-10 flex items-center gap-2 text-slate-400 hover:text-blue-600 transition-all text-xs font-black uppercase tracking-tighter mx-auto relative z-20"
            >
              <ArrowLeft size={14} />
              Back to Dashboard
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default ChangePasswordPage;
