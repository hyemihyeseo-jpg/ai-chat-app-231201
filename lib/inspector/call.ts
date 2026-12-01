import type { InspectorCall } from "@/lib/inspector/mcp-client";

const MAX_NAME = 200;
const MAX_URI = 2_000;
const MAX_ARGS = 100_000;

type Parsed = { ok: true; value: InspectorCall } | { ok: false; error: string };

export function parseCall(value: unknown): Parsed {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ok: false, error: "요청은 객체여야 합니다." };
  }
  const record = value as Record<string, unknown>;
  if (record.kind === "tool") {
    const name = readName(record.name, "tool 이름");
    if (!name.ok) return name;
    const args = readArguments(record.arguments);
    if (!args.ok) return args;
    return { ok: true, value: { kind: "tool", name: name.value, arguments: args.value } };
  }
  if (record.kind === "resource") {
    if (typeof record.uri !== "string" || record.uri.trim().length === 0 || record.uri.length > MAX_URI) {
      return { ok: false, error: "resource URI를 확인해 주세요." };
    }
    return { ok: true, value: { kind: "resource", uri: record.uri.trim() } };
  }
  if (record.kind === "prompt") {
    const name = readName(record.name, "prompt 이름");
    if (!name.ok) return name;
    const args = readStringArguments(record.arguments);
    if (!args.ok) return args;
    return { ok: true, value: { kind: "prompt", name: name.value, arguments: args.value } };
  }
  return { ok: false, error: "kind는 tool, resource, prompt 중 하나여야 합니다." };
}

function readName(value: unknown, label: string): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > MAX_NAME) {
    return { ok: false, error: `${label}을 확인해 주세요.` };
  }
  return { ok: true, value: value.trim() };
}

function readArguments(
  value: unknown,
): { ok: true; value: Record<string, unknown> | undefined } | { ok: false; error: string } {
  if (value === undefined) return { ok: true, value: undefined };
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ok: false, error: "인자는 JSON 객체여야 합니다." };
  }
  if (JSON.stringify(value).length > MAX_ARGS) return { ok: false, error: "인자가 너무 큽니다." };
  return { ok: true, value: value as Record<string, unknown> };
}

function readStringArguments(
  value: unknown,
): { ok: true; value: Record<string, string> | undefined } | { ok: false; error: string } {
  const parsed = readArguments(value);
  if (!parsed.ok) return parsed;
  if (!parsed.value) return { ok: true, value: undefined };
  const entries = Object.entries(parsed.value);
  if (entries.some(([, item]) => typeof item !== "string")) {
    return { ok: false, error: "prompt 인자는 문자열이어야 합니다." };
  }
  return { ok: true, value: Object.fromEntries(entries) as Record<string, string> };
}
