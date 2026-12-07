"use client";

import { createContext, useContext, useMemo } from "react";
import type { PracticeClient } from "@/client/practice-client";
import type { QuestionBankClient } from "@/client/question-bank-client";
import type { SettingsClient } from "@/client/settings-client";

export interface Clients {
  practice: PracticeClient;
  bank: QuestionBankClient;
  settings: SettingsClient;
}

const ClientsContext = createContext<Clients | null>(null);

/** Supplies the three clients. The context value is stable while the clients are. */
export function ClientsProvider({ practice, bank, settings, children }: Clients & { children: React.ReactNode }) {
  const value = useMemo(() => ({ practice, bank, settings }), [practice, bank, settings]);
  return <ClientsContext value={value}>{children}</ClientsContext>;
}

/** The practice, bank and settings clients. Throws outside `ClientsProvider`. */
export function useClients(): Clients {
  const clients = useContext(ClientsContext);
  if (!clients) throw new Error("useClients must be used inside ClientsProvider");
  return clients;
}
