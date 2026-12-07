# Stanterprise Playwright Reporter Test Suite

Comprehensive test suite for testing the `stanterprise-playwright-reporter`.

## Installation

Use Node.js 24 to match CI.

```bash
npm ci
npx playwright install --with-deps chromium
```

The reporter dependency uses the published `@stanterprise/playwright-reporter` package.

## GitHub Actions verification

The GitHub repository is `stanterprise/sample_test_repo` (the local directory is
`PW_experiment`). Run **dispatch_workflow** from the Actions tab on the branch
containing these changes. The test jobs use Node.js 24 on Ubuntu 24.04.

- Set the repository secret `STANTERPRISE_INGESTION_AUTH_KEY` to the production
  Observer ingestion key (at least 32 printable, non-whitespace ASCII characters).
- Start with `execution_type=unsharded` and the default Playwright arguments:
  `tests/ui/observer-ui-smoke.spec.ts tests/attachments.spec.ts --project=chromium`.
  These run the focused UI test and three attachment tests. The screenshot test
  also requires access to `https://example.com`.
- Choose `execution_type=sharded` to distribute the same tests across the selected
  number of jobs. All shards share one Observer run ID; workflow reruns use a new ID.
- Results are sent over TLS to `grpc.observer.rocks:443`, marked `MARKER=gha-smoke`,
  and linked to the workflow through `WORKFLOW_URL` metadata. JSON results and
  attachments are retained as GitHub artifacts for seven days.

Leaving the Playwright arguments empty runs the entire suite, including tests
that intentionally fail. A green workflow confirms the selected tests passed;
the reporter can log delivery errors without failing Playwright. Verify the run
appears in Observer and that you can download `spaces-smoke.txt` (128 KiB) from
the UI. To confirm Spaces handled the upload, find `attachment uploaded to S3`
for `spaces-smoke.txt` in the processor logs and check that the logged object key
exists in `observer-artifacts`. The generated `spaces-mosaic.png` fixture
exercises file-backed uploads, S3 image thumbnails, and full-size viewing.
Attachments smaller than 100 KiB stay inline.

Reporter 1.2.0 reads file-backed `path` attachments on the runner and sends
their bytes. Its default limits are 10 MiB per attachment and 30 MiB total
per test or step.

## Observer projected-load and stress suites

The separate [Observer workload suites](workloads/observer-load/README.md) generate
3,000 projected-load tests or 6,000 stress tests: mostly 5-20 steps each, with
4/8 heavy cases of 5,000-20,000 nested steps. Run them through the manual **Observer workload** GitHub Actions
workflow, starting with its small `smoke` profile. These suites are excluded from
the normal Playwright configuration and existing dispatch workflow.

**Completion first:** 174,900 / 349,800 step events run without a custom batch
or job deadline; each batch drains its reporter queue completely, and artifacts
record the measured duration. GitHub-hosted load jobs remain subject to the
platform's six-hour limit. See the guide for assumptions, batching and artifacts
for subsequent Observer API/UI analysis.

## Observer UI Scale-Out

The repository now includes a reusable page object pattern for synthetic but fully interactive Playwright UI coverage:

- `tests/support/page-objects/observer-demo.page.ts` centralizes selectors and interactions.
- `tests/support/fixtures.ts` exposes the page object as a shared fixture.
- `tests/support/observer-ui-suite.ts` registers nested-step observer workflows from compact scenario definitions.
- `tests/ui/observer-ui-smoke.spec.ts` is the focused smoke spec for the pattern.
- `tests/generated/observer-ui/` is generated from `scripts/generate-observer-ui-suite.mjs` and is intended to hold 2048 deterministic UI spec files.

### Generate the large UI suite

```bash
npm run generate:observer-ui
```

### Run the focused smoke check

```bash
npm run test:observer-ui:smoke
```

### Run the generated observer UI suite

```bash
npm run test:observer-ui
```

The existing shell runners now forward any Playwright arguments you pass, for example:

```bash
./verbose-run.sh tests/generated/observer-ui --grep @observer-ui
./unsharded-run.sh tests/ui/observer-ui-smoke.spec.ts --project=chromium
```

## Test Files

### 1. `passing.spec.ts`

- **Purpose**: Tests that always pass successfully
- **Coverage**:
  - Simple assertions
  - Multiple assertions
  - Tests with steps (single and nested)
  - Tests with annotations
  - Page interactions
  - Various passing scenarios

### 2. `failing.spec.ts`

- **Purpose**: Tests that intentionally fail
- **Coverage**:
  - Simple assertion failures
  - Failures with custom messages
  - Failing steps in multi-step tests
  - Nested step failures
  - Array and object comparison failures
  - Page interaction failures
  - Timeout failures
  - Edge case failures

### 3. `skipped.spec.ts`

- **Purpose**: Tests that are skipped or marked as fixme
- **Coverage**:
  - Explicitly skipped tests (`test.skip()`)
  - Conditionally skipped tests
  - Tests marked as fixme
  - Entire skipped suites
  - Mixed skip scenarios

### 4. `flaky.spec.ts`

- **Purpose**: Tests that may pass or fail randomly
- **Coverage**:
  - Tests that pass on retry
  - Random failure simulation
  - Time-based flaky behavior
  - Flaky page interactions
  - Network-like flaky behavior
  - Race condition simulation

### 5. `tags-and-annotations.spec.ts`

- **Purpose**: Tests with various tags and metadata
- **Coverage**:
  - Smoke, regression, critical tags
  - Issue tracking annotations
  - Owner and team metadata
  - Priority levels
  - Custom annotations
  - Performance, security, accessibility tags
  - Business-critical classifications

### 6. `performance.spec.ts`

- **Purpose**: Performance and stress testing
- **Coverage**:
  - Page load time measurements
  - Multiple navigation performance
  - Slow tests with extended timeouts
  - Parallel operations performance
  - Resource loading metrics
  - Stress tests (memory, CPU)
  - Custom timeout configurations

### 7. `complex-scenarios.spec.ts`

- **Purpose**: Complex multi-step scenarios
- **Coverage**:
  - User journeys
  - Deeply nested steps (5 levels)
  - Multiple assertion groups
  - Error recovery patterns
  - Data-driven tests
  - Parallel execution
  - Mixed results (pass/fail/skip)
  - Before/after hooks

### 8. `api-simulation.spec.ts`

- **Purpose**: API testing simulation using mocks
- **Coverage**:
  - Mock GET/POST requests
  - API error handling (404, 500)
  - Pagination simulation
  - Request/response validation
  - Header validation
  - Schema validation
  - Performance measurements
  - Concurrent requests
  - Authentication scenarios

### 9. `new.spec.ts`

- **Purpose**: Original sample test suite
- **Coverage**:
  - Parallel test execution
  - Generated test data
  - Tags and steps
  - Deterministic behavior

## Reporter Features Tested

The test suite comprehensively tests the following reporter capabilities:

1. **Test Lifecycle Events**
   - `onBegin()` - Suite start
   - `onEnd()` - Suite completion
   - `onExit()` - Reporter cleanup

2. **Test Results**
   - Passing tests
   - Failing tests
   - Skipped tests
   - Flaky tests (with retries)

3. **Test Metadata**
   - Run ID tracking
   - Start/end times
   - Duration measurements
   - Test counts

4. **Test Steps**
   - Single-level steps
   - Nested steps (up to 5 levels)
   - Step success/failure
   - Step timing

5. **Annotations**
   - Tags (smoke, regression, api, etc.)
   - Issue tracking
   - Ownership
   - Priority
   - Custom metadata

6. **Test Organization**
   - Test suites
   - Parallel execution
   - Test hooks (beforeAll, afterAll, beforeEach, afterEach)

## Running the Tests

### Run all tests:

```bash
npx playwright test
```

### Run specific test file:

```bash
npx playwright test tests/passing.spec.ts
```

### Run with specific reporter:

```bash
npx playwright test --reporter=./reporter.ts
```

### Run tagged tests:

```bash
npx playwright test --grep @smoke
```

### Run the smoke task:

```bash
npm run test:smoke
# or use VS Code task: "Playwright run smoke"
```

## Expected Reporter Output

The `stanterprise-playwright-reporter` should capture and report:

1. **Run-level data**:
   - Unique run ID
   - Start time
   - End time
   - Total duration
   - Total test count
   - Pass/fail/skip counts

2. **Test-level data**:
   - Test name
   - Test status
   - Test duration
   - Test steps
   - Annotations
   - Error details (for failures)
   - Retry information

3. **gRPC Communication**:
   - Connection status
   - Event streaming
   - Error handling

## Configuration

The checked-in configuration uses `grpc.smoke.observer.rocks:443` with TLS
and `grpcTimeout: 30000` (a 30-second deadline per gRPC attempt). Large suites
upload their complete test tree at run start, which can exceed the reporter's
default 1-second deadline. This client deadline is independent of ingress
proxy timeouts.

Set `STANTERPRISE_INGESTION_AUTH_KEY` through your shell or CI secret store
to match the smoke release's ingestion key. Do not commit the key.

The reporter can be configured via environment variables:

- `STANTERPRISE_GRPC_ADDRESS` - gRPC server address; this configuration honors it and defaults to `grpc.smoke.observer.rocks:443` for local runs.
- `STANTERPRISE_GRPC_ENABLED` - Enable/disable gRPC (default: `true`)

## Test Statistics

- **Total test files**: 9
- **Approximate test count**: 100+
- **Test types**: Pass, Fail, Skip, Flaky
- **Max nesting level**: 5 steps deep
- **Browsers tested**: Chromium (configurable for Firefox, WebKit)
