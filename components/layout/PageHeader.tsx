"use client";

import { ChevronLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

type PageHeaderProps = {
  icon: ReactNode;
  title: string;
  showBack?: boolean;
  action?: ReactNode;
  accentColor?: string | null;
};

export function PageHeader({
  icon,
  title,
  showBack = false,
  action,
  accentColor,
}: PageHeaderProps) {
  const router = useRouter();

  return (
    <header
      className={`sticky top-0 z-20 flex items-center gap-3 border-b-2 border-ink px-4 py-3 ${
        accentColor ? "" : "bg-surface"
      }`}
      style={accentColor ? { backgroundColor: accentColor } : undefined}
    >
      {showBack && (
        <button
          onClick={() => router.back()}
          className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-ink bg-surface hover:bg-surface-alt transition-colors duration-150"
        >
          <ChevronLeft size={18} />
        </button>
      )}

      <div className="flex flex-1 items-center gap-2">
        {typeof icon === "string" ? (
          <span className="text-lg">{icon}</span>
        ) : (
          icon
        )}
        <h1 className="flex-1 font-display text-lg font-bold text-ink truncate h-8 items-center flex">
          {title}
        </h1>
      </div>

      {action && <div>{action}</div>}
    </header>
  );
}

//
