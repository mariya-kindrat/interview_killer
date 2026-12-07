"use client";

import { useState } from "react";
import { ClientsProvider } from "@/client/clients-context";
import type { Clients } from "@/client/clients-context";
import { createLocalSettingsClient } from "@/client/mock/local-settings-client";
import { createMockPracticeClient } from "@/client/mock/mock-practice-client";
import { createMockQuestionBankClient } from "@/client/mock/mock-question-bank-client";
import { readMockScenario } from "@/client/mock/mock-scenario";
import { createMockStore } from "@/client/mock/mock-store";

function createMockClients(): Clients {
  const store = createMockStore();
  return {
    practice: createMockPracticeClient({ store, scenario: readMockScenario() }),
    bank: createMockQuestionBankClient({ store }),
    settings: createLocalSettingsClient(),
  };
}

/** Phase 1 provider: one in-memory store shared by the mock clients, created once on the client. */
export function MockClientsProvider({ children }: { children: React.ReactNode }) {
  const [clients] = useState(createMockClients);
  return <ClientsProvider {...clients}>{children}</ClientsProvider>;
}
