"use server";

import { createClient } from "@/lib/supabase/server";

export async function toggleTask(
  taskId: string,
  next: "done" | "pending"
): Promise<{ ok: boolean }> {
  if (!/^[0-9a-f-]{36}$/i.test(taskId)) return { ok: false };
  if (next !== "done" && next !== "pending") return { ok: false };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };

  // RLS lets a student update only their own tasks, and only the status column
  const { data, error } = await supabase
    .from("roadmap_tasks")
    .update({ status: next })
    .eq("id", taskId)
    .select("id");

  return { ok: !error && (data?.length ?? 0) > 0 };
}