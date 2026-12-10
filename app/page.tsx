"use client";

import Link from "next/link";
import { useEffect, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import ThemeToggle from "./components/theme-toggle";

const APP_NAME = "SkillForge";
const SIGNUP = "/signup";
const LOGIN = "/login";

const WRAP = "mx-auto w-[min(1240px,calc(100%-32px))]";
const BTN = "sf-btn inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 font-semibold";
const GHOST = "inline-flex items-center justify-center rounded-full border border-sf-line bg-sf-card px-6 py-3 font-semibold backdrop-blur transition hover:border-sf-accent";
const CHIP = "rounded-full border border-sf-line bg-sf-soft px-3 py-1 text-xs font-medium";

const TOPICS = ["Arrays", "Dynamic Programming", "Graphs", "DBMS", "Operating Systems", "Computer Networks", "OOP", "Aptitude", "Python", "Java", "Machine Learning", "RAG and Agents", "HR Round"];

const DOMAINS = [
  ["DSA", "Arrays to dynamic programming"],
  ["Programming", "Python, Java, C, C++, JavaScript"],
  ["Core CS", "OOP, DBMS, OS, networks"],
  ["Aptitude", "Quant, logical, verbal"],
  ["AI / ML", "ML, deep learning, GenAI"],
  ["HR", "Behavioural and STAR answers"],
  ["Company rounds", "Role-specific preparation"],
  ["Projects", "Architecture and cross-questions"],
];

const STEPS = [
  ["Share your goal", "Company, role, interview date, daily hours and current level."],
  ["Get your roadmap", "Topics are picked and ordered to fit the time you have."],
  ["Practise daily", "Learn the concept, solve questions and take tests."],
  ["Improve", "Feedback shapes what you revise next."],
];

const FAQ = [
  ["Who is SkillForge for?", "Students and job seekers preparing for technical interviews and placement tests."],
  ["What do I need to start?", "Your target company and role, your interview date, the hours you can give each day and a rough idea of your level."],
  ["Is it only for coding?", "No. The plan can cover DSA, core CS, aptitude, AI/ML, projects and HR rounds."],
];

function Logo({ size = 38 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="drop-shadow-[0_4px_10px_var(--sf-glow)]">
      <defs>
        <linearGradient id="sf-logo" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "var(--sf-from)" }} />
          <stop offset="1" style={{ stopColor: "var(--sf-to)" }} />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="url(#sf-logo)" />
      <path d="M35 10H20l-8 8.5 7 8.5h9l2 2-3 3H13v6h15l8-8.500-7-8.500h-9l-2-2 3-3h14z" fill="#fff" />
      <circle cx="38" cy="36" r="2.500" fill="#fff" opacity=".8" />
    </svg>
  );
}

function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div data-reveal className={`sf-card ${className}`}>{children}</div>;
}

function Bar({ value }: { value: number }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-sf-soft">
      <div className="sf-grad sf-grow h-full rounded-full" style={{ width: `${value}%` }} />
    </div>
  );
}

function Heading({ tag, title, text }: { tag: string; title: string; text: string }) {
  return (
    <div data-reveal className="mx-auto mb-10 max-w-2xl text-center">
      <p className="text-sm font-bold text-sf-accent">{tag}</p>
      <h2 className="mt-2 text-3xl font-bold tracking-tight md:text-5xl">{title}</h2>
      <p className="mt-4 text-sf-muted md:text-lg">{text}</p>
    </div>
  );
}

export default function Home() {
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.remove("sf-hidden");
        observer.unobserve(e.target);
      }),
      { threshold: 0.1 },
    );
    document.querySelectorAll("[data-reveal]").forEach((el) => {
      el.classList.add("sf-hidden");
      observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  // Scroll to a section without adding a step to the browser history.
  const goTo = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    const id = event.currentTarget.hash.slice(1);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(id)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  };

  // Soft light that follows the mouse across cards.
  const spotlight = (event: PointerEvent<HTMLDivElement>) => {
    const card = (event.target as HTMLElement).closest<HTMLElement>(".sf-card");
    if (!card) return;
    const box = card.getBoundingClientRect();
    card.style.setProperty("--mx", `${event.clientX - box.left}px`);
    card.style.setProperty("--my", `${event.clientY - box.top}px`);
  };

  return (
    <div className="landing relative isolate min-h-screen overflow-x-clip font-sans text-sf-text" onPointerMove={spotlight}>
      {/* Silk ribbons behind the page */}
      <svg className="pointer-events-none absolute top-0 left-0 -z-10 h-[1100px] w-full" viewBox="0 0 1440 1100" preserveAspectRatio="none" aria-hidden="true">
        {[0, 18, 36, 54, 72, 90].map((o) => (
          <path key={o} d={`M-60 ${620 + o} C 260 ${380 + o * 2}, 520 ${900 - o}, 860 ${590 + o} S 1280 ${120 + o * 2}, 1500 ${260 + o}`} fill="none" stroke="var(--sf-accent)" strokeOpacity={0.16} strokeWidth="1.5" />
        ))}
      </svg>

      <header className={`${WRAP} sticky top-3 z-20 mt-3 flex items-center justify-between gap-3 rounded-full border border-sf-line bg-sf-card py-2 pr-2 pl-3 backdrop-blur-xl`}>
        <Link href="/" className="flex items-center gap-2.5 text-xl font-bold tracking-tight"><Logo />{APP_NAME}</Link>
        <nav className="hidden gap-8 text-sm font-medium text-sf-muted lg:flex">
          {[["Features", "#features"], ["Subjects", "#subjects"], ["How it works", "#how"], ["FAQ", "#faq"]].map(([label, href]) => (
            <a key={href} href={href} onClick={goTo} className="transition hover:text-sf-accent">{label}</a>
          ))}
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          <Link href={LOGIN} className="hidden text-sm font-semibold hover:text-sf-accent md:block">Log in</Link>
          <Link href={SIGNUP} className={`${BTN} !hidden text-sm sm:!inline-flex`}>Get started</Link>
          <ThemeToggle />
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className={`${WRAP} pt-16 text-center md:pt-24`}>
          <p className="inline-flex items-center gap-2 rounded-full border border-sf-line bg-sf-card px-4 py-1.5 text-sm font-semibold text-sf-accent backdrop-blur">
            <span className="sf-grad size-2 animate-pulse rounded-full" />AI-powered interview preparation
          </p>
          <h1 className="mx-auto mt-6 max-w-4xl text-5xl leading-[1.05] font-bold tracking-tight md:text-7xl">
            Forge the skills that <span className="sf-shine block pb-2">get you hired.</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-sf-muted">
            Tell us your target company, role and date. Get a day-wise roadmap, practise what matters and learn exactly what to fix.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href={SIGNUP} className={BTN}>Build my roadmap <span aria-hidden="true">→</span></Link>
            <a href="#how" onClick={goTo} className={GHOST}>See how it works</a>
          </div>

          {/* Product preview */}
          <div className="relative mt-16 text-left">
            <div className="sf-orb sf-float absolute -top-12 -left-2 hidden size-24 rounded-full lg:block" aria-hidden="true" />
            <div className="sf-orb sf-float absolute -right-3 -bottom-8 hidden size-16 rounded-full [animation-delay:-3s] lg:block" aria-hidden="true" />
            <div className="rounded-[2rem] border border-sf-line bg-sf-card p-3 shadow-[0_40px_90px_var(--sf-glow)] backdrop-blur-xl md:p-5">
              <div className="mb-4 flex items-center justify-between px-1">
                <div><p className="text-lg font-bold">Overview</p><p className="text-xs text-sf-muted">Your preparation at a glance</p></div>
                <span className={CHIP}>Sample preview</span>
              </div>
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-[1.15fr_1fr_1fr]">
                <Card className="p-5">
                  <p className="font-bold">This week</p>
                  <div className="my-4 grid grid-cols-5 gap-2 text-center text-xs">
                    {["Mo", "Tu", "We", "Th", "Fr"].map((d, i) => (
                      <div key={d} className={`rounded-xl py-2 ${i === 1 ? "sf-grad font-bold text-sf-on" : "bg-sf-soft"}`}>{d}<br />{i + 1}</div>
                    ))}
                  </div>
                  {[["Strings", "60 min"], ["Percentages", "45 min"], ["DBMS: joins", "40 min"], ["Mock questions", "35 min"]].map(([task, time]) => (
                    <div key={task} className="mb-2 flex items-center justify-between rounded-xl bg-sf-soft px-3 py-2.5 text-sm">
                      <span className="flex items-center gap-2"><span className="sf-grad size-2 rounded-full" />{task}</span><span className="text-xs text-sf-muted">{time}</span>
                    </div>
                  ))}
                </Card>
                <Card className="flex flex-col items-center justify-center p-5 text-center">
                  <p className="self-start font-bold">Readiness</p>
                  <div className="sf-ring my-5 grid size-40 place-items-center rounded-full">
                    <div className="grid size-32 place-items-center rounded-full bg-sf-solid"><span className="text-4xl font-bold">59%</span></div>
                  </div>
                  <div className="grid w-full gap-3 text-left text-xs">
                    {([["DSA", 62], ["Core CS", 74], ["Aptitude", 41]] as const).map(([name, v]) => (
                      <div key={name} className="grid gap-1.5"><span className="flex justify-between">{name}<span className="text-sf-muted">{v}%</span></span><Bar value={v} /></div>
                    ))}
                  </div>
                </Card>
                <Card className="flex flex-col p-5 md:col-span-2 lg:col-span-1">
                  <p className="font-bold">AI coach</p>
                  <div className="sf-planet sf-float mx-auto my-6 size-24 rounded-full" aria-hidden="true"><span /></div>
                  <p className="rounded-2xl rounded-bl-sm bg-sf-soft p-3 text-sm leading-relaxed">Your solution works. Try a hash map to bring it from O(n²) to O(n).</p>
                  <div className="mt-3 flex flex-wrap gap-2">{["Explain", "Quiz me", "Give a hint"].map((t) => <span key={t} className={CHIP}>{t}</span>)}</div>
                </Card>
              </div>
            </div>
          </div>
        </section>

        {/* Topic marquee */}
        <div className="sf-marquee mt-20 overflow-hidden py-2" aria-hidden="true">
          <div className="sf-track flex w-max gap-4">
            {[...TOPICS, ...TOPICS].map((t, i) => (
              <span key={i} className="flex items-center gap-2 rounded-full border border-sf-line bg-sf-card px-5 py-2.5 text-sm font-semibold whitespace-nowrap"><span className="text-sf-accent">✦</span>{t}</span>
            ))}
          </div>
        </div>

        {/* Features */}
        <section id="features" className={`${WRAP} scroll-mt-24 py-24`}>
          <Heading tag="Features" title="One place to prepare, practise and improve" text="Everything works from the same picture of what you know and what you don't." />
          <div className="grid gap-4 lg:grid-cols-6">
            <Card className="p-7 lg:col-span-4">
              <h3 className="text-2xl font-bold">A roadmap built around you</h3>
              <p className="mt-2 text-sf-muted">Planned day by day from your goal, time and level.</p>
              <div className="mt-6 grid gap-3 sm:grid-cols-3">
                {([["Day 1", "Arrays + basic aptitude", 100], ["Day 2", "Strings + percentages", 60], ["Day 3", "Searching + reasoning", 10]] as const).map(([day, task, v]) => (
                  <div key={day} className="grid content-between gap-3 rounded-2xl bg-sf-soft p-4"><p className="text-xs font-bold text-sf-accent">{day}</p><p className="text-sm font-semibold">{task}</p><Bar value={v} /></div>
                ))}
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-3">
                {[["Day 4", "Sorting + verbal"], ["Day 5", "Coding test + revision"], ["Next", "Adapts to your results"]].map(([day, task]) => (
                  <div key={day} className="rounded-2xl border border-dashed border-sf-line p-4"><p className="text-xs font-bold text-sf-accent">{day}</p><p className="mt-1 text-sm font-semibold">{task}</p></div>
                ))}
              </div>
            </Card>
            <Card className="p-7 lg:col-span-2">
              <h3 className="text-2xl font-bold">AI evaluation</h3>
              <p className="mt-2 mb-5 text-sf-muted">Clear feedback on every answer.</p>
              {["Correctness", "Edge cases", "Time and space complexity", "Code quality"].map((x) => (
                <p key={x} className="mb-2 flex items-center gap-3 rounded-xl bg-sf-soft px-3 py-2.5 text-sm"><span className="sf-grad grid size-5 place-items-center rounded-full text-xs font-bold text-sf-on">✓</span>{x}</p>
              ))}
            </Card>
            <Card className="p-7 lg:col-span-3">
              <h3 className="text-2xl font-bold">DSA practice</h3>
              <p className="mt-2 text-sf-muted">Hints, constraints and test cases for each problem.</p>
              <pre className="mt-5 overflow-x-auto rounded-2xl bg-[#17111f] p-5 text-[13px] leading-6 text-[#efe7ff]"><code>{`def two_sum(nums, target):
    seen = {}
    for i, n in enumerate(nums):
        if target - n in seen:
            return [seen[target - n], i]
        seen[n] = i`}</code></pre>
            </Card>
            <Card className="p-7 lg:col-span-3">
              <h3 className="text-2xl font-bold">HR round practice</h3>
              <p className="mt-2 text-sf-muted">Shape your stories with the STAR method.</p>
              <div className="mt-5 grid grid-cols-2 gap-3">
                {[["S", "Situation", "Set the scene"], ["T", "Task", "Your responsibility"], ["A", "Action", "What you did"], ["R", "Result", "What changed"]].map(([l, name, text]) => (
                  <div key={l} className="rounded-2xl bg-sf-soft p-4"><p className="text-3xl font-bold text-sf-accent">{l}</p><p className="font-semibold">{name}</p><p className="text-xs text-sf-muted">{text}</p></div>
                ))}
              </div>
            </Card>
          </div>
        </section>

        {/* Subjects */}
        <section id="subjects" className={`${WRAP} scroll-mt-24 pb-24`}>
          <Heading tag="Subjects" title="Cover every round" text="From the first aptitude test to the final HR conversation." />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {DOMAINS.map(([name, text], i) => (
              <Card key={name} className="p-6">
                <span className="sf-grad grid size-11 place-items-center rounded-2xl text-sm font-bold text-sf-on">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="mt-5 text-lg font-bold">{name}</h3>
                <p className="mt-1 text-sm text-sf-muted">{text}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section id="how" className={`${WRAP} scroll-mt-24 pb-24`}>
          <Heading tag="How it works" title="From goal to interview-ready" text="A simple loop that you repeat until the big day." />
          <div className="relative grid gap-4 md:grid-cols-4">
            <div className="sf-grad absolute top-12 right-[10%] left-[10%] hidden h-0.5 md:block" aria-hidden="true" />
            {STEPS.map(([title, text], i) => (
              <Card key={title} className="p-6 text-center">
                <span className="sf-grad relative mx-auto grid size-12 place-items-center rounded-full text-lg font-bold text-sf-on ring-8 ring-sf-solid">{i + 1}</span>
                <h3 className="mt-6 text-lg font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-sf-muted">{text}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className={`${WRAP} scroll-mt-24 pb-24`}>
          <Heading tag="FAQ" title="Quick answers" text="The things people ask before starting." />
          <div className="mx-auto grid max-w-3xl gap-3">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group rounded-2xl border border-sf-line bg-sf-card px-6 py-5 backdrop-blur">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">{q}<span className="text-2xl text-sf-accent transition group-open:rotate-45">+</span></summary>
                <p className="mt-3 text-sf-muted">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Final call to action */}
        <section className={WRAP}>
          <Card className="px-6 py-20 text-center">
            <div className="sf-orb sf-float absolute -top-10 -left-10 size-44 rounded-full opacity-70" aria-hidden="true" />
            <div className="sf-orb sf-float absolute -right-12 -bottom-14 size-56 rounded-full opacity-70 [animation-delay:-3s]" aria-hidden="true" />
            <h2 className="relative text-3xl font-bold tracking-tight md:text-5xl">Your next interview starts today.</h2>
            <p className="relative mx-auto mt-4 max-w-md text-sf-muted">Answer a few questions and get your first plan.</p>
            <Link href={SIGNUP} className={`${BTN} relative mt-8`}>Start preparing <span aria-hidden="true">→</span></Link>
          </Card>
        </section>
      </main>

      <footer className={`${WRAP} mt-16 flex flex-wrap items-center justify-between gap-4 border-t border-sf-line py-8 text-sm text-sf-muted`}>
        <span className="flex items-center gap-2.5 font-bold text-sf-text"><Logo size={30} />{APP_NAME}</span>
        <span>Learn. Practise. Improve.</span>
        <span>© 2026 {APP_NAME}</span>
      </footer>
    </div>
  );
}