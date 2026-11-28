function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var: ${name}`);
  return value;
}

export const config = {
  port: Number(process.env.PORT ?? 3000),
  appId: required("GITHUB_APP_ID"),
  // Hosts often store multi-line secrets with literal \n sequences
  privateKey: required("GITHUB_PRIVATE_KEY").replace(/\\n/g, "\n"),
  webhookSecret: required("GITHUB_WEBHOOK_SECRET"),
  anthropicModel: process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5",
  maxFiles: 60,
  maxFileChars: 40_000, // skip single files whose annotated diff is bigger than this
  batchChars: 60_000,   // max characters of diff sent to the model in one request
};
