import { GetObjectCommand } from "@aws-sdk/client-s3";
import { prisma } from "@/lib/db";
import { type Config, getApiKey } from "@/lib/config";
import { escapeXmlAttribute, getMimeType, getUploadKind } from "@/lib/upload";
import { getRedisClient } from "@/lib/redis";
import { getS3Bucket, getS3Client } from "@/lib/s3";

export const SEARCH_TOOL = {
  type: "function",
  function: {
    name: "search",
    description:
      "Search the web for real-time information about any topic. Use this when you need up-to-date information, current events, recent developments, or to verify facts that may have changed since your training data.",
    parameters: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description:
            "The search query to look up on the web. Be specific and include relevant keywords for better results.",
        },
      },
      required: ["query"],
    },
  },
} as const;

export interface ToolCall {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
}

export interface StoredToolCall {
  id: string;
  name: string;
  arguments: string;
  result?: string;
  batch?: number;
}

export interface StoredTimelineItem {
  id: string;
  type: "reasoning" | "content" | "tool_call";
  content?: string;
  toolCall?: StoredToolCall;
}

type UploadRecord = {
  id: string;
  key: string;
  kind: string | null;
  filename: string | null;
  mimeType: string | null;
  size: number | null;
};

async function getUploadsByIds(uploadIds: string[], userId: string): Promise<UploadRecord[]> {
  const uploads = await prisma.upload.findMany({
    where: {
      id: { in: uploadIds },
      userId,
    },
    select: {
      id: true,
      key: true,
      kind: true,
      filename: true,
      mimeType: true,
      size: true,
    },
  }) as UploadRecord[];

  const uploadsById = new Map(uploads.map((upload) => [upload.id, upload]));
  const orderedUploads: UploadRecord[] = [];
  for (const id of uploadIds) {
    const upload = uploadsById.get(id);
    if (upload) {
      orderedUploads.push(upload);
    }
  }
  return orderedUploads;
}

async function resolveImageUploads(
  uploads: UploadRecord[]
): Promise<Array<{ type: "image_url"; image_url: { url: string } }>> {
  const s3 = getS3Client();
  const bucket = getS3Bucket();
  const redis = getRedisClient();

  const results = await Promise.all(
    uploads.map(async (upload) => {
      try {
        const cacheKey = `img:${upload.key}`;

        if (redis) {
          const cached = await redis.get(cacheKey);
          if (cached) {
            return {
              type: "image_url" as const,
              image_url: { url: cached },
            };
          }
        }

        const response = await s3.send(
          new GetObjectCommand({ Bucket: bucket, Key: upload.key })
        );
        if (!response.Body) {
          return null;
        }

        const bytes = await response.Body.transformToByteArray();
        const base64 = Buffer.from(bytes).toString("base64");
        const ext = upload.key.split(".").pop()?.toLowerCase() || "png";
        const mime = upload.mimeType || getMimeType(ext);
        const dataUrl = `data:${mime};base64,${base64}`;

        if (redis) {
          await redis.set(cacheKey, dataUrl, "EX", 3600).catch(() => {});
        }

        return {
          type: "image_url" as const,
          image_url: { url: dataUrl },
        };
      } catch (error) {
        console.error(`Failed to fetch upload ${upload.id}:`, error);
        return null;
      }
    })
  );

  return results.filter(
    (result): result is { type: "image_url"; image_url: { url: string } } => result !== null
  );
}

async function resolveTextUploadMessages(uploads: UploadRecord[]): Promise<string[]> {
  const s3 = getS3Client();
  const bucket = getS3Bucket();

  const results = await Promise.all(
    uploads.map(async (upload) => {
      try {
        const response = await s3.send(
          new GetObjectCommand({ Bucket: bucket, Key: upload.key })
        );
        if (!response.Body) {
          return null;
        }

        const bytes = await response.Body.transformToByteArray();
        const content = new TextDecoder("utf-8").decode(bytes);
        const attrs = [
          upload.filename ? `filename="${escapeXmlAttribute(upload.filename)}"` : null,
          upload.mimeType ? `mime_type="${escapeXmlAttribute(upload.mimeType)}"` : null,
        ].filter(Boolean);
        const openTag = attrs.length > 0 ? `<file ${attrs.join(" ")}>` : "<file>";

        return `${openTag}${content}</file>`;
      } catch (error) {
        console.error(`Failed to fetch text upload ${upload.id}:`, error);
        return null;
      }
    })
  );

  return results.filter((result): result is string => Boolean(result));
}

export async function buildUserMessagesWithAttachments(
  userContent: string,
  uploadIds: string[] | null | undefined,
  userId: string,
  supportsVision: boolean
): Promise<Array<Record<string, unknown>>> {
  const attachmentIds = uploadIds?.filter(Boolean) || [];
  if (attachmentIds.length === 0) {
    return [{ role: "user", content: userContent }];
  }

  const uploads = await getUploadsByIds(attachmentIds, userId);
  const imageUploads = uploads.filter((upload) => {
    const mimeType =
      upload.mimeType || getMimeType(upload.key.split(".").pop()?.toLowerCase() || "");
    return (upload.kind || getUploadKind(mimeType)) === "image";
  });
  const textUploads = uploads.filter((upload) => {
    const mimeType =
      upload.mimeType || getMimeType(upload.key.split(".").pop()?.toLowerCase() || "");
    return (upload.kind || getUploadKind(mimeType)) === "text";
  });

  const builtMessages: Array<Record<string, unknown>> = [];

  if (userContent || imageUploads.length > 0 || textUploads.length === 0) {
    if (supportsVision && imageUploads.length > 0) {
      const imageBlocks = await resolveImageUploads(imageUploads);
      builtMessages.push({
        role: "user",
        content: [{ type: "text", text: userContent }, ...imageBlocks],
      });
    } else if (imageUploads.length > 0) {
      if (userContent) {
        builtMessages.push({
          role: "user",
          content: userContent,
        });
      }
      builtMessages.push(
        ...imageUploads.map(() => ({
          role: "user",
          content:
            "<image>The user attached a image but you are unable to view it due to the selected model.</image>",
        }))
      );
    } else if (userContent) {
      builtMessages.push({ role: "user", content: userContent });
    }
  }

  if (textUploads.length > 0) {
    const fileMessages = await resolveTextUploadMessages(textUploads);
    builtMessages.push(...fileMessages.map((content) => ({ role: "user", content })));
  }

  return builtMessages;
}

export async function executeSearchTool(
  query: string,
  signal?: AbortSignal
): Promise<string> {
  try {
    const tavilyApiKey = process.env.TAVILY_API_KEY;
    if (!tavilyApiKey) {
      return "Search is unavailable: missing TAVILY_API_KEY.";
    }

    const tavilyApiUrl = process.env.TAVILY_API_URL || "https://api.tavily.com/search";

    const response = await fetch(tavilyApiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tavilyApiKey}`,
      },
      signal,
      body: JSON.stringify({
        query,
        include_answer: "advanced",
        search_depth: "ultra-fast",
      }),
    });

    if (!response.ok) {
      return `Search failed: ${response.status} ${response.statusText}`;
    }

    const data: { answer?: string } = await response.json();
    if (typeof data.answer === "string" && data.answer.trim()) {
      return data.answer;
    }

    return "Search returned no results.";
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw error;
    }
    console.error("Search tool error:", error);
    return `Search error: ${(error as Error).message}`;
  }
}

export async function generateChatTitle(
  userMessage: string,
  chatId: string,
  config: Config
): Promise<string | null> {
  const titleConfig = config.title;
  if (!titleConfig) {
    return null;
  }

  const endpoint = config.endpoints.find((entry) => entry.name === titleConfig.endpoint);
  if (!endpoint) {
    console.error("Endpoint for title model not found:", titleConfig.endpoint);
    return null;
  }

  const apiKey = getApiKey(endpoint.key_env);
  const headers: HeadersInit = {
    "Content-Type": "application/json",
  };
  if (apiKey) {
    headers["Authorization"] = `Bearer ${apiKey}`;
  }

  try {
    const response = await fetch(`${endpoint.url}/chat/completions`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: titleConfig.model,
        messages: [
          {
            role: "system",
            content:
              "Generate a short, concise title (3-6 words) for this chat based on the user's first message. Return ONLY the title text, nothing else. Do not use quotes or punctuation at the end.",
          },
          {
            role: "user",
            content: userMessage,
          },
        ],
        max_tokens: 1000,
        temperature: 0.7,
        stream: false,
      }),
    });

    if (!response.ok) {
      console.error("Title generation failed:", await response.text());
      return null;
    }

    const data = await response.json();
    const title = data.choices?.[0]?.message?.content?.trim();

    if (!title) {
      return null;
    }

    await prisma.chat.update({
      where: { id: chatId },
      data: { title },
    });
    return title;
  } catch (error) {
    console.error("Title generation error:", error);
    return null;
  }
}
