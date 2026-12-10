"use client";

import type { MouseEvent } from "react";

export default function ThemeToggle({ className = "" }: { className?: string }) {
  // The new theme spreads out in a circle from this button.
  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    const root = document.documentElement;
    const next = root.dataset.theme === "dark" ? "light" : "dark";
    const apply = () => {
      root.dataset.theme = next;
      try { localStorage.setItem("theme", next); } catch {}
    };

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!document.startViewTransition || reduce) return apply();

    const box = event.currentTarget.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

    root.classList.add("sf-switching");
    const transition = document.startViewTransition(apply);
    transition.ready.then(() => {
      root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 900, easing: "cubic-bezier(.65,0,.35,1)", pseudoElement: "::view-transition-new(root)" },
      );
    });
    transition.finished.finally(() => root.classList.remove("sf-switching"));
  };

  return (
    <button type="button" onClick={toggle} aria-label="Switch theme" className={`grid size-11 cursor-pointer place-items-center rounded-full border border-sf-line bg-sf-soft text-lg transition hover:rotate-12 hover:border-sf-accent ${className}`}>
      <span className="sf-moon" aria-hidden="true">☾</span>
      <span className="sf-sun" aria-hidden="true">☀</span>
    </button>
  );
}