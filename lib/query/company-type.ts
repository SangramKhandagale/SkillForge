export const COMPANY_TYPES = ["service", "product", "startup", "unsure"] as const;
export type CompanyType = (typeof COMPANY_TYPES)[number];

// A suggested emphasis the student can see and edit. It is NOT a claim about any company.
export const TYPE_EMPHASIS: Record<string, Record<string, "low" | "high">> = {
  product: { dsa: "high", "system-design": "high", aptitude: "low" },
  service: { aptitude: "high", "programming-fundamentals": "high", "dbms-sql": "high" },
  startup: { "web-development": "high", "projects-and-resume": "high", dsa: "high" },
  unsure: {},
};