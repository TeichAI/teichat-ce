/** Sentinel between echoed source and stdout in successful tool results. */
export const RUN_CODE_TOOL_OUTPUT_MARKER = "\n---OUTPUT---\n";

export type ParsedRunCodeToolResult = {
  language: string;
  code: string;
  output: string;
};

/** Build tool message body for a successful run (model + UI). */
export function formatRunCodeToolSuccess(
  language: string,
  code: string,
  rawStdout: string
): string {
  const trimmed = rawStdout.trimEnd();
  const output = trimmed.length > 0 ? trimmed : "No output";
  return `Language: ${language}

Code:
${code}${RUN_CODE_TOOL_OUTPUT_MARKER}${output}`;
}

/** Parse {@link formatRunCodeToolSuccess} output for structured UI; returns null if shape does not match. */
export function parseRunCodeToolResult(
  content: string
): ParsedRunCodeToolResult | null {
  const marker = RUN_CODE_TOOL_OUTPUT_MARKER;
  const i = content.indexOf(marker);
  if (i === -1) {
    return null;
  }
  const prefix = content.slice(0, i);
  const output = content.slice(i + marker.length);
  const header = /^Language: ([^\n]+)\n\nCode:\n([\s\S]*)$/;
  const m = prefix.match(header);
  if (!m) {
    return null;
  }
  return { language: m[1], code: m[2], output };
}
