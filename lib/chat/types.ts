export const CHAT_ERROR_CODES = [
  "INVALID_REQUEST",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "RATE_LIMIT",
  "UPSTREAM",
  "CONFIG",
  "NETWORK",
] as const;

export type ChatErrorCode = (typeof CHAT_ERROR_CODES)[number];

export type ChatError = {
  code: ChatErrorCode;
  message: string;
};

export type ChatRole = "user" | "assistant";

export type MessageStatus = "streaming" | "complete" | "error" | "cancelled";

export type ChatImage = {
  mimeType: string;
  src: string;
};

export type ChatMessage = {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: string;
  status: MessageStatus;
  error?: ChatError;
  images?: ChatImage[];
};

export type ChatTurn = {
  role: ChatRole;
  content: string;
};

export type ChatSession = {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMessage[];
};

export type ChatStreamEvent =
  | { type: "delta"; text: string }
  | { type: "image"; mimeType: string; src: string }
  | { type: "status"; text: string }
  | { type: "done" }
  | { type: "error"; code: ChatErrorCode; message: string };

export const CHAT_LIMITS = {
  maxTurns: 40,
  maxTurnChars: 8_000,
  maxTotalChars: 60_000,
  maxStoredMessages: 100,
  maxBodyBytes: 300_000,
} as const;
