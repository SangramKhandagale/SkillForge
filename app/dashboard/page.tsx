
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { logout } from "../login/actions";

export default function DashboardPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-6">
      <Suspense fallback={<p>Loading your dashboard...</p>}>
        <DashboardContent />
      </Suspense>
    </main>
  );
}

type DayRow = {
  day_number: number;
  notes: string | null;
  roadmap_tasks: { status: string }[];
};

async function DashboardContent() {
  await connection();

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, role, onboarding_completed")
    .eq("id", user.id)
    .single();

  if (!profile?.onboarding_completed) redirect("/onboarding");

  const { data: roadmap } = await supabase
    .from("roadmaps")
    .select("id, title, start_date, end_date")
    .eq("status", "active")
    .maybeSingle();

  let days: DayRow[] = [];

  if (roadmap) {
    const { data } = await supabase
      .from("roadmap_days")
      .select("day_number, notes, roadmap_tasks(status)")
      .eq("roadmap_id", roadmap.id)
      .order("day_number");

    days = (data ?? []) as DayRow[];
  }

  const allTasks = days.flatMap((d) => d.roadmap_tasks);
  const doneTasks = allTasks.filter((t) => t.status === "done").length;

  const percent = allTasks.length
    ? Math.round((doneTasks / allTasks.length) * 100)
    : 0;

  return (
    <>
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">
            Hello, {profile.display_name ?? "student"} 👋
          </h1>
          <p className="text-sm text-gray-400">Role: {profile.role}</p>
        </div>

        <form action={logout}>
          <button className="rounded border border-gray-500 px-4 py-2">
            Log out
          </button>
        </form>
      </header>

      {!roadmap ? (
        <section className="rounded border border-gray-600 p-6">
          <h2 className="text-lg font-semibold">No roadmap yet</h2>
          <p className="mt-1 text-gray-400">
            Your personalized plan will appear here once it is generated.
          </p>
        </section>
      ) : (
        <section className="flex flex-col gap-4 rounded border border-gray-600 p-6">
          <div>
            <h2 className="text-lg font-semibold">{roadmap.title}</h2>
            <p className="text-sm text-gray-400">
              {roadmap.start_date}
              {roadmap.end_date ? ` → ${roadmap.end_date}` : ""}
            </p>
          </div>

          <div>
            <div className="mb-1 flex justify-between text-sm">
              <span>
                {doneTasks} of {allTasks.length} tasks done
              </span>
              <span>{percent}%</span>
            </div>

            <div className="h-3 w-full rounded bg-gray-700">
              <div
                className="h-3 rounded bg-green-500"
                style={{ width: `${percent}%` }}
              />
            </div>
          </div>

          <ul className="flex flex-col gap-2">
            {days.map((d) => {
              const done = d.roadmap_tasks.filter(
                (t) => t.status === "done"
              ).length;

              return (
                <li
                  key={d.day_number}
                  className="flex justify-between rounded border border-gray-700 p-3"
                >
                  <span>
                    Day {d.day_number}
                    {d.notes ? `: ${d.notes}` : ""}
                  </span>
                  <span className="text-gray-400">
                    {done}/{d.roadmap_tasks.length}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
