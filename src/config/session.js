import { jwtDecode } from "jwt-decode";

/** Keys the dashboards read from localStorage for the current session. */
export const SESSION_KEYS = [
  "token",
  "role",
  "user",
  "agency",
  "responder",
  "responderTeamId",
  "serviceAdmin",
  "mustChangePassword",
];

/** Set after a temporary-password login until the password is changed. */
export const MUST_CHANGE_PASSWORD_KEY = "mustChangePassword";

export const mustChangePassword = () => {
  try {
    return localStorage.getItem(MUST_CHANGE_PASSWORD_KEY) === "1";
  } catch {
    return false;
  }
};

export const setMustChangePassword = (value) => {
  try {
    if (value) localStorage.setItem(MUST_CHANGE_PASSWORD_KEY, "1");
    else localStorage.removeItem(MUST_CHANGE_PASSWORD_KEY);
  } catch {
    /* storage unavailable */
  }
};

export const readJSON = (key) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const clearSession = () => {
  try {
    SESSION_KEYS.forEach((k) => localStorage.removeItem(k));
  } catch {
    /* storage unavailable */
  }
};

export const decodeToken = (token) => {
  if (!token) return null;
  try {
    return jwtDecode(token);
  } catch {
    return null;
  }
};

/** True when the token is missing, undecodable, or past its `exp`. */
export const isTokenExpired = (token) => {
  const claims = decodeToken(token);
  if (!claims) return true;
  if (typeof claims.exp === "number" && claims.exp * 1000 <= Date.now()) {
    return true;
  }
  return false;
};

/**
 * Map server-issued identity ({ type, role }) to the dashboard role values
 * the app stores in localStorage. Returns null when the account has no
 * dashboard access. Never defaults to "admin".
 */
export const dashboardRoleFor = ({ type, role } = {}) => {
  const t = String(type || "").toLowerCase();
  const r = String(role || "").toLowerCase();
  if (t === "user") {
    if (r === "admin") return "admin";
    if (r === "serviceadmin") return "service-admin";
    return null;
  }
  if (t === "agency") return "agency";
  if (t === "responder") return "responder";
  return null;
};
