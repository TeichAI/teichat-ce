export const MIME_TYPE_MAP: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  txt: "text/plain",
  md: "text/markdown",
  markdown: "text/markdown",
  csv: "text/csv",
  json: "application/json",
  xml: "application/xml",
  yml: "application/yaml",
  yaml: "application/yaml",
  js: "application/javascript",
  mjs: "application/javascript",
  cjs: "application/javascript",
  ts: "application/typescript",
  jsx: "text/jsx",
  tsx: "text/tsx",
  py: "text/x-python",
  java: "text/x-java-source",
  c: "text/x-c",
  h: "text/x-c",
  cpp: "text/x-c++src",
  cc: "text/x-c++src",
  cxx: "text/x-c++src",
  hpp: "text/x-c++src",
  rs: "text/rust",
  go: "text/x-go",
  rb: "text/x-ruby",
  php: "application/x-httpd-php",
  sh: "application/x-sh",
  bash: "application/x-sh",
  zsh: "application/x-sh",
  css: "text/css",
  html: "text/html",
  htm: "text/html",
  sql: "application/sql",
};

const UNSAFE_INLINE_MIME_TYPES = new Set([
  "text/html",
  "application/xhtml+xml",
]);

function normalizeMimeType(mimeType: string): string {
  return mimeType.split(";")[0].trim().toLowerCase();
}

export function getMimeType(ext: string): string {
  return MIME_TYPE_MAP[ext.toLowerCase()] || "application/octet-stream";
}

function sanitizeFilenameForContentDisposition(filename: string): string {
  return filename.replace(/[\r\n"]/g, "_");
}

export function getSafeServeMimeType(mimeType: string): string {
  return UNSAFE_INLINE_MIME_TYPES.has(normalizeMimeType(mimeType))
    ? "text/plain; charset=utf-8"
    : mimeType;
}

export function getUploadServeHeaders(
  mimeType: string,
  cacheControl: string,
  filename?: string | null
): Record<string, string> {
  const safeMimeType = getSafeServeMimeType(mimeType);
  const headers: Record<string, string> = {
    "Cache-Control": cacheControl,
    "Content-Type": safeMimeType,
    "X-Content-Type-Options": "nosniff",
  };

  if (UNSAFE_INLINE_MIME_TYPES.has(normalizeMimeType(mimeType))) {
    const resolvedFilename = sanitizeFilenameForContentDisposition(
      filename || "upload.html"
    );
    headers["Content-Disposition"] =
      `attachment; filename="${resolvedFilename}"; filename*=UTF-8''${encodeURIComponent(filename || "upload.html")}`;
  }

  return headers;
}

export function getUploadKind(mimeType: string): "image" | "text" | "unknown" {
  const normalizedMimeType = normalizeMimeType(mimeType);

  if (normalizedMimeType.startsWith("image/")) return "image";
  if (normalizedMimeType.startsWith("text/")) return "text";

  if (
    [
      "application/json",
      "application/xml",
      "text/xml",
      "application/yaml",
      "text/yaml",
      "application/x-yaml",
      "application/javascript",
      "application/typescript",
      "application/sql",
      "application/x-sh",
      "application/x-httpd-php",
      "text/jsx",
      "text/tsx",
      "text/x-python",
      "text/x-java-source",
      "text/x-c",
      "text/x-c++src",
      "text/rust",
      "text/x-go",
      "text/x-ruby",
    ].includes(normalizedMimeType)
  ) {
    return "text";
  }

  return "unknown";
}

export function escapeXmlAttribute(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
