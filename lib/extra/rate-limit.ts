import { createAdminClient } from "@/lib/supabase/admin";

export const BUSY_MESSAGE = "You are going a bit fast. Please wait a few minutes and try again.";

// true = allowed. If the check itself fails we allow the request, so a database hiccup never breaks a demo.
export async function allow(userId: string, action: string, max: number, windowSeconds: number): Promise<boolean> {
  const { data, error } = await createAdminClient().rpc("check_rate_limit", {
    p_user_id: userId,
    p_action: action,
    p_max: max,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    console.error("rate limit check failed:", error.message);
    return true;
  }
  return data === true;
}