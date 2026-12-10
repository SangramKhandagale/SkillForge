"use client";

import { useRouter } from "next/navigation";

export default function LogoutButton() {
  const router = useRouter();

  function handleLogout() {
    // TODO: end the session here (depends on your auth setup)
    router.replace("/");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      className="rounded-md border border-gray-600 px-4 py-2 text-sm hover:bg-gray-800 hover:text-white"
    >
      Logout
    </button>
  );
}