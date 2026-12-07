import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { signedIn, ready } = useAuth();
  const location = useLocation();

  if (!ready) {
    return (
      <div className="shell flex flex-1 items-center justify-center py-24">
        <p className="text-[13px] font-medium text-mute">Checking sign-in…</p>
      </div>
    );
  }

  if (!signedIn) {
    return (
      <Navigate to="/signup" replace state={{ from: location.pathname }} />
    );
  }

  return children;
}
