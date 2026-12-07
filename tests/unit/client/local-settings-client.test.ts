import { expect, test } from "vitest";
import { createLocalSettingsClient } from "@/client/mock/local-settings-client";
import { DEFAULT_SETTINGS } from "@/domain/schemas";

function memoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (k) => data.get(k) ?? null,
    key: (i) => [...data.keys()][i] ?? null,
    removeItem: (k) => void data.delete(k),
    setItem: (k, v) => void data.set(k, v),
  };
}

test("local settings get with empty storage returns DEFAULT_SETTINGS", async () => {
  expect(await createLocalSettingsClient(memoryStorage()).get()).toEqual(DEFAULT_SETTINGS);
});

test("local settings save then get returns the same settings", async () => {
  const client = createLocalSettingsClient(memoryStorage());
  const next = { ...DEFAULT_SETTINGS, hideQuestionText: true, answerLimitSec: 60 as const };
  await client.save(next);
  expect(await client.get()).toEqual(next);
});

test("local settings get falls back to DEFAULT_SETTINGS on invalid stored data", async () => {
  const storage = memoryStorage();
  storage.setItem("ik:settings", '{"liveTier":"nope"}');
  expect(await createLocalSettingsClient(storage).get()).toEqual(DEFAULT_SETTINGS);
});
