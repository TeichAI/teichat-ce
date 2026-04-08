import { describe, expect, it } from "vitest";
import { getSafeServeMimeType, getUploadKind, getUploadServeHeaders } from "../lib/upload";

describe("upload mime helpers", () => {
  it("treats unsafe html content types with parameters as unsafe", () => {
    expect(getSafeServeMimeType("text/html; charset=utf-8")).toBe("text/plain; charset=utf-8");

    const headers = getUploadServeHeaders(
      "text/html; charset=utf-8",
      "no-store",
      "index.html"
    );
    expect(headers["Content-Disposition"]).toContain("attachment;");
  });

  it("classifies mime types case-insensitively", () => {
    expect(getUploadKind("IMAGE/PNG")).toBe("image");
    expect(getUploadKind("Application/JSON; Charset=UTF-8")).toBe("text");
  });
});
