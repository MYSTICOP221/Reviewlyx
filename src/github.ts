import { Octokit } from "@octokit/rest";
import { createAppAuth } from "@octokit/auth-app";
import { config } from "./config.js";

export interface ReviewComment {
  path: string;
  line: number;
  body: string;
}

/** Octokit authenticated as one installation of the app. Tokens refresh automatically. */
export function installationOctokit(installationId: number): Octokit {
  return new Octokit({
    authStrategy: createAppAuth,
    auth: {
      appId: config.appId,
      privateKey: config.privateKey,
      installationId,
    },
  });
}

export async function listPullFiles(
  octokit: Octokit,
  owner: string,
  repo: string,
  pull_number: number,
) {
  return octokit.paginate(octokit.pulls.listFiles, {
    owner,
    repo,
    pull_number,
    per_page: 100,
  });
}

export async function postReview(
  octokit: Octokit,
  params: {
    owner: string;
    repo: string;
    pull_number: number;
    commit_id: string;
    body: string;
    comments: ReviewComment[];
  },
): Promise<void> {
  const { owner, repo, pull_number, commit_id, body, comments } = params;
  try {
    await octokit.pulls.createReview({
      owner,
      repo,
      pull_number,
      commit_id,
      event: "COMMENT",
      body,
      comments: comments.map((c) => ({
        path: c.path,
        line: c.line,
        side: "RIGHT" as const,
        body: c.body,
      })),
    });
  } catch (err) {
    // GitHub returns 422 if any inline comment points at a line it can't place.
    // Fall back to a summary-only review so the feedback still arrives.
    if ((err as { status?: number }).status === 422 && comments.length > 0) {
      console.warn("Inline comments rejected, posting summary-only review");
      const list = comments.map((c) => `- \`${c.path}:${c.line}\`: ${c.body}`).join("\n");
      await octokit.pulls.createReview({
        owner,
        repo,
        pull_number,
        commit_id,
        event: "COMMENT",
        body: `${body}\n\n${list}`,
      });
      return;
    }
    throw err;
  }
}
