export interface GitHubIssueReportOptions {
  /** Target repository in `"owner/repo"` form (e.g. `"dcc-mcp/dcc-mcp-desktop"`). */
  repository: string;
  /** Short crash or feedback headline. */
  title: string;
  /** Error message or diagnostic summary. */
  summary?: string;
  /** Optional JS stack trace (automatically scrubbed of local home-directory usernames). */
  stack?: string;
  /** Optional React component stack (automatically scrubbed). */
  componentStack?: string;
  /** Optional key-value environment metadata (app version, surface, OS, host). */
  environment?: Readonly<Record<string, string | number | boolean | null | undefined>>;
  /** Optional GitHub issue labels (e.g. `["bug", "crash"]`). */
  labels?: readonly string[];
  /** Maximum query length budget before truncating trace sections. Defaults to 3800 chars. */
  maxBodyChars?: number;
}

const VALID_REPO_SLUG = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

/**
 * Redacts local OS usernames from Windows (`C:\Users\<name>`), macOS (`/Users/<name>`),
 * and Linux (`/home/<name>`) paths so diagnostic bug reports never leak personal paths.
 */
export function redactLocalPaths(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/([A-Za-z]:\\Users\\)[^\\\s"']+/gi, "$1<user>")
    .replace(/([A-Za-z]:\/Users\/)[^/\s"']+/gi, "$1<user>")
    .replace(/(\/Users\/)[^/\s"']+/g, "$1<user>")
    .replace(/(\/home\/)[^/\s"']+/g, "$1<user>");
}

/**
 * Builds a pre-filled, sanitized GitHub `"issues/new"` URL safe to open via host `openExternalUrl`.
 * Returns `null` if `repository` is not a valid `owner/repo` slug.
 */
export function buildGitHubIssueReportUrl(opts: GitHubIssueReportOptions): string | null {
  const repo = opts.repository.trim();
  if (!VALID_REPO_SLUG.test(repo)) return null;

  const maxBody = Math.max(400, opts.maxBodyChars ?? 3800);
  const title = redactLocalPaths(opts.title.trim()).slice(0, 140) || "Bug Report";

  const sections: string[] = [];
  if (opts.environment) {
    const envLines = Object.entries(opts.environment)
      .filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== "")
      .map(([k, v]) => `- **${k}**: \`${redactLocalPaths(String(v))}\``);
    if (envLines.length > 0) {
      sections.push(`### Environment\n${envLines.join("\n")}`);
    }
  }

  if (opts.summary?.trim()) {
    sections.push(`### Error Summary\n\`\`\`\n${redactLocalPaths(opts.summary.trim())}\n\`\`\``);
  }

  if (opts.stack?.trim()) {
    const cleanStack = redactLocalPaths(opts.stack.trim()).slice(0, 1600);
    sections.push(`### Stack Trace\n\`\`\`\n${cleanStack}\n\`\`\``);
  }

  if (opts.componentStack?.trim()) {
    const cleanComp = redactLocalPaths(opts.componentStack.trim()).slice(0, 800);
    sections.push(`### Component Stack\n\`\`\`\n${cleanComp}\n\`\`\``);
  }

  sections.push("### Steps to Reproduce\n1. \n2. ");

  let body = sections.join("\n\n");
  if (body.length > maxBody) {
    body = `${body.slice(0, maxBody - 18)}\n\n...(truncated)`;
  }

  const params = new URLSearchParams();
  params.set("title", title);
  params.set("body", body);
  if (opts.labels && opts.labels.length > 0) {
    const cleanLabels = opts.labels
      .map((l) => l.trim())
      .filter(Boolean)
      .join(",");
    if (cleanLabels) params.set("labels", cleanLabels);
  }

  return `https://github.com/${repo}/issues/new?${params.toString()}`;
}
