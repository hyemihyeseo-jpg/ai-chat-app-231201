import type { FunctionDeclaration } from "@google/genai";
import { InspectorError } from "@/lib/inspector/errors";
import { describeConnection, invokeConnection } from "@/lib/inspector/mcp-client";
import { isRenderableImage, type ResultImage } from "@/lib/inspector/result-view";
import { listSessionViews } from "@/lib/inspector/sessions";

export const IMAGE_TOOL_NAME = "generate_image";

const IMAGE_INTENT =
  /(그려\s*줘|그려줘|그려\s*주|그림\s*(그려|만들)|이미지\s*(그려|만들|생성)|draw\b|illustrat|generate\s+(an\s+)?image)/i;

export function wantsImage(text: string): boolean {
  return IMAGE_INTENT.test(text);
}

export function imageToolDeclaration(): FunctionDeclaration {
  return {
    name: IMAGE_TOOL_NAME,
    description:
      "Create one JPEG image from a short English scene description. Call this when the user asks for a picture, drawing, or illustration.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        prompt: { type: "string", description: "One English sentence describing a safe, simple scene." },
      },
      required: ["prompt"],
    },
  };
}

export async function findImageConnection(): Promise<string | null> {
  const sessions = listSessionViews().sort((left, right) => right.touchedAt - left.touchedAt);
  for (const session of sessions) {
    if (session.view?.catalog.tools.some((tool) => tool.name === IMAGE_TOOL_NAME)) return session.id;
  }
  for (const session of sessions) {
    if (session.view) continue;
    try {
      const described = await describeConnection(session.id);
      if (described?.catalog.tools.some((tool) => tool.name === IMAGE_TOOL_NAME)) return session.id;
    } catch {
      continue;
    }
  }
  return null;
}

export async function runImageTool(
  connectionId: string,
  args: Record<string, unknown> | undefined,
  fallbackPrompt: string,
): Promise<{ ok: boolean; detail: string; images: ResultImage[] }> {
  const prompt = readPrompt(args, fallbackPrompt);
  if (!prompt) return { ok: false, detail: "이미지를 만들 설명이 없습니다.", images: [] };

  try {
    const result = await invokeConnection(connectionId, {
      kind: "tool",
      name: IMAGE_TOOL_NAME,
      arguments: { prompt },
    });
    const images = result.images.filter(isRenderableImage);
    if (result.failed || images.length === 0) {
      return { ok: false, detail: failureDetail(result.body), images: [] };
    }
    return { ok: true, detail: "이미지를 생성했습니다.", images };
  } catch (error) {
    const detail = error instanceof InspectorError ? error.message : "이미지 도구를 호출하지 못했습니다.";
    return { ok: false, detail, images: [] };
  }
}

function readPrompt(args: Record<string, unknown> | undefined, fallback: string): string {
  const prompt = args?.prompt;
  if (typeof prompt === "string" && prompt.trim()) return prompt.trim().slice(0, 2_000);
  return fallback.trim().slice(0, 2_000);
}

function failureDetail(body: string): string {
  const match = /"text":\s*"([^"]{1,240})"/.exec(body);
  const text = match?.[1] ?? "";
  if (/NSFW|safety|안전/i.test(text)) {
    return "안전 정책 때문에 이 이미지는 만들지 못했습니다. 다른 설명으로 다시 시도해 주세요.";
  }
  if (text) return `이미지를 만들지 못했습니다. ${text}`.slice(0, 300);
  return "이미지를 만들지 못했습니다. 다른 설명으로 다시 시도해 주세요.";
}
