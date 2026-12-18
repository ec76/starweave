// Each deployed application: its workspace, its manual deploy_target, and the
// deployment job names whose success establishes its baseline. Keep job names
// stable.
export const applications = {
  "web-cloudflare": {
    package: "web",
    target: "test",
    jobs: ["Deploy Test to Cloudflare"],
  },
  "called-together-render": {
    package: "called-together",
    target: "called-together",
    jobs: ["Deploy Called Together Demo to Render"],
  },
  "pastoral-pointers-cloudflare": {
    package: "heather-crews-ministry",
    target: "pastoral-pointers",
    jobs: ["Deploy Pastoral Pointers to Cloudflare"],
  },
};

// Root scripts that build, package or verify exactly one application's
// deployment, keyed by script name and mapped to that application's workspace.
const applicationScripts = {
  "package-called-together": "called-together",
  "verify-called-together": "called-together",
  "called-together-artifact": "called-together",
  "verify-heather-crews-ministry": "heather-crews-ministry",
};

// Ignore conventional documentation and local AI-agent configuration.
// Application/source content and explicit build inputs still count.
function documentation(file, owner, buildInputs) {
  if (
    buildInputs.some((input) => file === input || file.startsWith(`${input}/`))
  )
    return false;
  const local = owner ? file.slice(owner.path.length + 1) : file;
  return (
    /^(?:README|CHANGELOG|CONTRIBUTING|LICENSE|AGENTS|GLOSSARY)(?:\.[^/]*)?$/i.test(
      local,
    ) ||
    local.startsWith("docs/") ||
    (!owner && !file.includes("/") && /\.(?:md|rst|txt)$/i.test(file)) ||
    (!owner && file.startsWith(".github/") && /\.md$/i.test(file)) ||
    (!owner && file.startsWith(".claude/"))
  );
}

export function affectedApplication(
  app,
  files,
  graph,
  buildInputs = [],
  apps = applications,
) {
  const packages = new Map(graph.map((item) => [item.name, item]));
  const dependencies = new Set();
  function visit(name) {
    if (name === "//" || dependencies.has(name)) return;
    const item = packages.get(name);
    if (!item) throw new Error(`Incomplete workspace graph: ${name}`);
    dependencies.add(name);
    for (const dependency of item.dependencies) visit(dependency);
  }
  visit(apps[app].package);
  const owners = graph
    .filter((item) => item.path)
    .sort((a, b) => b.path.length - a.path.length);
  for (const file of files) {
    const owner = owners.find((item) => file.startsWith(`${item.path}/`));
    if (documentation(file, owner, buildInputs)) continue;
    if (owner) {
      if (dependencies.has(owner.name))
        return {
          deploy: true,
          reason: `Changed dependency ${owner.name}: ${file}`,
        };
      continue;
    }
    // Local developer and operator scripts are not deployed.
    if (
      /^scripts\/(?:local-database|local-runtime-permissions)(?:\.test)?\.mjs$/.test(
        file,
      )
    )
      continue;
    // Browser smoke tests check built exports; they are never deployed.
    if (file.startsWith("e2e/") || file === "playwright.config.ts") continue;
    const script = file.match(/^scripts\/([^/]+)\.mjs$/)?.[1];
    if (Object.hasOwn(applicationScripts, script)) {
      if (apps[app].package === applicationScripts[script])
        return {
          deploy: true,
          reason: `Changed application deployment script: ${file}`,
        };
      continue;
    }
    // Unknown/deleted workspaces, root configuration, lockfiles, workflow and
    // deployment-selection changes are deliberately conservative.
    return {
      deploy: true,
      reason: `Root or unclassified build/deployment input: ${file}`,
    };
  }
  return {
    deploy: false,
    reason:
      "No relevant application or dependency changes since successful deployment",
  };
}

export async function decideDeployments({
  event,
  ref,
  target = "auto",
  baselines,
  graph,
  changedFiles,
  buildInputs = [],
  apps = applications,
}) {
  // "both" selects every application; offer it only when there is a choice.
  const targets = new Set(Object.values(apps).map((item) => item.target));
  if (Object.keys(apps).length > 1) targets.add("both");
  const decisions = {};
  for (const app of Object.keys(apps)) {
    const baseline = baselines[app];
    let decision;
    if (
      ref !== "refs/heads/main" ||
      !["push", "workflow_dispatch"].includes(event)
    ) {
      decision = {
        deploy: false,
        reason: "Only pushes and manual runs on main may deploy",
      };
    } else if (event === "workflow_dispatch" && target !== "auto") {
      if (!targets.has(target)) throw new Error("Invalid deploy_target");
      decision = {
        deploy: target === apps[app].target || target === "both",
        reason: `Manual selection: ${target}`,
      };
    } else if (!baseline?.sha) {
      decision = {
        deploy: true,
        reason: `Conservative fallback: ${baseline?.reason || "no successful deployment baseline"}`,
      };
    } else {
      try {
        const files = await changedFiles(baseline.sha);
        decision = affectedApplication(app, files, graph, buildInputs, apps);
      } catch (error) {
        decision = {
          deploy: true,
          reason: `Conservative fallback: ${error.message}`,
        };
      }
    }
    decisions[app] = { baseline: baseline?.sha || null, ...decision };
  }
  return decisions;
}

// Enumerate unfiltered workflow history: GitHub caps filtered searches at 1,000
// runs. Inspect *all attempts*, not just the latest run conclusion. A later rerun
// of an old SHA can be the last deployment (including an intentional rollback).
export async function discoverBaselines({
  request,
  repository,
  runId,
  attempt,
  pageSize = 100,
  apps = applications,
}) {
  const baselines = {};
  const prefix = `/repos/${repository}/actions`;
  try {
    for (let page = 1; ; page++) {
      const response = await request(
        `${prefix}/workflows/validate-deploy.yml/runs?per_page=${pageSize}&page=${page}`,
      );
      if (!Array.isArray(response.workflow_runs))
        throw new Error("Malformed workflow history response");
      for (const run of response.workflow_runs) {
        if (
          run.head_branch !== "main" ||
          !["push", "workflow_dispatch"].includes(run.event)
        )
          continue;
        if (!Number.isInteger(run.run_attempt) || run.run_attempt < 1)
          throw new Error("Missing run attempt metadata");
        for (let number = run.run_attempt; number >= 1; number--) {
          if (String(run.id) === String(runId) && number >= attempt) continue;
          for (let jobPage = 1; ; jobPage++) {
            const result = await request(
              `${prefix}/runs/${run.id}/attempts/${number}/jobs?per_page=${pageSize}&page=${jobPage}`,
            );
            if (!Array.isArray(result.jobs))
              throw new Error("Malformed job history response");
            for (const job of result.jobs) {
              if (job.status !== "completed" || job.conclusion !== "success")
                continue;
              const app = Object.keys(apps).find((key) =>
                apps[key].jobs.includes(job.name),
              );
              if (!app) continue;
              // Some rerun responses include jobs carried forward from earlier
              // attempts. Never admit the active attempt through such a response.
              if (
                String(run.id) === String(runId) &&
                (job.run_attempt ?? number) >= attempt
              )
                continue;
              const completed = Date.parse(job.completed_at);
              if (
                !Number.isFinite(completed) ||
                !/^[a-f0-9]{40}$/i.test(run.head_sha)
              )
                throw new Error("Invalid deployment job metadata");
              if (job.head_sha && job.head_sha !== run.head_sha)
                throw new Error("Deployment job SHA disagrees with its run");
              const previous = baselines[app];
              if (
                !previous ||
                completed > previous.completed ||
                (completed === previous.completed && job.id > previous.jobId)
              ) {
                baselines[app] = {
                  sha: run.head_sha,
                  completed,
                  jobId: job.id,
                  runId: run.id,
                  attempt: job.run_attempt ?? number,
                };
              }
            }
            if (result.jobs.length < pageSize) break;
          }
        }
      }
      if (response.workflow_runs.length < pageSize) break;
    }
    for (const app of Object.keys(apps))
      baselines[app] ??= {
        reason: "no successful deployment job in available history",
      };
    return baselines;
  } catch (error) {
    // A partially scanned history cannot establish the most recent deployment.
    return Object.fromEntries(
      Object.keys(apps).map((app) => [
        app,
        {
          reason: `deployment history unavailable or incomplete: ${error.message}`,
        },
      ]),
    );
  }
}

export function decisionSummary(decisions, head) {
  const safe = (value) => String(value).replace(/[|\r\n`<>]/g, " ");
  return [
    "## Deployment selection",
    `Compared against current SHA: \`${safe(head)}\``,
    "",
    "| Application | Last successful deployment SHA | Deploy | Reason |",
    "| --- | --- | --- | --- |",
    ...Object.entries(decisions).map(
      ([app, item]) =>
        `| ${app} | ${item.baseline || "unavailable"} | ${item.deploy ? "yes" : "no"} | ${safe(item.reason)} |`,
    ),
    "",
  ].join("\n");
}
