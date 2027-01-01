import { assert, it } from "@effect/vitest";
import * as Option from "effect/Option";

import type * as DesktopEnvironment from "../app/DesktopEnvironment.ts";
import { resolveDesktopSshCliRunner } from "./DesktopSshEnvironment.ts";

it.each([
  ["0.1.18", "0.1.18"],
  ["0.1.18006", "0.1.18"],
  ["0.2.1123", "0.2.1"],
  ["0.1.18-nightly.20261223.6656", "0.1.18-nightly.20261223.6656"],
])("installs an official server over SSH from %s", (appVersion, archiveVersion) => {
  const environment = {
    appVersion,
    isDevelopment: false,
    devRemoteT3ServerEntryPath: Option.none(),
  } as unknown as DesktopEnvironment.DesktopEnvironment["Service"];

  assert.deepEqual(resolveDesktopSshCliRunner(environment, {}), { archiveVersion });
});
