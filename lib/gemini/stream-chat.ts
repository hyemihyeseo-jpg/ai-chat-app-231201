import {
  ApiError,
  FinishReason,
  FunctionCallingConfigMode,
  GoogleGenAI,
  type Content,
  type FunctionCall,
  type GenerateContentResponse,
  type Part,
} from "@google/genai";
import { chatError, MappedChatError } from "@/lib/chat/errors";
import {
  IMAGE_TOOL_NAME,
  findImageConnection,
  imageToolDeclaration,
  runImageTool,
  wantsImage,
} from "@/lib/chat/image-tool";
import type { ChatTurn } from "@/lib/chat/types";
import type { ResultImage } from "@/lib/inspector/result-view";

const POLICY_FINISH = new Set<FinishReason>([
  FinishReason.SAFETY,
  FinishReason.RECITATION,
  FinishReason.BLOCKLIST,
  FinishReason.PROHIBITED_CONTENT,
  FinishReason.SPII,
]);

const POLICY_MESSAGE = "안전 정책 때문에 이 내용에는 답할 수 없습니다. 다른 표현으로 다시 시도해 주세요.";

const CARD_GUIDE = [
  "장소, 맛집, 전시, 여행 코스처럼 고를 수 있는 대상을 추천할 때만 본문 뒤에 보조 카드를 붙인다.",
  "개념, 코드, 계산, 그림 요청에는 카드를 붙이지 않고, 카드에 적은 이름을 본문 소제목으로 반복하지 않는다.",
  "카드는 2개에서 6개다. 이미지 주소는 적지 않고, 아래 예시 장소는 출력하지 않는다.",
  "각 줄은 '한국어 이름 | 40자 이내 설명 | 영어 고유명사'다.",
  "```cards",
  "사그라다 파밀리아 | 가우디의 성당이고 내부 빛이 인상적입니다 | Sagrada Familia Barcelona",
  "```",
].join("\n");

const IMAGE_GUIDE =
  "사용자가 그림이나 이미지를 요청하면 generate_image를 호출한다. prompt는 안전한 장면을 설명하는 영어 한 문장이다. 도구가 이미지를 만들면 짧은 한국어 설명만 하고 이미지 데이터는 언급하지 않는다.";

const MISSING_TOOL =
  "이미지 생성 도구가 연결되어 있지 않다. MCP 인스펙터에서 generate_image 도구가 있는 서버를 연결한 뒤 다시 요청하라고 한 문장으로 안내한다.";

export type ModelEvent =
  | { type: "delta"; text: string }
  | { type: "image"; image: ResultImage }
  | { type: "status"; text: string };

export async function* streamGeminiChat(turns: ChatTurn[], signal: AbortSignal): AsyncGenerator<ModelEvent> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim();
  if (!apiKey || !model) throw new MappedChatError(chatError("CONFIG"));

  const ai = new GoogleGenAI({ apiKey, httpOptions: { retryOptions: { attempts: 1 } } });
  const connectionId = await findImageConnection();
  const request = lastUserText(turns);
  const askedForImage = wantsImage(request);
  const forceImage = Boolean(connectionId && askedForImage);
  const contents: Content[] = turns.map((turn) => ({
    role: turn.role === "assistant" ? "model" : "user",
    parts: [{ text: turn.content }],
  }));
  const guide = replyGuide(connectionId, askedForImage);

  let displayed = "";
  let calls: FunctionCall[] = [];
  try {
    const first = yield* streamContents(ai, model, contents, signal, {
      connectionId,
      forceImage,
      systemInstruction: guide,
    });
    displayed = first.displayed;
    calls = first.calls;
  } catch (error) {
    if (!connectionId || !isInvalidRequest(error)) throw error;
    if (!forceImage) {
      yield* streamContents(ai, model, contents, signal, {
        connectionId: null,
        forceImage: false,
        systemInstruction: CARD_GUIDE,
      });
      return;
    }
  }

  if (signal.aborted || !connectionId) return;
  const call = calls.find((item) => item.name === IMAGE_TOOL_NAME);
  if (!call && !forceImage) return;

  yield { type: "status", text: "이미지를 생성하는 중…" };
  const outcome = await runImageTool(connectionId, call?.args, request);
  for (const image of outcome.images) yield { type: "image", image };
  if (!outcome.ok) yield { type: "delta", text: outcome.detail };
  if (signal.aborted || !call) return;

  contents.push({
    role: "model",
    parts: modelParts(displayed, call),
  });
  contents.push({
    role: "user",
    parts: [
      {
        functionResponse: {
          id: call.id ?? IMAGE_TOOL_NAME,
          name: IMAGE_TOOL_NAME,
          response: outcome.ok ? { output: outcome.detail } : { error: outcome.detail },
        },
      },
    ],
  });

  try {
    yield* streamContents(ai, model, contents, signal, {
      connectionId: null,
      forceImage: false,
      systemInstruction: replyGuide(null, false),
    });
  } catch {
    // The image is already delivered. A caption failure leaves that result in place.
  }
}

type Streamed = { displayed: string; calls: FunctionCall[] };

async function* streamContents(
  ai: GoogleGenAI,
  model: string,
  contents: Content[],
  signal: AbortSignal,
  options: { connectionId: string | null; forceImage: boolean; systemInstruction?: string },
): AsyncGenerator<ModelEvent, Streamed> {
  const { connectionId, forceImage, systemInstruction } = options;
  const tools = connectionId ? [{ functionDeclarations: [imageToolDeclaration()] }] : undefined;
  let stream: AsyncGenerator<GenerateContentResponse>;
  try {
    stream = await ai.models.generateContentStream({
      model,
      contents,
      config: {
        abortSignal: signal,
        systemInstruction,
        tools,
        toolConfig: connectionId
          ? {
              functionCallingConfig: forceImage
                ? { mode: FunctionCallingConfigMode.ANY, allowedFunctionNames: [IMAGE_TOOL_NAME] }
                : { mode: FunctionCallingConfigMode.AUTO },
            }
          : undefined,
        httpOptions: { retryOptions: { attempts: 1 } },
      },
    });
  } catch (error) {
    throw toMappedError(error);
  }

  let displayed = "";
  const calls: FunctionCall[] = [];
  for await (const chunk of stream) {
    if (signal.aborted) return { displayed, calls };
    const read = readChunk(chunk);
    for (const text of read.texts) {
      displayed += text;
      yield { type: "delta", text };
    }
    for (const call of read.calls) rememberCall(calls, call);
  }
  return { displayed, calls };
}

function replyGuide(connectionId: string | null, askedForImage: boolean): string {
  const extra = connectionId ? IMAGE_GUIDE : askedForImage ? MISSING_TOOL : "";
  return extra ? `${CARD_GUIDE}\n${extra}` : CARD_GUIDE;
}

function modelParts(displayed: string, call: FunctionCall): Part[] {
  const parts: Part[] = [];
  if (displayed) parts.push({ text: displayed });
  parts.push({ functionCall: call });
  return parts;
}

function readChunk(chunk: GenerateContentResponse): { texts: string[]; calls: FunctionCall[] } {
  if (chunk.promptFeedback?.blockReason) throw new MappedChatError(chatError("UPSTREAM", POLICY_MESSAGE));
  const finishReason = chunk.candidates?.[0]?.finishReason;
  if (finishReason && POLICY_FINISH.has(finishReason)) {
    throw new MappedChatError(chatError("UPSTREAM", POLICY_MESSAGE));
  }

  const calls: FunctionCall[] = [];
  for (const part of chunk.candidates?.[0]?.content?.parts ?? []) {
    if (part.functionCall?.name) calls.push(part.functionCall);
  }
  for (const call of chunk.functionCalls ?? []) {
    if (call.name) calls.push(call);
  }
  const text = chunk.text ?? "";
  return { texts: text ? [text] : [], calls };
}

function rememberCall(calls: FunctionCall[], call: FunctionCall) {
  const index = calls.findIndex((item) => item.name === call.name && item.id === call.id);
  if (index < 0) {
    calls.push(call);
    return;
  }
  const current = calls[index];
  if (current && Object.keys(call.args ?? {}).length >= Object.keys(current.args ?? {}).length) {
    calls[index] = call;
  }
}

function lastUserText(turns: ChatTurn[]): string {
  for (let index = turns.length - 1; index >= 0; index -= 1) {
    const turn = turns[index];
    if (turn?.role === "user") return turn.content;
  }
  return "";
}

function isInvalidRequest(error: unknown): boolean {
  return error instanceof MappedChatError && error.chatError.code === "INVALID_REQUEST";
}

function toMappedError(error: unknown): MappedChatError {
  if (error instanceof MappedChatError) return error;
  if (error instanceof ApiError) return new MappedChatError(mapStatus(error.status));
  if (typeof error === "object" && error !== null && "status" in error && typeof error.status === "number") {
    return new MappedChatError(mapStatus(error.status));
  }
  return new MappedChatError(chatError("UPSTREAM"));
}

function mapStatus(status: number) {
  if (status === 400) return chatError("INVALID_REQUEST");
  if (status === 401) return chatError("UNAUTHORIZED");
  if (status === 403) return chatError("FORBIDDEN");
  if (status === 404) return chatError("UPSTREAM", "설정한 Gemini 모델을 찾을 수 없습니다.");
  if (status === 429) return chatError("RATE_LIMIT");
  if (status === 503) {
    return chatError("UPSTREAM", "선택한 모델의 수요가 많아 잠시 응답할 수 없습니다. 잠시 후 다시 시도해 주세요.");
  }
  return chatError("UPSTREAM");
}
