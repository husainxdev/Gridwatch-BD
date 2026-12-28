export function releaseInfo() {
  return {
    service: "gridwatch-web",
    revision: process.env.GRIDWATCH_BUILD_REVISION ?? "unversioned",
    instance_mode:
      process.env.NEXT_PUBLIC_DEMO_INSTANCE === "true" ? "demo" : "pilot",
  };
}
