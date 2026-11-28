# Reviewlyx

[Watch the demo](https://youtu.be/qTje-oAn5wo)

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

- **Webhook URL:** your public URL plus `/webhook`, for example `https://your-app.onrender.com/webhook`, or a smee.io URL for local development (see below)
- **Webhook secret:** a long random string. Generate one with:
  ```powershell
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
  This becomes `GITHUB_WEBHOOK_SECRET`.
- **Permissions:**
  - Pull requests: Read & write
  - Contents: Read-only
  - Metadata: Read-only
- **Subscribe to events:** Pull request
- **Where can it be installed:** Only on this account

After creating it:
- Note the **App ID** → `GITHUB_APP_ID`
- Scroll to **Private keys** → **Generate a private key**. A `.pem` file downloads.

To turn the `.pem` into a single line for `GITHUB_PRIVATE_KEY`, run this in PowerShell from the project folder:
```powershell
(Get-Content your-key.pem -Raw) -replace "`r?`n", '\n' | Set-Clipboard
```

Install the app on a test repo.

## 2. Get an Anthropic API key

Create one at console.anthropic.com and add a small amount of credit. This becomes `ANTHROPIC_API_KEY`. Set a low spend limit so you can't be surprised by charges.

## 3. Run locally

```bash
npm install
cp .env.example .env     # fill in the values
npm run dev
```

On Windows, copy `.env.example` to `.env` in File Explorer or VS Code instead of using `cp`.

GitHub can't reach `localhost`, so forward webhooks with smee:

1. Go to https://smee.io and click "Start a new channel". Copy the URL.
2. Set that URL as the webhook URL in your GitHub App settings.
3. Run the forwarder in a second terminal:
   ```bash
   npx smee-client -u https://smee.io/YOUR_CHANNEL -t http://localhost:3000/webhook
   ```

Open a PR in the test repo. The review should show up within a minute.

## 4. Host it on Render

The repo includes a Dockerfile, so any container host works. Render is the simplest.

1. Push this repo to GitHub.
2. On render.com, click **New → Web Service** and connect the repo. Set **Runtime** to **Docker** and **Instance type** to **Free**.
3. Add these environment variables:
   - `GITHUB_APP_ID`
   - `GITHUB_PRIVATE_KEY`: the one-line key, pasted without outer quotes
   - `GITHUB_WEBHOOK_SECRET`
   - `ANTHROPIC_API_KEY`
   - `ANTHROPIC_MODEL`: `claude-sonnet-5-5`
4. Deploy, then check that `https://your-app.onrender.com/healthz` returns `ok`.
5. In the GitHub App settings, set the webhook URL to `https://your-app.onrender.com/webhook`.

Notes on hosting:
- Free tiers sleep when idle, and the first webhook after a sleep may time out. Use a paid instance for anything real.
- Railway and Fly.io work the same way with this Dockerfile.
- Never commit `.env` or the `.pem` file. Both are listed in `.gitignore`.

## Limitations and next steps

This is a solid starting point, not a finished product. Good upgrades, in rough priority order:

- **Job queue:** the in-memory dedupe is lost on restart. Move reviews to BullMQ or a similar queue backed by Redis.
- **Stale reviews:** if a PR gets a new push mid-review, the old review still posts. Check the head SHA again before posting.
- **Config file:** let each repo opt out or set its own rules with a `.reviewer.yml` file.
- **Tests:** add unit tests for `annotatePatch` and the comment validation in `review.ts`.
- **Cost controls:** cap reviews per day per installation and skip lockfiles and generated code.
- **Learning from feedback:** track which comments get resolved or ignored.

## License

MIT , check `LICENSE`