import { Navigate, useLocation } from "react-router-dom";
import {
  clearSession,
  dashboardRoleFor,
  decodeToken,
  isTokenExpired,
  mustChangePassword,
  readJSON,
} from "../config/session";

const CHANGE_PASSWORD_PATH = "/change-password";

// Accept the legacy spelling used by older route definitions.
const normalizeRole = (r) => (r === "serviceadmin" ? "service-admin" : r);

/**
 * Work out the dashboard role of the current session from localStorage,
 * cross-checked against the per-role data the login page stores.
 */
const currentSessionRole = () => {
  let storedRole = null;
  try {
    storedRole = normalizeRole(localStorage.getItem("role"));
  } catch {
    return null;
  }
  const user = readJSON("user");

  switch (storedRole) {
    case "admin":
      return user?.role === "admin" ? "admin" : null;
    case "service-admin":
      return user?.role === "serviceadmin" ? "service-admin" : null;
    case "agency":
      return readJSON("agency") ? "agency" : null;
    case "responder":
      return "responder";
    default:
      break;
  }

  // Sessions created before "role" was stored consistently.
  if (user?.role === "admin") return "admin";
  if (user?.role === "serviceadmin") return "service-admin";
  if (readJSON("agency")) return "agency";
  if (readJSON("responder")) return "responder";
  return null;
};

/**
 * `role` may be a single role or an array of roles
 * ("admin" | "service-admin" | "agency" | "responder").
 */
const ProtectedRoute = ({ children, role }) => {
  const location = useLocation();
  let token = null;
  try {
    token = localStorage.getItem("token");
  } catch {
    token = null;
  }

  if (!token || isTokenExpired(token)) {
    clearSession();
    return <Navigate to="/login" replace />;
  }

  const sessionRole = currentSessionRole();
  if (!sessionRole) {
    return <Navigate to="/login" replace />;
  }

  // If the token states who it belongs to, it must agree with the stored role.
  const claims = decodeToken(token);
  if (claims?.type) {
    const tokenRole = dashboardRoleFor(claims);
    if (tokenRole !== sessionRole) {
      clearSession();
      return <Navigate to="/login" replace />;
    }
  }

  const allowed = (Array.isArray(role) ? role : [role])
    .filter(Boolean)
    .map(normalizeRole);

  if (allowed.length > 0 && !allowed.includes(sessionRole)) {
    return <Navigate to="/login" replace />;
  }

  // After a temporary-password login, keep the session on the
  // change-password screen until the password has been changed.
  if (mustChangePassword() && location.pathname !== CHANGE_PASSWORD_PATH) {
    return <Navigate to={CHANGE_PASSWORD_PATH} replace />;
  }

  return children;
};

export default ProtectedRoute;
