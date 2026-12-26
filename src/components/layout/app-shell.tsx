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

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const isActive = (href: string) => {
    if (href === "/profile") {
      return pathname === "/profile" || pathname === "/settings";
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  const renderNavLinks = () => (
    <nav aria-label="Main navigation" className="flex-1 space-y-1 px-3 py-4 overflow-y-auto">
      {SIDEBAR_NAV_ITEMS.map((item) => {
        const Icon = ICON_MAP[item.iconKey];
        const active = isActive(item.href);
        const isFuture = !item.implemented;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group relative flex items-center gap-3 rounded-[var(--radius-md)] px-3 py-2.5 text-[13.5px] font-medium transition-all duration-180 ease-out active:scale-[0.985]",
              active
                ? "bg-emerald text-white shadow-xs"
                : "text-ink-secondary hover:bg-canvas-subtle hover:text-ink"
            )}
          >
            {/* Persistent active / subtle hover left accent indicator */}
            <span
              aria-hidden="true"
              className={cn(
                "absolute left-0 top-2 bottom-2 w-[3px] rounded-full transition-all duration-180",
                active
                  ? "bg-gold opacity-100"
                  : "bg-sage opacity-0 group-hover:opacity-70"
              )}
            />
            <Icon
              className={cn(
                "h-4.5 w-4.5 shrink-0 transition-transform duration-180 ease-out",
                active
                  ? "text-white"
                  : "text-sage group-hover:text-emerald group-hover:translate-x-0.5"
              )}
            />
            <span className="truncate flex-1">{item.label}</span>
            {isFuture && !active && (
              <span className="shrink-0 rounded-full border border-border bg-canvas px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.06em] text-ink-subtle">
                P{item.phase}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );

  const renderUserFooter = () => (
    <div className="border-t border-border p-3 space-y-2 bg-surface">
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
          <Link href="/dashboard" className="focus:outline-none">
            <BrandLogo />
          </Link>
        </div>
        {renderNavLinks()}
        {renderUserFooter()}
      </aside>

      {/* Mobile / Tablet header bar */}
      <header className="lg:hidden fixed top-0 inset-x-0 z-30 h-16 bg-surface/95 backdrop-blur-sm border-b border-border flex items-center justify-between px-4 sm:px-6">
        <Link href="/dashboard">
          <BrandLogo />
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          className="inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] border border-border bg-surface-elevated text-ink hover:bg-canvas-subtle cursor-pointer"
        >
          <Menu className="h-5 w-5" />
        </button>
      </header>

      {/* Mobile / Tablet slide-over drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-ink/30 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative flex w-[288px] max-w-[85vw] flex-col bg-surface border-r border-border shadow-lg h-full">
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
      )}

      {/* Main content area */}
      <div className="flex-1 lg:pl-[272px] flex flex-col min-w-0">
        <main className="page-enter flex-1 pt-20 pb-24 lg:pt-8 lg:pb-16 px-4 sm:px-6 lg:px-10 xl:px-12 max-w-[1280px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
