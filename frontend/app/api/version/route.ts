export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type BackendHealthz = {
  status?: string;
  git_sha?: string;
  api_contract_version?: string;
};

function resolveBackendOrigin(): string {
  const raw = process.env.GRIDWATCH_API_TARGET || "http://127.0.0.1:8000";
  const parsed = new URL(raw);
  if (
    !["http:", "https:"].includes(parsed.protocol) ||
    parsed.username ||
    parsed.password
  ) {
    throw new Error("Invalid backend target configuration");
  }
  return parsed.origin;
}

export async function GET() {
  const vercelGitCommitSha = process.env.VERCEL_GIT_COMMIT_SHA || null;
  const candidate =
    vercelGitCommitSha ||
    process.env.RELEASE_REVISION ||
    process.env.COMMIT_REF ||
    "";
  const frontendGitSha = /^[0-9a-f]{40}$/.test(candidate)
    ? candidate
    : candidate || "unversioned";

  let backendReachable = false;
  let backendStatus = "unreachable";
  let backendGitSha: string | null = null;
  let apiContractVersion: string | null = null;

  try {
    const origin = resolveBackendOrigin();
    const response = await fetch(`${origin}/healthz`, {
      method: "GET",
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(15000),
    });
    if (response.ok) {
      const payload = (await response.json()) as BackendHealthz;
      backendReachable = payload.status === "ok";
      backendStatus =
        typeof payload.status === "string" ? payload.status : "unknown";
      backendGitSha =
        typeof payload.git_sha === "string" ? payload.git_sha : null;
      apiContractVersion =
        typeof payload.api_contract_version === "string"
          ? payload.api_contract_version
          : null;
    } else {
      backendStatus = `http_${response.status}`;
    }
  } catch {
    backendReachable = false;
    backendStatus = "unreachable";
  }

  const comparableFrontendSha =
    vercelGitCommitSha ||
    (frontendGitSha !== "unversioned" ? frontendGitSha : null);
  const releaseParity =
    comparableFrontendSha && backendGitSha && backendGitSha !== "unversioned"
      ? comparableFrontendSha === backendGitSha
      : null;

  return Response.json(
    {
      vercel_git_commit_sha: vercelGitCommitSha,
      frontend_git_sha: frontendGitSha,
      backend_git_sha: backendGitSha,
      api_contract_version: apiContractVersion,
      release_parity: releaseParity,
      frontend: {
        vercel_git_commit_sha: vercelGitCommitSha,
        git_sha: frontendGitSha,
      },
      backend: {
        reachable: backendReachable,
        status: backendStatus,
        git_sha: backendGitSha,
        api_contract_version: apiContractVersion,
      },
    },
    {
      status: backendReachable ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
