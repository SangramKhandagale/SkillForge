import Link from "next/link";
import type { ReactNode } from "react";
import ThemeToggle from "./theme-toggle";

function Logo() {
  return (
    <svg width="38" height="38" viewBox="0 0 48 48" aria-hidden="true" className="drop-shadow-[0_4px_10px_var(--sf-glow)]">
      <defs>
        <linearGradient id="sf-auth-logo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "var(--sf-from)" }} />
          <stop offset="1" style={{ stopColor: "var(--sf-to)" }} />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="url(#sf-auth-logo)" />
      <path d="M35 10H20l-8 8.5 7 8.5h9l2 2-3 3H13v6h15l8-8.5-7-8.5h-9l-2-2 3-3h14z" fill="#fff" />
      <circle cx="38" cy="36" r="2.5" fill="#fff" opacity=".8" />
    </svg>
  );
}

export default function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <div className="landing relative isolate flex min-h-screen flex-col overflow-hidden font-sans text-sf-text">
      <svg className="pointer-events-none absolute inset-0 -z-10 size-full" viewBox="0 0 1440 900" preserveAspectRatio="none" aria-hidden="true">
        {[0, 18, 36, 54, 72, 90].map((o) => (
          <path key={o} d={`M-60 ${640 + o} C 280 ${380 + o * 2}, 560 ${900 - o}, 900 ${560 + o} S 1280 ${100 + o * 2}, 1500 ${220 + o}`} fill="none" stroke="var(--sf-accent)" strokeOpacity={0.16} strokeWidth="1.5" />
        ))}
      </svg>

      <header className="mx-auto mt-3 flex w-[min(1140px,calc(100%-32px))] items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5 text-xl font-bold tracking-tight"><Logo />SkillForge</Link>
        <div className="flex items-center gap-4">
          <Link href="/" className="text-sm font-semibold text-sf-muted transition hover:text-sf-accent">← Home</Link>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto flex w-[min(1140px,calc(100%-32px))] flex-1 items-center py-8">
        <div className="grid w-full overflow-hidden rounded-[2rem] border border-sf-line bg-sf-card shadow-[0_40px_90px_var(--sf-glow)] backdrop-blur-xl lg:grid-cols-[1.1fr_1fr]">
          <aside className="relative hidden flex-col justify-between gap-8 overflow-hidden border-r border-sf-line bg-sf-soft p-10 lg:flex">
            <div>
              <p className="text-4xl leading-tight font-bold tracking-tight">Forge the skills that <span className="sf-shine block pb-1">get you hired.</span></p>
              <p className="mt-3 max-w-sm text-sf-muted">Your roadmap, practice and feedback in one place.</p>
            </div>

            <div className="relative grid h-52 place-items-center" aria-hidden="true">
              <div className="sf-planet sf-float size-36 rounded-full"><span /></div>
              <div className="sf-orb sf-float absolute top-2 left-10 size-8 rounded-full [animation-delay:-2s]" />
              <div className="sf-orb sf-float absolute right-14 bottom-4 size-5 rounded-full [animation-delay:-4s]" />
            </div>

            <ul className="grid gap-3 text-sm font-medium">
              {["A day-wise plan around your interview date", "DSA, core CS, aptitude and HR practice", "Feedback on what to improve next"].map((item) => (
                <li key={item} className="flex items-center gap-3 rounded-2xl border border-sf-line bg-sf-card px-4 py-3">
                  <span className="sf-grad grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold text-sf-on">✓</span>{item}
                </li>
              ))}
            </ul>
          </aside>

          <section className="flex flex-col justify-center px-6 py-12 sm:px-12">
            <div className="mx-auto w-full max-w-sm">
              <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
              <p className="mt-2 mb-8 text-sf-muted">{subtitle}</p>
              {children}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}