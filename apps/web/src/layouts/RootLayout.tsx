import { Outlet } from "react-router-dom";
import { SiteHeader } from "../components/site-header";

export function RootLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <div className="flex-1">
        <Outlet />
      </div>
      <footer className="border-t border-rule/70">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-5 py-6 text-[0.82rem] text-mute sm:px-8 lg:px-10">
          <p className="type-ui">CodeCall — voice for public GitHub repos</p>
          <p className="type-ui font-mono text-[0.75rem]">
            / · /session · /how
          </p>
        </div>
      </footer>
    </div>
  );
}
