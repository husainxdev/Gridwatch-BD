// Public GitHub metadata only. Run before building or promoting a production revision.
import { pathToFileURL } from "node:url";

const repo = "husainxdev/Gridwatch-BD";
const workflow = ".github/workflows/checks.yml";
const expected = [
  "frontend",
  "backend",
  "browser_1 / browser",
  "browser_2 / browser",
  "browser_3 / browser",
  "browser_4 / browser",
  "Release gate",
];

async function github(path) {
  const response = await fetch("https://api.github.com/repos/" + repo + path, {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: {
      Accept: "application/vnd.github+json",
      "Cache-Control": "no-cache",
    },
  });
  if (!response.ok)
    throw new Error("GitHub verification failed: " + response.status);
  return response.json();
}

export async function verifyProduction(sha, read = github) {
  if (!/^[a-f0-9]{40}$/.test(sha ?? ""))
    throw new Error("Full commit SHA required");
  const main = async () => {
    if ((await read("/git/ref/heads/main")).object.sha !== sha)
      throw new Error("Candidate is not the current main tip");
  };
  await main();
  const pulls = await read("/commits/" + sha + "/pulls");
  if (
    !pulls.some(
      (pr) =>
        pr.merged_at &&
        pr.merge_commit_sha === sha &&
        pr.base.ref === "main" &&
        pr.base.repo.full_name.toLowerCase() === repo.toLowerCase(),
    )
  )
    throw new Error("A merged PR for this exact commit is required");

  const runs =
    "/actions/workflows/checks.yml/runs?branch=main&event=push&head_sha=" +
    sha +
    "&per_page=1";
  const latest = async () => (await read(runs)).workflow_runs[0];
  const run = await latest();
  if (
    !run ||
    run.path !== workflow ||
    run.head_sha !== sha ||
    run.head_branch !== "main" ||
    run.event !== "push" ||
    run.status !== "completed" ||
    run.conclusion !== "success" ||
    run.head_repository.full_name.toLowerCase() !== repo.toLowerCase()
  )
    throw new Error("No successful post-merge Checks run on this SHA");
  const result = await read(
    "/actions/runs/" +
      run.id +
      "/attempts/" +
      run.run_attempt +
      "/jobs?per_page=100",
  );
  if (result.total_count !== result.jobs.length)
    throw new Error("Incomplete job list");
  for (const name of expected) {
    const matches = result.jobs.filter((job) => job.name === name);
    const job = matches[0];
    if (
      matches.length !== 1 ||
      job.head_sha !== sha ||
      job.conclusion !== "success" ||
      job.status !== "completed" ||
      !job.steps?.length ||
      job.steps.some((step) => step.conclusion !== "success")
    )
      throw new Error("Missing or unsuccessful job/step: " + name);
  }
  const current = await latest();
  if (
    current?.id !== run.id ||
    current.run_attempt !== run.run_attempt ||
    current.status !== "completed" ||
    current.conclusion !== "success"
  )
    throw new Error("Checks changed during verification");
  await main();
  return run.html_url;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const target = process.argv[2];
  let sha;
  if (target === "vercel") {
    if (process.env.VERCEL_ENV === "preview") process.exit(0);
    if (
      process.env.VERCEL_ENV !== "production" ||
      process.env.VERCEL_GIT_COMMIT_REF !== "main"
    )
      throw new Error("Production Git build from main required");
    sha = process.env.VERCEL_GIT_COMMIT_SHA;
  } else if (target === "render") {
    if (process.env.RENDER_GIT_BRANCH !== "main")
      throw new Error("Render requires main");
    sha = process.env.RENDER_GIT_COMMIT;
  } else {
    sha = target;
  }
  if (process.env.RELEASE_REVISION && process.env.RELEASE_REVISION !== sha)
    throw new Error("Release revision mismatch");
  console.log("Verified", sha, await verifyProduction(sha));
}
