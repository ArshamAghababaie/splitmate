"use client";

export type SettlementFilter = "all" | "you-owe" | "owed-to-you";

const OPTIONS: { value: SettlementFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "you-owe", label: "You Owe" },
  { value: "owed-to-you", label: "Owed to You" },
];

type SettlementFilterPillsProps = {
  value: SettlementFilter;
  onChange: (value: SettlementFilter) => void;
};

export function SettlementFilterPills({
  value,
  onChange,
}: SettlementFilterPillsProps) {
  return (
    <div className="w-full min-w-0 overflow-x-auto py-1">
      <div className="flex w-max gap-2">
        {OPTIONS.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              onClick={() => onChange(opt.value)}
              className={`shrink-0 rounded-lg border-2 border-ink px-3 py-1.5 text-xs font-semibold transition-all duration-150 ${
                active
                  ? "bg-primary text-ink shadow-[2px_2px_0px_#0D0D0D] translate-x-[2px] translate-y-[2px]"
                  : "bg-surface text-ink-muted shadow-[4px_4px_0px_#0D0D0D] hover:text-ink hover:shadow-[2px_2px_0px_#0D0D0D] hover:translate-x-[2px] hover:translate-y-[2px] active:shadow-none active:translate-x-[4px] active:translate-y-[4px]"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
