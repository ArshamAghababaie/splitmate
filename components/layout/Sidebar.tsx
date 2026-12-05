"use client";

import { Home, Users, Wallet, ChevronRight, UserStar } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Avatar } from "@/components/ui/Avatar";
import type { LucideIcon } from "lucide-react";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/friends", label: "Friends", icon: UserStar },
  { href: "/groups", label: "Groups", icon: Users },
  { href: "/balances", label: "Balances", icon: Wallet },
];

type SidebarProps = {
  userId: string;
  userName: string;
};

export function Sidebar({ userId, userName }: SidebarProps) {
  const pathname = usePathname();

  return (
    <aside className="hidden md:flex fixed left-0 top-0 z-20 h-screen w-60 flex-col border-r-2 border-ink bg-white">
      <Link
        href="/dashboard"
        className="flex items-center gap-2 border-b-2 border-ink px-4 py-2"
      >
        <img
          src="/icons/icon-192.png"
          alt="SplitMate"
          className="h-10 w-10 rounded-lg border-2 border-ink"
        />
        <span className="font-display text-base font-bold">SplitMate</span>
      </Link>

      <nav className="flex flex-1 flex-col">
        {NAV_ITEMS.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-4 py-3 text-sm font-medium transition-colors duration-150 ${
                active
                  ? "bg-primary/20 border-b-2 border-primary text-ink"
                  : "text-ink-muted hover:text-ink hover:bg-surface-alt"
              }`}
            >
              <Icon size={18} strokeWidth={active ? 2.5 : 2} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <Link
        href="/profile"
        className="mt-auto flex font-bold items-center gap-2 border-t-2 border-ink px-4 py-3 transition-colors duration-150 hover:bg-surface-alt"
      >
        <Avatar userId={userId} name={userName} size="sm" />
        <span className="flex-1 truncate text-sm font-medium text-ink">
          {userName}
        </span>
        <ChevronRight size={14} className="text-zinc-400 shrink-0" />
      </Link>
    </aside>
  );
}
