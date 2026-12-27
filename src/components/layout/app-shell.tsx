"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  BookOpen,
  Briefcase,
  CheckSquare,
  Compass,
  FlaskConical,
  FolderKanban,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  UserCircle,
  X,
} from "lucide-react";
import { BrandLogo } from "@/components/ui/brand-logo";
import {
  SIDEBAR_NAV_ITEMS,
  type NavItem,
} from "@/components/layout/nav-config";
import { cn, getInitials } from "@/utils/cn";

const ICON_MAP: Record<NavItem["iconKey"], React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  scholarships: Award,
  opportunities: Compass,
  career: Briefcase,
  projects: FolderKanban,
  learning: BookOpen,
  research: FlaskConical,
  "higher-ed": GraduationCap,
  productivity: CheckSquare,
  profile: UserCircle,
};

export function AppShell({
  userName,
  userEmail,
  children,
}: {
  userName: string;
  userEmail: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [pendingHref, setPendingHref] = React.useState<string | null>(null);

  // Close drawer and clear pending highlight as soon as navigation resolves
  React.useEffect(() => {
    setMobileOpen(false);
    setPendingHref(null);
  }, [pathname]);

  // Escape key closes mobile drawer cleanly & locks background scroll while open
  React.useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen]);

  const isActive = (href: string) => {
    if (href === "/profile") {
      return pathname === "/profile" || pathname === "/settings";
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const handleNavClick = (href: string) => {
    if (href !== pathname) setPendingHref(href);
    setMobileOpen(false);
  };

  const renderNavLinks = () => (
    <nav aria-label="Main navigation" className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
      {SIDEBAR_NAV_ITEMS.map((item) => {
        const Icon = ICON_MAP[item.iconKey];
        const active = isActive(item.href);
        const isPending = pendingHref === item.href && !active;

        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch={true}
            onClick={() => handleNavClick(item.href)}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group relative flex items-center gap-3 rounded-[var(--radius-md)] px-3 py-2.5 text-[13.5px] font-medium transition-colors duration-120 ease-out",
              active
                ? "bg-emerald text-white shadow-xs"
                : isPending
                ? "bg-canvas-subtle text-emerald"
                : "text-ink-secondary hover:bg-canvas-subtle hover:text-ink"
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "absolute left-0 top-2 bottom-2 w-[3px] rounded-full transition-opacity duration-120",
                active
                  ? "bg-gold opacity-100"
                  : isPending
                  ? "bg-emerald opacity-70"
                  : "bg-sage opacity-0 group-hover:opacity-60"
              )}
            />
            <Icon
              className={cn(
                "h-4.5 w-4.5 shrink-0 transition-colors duration-120",
                active
                  ? "text-white"
                  : isPending
                  ? "text-emerald"
                  : "text-sage group-hover:text-emerald"
              )}
            />
            <span className="truncate flex-1">{item.label}</span>
            {isPending && (
              <span
                aria-label="Loading page"
                className="h-3 w-3 shrink-0 rounded-full border-2 border-emerald/30 border-t-emerald animate-spin"
              />
            )}
          </Link>
        );
      })}
    </nav>
  );

  const renderUserFooter = () => (
    <div className="border-t border-border p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2 bg-surface">
      <div className="flex items-center gap-2.5 rounded-[var(--radius-md)] px-2.5 py-2">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-soft border border-emerald-border text-xs font-semibold text-emerald">
          {getInitials(userName)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold text-ink">{userName}</p>
          <p className="truncate text-[11.5px] text-ink-muted">{userEmail}</p>
        </div>
        <Link
          href="/settings"
          prefetch={true}
          aria-label="Open settings"
          className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] text-ink-muted hover:bg-canvas-subtle hover:text-ink transition-colors"
        >
          <Settings className="h-4 w-4" />
        </Link>
      </div>
      <form action="/auth/signout" method="post">
        <button
          type="submit"
          className="w-full flex items-center justify-center gap-2 rounded-[var(--radius-md)] border border-border bg-surface-elevated px-3 py-2 text-[13px] font-medium text-ink-secondary hover:text-danger hover:border-danger-border hover:bg-danger-soft/50 transition-colors cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign out
        </button>
      </form>
    </div>
  );

  return (
    <div className="min-h-[100svh] bg-canvas flex overflow-x-clip">
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:flex lg:w-[272px] lg:shrink-0 lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 bg-surface border-r border-border z-20">
        <div className="flex h-[72px] items-center px-5 border-b border-border-subtle">
          <Link href="/dashboard" prefetch={true} className="focus:outline-none">
            <BrandLogo />
          </Link>
        </div>
        {renderNavLinks()}
        {renderUserFooter()}
      </aside>

      {/* Mobile / Tablet header bar */}
      <header className="lg:hidden fixed top-0 inset-x-0 z-30 h-16 bg-surface/95 backdrop-blur-sm border-b border-border flex items-center justify-between px-4 sm:px-6">
        <Link href="/dashboard" prefetch={true}>
          <BrandLogo />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-drawer"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-border bg-surface-elevated text-ink hover:bg-canvas-subtle transition-colors cursor-pointer"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </header>

      {/* Mobile / Tablet single persistent slide drawer (GPU transform only, zero lag) */}
      <div
        className={cn(
          "lg:hidden fixed inset-0 z-50 h-[100svh] transition-opacity duration-180 ease-out",
          mobileOpen ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
        )}
        aria-hidden={!mobileOpen}
        inert={!mobileOpen ? true : undefined}
      >
        <div
          className="fixed inset-0 bg-ink/25"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
        <aside
          id="mobile-nav-drawer"
          role="dialog"
          aria-modal={mobileOpen}
          aria-label="Navigation menu"
          className={cn(
            "relative flex w-[288px] max-w-[85vw] flex-col bg-surface border-r border-border shadow-lg h-full transition-transform duration-200 ease-out will-change-transform",
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          )}
        >
          <div className="flex h-16 items-center justify-between px-4 border-b border-border-subtle">
            <BrandLogo />
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="flex h-9 w-9 items-center justify-center rounded-[var(--radius-md)] text-ink-secondary hover:bg-canvas-subtle cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          {renderNavLinks()}
          {renderUserFooter()}
        </aside>
      </div>

      {/* Main content area */}
      <div className="flex-1 lg:pl-[272px] flex flex-col min-w-0">
        <main className="page-enter flex-1 pt-20 pb-24 lg:pt-8 lg:pb-16 px-4 sm:px-6 lg:px-10 xl:px-12 max-w-[1280px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
