import type { BlockReason, Limits } from "@/domain/types";

const SCENARIOS = [
  "default",
  "visitor",
  "daily-quota",
  "spend-cap",
  "demo-budget",
  "mock-quota",
  "blocked-mid-turn",
  "fail-speak",
  "fail-scoring",
  "fail-feedback",
  "fail-transcript",
  "call-server-ended",
  "call-error",
  "report-failed",
  "report-no-transcript",
] as const;

export type MockScenario = (typeof SCENARIOS)[number];

export const SCENARIO_KEY = "ik:mock-scenario";

/** Reads the scenario Playwright sets with `addInitScript`; `"default"` when missing or unknown. */
export function readMockScenario(): MockScenario {
  if (typeof localStorage === "undefined") return "default";
  const value = localStorage.getItem(SCENARIO_KEY);
  return SCENARIOS.find((s) => s === value) ?? "default";
}

export function nextUtcMidnight(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toISOString();
}

function nextMonthStart(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
}

const OWNER_MINUTES = [10, 20, 30, 45];

function blocked(reason: BlockReason, resetsAt: string, role: Limits["role"] = "visitor"): Limits {
  return {
    role,
    drill: { scoringLeftToday: role === "owner" ? null : 0, blocked: reason, resetsAt },
    mock: { minutes: [], tiers: [], blocked: reason, resetsAt },
    spendWarning: false,
  };
}

/** Limits for a scenario at `now`; reset times come from the clock so fake timers control them. */
export function limitsFor(scenario: MockScenario, now: Date): Limits {
  switch (scenario) {
    case "visitor":
      return {
        role: "visitor",
        drill: { scoringLeftToday: 6, blocked: null, resetsAt: null },
        mock: { minutes: [3], tiers: ["standard"], blocked: null, resetsAt: null },
        spendWarning: false,
      };
    case "daily-quota":
      return blocked("daily-quota", nextUtcMidnight(now));
    case "spend-cap":
      return blocked(scenario, nextMonthStart(now), "owner");
    case "demo-budget":
      return blocked(scenario, nextMonthStart(now));
    case "mock-quota":
      return {
        ...limitsFor("visitor", now),
        mock: { minutes: [], tiers: [], blocked: "daily-quota", resetsAt: nextUtcMidnight(now) },
      };
    default:
      return {
        role: "owner",
        drill: { scoringLeftToday: null, blocked: null, resetsAt: null },
        mock: { minutes: OWNER_MINUTES, tiers: ["standard", "premium"], blocked: null, resetsAt: null },
        spendWarning: false,
      };
  }
}
