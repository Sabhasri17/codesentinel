import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

function FullPageLoader() {
  return (
    <div className="full-page-center" role="status" aria-live="polite">
      <div className="spinner" aria-hidden="true" />
      <p className="muted">Loading...</p>
    </div>
  );
}

// Only logged-in users can pass
export function ProtectedRoute() {
  const { user, loading } = useAuth();

  if (loading) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace />;

  return <Outlet />;
}

// Only logged-out users can pass (login and register pages)
export function GuestRoute() {
  const { user, loading } = useAuth();

  if (loading) return <FullPageLoader />;
  if (user) return <Navigate to="/dashboard" replace />;

  return <Outlet />;
}