import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Mail,
  Lock,
  Loader2,
  ShieldCheck,
  ChevronRight,
  AlertCircle,
  ArrowLeft,
  Eye,
  EyeOff,
  Fingerprint,
  Activity,
} from "lucide-react";
import axios from "axios";
import { API_BASE } from "../../config/api";
import {
  clearSession,
  dashboardRoleFor,
  decodeToken,
  setMustChangePassword,
} from "../../config/session";

const NO_ACCESS_MESSAGE =
  "This account does not have access to the dashboard";

// HTTP statuses that mean "these credentials don't belong to this account
// type" — the only case in which we try the next login endpoint.
const NOT_THIS_ACCOUNT_STATUSES = new Set([400, 401, 404]);

const LOGIN_ENDPOINTS = {
  user: `${API_BASE}/api/users/login`,
  agency: `${API_BASE}/api/agency/agent-login`,
  responder: `${API_BASE}/api/responderTeam/login`,
};

const pickServerMessage = (err) =>
  err?.response?.data?.message || err?.response?.data?.error || "";

const LoginPage = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const handleChange = (e) =>
    setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    const identifier = form.email.trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);

    // Usernames only exist on agency accounts; emails may belong to any type.
    const kinds = isEmail ? ["user", "agency", "responder"] : ["agency"];

    try {
      clearSession();

      let session = null;
      let deniedAccount = false;
      const rejectionMessages = [];

      for (const kind of kinds) {
        let res;
        try {
          res = await axios.post(LOGIN_ENDPOINTS[kind], {
            username: identifier,
            email: identifier,
            password: form.password,
          });
        } catch (err) {
          const status = err?.response?.status;
          if (status && NOT_THIS_ACCOUNT_STATUSES.has(status)) {
            const msg = pickServerMessage(err);
            if (msg) rejectionMessages.push(msg);
            continue; // not this account type — try the next endpoint
          }
          // Network failure, 403, 5xx, ... — a real error, surface it.
          throw new Error(
            pickServerMessage(err) ||
              (err?.response
                ? `Login failed (server error ${status}). Please try again.`
                : "Unable to reach the server. Check your connection and try again."),
          );
        }

        const data = res?.data || {};
        const token = data.token || data.accessToken;
        if (!token) continue;

        const claims = decodeToken(token) || {};
        const accountData =
          data.user ||
          data.agency ||
          data.agent ||
          data.responder ||
          data.responderTeam ||
          {};

        // Identity comes from the server: token claims first; if the token
        // predates `type`, fall back to what this endpoint authenticates and
        // the role field the server returned. Never assume admin.
        const type = claims.type || kind;
        const role =
          type === "user" ? claims.role || data.user?.role : claims.role;

        const dashboardRole = dashboardRoleFor({ type, role });
        if (!dashboardRole) {
          deniedAccount = true;
          continue;
        }

        session = { data, token, dashboardRole, accountData };
        break;
      }

      if (!session) {
        if (deniedAccount) throw new Error(NO_ACCESS_MESSAGE);
        const specific = rejectionMessages.find(
          (m) => !/not found|invalid|missing|required/i.test(m),
        );
        throw new Error(specific || "Invalid email or password.");
      }

      const { data, token, dashboardRole, accountData } = session;
      localStorage.setItem("token", token);
      localStorage.setItem("role", dashboardRole);

      if (dashboardRole === "admin") {
        localStorage.setItem(
          "user",
          JSON.stringify({ ...accountData, role: "admin" }),
        );
      } else if (dashboardRole === "service-admin") {
        localStorage.setItem(
          "user",
          JSON.stringify({ ...accountData, role: "serviceadmin" }),
        );
      } else if (dashboardRole === "agency") {
        localStorage.setItem(
          "user",
          JSON.stringify({ ...accountData, role: "agency" }),
        );
        localStorage.setItem("agency", JSON.stringify(accountData));
      } else if (dashboardRole === "responder") {
        localStorage.setItem("responder", JSON.stringify(accountData));
        const teamId = accountData?.responderTeamId ?? accountData?.id;
        if (teamId) localStorage.setItem("responderTeamId", String(teamId));
      }

      setLoading(false);

      // users/login sets mustChangePassword after a temporary-password login;
      // the session stays locked to /change-password until it is changed.
      if (data.mustChangePassword === true) {
        setMustChangePassword(true);
        return navigate("/change-password", { replace: true });
      }
      return navigate(`/dashboard/${dashboardRole}`);
    } catch (err) {
      clearSession();
      setError(err?.message || "Authentication failed.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900 flex items-center justify-center p-4 selection:bg-blue-200 overflow-hidden relative">
      {/* Safe Mesh Background with disabled pointer interactions */}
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
        className="relative z-10 w-full max-w-5xl grid lg:grid-cols-2 shadow-[0_32px_64px_-12px_rgba(0,0,0,0.1)] rounded-[3rem] overflow-hidden bg-white border border-white"
      >
        {/* LEFT SECTION: Visual Brand */}
        <div className="hidden lg:flex flex-col justify-between p-16 bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 text-white relative overflow-hidden">
          <div className="absolute top-[-10%] right-[-10%] w-64 h-64 bg-white/10 rounded-full blur-3xl" />
          <div className="absolute bottom-[-10%] left-[-10%] w-64 h-64 bg-blue-400/20 rounded-full blur-3xl" />

          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-16">
              <div className="w-12 h-12 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center border border-white/30 shadow-xl">
                <Activity className="text-white" size={24} />
              </div>
              <h1 className="text-2xl font-black tracking-tighter uppercase">
                Bahir<span className="text-blue-200">Link</span>
              </h1>
            </div>

            <div className="space-y-6">
              <h2 className="text-5xl font-extrabold leading-[1.1] tracking-tight">
                Command & <br />
                <span className="text-blue-200">Control.</span>
              </h2>
              <p className="text-blue-100 text-lg max-w-sm font-medium leading-relaxed opacity-90">
                Secure gateway for authorized personnel and emergency
                coordination teams.
              </p>
            </div>
          </div>

          <div className="relative z-10 space-y-8">
            <div className="flex items-center gap-3 text-[10px] font-bold tracking-[0.2em] text-blue-200 uppercase bg-white/10 w-fit px-4 py-2 rounded-full backdrop-blur-md border border-white/10">
              <span className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
              System Protocol: Active
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="p-5 rounded-[2rem] bg-white/10 border border-white/20 backdrop-blur-md">
                <ShieldCheck className="text-blue-200 mb-3" size={24} />
                <p className="text-[10px] uppercase font-black text-blue-300 tracking-wider">
                  Security
                </p>
                <p className="text-sm font-bold">AES-256</p>
              </div>
              <div className="p-5 rounded-[2rem] bg-white/10 border border-white/20 backdrop-blur-md">
                <Fingerprint className="text-blue-200 mb-3" size={24} />
                <p className="text-[10px] uppercase font-black text-blue-300 tracking-wider">
                  Access
                </p>
                <p className="text-sm font-bold">Multi-Layer</p>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT SECTION: Clean Form */}
        <div className="p-8 lg:p-20 flex flex-col justify-center bg-white relative">
          <div className="mb-10">
            <h3 className="text-4xl font-black text-slate-900 tracking-tight">
              Login
            </h3>
            <p className="text-slate-500 mt-3 font-medium text-lg">
              Enter your credentials to continue
            </p>
          </div>

          <AnimatePresence mode="wait">
            {error && (
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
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
            <div className="space-y-2">
              <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">
                Official Identifier
              </label>
              <div className="relative group">
                <Mail className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-300 group-focus-within:text-blue-600 transition-colors" />
                <input
                  type="text"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-[1.5rem] px-14 py-5 text-base text-slate-900 focus:bg-white focus:border-blue-500 outline-none transition-all placeholder:text-slate-300 font-semibold shadow-sm focus:shadow-blue-100"
                  placeholder="username or email"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-black text-slate-400 uppercase tracking-widest ml-1">
                Security Key
              </label>
              <div className="relative group">
                <Lock className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-300 group-focus-within:text-blue-600 transition-colors" />
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  value={form.password}
                  onChange={handleChange}
                  className="w-full bg-slate-50 border-2 border-slate-50 rounded-[1.5rem] px-14 py-5 text-base text-slate-900 focus:bg-white focus:border-blue-500 outline-none transition-all placeholder:text-slate-300 font-semibold shadow-sm focus:shadow-blue-100"
                  placeholder="••••••••••••"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-300 hover:text-blue-600 transition-all p-1 z-20"
                >
                  {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
            </div>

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
                  Authenticate <ChevronRight size={18} />
                </span>
              )}
            </motion.button>
          </form>

          <button
            onClick={() => navigate("/")}
            className="mt-10 flex items-center gap-2 text-slate-400 hover:text-blue-600 transition-all text-xs font-black uppercase tracking-tighter mx-auto relative z-20"
          >
            <ArrowLeft size={14} />
            Back to Portal
          </button>
        </div>
      </motion.div>

      {/* Footer Branding */}
      <div className="absolute bottom-8 w-full flex justify-center items-center gap-6 text-[10px] font-black text-slate-400 tracking-[0.3em] uppercase z-20">
        <span className="hover:text-blue-600 cursor-pointer transition-colors">
          Privacy
        </span>
        <div className="w-1 h-1 bg-slate-300 rounded-full" />
        <span className="hover:text-blue-600 cursor-pointer transition-colors">
          Support
        </span>
        <div className="w-1 h-1 bg-slate-300 rounded-full" />
        <span className="text-blue-500/50">SECURED BY BAHIRLINK</span>
      </div>
    </div>
  );
};

export default LoginPage;