import LogoutButton from "./logout-button";
import QueryForm from "./query-form";

export default function QueryPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 p-6">
      <div className="flex justify-end">
        <LogoutButton />
      </div>
      <h1 className="text-2xl font-bold">What are you preparing for?</h1>
      <p className="text-gray-400">
        Type your goal or paste a job description. We will find the matching topics.
      </p>
      <QueryForm />
    </main>
  );
}