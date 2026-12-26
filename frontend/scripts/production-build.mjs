import { verifyProduction } from "./verify-production.mjs";

const env = process.env;
if (env.VERCEL === "1" || env.VERCEL_ENV || env.NETLIFY === "true") {
  const vercel = env.NETLIFY !== "true";
  const context = vercel ? env.VERCEL_ENV : env.CONTEXT;
  if (context !== "preview" || !vercel) {
    const ref = vercel ? env.VERCEL_GIT_COMMIT_REF : env.BRANCH;
    const sha = vercel ? env.VERCEL_GIT_COMMIT_SHA : env.COMMIT_REF;
    if (context !== "production" || ref !== "main")
      throw new Error("Unknown hosting context or non-main production build");
    if (env.RELEASE_REVISION && env.RELEASE_REVISION !== sha)
      throw new Error("Release revision differs from the Git checkout");
    console.log(
      "Verified production build",
      sha,
      await verifyProduction(sha, undefined, { waitForChecks: vercel }),
    );
  }
}
