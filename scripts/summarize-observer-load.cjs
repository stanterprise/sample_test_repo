const fs = require("node:fs");
const path = require("node:path");
const { cases, plan } = require("../workloads/observer-load/model.cjs");

function summarize(directory, suite) {
  const workload = plan(suite);
  const expected = new Map(cases(suite).map(item => [item.id, item]));
  const batches = new Set();
  const jobs = new Set();
  const runIds = new Set();
  let expectedJobs;
  let allSteps = 0;
  let userSteps = 0;
  let earliest = Infinity;
  let latest = 0;
  for (const entry of fs.readdirSync(directory)) {
    if (!/^job-\d+$/.test(entry)) continue;
    const summary = JSON.parse(fs.readFileSync(path.join(directory, entry, "summary.json"), "utf8"));
    if (!summary.complete || !summary.reporting || summary.suite !== suite || jobs.has(summary.job)
      || summary.assignedBatches.length !== summary.results.length) throw new Error(`Incomplete or duplicate job: ${entry}`);
    expectedJobs ??= summary.jobs;
    if (expectedJobs !== summary.jobs) throw new Error("Inconsistent job counts");
    jobs.add(summary.job);
    runIds.add(summary.runId);
    for (const result of summary.results) {
      if (result.error || result.code !== 0 || !result.completed || batches.has(result.batch)) {
        throw new Error(`Incomplete or duplicate batch: ${result.batch}`);
      }
      batches.add(result.batch);
      earliest = Math.min(earliest, Date.parse(result.startedAt));
      latest = Math.max(latest, Date.parse(result.finishedAt));
      for (const record of result.records) {
        const item = expected.get(record.id);
        if (!item || !record.valid || record.status !== "passed" || record.userBegins !== item.steps
          || record.userEnds !== item.steps || record.depth !== item.depth || record.begins !== record.ends) {
          throw new Error(`Invalid or duplicate test: ${record.id}`);
        }
        expected.delete(record.id);
        userSteps += record.userEnds;
        allSteps += record.ends;
      }
    }
  }
  if (expected.size || batches.size !== workload.batches || jobs.size !== expectedJobs || runIds.size !== 1) {
    throw new Error(`Incomplete campaign: ${expected.size} missing tests, ${batches.size}/${workload.batches} batches`);
  }
  const reporterEvents = 2 * allSteps + 2 * workload.tests + 2 * workload.batches;
  const result = {
    ...workload, runId: [...runIds][0], jobs: jobs.size, observedUserSteps: userSteps,
    observedAllSteps: allSteps, reporterEvents,
    startedAt: new Date(earliest).toISOString(), finishedAt: new Date(latest).toISOString(),
    wallSeconds: (latest - earliest) / 1000,
    averageReporterEventsPerSecond: reporterEvents / ((latest - earliest) / 1000),
    note: "Includes generation, process startup and reporter drain; not processor throughput or persistence verification. Retransmissions and NATS run.end fan-out are not counted.",
  };
  fs.writeFileSync(path.join(directory, "campaign.json"), JSON.stringify(result, null, 2) + "\n");
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
      `## Observer ${suite} workload`,
      `- Run ID: \`${result.runId}\``,
      `- Verified generated tests: ${workload.tests}`,
      `- User steps: ${userSteps.toLocaleString("en-US")} (${(2 * userSteps).toLocaleString("en-US")} begin/end events)`,
      `- All reporter events: ${reporterEvents.toLocaleString("en-US")}`,
      `- Campaign wall seconds: ${result.wallSeconds.toFixed(1)}`,
      `- Average source events/s: ${result.averageReporterEventsPerSecond.toFixed(1)}`,
      `- ${result.note}`, "",
    ].join("\n"));
  }
  return result;
}

if (require.main === module) {
  try {
    console.log(JSON.stringify(summarize(process.argv[2] || "load-results", process.argv[3] || "smoke"), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = { summarize };
