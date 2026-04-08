export async function consumeSseDataEvents(args: {
  reader: ReadableStreamDefaultReader<Uint8Array>;
  decoder?: TextDecoder;
  onData: (data: string) => void | Promise<void>;
  shouldContinue?: () => boolean;
}) {
  const decoder = args.decoder ?? new TextDecoder();
  let buffer = "";

  while (true) {
    if (args.shouldContinue && !args.shouldContinue()) {
      break;
    }

    const { done, value } = await args.reader.read();
    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true }).replace(/\r/g, "");

    while (true) {
      const eventBoundary = buffer.indexOf("\n\n");
      if (eventBoundary === -1) {
        break;
      }

      const rawEvent = buffer.slice(0, eventBoundary);
      buffer = buffer.slice(eventBoundary + 2);

      if (!rawEvent.trim()) {
        continue;
      }

      const dataLines = rawEvent
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => (line.startsWith("data: ") ? line.slice(6) : line.slice(5)));

      if (dataLines.length === 0) {
        continue;
      }

      const data = dataLines.join("\n");
      if (data === "[DONE]") {
        continue;
      }

      await args.onData(data);
    }
  }
}
