import assert from "node:assert/strict";
import { test } from "@playwright/test";
import { cases, emitSteps } from "./model.cjs";

export function registerLoadSuite(name: string): void {
  test.describe(`Observer ${name} workload`, () => {
    for (const definition of cases(name)) {
      test(definition.title, {
        tag: ["@observer-load", `@${name}`, `@${definition.kind}`, `@steps-${definition.steps}`, `@depth-${definition.depth}`],
        annotation: [
          { type: "load.id", description: definition.id },
          { type: "load.kind", description: definition.kind },
          { type: "load.steps", description: String(definition.steps) },
          { type: "load.depth", description: String(definition.depth) },
        ],
      }, async () => {
        const emitted = await emitSteps(definition, (title, body) => test.step(title, body));
        assert.equal(emitted, definition.steps);
      });
    }
  });
}
