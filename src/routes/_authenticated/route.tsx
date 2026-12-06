import { createFileRoute, Outlet, redirect, Link, useRouteContext } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import {
  Stethoscope,
  Settings,
  FilePlus2,
  LayoutGrid,
  Database,
  KeyRound,
  UserPlus,
  UserRound,
} from "lucide-react";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    const { data: adminFlag } = await supabase.rpc("has_role", {
      _user_id: data.user.id,
      _role: "admin",
    });
    return { user: data.user, isAdmin: Boolean(adminFlag) };
  },
  component: AuthedLayout,
});

function AuthedLayout() {
  const { isAdmin } = useRouteContext({ from: "/_authenticated" });
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card sticky top-0 z-20">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link to="/" className="flex items-center gap-2 font-semibold">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Stethoscope className="h-4 w-4" />
            </span>
            <span>Rx Pad</span>
          </Link>
          <nav className="flex items-center gap-1 text-sm">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 hover:bg-accent"
              activeOptions={{ exact: true }}
              activeProps={{ className: "bg-accent" }}
            >
              <LayoutGrid className="h-4 w-4" /> <span className="hidden sm:inline">Patients</span>
            </Link>
            <Link
              to="/new"
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 hover:bg-accent"
              activeProps={{ className: "bg-accent" }}
            >
              <FilePlus2 className="h-4 w-4" /> <span className="hidden sm:inline">New</span>
            </Link>
            <Link
              to="/settings"
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 hover:bg-accent"
              activeProps={{ className: "bg-accent" }}
            >
              <Settings className="h-4 w-4" /> <span className="hidden sm:inline">Settings</span>
            </Link>
            {isAdmin ? (
              <>
                <Link
                  to="/admin"
                  className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 hover:bg-accent"
                  activeProps={{ className: "bg-accent" }}
                >
                  <Database className="h-4 w-4" /> <span className="hidden sm:inline">Data</span>
                </Link>
                <Link
                  to="/licenses"
                  className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 hover:bg-accent"
                  activeProps={{ className: "bg-accent" }}
                >
                  <KeyRound className="h-4 w-4" />{" "}
                  <span className="hidden sm:inline">Licenses</span>
                </Link>
                <Link
                  to="/credentials"
                  className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 hover:bg-accent"
                  activeProps={{ className: "bg-accent" }}
                >
                  <UserPlus className="h-4 w-4" /> <span className="hidden sm:inline">Logins</span>
                </Link>
              </>
            ) : null}
            <Link
              to="/account"
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 hover:bg-accent"
              activeProps={{ className: "bg-accent" }}
            >
              <UserRound className="h-4 w-4" /> <span className="hidden sm:inline">Account</span>
            </Link>
          </nav>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  );
}
