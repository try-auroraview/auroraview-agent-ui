export type AgentFileFormat = "markdown" | "json" | "jsonl" | "csv" | "tsv" | "code" | "text";

export function detectAgentFileFormat(fileName: string): AgentFileFormat {
  const ext = fileName.split(/[\\/]/).at(-1)?.toLowerCase().split(".").at(-1);
  switch (ext) {
    case "md": case "mdx": case "markdown": case "mdown": return "markdown";
    case "json": case "geojson": case "ipynb": return "json";
    case "jsonl": case "ndjson": return "jsonl";
    case "csv": case "tsv": return ext;
    case "log": case "txt": case "text": case "": return "text";
    default: return "code";
  }
}

/** Recognise only complete leading front matter. Keep YAML literal and never resolve tags. */
export function splitAgentFileMetadata(source: string) {
  const header = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)^(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/m.exec(source);
  if (!header || header.index !== 0 || !/^[\w.-]+[ \t]*:/m.test(header[1])) return { body: source };
  return { metadata: header[1], body: source.slice(header[0].length) };
}

/** Validate JSON, then indent its original tokens so large integers and duplicate keys survive. */
export function formatAgentJson(source: string, lines = false): string | undefined {
  try {
    if (lines) return source.split(/\r?\n/).filter(line => line.trim()).map(line => {
      const formatted = formatAgentJson(line);
      if (formatted === undefined) throw new SyntaxError();
      return formatted;
    }).join("\n\n");
    const text = source.replace(/^\uFEFF/, "");
    JSON.parse(text);
    let depth = 0;
    const newline = () => "\n" + "  ".repeat(Math.min(depth, 32));
    return text.replace(/"(?:[^"\\]|\\.)*"|\{\s*\}|\[\s*\]|\s+|[{}[\],:]/g, (token: string) => {
      switch (token) {
        case "{": case "[": depth++; return token + newline();
        case "}": case "]": depth--; return newline() + token;
        case ",": return token + newline();
        case ":": return ": ";
        default: return token.startsWith('"') ? token : token.trim().replace(/\s/g, "");
      }
    });
  } catch {
    return undefined;
  }
}

/** Textareas expose LF offsets. Retain untouched bytes around the changed range, including mixed EOLs. */
export function applyAgentTextEdit(source: string, value: string): string {
  if (!source.includes("\r")) return value;
  const original = source.replace(/\r\n?/g, "\n");
  if (original === value) return source;
  let start = 0;
  while (start < original.length && original[start] === value[start]) start++;
  let tail = 0;
  while (tail < Math.min(original.length, value.length) - start && original.at(-1 - tail) === value.at(-1 - tail)) tail++;
  const offset = (normalized: number) => {
    let raw = 0;
    for (let i = 0; i < normalized; i++, raw++)
      if (source[raw] === "\r" && source[raw + 1] === "\n") raw++;
    return raw;
  };
  const lineEnding = source.match(/\r\n?|\n/)?.[0] ?? "\n";
  return source.slice(0, offset(start)) + value.slice(start, value.length - tail).replaceAll("\n", lineEnding)
    + source.slice(offset(original.length - tail));
}
