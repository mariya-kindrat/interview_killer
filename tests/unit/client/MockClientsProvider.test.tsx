import { useEffect, useState } from "react";
import { demoSet } from "@/client/mock/demo-set";
import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { useClients } from "@/client/clients-context";
import { MockClientsProvider } from "@/client/mock/MockClientsProvider";

afterEach(() => vi.restoreAllMocks());

function Probe() {
  const { practice, bank, settings } = useClients();
  const [sets, setSets] = useState<string[]>([]);
  useEffect(() => void bank.listSets().then((l) => setSets(l.map((s) => s.id))), [bank]);
  const ok = [practice.getLimits, bank.listSets, settings.get].every((f) => typeof f === "function");
  return <p>{ok ? `clients ready ${sets.join(",")}` : "missing"}</p>;
}

test("MockClientsProvider gives useClients the mock clients", async () => {
  render(
    <MockClientsProvider>
      <Probe />
    </MockClientsProvider>,
  );
  expect(await screen.findByText(`clients ready ${demoSet.id}`)).toBeInTheDocument();
});

test("useClients outside the provider throws", () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  expect(() => render(<Probe />)).toThrow("useClients must be used inside ClientsProvider");
});
