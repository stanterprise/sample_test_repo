import { defineConfig } from "@playwright/test";
import { plan, positiveInteger } from "./workloads/observer-load/model.cjs";

const suite = process.env.OBSERVER_LOAD_SUITE || "smoke";
const workload = plan(suite);
const reporting = process.env.OBSERVER_LOAD_REPORTING === "true";
const output = process.env.OBSERVER_LOAD_OUTPUT || "load-results/local";

if (reporting) {
  if (!process.env.STANTERPRISE_GRPC_ADDRESS) {
    throw new Error("STANTERPRISE_GRPC_ADDRESS is required for live load reporting");
  }
  if (!/^[\x21-\x7e]{32,}$/.test(process.env.STANTERPRISE_INGESTION_AUTH_KEY || "")) {
    throw new Error("STANTERPRISE_INGESTION_AUTH_KEY must have at least 32 printable non-whitespace ASCII characters");
  }
  if (!process.env.STANTERPRISE_RUN_ID || !process.env.STANTERPRISE_EXECUTION_ID) {
    throw new Error("Use scripts/observer-load.cjs for live reporting with unique run/execution IDs");
  }
}

export default defineConfig({
  testDir: "./workloads/observer-load",
  testMatch: `${suite}.spec.ts`,
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  workers: positiveInteger(process.env.OBSERVER_LOAD_WORKERS || "2", "workers", 4),
  timeout: 180_000,
  outputDir: `${output}/artifacts`,
  metadata: { workload: suite, expectedTests: workload.tests, expectedUserSteps: workload.userSteps },
  reporter: [
    ["./workloads/observer-load/count-reporter.ts", { output }],
    ...(reporting ? [[
      "@stanterprise/playwright-reporter",
      {
        grpcEnabled: true,
        grpcAddress: process.env.STANTERPRISE_GRPC_ADDRESS,
        tls: process.env.STANTERPRISE_GRPC_TLS !== "false",
        grpcTimeout: 30_000,
        verbose: false,
        debug: false,
      },
    ] as [string, object]] : []),
  ],
  use: { trace: "off", screenshot: "off", video: "off" },
  projects: [{ name: "observer-load" }],
});
