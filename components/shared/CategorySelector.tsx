"use client";

import { useState } from "react";
import { ChevronDown, ChevronLeft } from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";
import { getCategoryIcon } from "@/lib/category-icons";
import type { Category, CategoryGroup } from "@/types";

type CategorySelectorProps = {
  open: boolean;
  onClose: () => void;
  groups: CategoryGroup[];
  selectedId?: string | null;
  onSelect: (leaf: Category, group: CategoryGroup) => void;
};

export function CategorySelector({
  open,
  onClose,
  groups,
  selectedId,
  onSelect,
}: CategorySelectorProps) {
  const [expandedGroupId, setExpandedGroupId] = useState<string | null>(null);

  // Collapse everything once the sheet closes (state adjusted during render).
  if (!open && expandedGroupId !== null) setExpandedGroupId(null);

  return (
    <Drawer open={open} onClose={onClose}>
      <button
        onClick={onClose}
        className="flex items-center gap-1 text-sm font-medium text-ink-muted hover:text-ink mb-3"
      >
        <ChevronLeft size={16} />
        Back
      </button>

      <h2 className="font-display text-lg font-semibold text-ink mb-3">
        Categories
      </h2>

      <div className="flex flex-col gap-2">
        {groups.map((group) => {
          const GroupIcon = getCategoryIcon(group.icon);
          const expanded = expandedGroupId === group.id;
          const groupHasSelection = group.subcategories.some(
            (c) => c.id === selectedId,
          );
          return (
            <div
              key={group.id}
              className={`rounded-lg border-2 overflow-hidden ${
                groupHasSelection ? "border-ink" : "border-ink/30"
              }`}
            >
              <button
                onClick={() => setExpandedGroupId(expanded ? null : group.id)}
                className={`flex w-full items-center gap-3 p-3 transition-all duration-150 ${
                  groupHasSelection
                    ? "bg-primary"
                    : expanded
                      ? "bg-surface-alt"
                      : "bg-surface hover:bg-surface-alt"
                }`}
              >
                <GroupIcon size={20} className="text-ink" />
                <span className="flex-1 text-left text-sm font-medium text-ink">
                  {group.name}
                </span>
                <ChevronDown
                  size={16}
                  className={`text-ink-muted transition-transform duration-200 ${
                    expanded ? "rotate-180" : ""
                  }`}
                />
              </button>

              <div
                className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${
                  expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                }`}
              >
                <div className="overflow-hidden">
                  <div
                    className={`grid grid-cols-3 gap-2 border-t-2 p-3 ${groupHasSelection ? "border-ink" : "border-ink/30"}`}
                  >
                    {group.subcategories.map((leaf) => {
                      const Icon = getCategoryIcon(leaf.icon);
                      const active = leaf.id === selectedId;
                      return (
                        <button
                          key={leaf.id}
                          onClick={() => onSelect(leaf, group)}
                          className={`flex flex-col items-center gap-1.5 rounded-lg border-2 p-3 transition-all duration-150 ${
                            active
                              ? "border-ink bg-primary shadow-[2px_2px_0px_#0D0D0D]"
                              : "border-ink/30 bg-surface-alt hover:border-ink"
                          }`}
                        >
                          <Icon size={20} className="text-ink" />
                          <span className="text-xs font-medium text-ink text-center">
                            {leaf.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Drawer>
  );
}
