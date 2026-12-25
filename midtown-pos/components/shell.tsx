"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BarChart3,
  Boxes,
  Building2,
  Home,
  LogOut,
  MoreHorizontal,
  Package,
  Receipt,
  Settings,
  ShoppingBag,
  UserCog,
  Users,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { logoutAction } from "@/lib/actions/auth";
import { ROLE_LABEL, type Role } from "@/lib/constants";
import { ThemeToggle } from "./theme-toggle";
import { BranchSwitcher } from "./branch-switcher";

type Item = { href: string; label: string; icon: LucideIcon; roles?: Role[] };

const NAV: Item[] = [
  { href: "/", label: "Home", icon: Home },
  { href: "/pos", label: "Sell", icon: ShoppingBag },
  { href: "/sales", label: "Sales", icon: Receipt },
  { href: "/repairs", label: "Repairs", icon: Wrench },
  { href: "/inventory", label: "Stock", icon: Boxes },
  { href: "/products", label: "Products", icon: Package, roles: ["admin", "manager"] },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/reports", label: "Reports", icon: BarChart3, roles: ["admin", "manager"] },
  { href: "/branches", label: "Branches", icon: Building2, roles: ["admin"] },
  { href: "/users", label: "Team", icon: UserCog, roles: ["admin"] },
  { href: "/settings", label: "Settings", icon: Settings, roles: ["admin"] },
];

const TABS = ["/", "/sales", "/pos", "/repairs"];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

export function Shell({
  user,
  shopName,
  branchName,
  branches,
  currentBranch,
  children,
}: {
  user: { name: string; role: Role };
  shopName: string;
  branchName: string | null;
  branches: { id: number; name: string }[];
  currentBranch: number | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [pathname]);

  const items = NAV.filter((i) => !i.roles || i.roles.includes(user.role));
  const tabItems = TABS.map((h) => items.find((i) => i.href === h)!).filter(Boolean);
  const moreItems = items.filter((i) => !TABS.includes(i.href));
  const sell = tabItems.find((i) => i.href === "/pos")!;
  const left = tabItems.filter((i) => i.href === "/" || i.href === "/sales");
  const right = tabItems.filter((i) => i.href === "/repairs");
  const moreActive = moreItems.some((i) => isActive(pathname, i.href));

  const brand = (
    <div className="flex items-center gap-3">
      <span className="relative grid size-10 place-items-center rounded-xl bg-primary font-display text-xl font-bold text-primary-fg">
        M
        <span className="led led-mint absolute -right-1 -top-1 !size-2.5 !shadow-[0_0_0_3px_var(--rail)]" />
      </span>
      <div className="min-w-0 leading-tight">
        <p className="truncate font-display text-[1.05rem] font-semibold text-white">{shopName}</p>
        <p className="text-xs text-white/55">Point of sale</p>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh">
      {/* desktop rail */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[15.5rem] flex-col bg-rail px-4 py-5 text-white md:flex">
        {brand}
        <div className="mt-6">
          {user.role === "admin" ? (
            <BranchSwitcher branches={branches} current={currentBranch} dark />
          ) : (
            <div className="flex h-10 items-center gap-2 rounded-xl border border-white/15 bg-white/8 px-3 text-sm font-semibold">
              <span className="led led-mint" /> {branchName ?? "No branch"}
            </div>
          )}
        </div>
        <nav className="mt-5 flex-1 space-y-0.5 overflow-y-auto" aria-label="Main">
          {items.map((i) => {
            const active = isActive(pathname, i.href);
            return (
              <Link
                key={i.href}
                href={i.href}
                aria-current={active ? "page" : undefined}
                className={`flex h-10 items-center gap-3 rounded-xl px-3 text-[0.92rem] font-semibold transition-colors ${
                  active ? "bg-primary text-primary-fg" : "text-white/70 hover:bg-white/8 hover:text-white"
                }`}
              >
                <i.icon size={18} />
                {i.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-3 flex items-center gap-2 border-t border-white/10 pt-4">
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-semibold">{user.name}</p>
            <p className="text-xs text-white/55">{ROLE_LABEL[user.role]}</p>
          </div>
          <ThemeToggle className="!bg-white/8 !text-white hover:!bg-white/15" />
          <form action={logoutAction}>
            <button className="btn btn-icon !bg-white/8 !text-white hover:!bg-white/15" aria-label="Sign out">
              <LogOut size={18} />
            </button>
          </form>
        </div>
      </aside>

      {/* mobile top bar */}
      <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-surface/90 px-4 pt-[env(safe-area-inset-top)] backdrop-blur md:hidden">
        <span className="grid size-8 place-items-center rounded-lg bg-primary font-display font-bold text-primary-fg">M</span>
        <div className="min-w-0 flex-1">
          {user.role === "admin" ? (
            <BranchSwitcher branches={branches} current={currentBranch} />
          ) : (
            <p className="truncate font-display font-semibold leading-tight">
              {shopName}
              <span className="block text-xs font-normal text-muted">{branchName}</span>
            </p>
          )}
        </div>
        <ThemeToggle />
      </header>

      <main className="px-4 pb-28 pt-[4.6rem] md:pl-[17.5rem] md:pr-8 md:pb-10 md:pt-8">
        <div className="mx-auto max-w-[78rem]">{children}</div>
      </main>

      {/* mobile tab bar */}
      <nav
        aria-label="Main"
        className="safe-bottom fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 items-end border-t border-line bg-surface/95 px-1 pt-1 backdrop-blur md:hidden"
      >
        {left.map((i) => (
          <Tab key={i.href} item={i} active={isActive(pathname, i.href)} />
        ))}
        <Link
          href={sell.href}
          aria-label="New sale"
          className="floating -mt-6 mb-1 grid h-[3.6rem] place-items-center justify-self-center rounded-[1.25rem] bg-primary px-5 text-primary-fg"
        >
          <ShoppingBag size={24} />
        </Link>
        {right.map((i) => (
          <Tab key={i.href} item={i} active={isActive(pathname, i.href)} />
        ))}
        <button
          type="button"
          onClick={() => setMore(true)}
          className={`flex min-h-12 flex-col items-center justify-center gap-0.5 text-[0.68rem] font-semibold ${
            moreActive ? "text-primary" : "text-muted"
          }`}
        >
          <MoreHorizontal size={21} />
          More
        </button>
      </nav>

      {more ? (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="More">
          <button className="absolute inset-0 bg-[rgb(7_13_29/0.55)]" aria-label="Close" onClick={() => setMore(false)} />
          <div className="pop-in safe-bottom absolute inset-x-0 bottom-0 rounded-t-3xl bg-surface p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <p className="font-display text-lg font-semibold">{user.name}</p>
                <p className="text-xs text-muted">{ROLE_LABEL[user.role]}</p>
              </div>
              <button className="btn btn-quiet btn-icon" onClick={() => setMore(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {moreItems.map((i) => (
                <Link
                  key={i.href}
                  href={i.href}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border border-line px-2 py-3.5 text-xs font-semibold ${
                    isActive(pathname, i.href) ? "bg-primary-soft text-primary" : "bg-surface"
                  }`}
                >
                  <i.icon size={22} />
                  {i.label}
                </Link>
              ))}
            </div>
            <form action={logoutAction} className="mt-3">
              <button className="btn btn-quiet w-full">
                <LogOut size={16} /> Sign out
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Tab({ item, active }: { item: Item; active: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-12 flex-col items-center justify-center gap-0.5 text-[0.68rem] font-semibold ${
        active ? "text-primary" : "text-muted"
      }`}
    >
      <item.icon size={21} />
      {item.label}
    </Link>
  );
}
