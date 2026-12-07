export const SUBJECT_SLUGS = [
  "dsa", "aptitude", "programming-fundamentals", "python", "java", "c-cpp",
  "javascript-typescript", "oop", "dbms-sql", "operating-systems", "computer-networks",
  "computer-organization", "discrete-math", "software-engineering", "web-development",
  "mobile-development", "system-design", "cloud-devops", "cybersecurity",
  "data-science-analytics", "ai-ml", "testing-qa", "projects-and-resume", "hr",
] as const;

export const SUBJECT_SET = new Set<string>(SUBJECT_SLUGS);