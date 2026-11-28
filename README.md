# AI PR Reviewer

A GitHub App that reviews every pull request with Claude. When a PR is opened or updated, it reads the diff, asks Claude for bugs and security issues, and posts inline comments on the exact lines.

## How it works

1. GitHub sends a `pull_request` webhook to `POST /webhook`.
2. The server verifies the HMAC signature, then replies `202` right away.
3. It authenticates as the app installation and fetches the changed files.
4. Each patch is annotated with real line numbers and grouped into batches under the model's context budget.
5. Claude returns JSON with comments. Comments on lines GitHub can't place are dropped.
6. The server posts one review with inline comments. If GitHub rejects the inline comments, it posts a summary-only review.

## 1. Create the GitHub App

GitHub → Settings → Developer settings → GitHub Apps → **New GitHub App**

- **Webhook URL:** your public URL plus `/webhook`, for example `https://your-app.onrender.com/webhook` (use a smee.io URL for local dev, see below)
- **Webhook secret:** any long random string. This becomes `GITHUB_WEBHOOK_SECRET`.
- **Permissions:**
  - Pull requests: Read & write
  - Contents: Read-only
  - Metadata: Read-only
- **Subscribe to events:** Pull request
- **Where can it be installed:** Only on this account (fine for testing)

After creating it:
- Note the **App ID** → `GITHUB_APP_ID`
- Scroll to **Private keys** → Generate a private key → downloads a `.pem` file

To turn the `.pem` into one line for the env var:
```bash
awk 'NF {printf "%s\\n", $0}' your-key.pem
```

Install the app on a test repo.

## 2. Get an Anthropic API key

Create one at console.anthropic.com. This becomes `ANTHROPIC_API_KEY`.

## 3. Run locally

```bash
npm install
cp .env.example .env     # fill in the values
npm run dev
```

GitHub can't reach `localhost`, so forward webhooks with smee:

1. Go to https://smee.io and click "Start a new channel". Copy the URL.
2. Set that URL as the webhook URL in your GitHub App settings.
3. Run the forwarder in another terminal:
   ```bash
   npx smee-client -u https://smee.io/YOUR_CHANNEL -t http://localhost:3000/webhook
   ```

Open a PR in the test repo. The review should show up in a few seconds to a minute.

## 4. Host it

The repo includes a Dockerfile, so any container host works. Render is the simplest.

1. Push this folder to a GitHub repo.
2. On render.com, create a **Web Service** from that repo. Runtime: Docker.
3. Add the environment variables from `.env.example`.
4. Deploy. Check `https://your-app.onrender.com/healthz` returns `ok`.
5. Go back to the GitHub App settings and set the webhook URL to `https://your-app.onrender.com/webhook`.

Notes on hosting:
- Free tiers sleep when idle, and the first webhook after a sleep may time out. Use a paid instance for anything real.
- Railway and Fly.io work the same way with this Dockerfile.

## Limitations and next steps

This is a solid starting point, not a finished product. Good upgrades, in rough priority order:

- **Job queue:** the in-memory dedupe is lost on restart. Move reviews to BullMQ or a similar queue backed by Redis.
- **Stale reviews:** if a PR gets a new push mid-review, the old review still posts. Check the head SHA again before posting.
- **Config file:** let each repo opt out or set its own rules with a `.reviewer.yml` file.
- **Tests:** add unit tests for `annotatePatch` and the comment validation in `review.ts`.
- **Cost controls:** cap reviews per day per installation and skip lockfiles and generated code.
- **Learning from feedback:** track which comments get resolved or ignored.
