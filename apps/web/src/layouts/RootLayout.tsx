import { Outlet } from "react-router-dom";
import { SiteHeader } from "../components/site-header";

export function RootLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-fog">
      <SiteHeader />
      <div className="flex-1">
        <Outlet />
      </div>
    </div>
  );
}
