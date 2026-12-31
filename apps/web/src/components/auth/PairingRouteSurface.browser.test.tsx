import { ConnectionBlockedError } from "@t3tools/client-runtime/connection";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as Cause from "effect/Cause";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { expect, it, vi } from "vite-plus/test";

import { render } from "../../../test/render";

const state = vi.hoisted(() => ({ connect: vi.fn() }));

vi.mock("../../connection/onboarding", () => ({ connectPairing: {} }));
vi.mock("../../state/use-atom-command", () => ({ useAtomCommand: () => state.connect }));
vi.mock("../../environments/primary", () => ({
  peekPairingTokenFromUrl: () => null,
  stripPairingTokenFromUrl: () => undefined,
  submitServerAuthCredential: () => Promise.resolve(),
}));
vi.mock("../../hostedPairing", () => ({
  readHostedPairingRequest: () => ({ host: "backend.example.com", token: "one-time", label: "" }),
}));

import { HostedPairingRouteSurface } from "./PairingRouteSurface";

it("sends a link's pairing token only after the user confirms the backend", async () => {
  state.connect.mockReset();
  state.connect.mockResolvedValue(AsyncResult.success(undefined));
  await using screen = await render(<HostedPairingRouteSurface />);

  await expect.element(screen.getByText("https://backend.example.com")).toBeVisible();
  expect(state.connect).not.toHaveBeenCalled();

  await screen.getByRole("button", { name: "Add backend" }).click();
  await vi.waitFor(() =>
    expect(state.connect).toHaveBeenCalledExactlyOnceWith({
      host: "backend.example.com",
      pairingCode: "one-time",
    }),
  );
});

it("asks before it pairs over the saved machine that the backend claims to be", async () => {
  const saved = EnvironmentId.make("saved");
  state.connect.mockReset();
  state.connect.mockResolvedValue(AsyncResult.success(undefined));
  state.connect.mockResolvedValueOnce(
    AsyncResult.failure(
      Cause.fail(
        new ConnectionBlockedError({
          reason: "configuration",
          detail: "already saved",
          claimedEnvironment: {
            environmentId: saved,
            label: "DESKTOP-OLD",
            reportedLabel: "my pc",
          },
        }),
      ),
    ),
  );
  await using screen = await render(<HostedPairingRouteSurface />);

  await screen.getByRole("button", { name: "Add backend" }).click();
  await expect.element(screen.getByText("Use this address for DESKTOP-OLD?")).toBeVisible();
  expect(state.connect).toHaveBeenCalledOnce();

  await screen.getByRole("button", { name: "Add backend" }).click();
  await expect.element(screen.getByText("Backend paired")).toBeVisible();
  expect(state.connect).toHaveBeenLastCalledWith({
    host: "backend.example.com",
    pairingCode: "one-time",
    expectedEnvironmentId: saved,
  });
});
