import express from "express";
import { verify } from "@octokit/webhooks-methods";
import { config } from "./config.js";
import { installationOctokit, listPullFiles, postReview } from "./github.js";
import { reviewPullRequest, type ReviewResult } from "./review.js";

interface PullRequestEvent {
  action: string;
  number: number;
  installation?: { id: number };
  repository: { name: string; owner: { login: string } };
  pull_request: { draft: boolean; head: { sha: string } };
}

const REVIEWABLE_ACTIONS = new Set(["opened", "synchronize", "reopened", "ready_for_review"]);

// Prevents duplicate reviews when GitHub redelivers the same event.
const inFlight = new Set<string>();

const app = express();

app.get("/healthz", (_req, res) => {
  res.send("ok");
});

app.post("/webhook", express.raw({ type: "application/json" }), async (req, res) => {
  const body = (req.body as Buffer).toString("utf8");
  const signature = req.header("x-hub-signature-256") ?? "";

  if (!(await verify(config.webhookSecret, body, signature))) {
    res.status(401).send("invalid signature");
    return;
  }

  // Acknowledge right away. GitHub times out webhooks after about 10 seconds,
  // and reviews take longer than that.
  res.status(202).send("accepted");

  if (req.header("x-github-event") !== "pull_request") return;

  const payload = JSON.parse(body) as PullRequestEvent;
  if (!REVIEWABLE_ACTIONS.has(payload.action)) return;
  if (payload.pull_request.draft || !payload.installation) return;

  handlePullRequest(payload).catch((err) => {
    console.error("Review failed:", err);
  });
});

async function handlePullRequest(event: PullRequestEvent): Promise<void> {
  const owner = event.repository.owner.login;
  const repo = event.repository.name;
  const pullNumber = event.number;
  const headSha = event.pull_request.head.sha;
  const key = `${owner}/${repo}#${pullNumber}@${headSha}`;

  if (inFlight.has(key)) return;
  inFlight.add(key);

  try {
    const octokit = installationOctokit(event.installation!.id);
    const files = await listPullFiles(octokit, owner, repo, pullNumber);
    const result = await reviewPullRequest(files);

    await postReview(octokit, {
      owner,
      repo,
      pull_number: pullNumber,
      commit_id: headSha,
      body: formatBody(result),
      comments: result.comments,
    });

    console.log(`Reviewed ${key}: ${result.comments.length} inline comments`);
  } finally {
    inFlight.delete(key);
  }
}

function formatBody(result: ReviewResult): string {
  let body = `🤖 **AI review**\n\n${result.summary}`;
  if (result.skipped.length > 0) {
    body += `\n\n_Skipped: ${result.skipped.join(", ")}_`;
  }
  body += "\n\n_Automated review. Check suggestions before merging._";
  return body;
}

app.listen(config.port, () => {
  console.log(`PR reviewer listening on port ${config.port}`);
});
