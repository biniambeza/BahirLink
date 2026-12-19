import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { API_BASE } from "../../../../config/api";

const decodeJwt = (token) => {
  try {
    if (!token) return null;
    const base64Url = token.split(".")[1];
    if (!base64Url) return null;
    const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      window
        .atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join(""),
    );
    return JSON.parse(jsonPayload);
  } catch (e) {
    console.error("Failed to decode token:", e);
    return null;
  }
};

const SettingsPage = () => {
  const [token] = useState(localStorage.getItem("token"));
  const [userId, setUserId] = useState(null);

  // --- SERVICE TYPE STATES ---
  const [newType, setNewType] = useState("");
  const [serviceTypes, setServiceTypes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [listLoading, setListLoading] = useState(false);

  // --- AGENCY TYPE STATES ---
  const [newAgencyType, setNewAgencyType] = useState("");
  const [agencyTypes, setAgencyTypes] = useState([]);
  const [agencyLoading, setAgencyLoading] = useState(false);
  const [agencyListLoading, setAgencyListLoading] = useState(false);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // Extract user ID from token on load defensively
  useEffect(() => {
    if (token) {
      const decoded = decodeJwt(token);

      if (decoded) {
        // Safe check across multiple fallback properties using optional chaining
        const detectedId =
          decoded?.id ||
          decoded?.userId ||
          decoded?._id ||
          decoded?.sub ||
          decoded?.user?.id;

        if (detectedId) {
          setUserId(detectedId);
        } else {
          console.warn(
            "Token decoded successfully, but no matching ID field found. Check your backend payload properties.",
          );
        }
      }
    }
  }, [token]);

  // --- FETCH LOGIC ---
  const fetchServiceTypes = async () => {
    setListLoading(true);
    try {
      const res = await axios.get(
        `${API_BASE}/api/serviceType`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      setServiceTypes(res.data.data || []);
    } catch (err) {
      console.error("Failed to fetch service types:", err);
    } finally {
      setListLoading(false);
    }
  };

  const fetchAgencyTypes = async () => {
    setAgencyListLoading(true);
    try {
      const res = await axios.get(
        `${API_BASE}/api/agencyType/my-agents`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      setAgencyTypes(res.data.data || []);
    } catch (err) {
      console.error("Failed to fetch agency types:", err);
    } finally {
      setAgencyListLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      fetchServiceTypes();
      fetchAgencyTypes();
    }
  }, [token]);

  // --- POST LOGIC ---
  const handleAddType = async (
    endpoint,
    value,
    setter,
    setLoader,
    refreshFn,
    typeLabel,
    isAgencyType = false,
  ) => {
    if (!value.trim()) return;

    setLoader(true);
    setError("");
    setSuccess("");

    try {
      const payload = { name: value };

      // Without a userId the backend derives the creator from the token.
      if (isAgencyType && userId) {
        payload.creatorId = userId;
      }

      await axios.post(
        `${API_BASE}/api/${endpoint}`,
        payload,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      setSuccess(`${typeLabel} created successfully!`);
      setter(""); // Clear input box
      refreshFn(); // Refresh data panel view array
    } catch (err) {
      setError(err.response?.data?.message || err.message);
    } finally {
      setLoader(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50 to-white p-6">
      <div className="w-full max-w-3xl mx-auto bg-white rounded-3xl shadow-2xl p-8 space-y-8">
        <div>
          <h1 className="text-3xl font-bold text-blue-600 mb-2">
            System Settings
          </h1>
          <p className="text-gray-500">
            Manage classification and system configurations.
          </p>
        </div>

        {/* --- SERVICE TYPES SECTION --- */}
        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-gray-800 border-l-4 border-blue-500 pl-3">
            Service Types
          </h2>
          <div className="flex flex-col md:flex-row gap-3">
            <input
              type="text"
              placeholder="e.g. Electric Utility"
              value={newType}
              onChange={(e) => setNewType(e.target.value)}
              className="flex-1 px-4 py-3 rounded-2xl bg-blue-50 border-none focus:ring-2 focus:ring-blue-400 outline-none"
            />
            <button
              onClick={() =>
                handleAddType(
                  "serviceType",
                  newType,
                  setNewType,
                  setLoading,
                  fetchServiceTypes,
                  "Service type",
                  false,
                )
              }
              disabled={loading}
              className="px-8 py-3 bg-blue-600 text-white font-semibold rounded-2xl disabled:opacity-50"
            >
              {loading ? "Creating..." : "Add"}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {listLoading ? (
              <p className="text-gray-400 animate-pulse">Loading...</p>
            ) : (
              serviceTypes.map((type, index) => (
                <div
                  key={type?.id || type?._id || index}
                  className="p-3 bg-gray-50 border rounded-2xl text-gray-700 flex items-center"
                >
                  <span className="w-2 h-2 bg-blue-500 rounded-full mr-3"></span>
                  {type?.name}
                </div>
              ))
            )}
          </div>
        </section>

        <hr className="border-gray-100" />

        {/* --- AGENCY TYPES SECTION --- */}
        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-gray-800 border-l-4 border-indigo-500 pl-3">
            Agency Types (My Agents)
          </h2>
          <div className="flex flex-col md:flex-row gap-3">
            <input
              type="text"
              placeholder="e.g. Tactical Unit"
              value={newAgencyType}
              onChange={(e) => setNewAgencyType(e.target.value)}
              className="flex-1 px-4 py-3 rounded-2xl bg-indigo-50 border-none focus:ring-2 focus:ring-indigo-400 outline-none"
            />
            <button
              onClick={() =>
                handleAddType(
                  "agencyType",
                  newAgencyType,
                  setNewAgencyType,
                  setAgencyLoading,
                  fetchAgencyTypes,
                  "Agency type",
                  true,
                )
              }
              disabled={agencyLoading}
              className="px-8 py-3 bg-indigo-600 text-white font-semibold rounded-2xl disabled:opacity-50"
            >
              {agencyLoading ? "Creating..." : "Add"}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {agencyListLoading ? (
              <p className="text-gray-400 animate-pulse">Loading...</p>
            ) : (
              agencyTypes.map((type, index) => (
                <div
                  key={type?.id || type?._id || index}
                  className="p-3 bg-gray-50 border rounded-2xl text-gray-700 flex items-center"
                >
                  <span className="w-2 h-2 bg-indigo-500 rounded-full mr-3"></span>
                  {type?.name}
                </div>
              ))
            )}
          </div>
        </section>

        <hr className="border-gray-100" />

        {/* --- ACCOUNT SECURITY SECTION --- */}
        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-gray-800 border-l-4 border-slate-500 pl-3">
            Account Security
          </h2>
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 bg-gray-50 border rounded-2xl">
            <p className="text-gray-500">
              Change the password for your service-admin account.
            </p>
            <Link
              to="/change-password"
              className="px-8 py-3 bg-blue-600 text-white font-semibold rounded-2xl text-center"
            >
              Change Password
            </Link>
          </div>
        </section>

        {/* Notifications */}
        <div className="fixed bottom-6 right-6 space-y-2 z-50">
          {error && (
            <div className="bg-red-500 text-white px-6 py-3 rounded-xl shadow-lg animate-bounce">
              {error}
            </div>
          )}
          {success && (
            <div className="bg-green-500 text-white px-6 py-3 rounded-xl shadow-lg">
              {success}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SettingsPage;
