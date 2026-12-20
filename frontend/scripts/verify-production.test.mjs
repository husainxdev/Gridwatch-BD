import test from "node:test";
import assert from "node:assert/strict";
import { verifyProduction } from "./verify-production.mjs";

const sha = "a".repeat(40);
const repo = { full_name: "husainxdev/Gridwatch-BD" };
function fixture() {
  const run = {
    id: 42,
    run_attempt: 1,
    path: ".github/workflows/checks.yml",
    head_sha: sha,
    head_branch: "main",
    event: "push",
    status: "completed",
    conclusion: "success",
    head_repository: repo,
    html_url: "run-42",
  };
  const jobs = [
    "backend",
    "frontend",
    ...[1, 2, 3, 4].map((n) => "browser_" + n + " / browser"),
    "Release gate",
  ].map((name) => ({
    name,
    head_sha: sha,
    status: "completed",
    conclusion: "success",
    steps: [{ conclusion: "success" }],
  }));
  const main = { object: { sha } };
  const pulls = [
    {
      merged_at: "2026-01-01",
      merge_commit_sha: sha,
      base: { ref: "main", repo },
    },
  ];
  const read = async (path) => {
    if (path === "/git/ref/heads/main") return main;
    if (path === "/commits/" + sha + "/pulls") return pulls;
    if (path.startsWith("/actions/workflows/checks.yml/runs?"))
      return { workflow_runs: [run] };
    if (path === "/actions/runs/42/attempts/1/jobs?per_page=100")
      return { jobs, total_count: jobs.length };
    throw new Error(path);
  };
  return { run, jobs, main, pulls, read };
}
test("only the current checked main merge can pass", async () => {
  assert.equal(await verifyProduction(sha, fixture().read), "run-42");
  for (const mutate of [
    (f) => f.pulls.pop(),
    (f) => (f.main.object.sha = "b".repeat(40)),
    (f) => (f.run.event = "pull_request"),
    (f) => (f.run.status = "in_progress"),
    (f) => (f.run.head_sha = "b".repeat(40)),
    (f) => f.jobs.splice(4, 1),
    (f) => f.jobs.pop(),
    (f) => f.jobs.push(f.jobs[1]),
    (f) => (f.jobs[0].steps[0].conclusion = "skipped"),
    ...["skipped", "failure", "cancelled", "neutral", null].map(
      (value) => (f) => (f.jobs[3].conclusion = value),
    ),
  ]) {
    const state = fixture();
    mutate(state);
    await assert.rejects(verifyProduction(sha, state.read));
  }
});
