import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import type { CategoryGroup } from "@/types";

export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data, error } = await supabase
      .from("categories")
      .select("id, name, icon, parent_id")
      .order("sort_order");

    if (error)
      return NextResponse.json({ error: error.message }, { status: 500 });

    const groups: CategoryGroup[] = data
      .filter((row) => row.parent_id === null)
      .map((parent) => ({
        id: parent.id,
        name: parent.name,
        icon: parent.icon,
        subcategories: data
          .filter((row) => row.parent_id === parent.id)
          .map((leaf) => ({ id: leaf.id, name: leaf.name, icon: leaf.icon })),
      }));

    return NextResponse.json(groups);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch categories";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
