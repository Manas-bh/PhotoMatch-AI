"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useState, useCallback, useMemo, useEffect } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
  loginUser,
  registerUser,
  TokenResponse,
} from "@/lib/api";
import {
  clearStoredAuthToken,
  getStoredAuthToken,
  setStoredAuthToken,
} from "@/lib/auth";

interface DashboardLayoutProps {
  children: ReactNode;
}

export default function DashboardLayout({ children }: DashboardLayoutProps): JSX.Element {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authToken, setAuthToken] = useState<string | null>(() => getStoredAuthToken());
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMode, setAuthMode] = useState<"login" | "register">("login");

  // Close mobile sidebar on route change
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const toggleCollapse = useCallback(() => setCollapsed((c) => !c), []);
  const toggleMobile = useCallback(() => setMobileOpen((o) => !o), []);

  const authMutation = useMutation({
    mutationFn: async (): Promise<TokenResponse> => {
      const e = email.trim().toLowerCase();
      if (!e || !password) throw new Error("Email and password are required.");
      if (authMode === "register") await registerUser(e, password);
      return loginUser(e, password);
    },
    onSuccess: (token) => {
      setStoredAuthToken(token.access_token);
      setAuthToken(token.access_token);
      setPassword("");
      void queryClient.invalidateQueries({ queryKey: ["events"] });
    },
  });

  const handleSignOut = useCallback(() => {
    clearStoredAuthToken();
    queryClient.removeQueries({ queryKey: ["events"] });
    setAuthToken(null);
  }, [queryClient]);

  const navItems = useMemo(() => [
    {
      href: "/dashboard",
      label: "Dashboard",
      icon: "M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z",
      exact: true,
    },
  ], []);

  const isActive = useCallback(
    (href: string, exact: boolean) =>
      exact ? pathname === href : pathname.startsWith(href),
    [pathname],
  );

  const sidebarClassName = `sidebar ${collapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`;
  const mainClassName = `sidebar-main-content ${collapsed ? "sidebar-collapsed" : ""}`;

  return (
    <>
      {/* Mobile overlay */}
      <div
        className={`sidebar-overlay ${mobileOpen ? "visible" : ""}`}
        onClick={() => setMobileOpen(false)}
      />

      {/* Mobile hamburger */}
      <button
        type="button"
        onClick={toggleMobile}
        className="fixed left-4 top-4 z-50 flex h-10 w-10 items-center justify-center rounded-xl bg-white/90 shadow-md backdrop-blur-sm md:hidden"
        aria-label="Toggle menu"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <line x1="3" y1="6" x2="21" y2="6" />
          <line x1="3" y1="12" x2="21" y2="12" />
          <line x1="3" y1="18" x2="21" y2="18" />
        </svg>
      </button>

      {/* Sidebar */}
      <aside className={sidebarClassName}>
        {/* Brand */}
        <div className="flex h-16 items-center gap-3 border-b border-slate-100 px-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-pine to-sea text-white">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
          </div>
          <span className={`nav-label font-[var(--font-space)] text-lg font-bold text-ink`}>
            FaceFind
          </span>
        </div>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <div className="space-y-1">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`nav-item ${isActive(item.href, item.exact) ? "active" : ""}`}
              >
                <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d={item.icon} />
                </svg>
                <span className="nav-label">{item.label}</span>
              </Link>
            ))}
          </div>

          {/* Current event context (extracted from path) */}
          {pathname.includes("/dashboard/event/") ? (
            <div className="mt-6">
              <p className={`nav-label mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-400`}>
                Current Event
              </p>
              <Link
                href={pathname}
                className="nav-item active"
              >
                <svg className="nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
                <span className="nav-label">Event Workspace</span>
              </Link>
            </div>
          ) : null}
        </nav>

        {/* Auth footer */}
        <div className="border-t border-slate-100 p-4">
          {authToken ? (
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-pine/10 text-pine">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="8" r="4" />
                  <path d="M5 20c0-4 3.5-7 7-7s7 3 7 7" />
                </svg>
              </div>
              <div className="nav-label min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-ink">Signed in</p>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="text-[11px] text-slate-500 hover:text-red-600 transition-colors"
                >
                  Sign out
                </button>
              </div>
            </div>
          ) : (
            <div className="nav-label space-y-2">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-sea/40 focus:bg-white"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-sea/40 focus:bg-white"
              />
              <button
                type="button"
                onClick={() => authMutation.mutate()}
                disabled={authMutation.isPending}
                className="w-full rounded-lg bg-gradient-to-r from-sea to-pine px-3 py-2 text-xs font-semibold text-white transition hover:shadow-md disabled:opacity-60"
              >
                {authMutation.isPending
                  ? "..."
                  : authMode === "register"
                    ? "Create account"
                    : "Sign in"}
              </button>
              <button
                type="button"
                onClick={() => setAuthMode((c) => (c === "login" ? "register" : "login"))}
                className="w-full text-center text-[11px] text-slate-500 hover:text-sea"
              >
                {authMode === "register" ? "Have an account? Sign in" : "Need an account? Register"}
              </button>
              {authMutation.error ? (
                <p className="text-[11px] text-red-600">
                  {authMutation.error instanceof Error ? authMutation.error.message : "Auth failed"}
                </p>
              ) : null}
            </div>
          )}
        </div>

        {/* Collapse toggle (desktop only) */}
        <button
          type="button"
          onClick={toggleCollapse}
          className="hidden md:flex h-10 items-center justify-center border-t border-slate-100 text-slate-400 hover:text-ink hover:bg-slate-50 transition"
          aria-label="Toggle sidebar"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            style={{ transform: collapsed ? "rotate(180deg)" : "none", transition: "transform 0.3s ease" }}
          >
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
      </aside>

      {/* Main content */}
      <div className={mainClassName}>
        {children}
      </div>
    </>
  );
}
