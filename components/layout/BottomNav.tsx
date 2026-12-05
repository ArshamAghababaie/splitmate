"use client";

import { Home, Users, Wallet, UserStar } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { hapticLight } from "@/lib/haptics";
import type { LucideIcon } from "lucide-react";
import { Avatar } from "../ui/Avatar";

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

type BottomNavProps = {
  userId: string;
  userName: string;
};

export function BottomNav({ userId, userName }: BottomNavProps) {
  const pathname = usePathname();
  const profileActive =
    pathname === "/profile" || pathname.startsWith("/profile/");

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-30 border-t-2 border-ink bg-surface md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="mx-auto flex max-w-lg items-center justify-around ">
        {NAV_ITEMS.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => hapticLight()}
              className={`flex min-h-15 min-w-11 flex-col items-center justify-center gap-0.5 px-5.5 py-1 transition-colors duration-150 ${
                active
                  ? "bg-primary/30 border-b-2 border-primary text-ink"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              <Icon size={20} strokeWidth={active ? 2.5 : 2} />
              <span className="text-[10px] font-medium">{item.label}</span>
            </Link>
          );
        })}
        <Link
          href="/profile"
          onClick={() => hapticLight()}
          className={`flex min-h-15 min-w-11 flex-col items-center justify-center px-5.5 pb-1 transition-colors duration-150 ${
            profileActive
              ? "bg-primary/30 border-b-2 border-primary text-ink"
              : "text-ink-muted hover:text-ink"
          }`}
        >
          <Avatar userId={userId} name={userName} size="sm" />
          {/* <span className="text-[10px] font-medium">Profile</span> */}
        </Link>
      </div>
    </nav>
  );
}
