import { createElement } from "react";
import type { LucideProps } from "lucide-react";
import { getCategoryIcon } from "@/lib/category-icons";

type CategoryIconProps = LucideProps & {
  /** Icon name stored on the category row, e.g. "utensils". */
  icon: string;
};

/**
 * Renders a category's lucide icon by name. The lookup returns a component
 * from a fixed map, so createElement is safe here and avoids declaring a
 * component variable during render.
 */
export function CategoryIcon({ icon, ...props }: CategoryIconProps) {
  return createElement(getCategoryIcon(icon), props);
}
