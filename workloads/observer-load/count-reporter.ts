import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { FullConfig, FullResult, Reporter, Suite, TestCase, TestResult, TestStep } from "@playwright/test/reporter";

type Counts = { begins: number; ends: number; userBegins: number; userEnds: number; depth: number };

export default class CountReporter implements Reporter {
  private counts = new Map<string, Counts>();
  private records: object[] = [];
  private selected = 0;
  private valid = true;
  private shard: FullConfig["shard"] = null;

  constructor(private options: { output: string }) {}

  onBegin(config: FullConfig, suite: Suite): void {
    this.selected = suite.allTests().length;
    this.shard = config.shard;
  }

  onTestBegin(test: TestCase): void {
    this.counts.set(test.id, { begins: 0, ends: 0, userBegins: 0, userEnds: 0, depth: 0 });
  }

  onStepBegin(test: TestCase, _result: TestResult, step: TestStep): void {
    const count = this.counts.get(test.id)!;
    count.begins += 1;
    if (step.category !== "test.step") return;
    count.userBegins += 1;
    let depth = 1;
    for (let parent = step.parent; parent; parent = parent.parent) {
      if (parent.category === "test.step") depth += 1;
    }
    count.depth = Math.max(count.depth, depth);
  }

  onStepEnd(test: TestCase, _result: TestResult, step: TestStep): void {
    const count = this.counts.get(test.id)!;
    count.ends += 1;
    if (step.category === "test.step") count.userEnds += 1;
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const count = this.counts.get(test.id)!;
    const annotation = (type: string) => test.annotations.find(item => item.type === type)?.description;
    const expectedSteps = Number(annotation("load.steps"));
    const expectedDepth = Number(annotation("load.depth"));
    const valid = result.status === "passed" && result.retry === 0
      && count.userBegins === expectedSteps && count.userEnds === expectedSteps
      && count.begins === count.ends && count.depth === expectedDepth;
    this.valid &&= valid;
    this.records.push({
      id: annotation("load.id"), kind: annotation("load.kind"), testId: test.id, title: test.title, status: result.status,
      expectedSteps, expectedDepth, ...count, valid, durationMs: result.duration,
      errors: result.errors.map(error => error.message),
    });
  }

  async onEnd(result: FullResult): Promise<{ status: "failed" | "passed" }> {
    const valid = this.valid && this.selected > 0 && this.selected === this.records.length && result.status === "passed";
    mkdirSync(this.options.output, { recursive: true });
    writeFileSync(join(this.options.output, "counts.json"), JSON.stringify({
      valid, selected: this.selected, shard: this.shard,
      runId: process.env.STANTERPRISE_RUN_ID,
      executionId: process.env.STANTERPRISE_EXECUTION_ID,
      startedAt: result.startTime.toISOString(), generationDurationMs: result.duration,
      records: this.records,
    }, null, 2) + "\n");
    console.log(`Load counts: ${this.records.length}/${this.selected} tests; ${valid ? "PASS" : "FAIL"}`);
    return { status: valid ? "passed" : "failed" };
  }
}
