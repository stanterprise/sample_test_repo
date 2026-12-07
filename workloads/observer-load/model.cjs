// @ts-check
const profiles = {
  smoke: { tests: 4, steps: [25, 50, 75, 100], depths: [1, 5, 15, 30], jobs: 1, heavyTests: 0, heavyDepths: [] },
  projected: { tests: 3000, steps: [5, 10, 15, 20], depths: [1, 2, 3, 5], jobs: 4, heavyTests: 4, heavyDepths: [1, 5, 15, 30] },
  stress: { tests: 6000, steps: [5, 10, 15, 20], depths: [1, 3, 5, 10], jobs: 4, heavyTests: 8, heavyDepths: [1, 10, 30, 60] },
};
const testsPerBatch = 25;
const heavySteps = [5000, 10000, 15000, 20000];

/** @param {string} value */
function profile(value) {
  if (value !== "smoke" && value !== "projected" && value !== "stress") {
    throw new Error(`Unknown load suite: ${value}`);
  }
  return profiles[value];
}

/** @param {string} name */
function cases(name) {
  const settings = profile(name);
  /** @type {Map<number, number>} */
  const heavyTiers = new Map();
  for (let index = 0; index < settings.heavyTests; index += 1) {
    // 31 batches spreads the spikes through the run and rotates across four jobs.
    // Reverse the second group so every stress job gets 25k heavy steps in total.
    const tier = index < 4 ? index : 7 - index;
    heavyTiers.set(index * 31 * testsPerBatch, tier);
  }
  return Array.from({ length: settings.tests }, (_, index) => {
    const tier = index % settings.steps.length;
    const heavyTier = heavyTiers.get(index);
    const id = `${name}-${String(index + 1).padStart(4, "0")}`;
    const steps = heavyTier === undefined ? settings.steps[tier] : heavySteps[heavyTier];
    const depth = heavyTier === undefined ? settings.depths[tier] : settings.heavyDepths[heavyTier];
    const kind = name === "smoke" ? "smoke" : heavyTier === undefined ? "standard" : "heavy";
    return { id, kind, steps, depth, title: `${id} ${kind} steps=${steps} depth=${depth}` };
  });
}

/** @param {string} value @param {string} name @param {number} max */
function positiveInteger(value, name, max) {
  if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) > max) {
    throw new Error(`${name} must be an integer between 1 and ${max}`);
  }
  return Number(value);
}

/** @param {string} name */
function plan(name) {
  const tests = cases(name);
  const userSteps = tests.reduce((total, item) => total + item.steps, 0);
  const batches = Math.ceil(tests.length / testsPerBatch);
  /** @type {Map<string, { kind: string, tests: number, steps: number, depth: number }>} */
  const tiers = new Map();
  for (const item of tests) {
    const key = `${item.kind}/${item.steps}/${item.depth}`;
    const tier = tiers.get(key) || { kind: item.kind, tests: 0, steps: item.steps, depth: item.depth };
    tier.tests += 1;
    tiers.set(key, tier);
  }
  return {
    suite: name,
    tests: tests.length,
    heavyTests: profile(name).heavyTests,
    testsPerBatch,
    batches,
    userSteps,
    userStepEvents: 2 * userSteps,
    minimumReporterEvents: 2 * userSteps + 2 * tests.length + 2 * batches,
    tiers: [...tiers.values()],
  };
}

/** @param {number} batches @param {number} job @param {number} jobs */
function batchesForJob(batches, job, jobs) {
  positiveInteger(String(jobs), "jobs", batches);
  positiveInteger(String(job), "job", jobs);
  return Array.from({ length: Math.ceil((batches - job + 1) / jobs) }, (_, index) => job + index * jobs);
}

/**
 * Count includes parent steps. Sequential chains exercise wide roots and deep
 * ancestry without Promise.all reordering events within a test.
 * @param {{ steps: number, depth: number }} definition
 * @param {(title: string, body: () => Promise<void>) => Promise<void>} step
 */
async function emitSteps(definition, step) {
  positiveInteger(String(definition.steps), "steps", 20000);
  positiveInteger(String(definition.depth), "depth", definition.steps);
  let emitted = 0;
  /** @param {number} depth */
  async function visit(depth) {
    emitted += 1;
    await step(`step-${String(emitted).padStart(5, "0")} depth-${depth}`, async () => {
      if (depth < definition.depth && emitted < definition.steps) {
        await visit(depth + 1);
      }
    });
  }
  while (emitted < definition.steps) {
    await visit(1);
  }
  return emitted;
}

module.exports = { profile, cases, plan, positiveInteger, batchesForJob, emitSteps };
