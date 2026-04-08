import { describe, expect, it } from "vitest";
import { consumeSseDataEvents } from "../lib/sse";

describe("consumeSseDataEvents", () => {
  it("emits parsed data payloads across chunk boundaries", async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode("data: {\"type\":\"one\"}\n\n"));
        controller.enqueue(
          encoder.encode("data: {\"type\":\"two\",\"value\":\"split")
        );
        controller.enqueue(encoder.encode(" event\"}\n\n"));
        controller.enqueue(encoder.encode("data: [DONE]\n\n"));
        controller.close();
      },
    });

    const reader = stream.getReader();
    const events: string[] = [];

    await consumeSseDataEvents({
      reader,
      onData: async (data) => {
        events.push(data);
      },
    });

    expect(events).toEqual([
      "{\"type\":\"one\"}",
      "{\"type\":\"two\",\"value\":\"split event\"}",
    ]);
  });
});
