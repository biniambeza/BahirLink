import axios from "axios";

/**
 * Single source of truth for the backend location.
 * Set VITE_API_URL (see .env.example) to point at a local or staging backend;
 * otherwise the production backend is used.
 */
const RAW_API_BASE =
  import.meta.env.VITE_API_URL || "https://bahirlink-backend-1.onrender.com";

export const API_BASE = String(RAW_API_BASE).replace(/\/+$/, "");
export const API_URL = `${API_BASE}/api`;

export const getToken = () => {
  try {
    return localStorage.getItem("token");
  } catch {
    return null;
  }
};

/** Headers object carrying the bearer token (if any), merged with `extra`. */
export const authHeaders = (extra = {}) => {
  const token = getToken();
  return token ? { ...extra, Authorization: `Bearer ${token}` } : { ...extra };
};

/** Turn a backend-relative media path ("/uploads/x.png") into an absolute URL. */
export const mediaUrl = (path) => {
  if (!path) return "";
  if (/^(https?:|blob:|data:)/i.test(path)) return path;
  return `${API_BASE}${path.startsWith("/") ? "" : "/"}${path}`;
};

/** Shared axios instance: baseURL is `${API_BASE}/api` and the bearer token is attached automatically. */
export const api = axios.create({ baseURL: API_URL });

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers = config.headers || {};
    if (!config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

export default api;

const isBackendUrl = (config) => {
  const url = config?.url || "";
  if (/^https?:\/\//i.test(url)) return url.startsWith(API_BASE);
  return String(config?.baseURL || "").startsWith(API_BASE);
};

let globalAuthInstalled = false;

/**
 * Attach the bearer token to every request made through the default axios
 * export that targets our backend (and only our backend, so the token never
 * leaks to third-party hosts). Explicit Authorization headers win.
 */
export const installGlobalAuth = () => {
  if (globalAuthInstalled) return;
  globalAuthInstalled = true;
  axios.interceptors.request.use((config) => {
    if (!isBackendUrl(config)) return config;
    const token = getToken();
    if (!token) return config;
    config.headers = config.headers || {};
    const current =
      typeof config.headers.get === "function"
        ? config.headers.get("Authorization")
        : config.headers.Authorization;
    if (!current || /^Bearer\s*(null|undefined)?$/i.test(String(current))) {
      if (typeof config.headers.set === "function") {
        config.headers.set("Authorization", `Bearer ${token}`);
      } else {
        config.headers.Authorization = `Bearer ${token}`;
      }
    }
    return config;
  });
};
