
import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { logout } from "../login/actions";
import OnboardingForm from "./onboarding-form";

export default async function OnboardingPage() {
  await connection();

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-6 p-6">
      <Suspense fallback={<p>Loading...</p>}>
        <OnboardingContent />
      </Suspense>
    </main>
  );
}

async function OnboardingContent() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("onboarding_completed")
    .eq("id", user.id)
    .single();

  if (profile?.onboarding_completed) redirect("/dashboard");

  const [{ data: companies }, { data: subjects }, { data: skills }] =
    await Promise.all([
      supabase.from("companies").select("id, name, job_roles(id, name)").order("name"),
      supabase.from("subjects").select("id, name").order("sort_order"),
      supabase.from("skills").select("id, name").order("name"),
    ]);

  return (
    <>
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Welcome to SkillForge 🎯</h1>
        <form action={logout}>
          <button className="rounded border border-gray-500 px-3 py-1 text-sm">
            Log out
          </button>
        </form>
      </header>

      <p className="text-gray-400">
        Tell us about your goal so we can build your personal plan.
      </p>

      {!companies?.length ? (
        <p className="text-yellow-400">
          No companies are available yet. Ask the admin to publish one.
        </p>
      ) : (
        <OnboardingForm
          companies={companies}
          subjects={subjects ?? []}
          skills={skills ?? []}
        />
      )}
    </>
  );
}
