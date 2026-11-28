export interface AnnotatedFile {
  path: string;
  /** Line numbers (in the new file) that GitHub will accept inline comments on */
  rightLines: Set<number>;
  /** Diff rewritten so the model can see exact line numbers */
  annotated: string;
}

const HUNK_HEADER = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

/**
 * Turns a unified diff patch into text where every line that exists in the
 * new file is prefixed with its line number. Removed lines get no number,
 * because they can't be commented on with side: "RIGHT".
 */
export function annotatePatch(path: string, patch: string): AnnotatedFile {
  const rightLines = new Set<number>();
  const out: string[] = [];
  let newLine = 0;

  for (const raw of patch.split("\n")) {
    const header = raw.match(HUNK_HEADER);
    if (header) {
      newLine = Number(header[1]);
      out.push(raw);
    } else if (raw.startsWith("+")) {
      rightLines.add(newLine);
      out.push(`L${newLine} + ${raw.slice(1)}`);
      newLine++;
    } else if (raw.startsWith("-")) {
      out.push(`      - ${raw.slice(1)}`);
    } else if (raw.startsWith(" ")) {
      rightLines.add(newLine);
      out.push(`L${newLine}   ${raw.slice(1)}`);
      newLine++;
    }
    // Lines starting with "\" ("No newline at end of file") are ignored
  }

  return { path, rightLines, annotated: out.join("\n") };
}
