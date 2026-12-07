/**
 * Interviewer voices offered in settings, from the spike shortlist (decision 0006).
 * Provider voices are mapped in server config (Phase 3): Ava to `en-US-Ava3:DragonHDLatestNeural`,
 * the others to `en-US-<Label>:DragonHDLatestNeural`.
 */
export const VOICES: { id: string; label: string; gender: "female" | "male" }[] = [
  { id: "voice-ava", label: "Ava", gender: "female" },
  { id: "voice-aria", label: "Aria", gender: "female" },
  { id: "voice-andrew", label: "Andrew", gender: "male" },
  { id: "voice-steffan", label: "Steffan", gender: "male" },
];
