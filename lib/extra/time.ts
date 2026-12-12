export const APP_TZ = process.env.APP_TIMEZONE || "Asia/Kolkata";

// "YYYY-MM-DD" in the app timezone
export function todayStr(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: APP_TZ }).format(new Date());
}