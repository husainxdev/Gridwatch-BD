import timers from "node:timers/promises";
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

function timeline(states) {
  const f = fixture();
  const delays = [];
  let time = 0;
  const read = async (path) => {
    if (!path.startsWith("/actions/workflows/")) return f.read(path);
    assert.equal(
      path,
      "/actions/workflows/checks.yml/runs?branch=main&event=push&head_sha=" +
        sha +
        "&per_page=1",
    );
    const state = states.length > 1 ? states.shift() : states[0];
    if (state instanceof Error) throw state;
    return { workflow_runs: state === null ? [] : [{ ...f.run, ...state }] };
  };
  const options = {
    waitForChecks: true,
    now: () => time,
    pause: async (ms) => {
      assert.ok(ms > 0 && ms <= 90_000);
      delays.push(ms);
      time += ms;
    },
  };
  return {
    ...f,
    delays,
    options,
    verify: () => verifyProduction(sha, read, options),
  };
}
const queued = { status: "queued", conclusion: null };
const running = { status: "in_progress", conclusion: null };

test("Vercel waits through registration and a long push run, then checks every job", async () => {
  const t = timeline([null, queued, ...Array(10).fill(running), {}]);
  assert.equal(await t.verify(), "run-42");
  assert.ok(t.delays.reduce((a, b) => a + b, 0) > 748000);
  const bad = timeline([running, {}]);
  bad.jobs.pop();
  await assert.rejects(bad.verify(), /Missing or unsuccessful/);
});

test("missing and pending runs time out with bounded polling", async () => {
  for (const state of [null, running]) {
    const t = timeline([state]);
    await assert.rejects(t.verify(), /Timed out/);
    assert.equal(
      t.delays.reduce((a, b) => a + b, 0),
      1500000,
    );
    assert.ok(t.delays.length < 25);
  }
});

test("never retry terminal, ambiguous, mismatched or unavailable evidence", async () => {
  for (const state of [
    { conclusion: "failure" },
    { conclusion: "cancelled" },
    { conclusion: "skipped" },
    { status: "unknown", conclusion: null },
    { ...queued, head_sha: "b".repeat(40) },
    { ...running, event: "pull_request" },
    { ...running, path: "another.yml" },
    { ...running, head_branch: "other" },
    { ...running, conclusion: "failure" },
    new Error("GitHub verification failed: 403"),
  ]) {
    const t = timeline([state, {}]);
    await assert.rejects(t.verify());
    assert.deepEqual(t.delays, []);
  }
});
test("reject a moving main, changed attempt or replaced run", async () => {
  const t = timeline([queued, {}]);
  t.options.pause = async () => {
    t.main.object.sha = "b".repeat(40);
  };
  await assert.rejects(t.verify(), /current main/);
  for (const changed of [{ run_attempt: 2 }, { id: 43 }, running]) {
    await assert.rejects(
      timeline([queued, {}, changed]).verify(),
      /Checks changed/,
    );
  }
});

test("production prebuild waits on Vercel while previews make no GitHub requests", async (t) => {
  const previous = process.env;
  process.env = {
    VERCEL: "1",
    VERCEL_ENV: "preview",
    VERCEL_GIT_COMMIT_REF: "main",
    VERCEL_GIT_COMMIT_SHA: sha,
  };
  t.after(() => {
    process.env = previous;
  });
  const f = fixture();
  let polls = 0;
  const fetch = t.mock.method(globalThis, "fetch", async (url) => {
    const path = url.slice(
      ("https://api.github.com/repos/" + repo.full_name).length,
    );
    if (path.startsWith("/actions/workflows/") && ++polls === 1)
      return Response.json({ workflow_runs: [] });
    return Response.json(await f.read(path));
  });
  await import("./production-build.mjs?preview");
  assert.equal(fetch.mock.callCount(), 0);
  process.env.VERCEL_ENV = "production";
  const sleep = t.mock.method(timers, "setTimeout", async () => {});
  await import("./production-build.mjs?production");
  assert.equal(sleep.mock.callCount(), 1);
  assert.equal(polls, 3);
});

test("expiration during sleep prevents any further request", async () => {
  const f = fixture();
  Object.assign(f.run, queued);
  let time = 0;
  let calls = 0;
  await assert.rejects(
    verifyProduction(
      sha,
      async (path) => {
        calls++;
        return f.read(path);
      },
      {
        waitForChecks: true,
        now: () => time,
        pause: async () => {
          time = 1_500_000;
        },
      },
    ),
    /Timed out/,
  );
  assert.equal(calls, 3);
});

test("each verification read respects the deadline, including final main", async () => {
  for (let expireAt = 1; expireAt <= 6; expireAt++) {
    const f = fixture();
    let time = 0;
    let calls = 0;
    await assert.rejects(
      verifyProduction(
        sha,
        async (path, timeout) => {
          calls++;
          assert.equal(timeout, time ? 123 : 15_000);
          time = calls === expireAt ? 1_500_000 : 1_499_876.5;
          return f.read(path);
        },
        { waitForChecks: true, now: () => time },
      ),
      /Timed out/,
    );
    assert.equal(calls, expireAt);
  }
});

test("a stable rerun must supply every job from its own attempt", async () => {
  const f = fixture();
  f.run.run_attempt = 2;
  const read = async (path) => {
    if (!path.startsWith("/actions/runs/")) return f.read(path);
    assert.equal(path, "/actions/runs/42/attempts/2/jobs?per_page=100");
    return { jobs: f.jobs, total_count: f.jobs.length };
  };
  const options = { waitForChecks: true, now: () => 0 };
  assert.equal(await verifyProduction(sha, read, options), "run-42");
  f.jobs.pop();
  await assert.rejects(
    verifyProduction(sha, read, options),
    /Missing or unsuccessful/,
  );
});

test("polling rejects a replaced, restarted or vanished run", async () => {
  for (const change of [{ id: 43 }, { run_attempt: 2 }, null]) {
    const t = timeline([queued, change, {}]);
    await assert.rejects(t.verify(), /Checks changed during polling/);
    assert.deepEqual(t.delays, [15_000]);
  }
});

test("ambiguous run lists and mid-poll API errors fail closed", async () => {
  const f = fixture();
  const read = async (path) =>
    path.startsWith("/actions/workflows/")
      ? { workflow_runs: [f.run, { ...f.run, id: 43 }] }
      : f.read(path);
  await assert.rejects(verifyProduction(sha, read), /Invalid GitHub Checks/);
  const t = timeline([running, new Error("429"), {}]);
  await assert.rejects(t.verify(), /429/);
  assert.deepEqual(t.delays, [15_000]);
});

test("GitHub fetch receives the reduced timeout after polling", async (t) => {
  const f = fixture();
  const limits = [];
  const signal = new AbortController().signal;
  t.mock.method(AbortSignal, "timeout", (ms) => {
    limits.push(ms);
    return signal;
  });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.signal, signal);
    const { pathname, search } = new URL(url);
    const path = pathname.slice(("/repos/" + repo.full_name).length);
    if (limits.length === 3) return Response.json({ workflow_runs: [] });
    return Response.json(await f.read(path + search));
  });
  let time = 0;
  const result = await verifyProduction(sha, undefined, {
    waitForChecks: true,
    now: () => time,
    pause: async () => {
      time = 1_499_500;
    },
  });
  assert.equal(result, "run-42");
  assert.deepEqual(limits, [15000, 15000, 15000, 500, 500, 500, 500, 500]);
});
