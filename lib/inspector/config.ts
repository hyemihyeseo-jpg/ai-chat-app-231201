import type { KvPair, McpServer, McpTransport, ServerDraft, ServerInput } from "@/lib/inspector/types";

const MAX_CONFIG_CHARS = 200_000;
const MAX_SERVERS = 40;
const MAX_NAME = 64;
const MAX_TEXT = 300;
const MAX_ARG = 500;
const MAX_ARGS = 40;
const MAX_PAIRS = 30;
const MAX_PAIR = 4_000;

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fail<T>(error: string): Result<T> {
  return { ok: false, error };
}

export function parseConfig(raw: string): Result<ServerInput[]> {
  if (raw.trim().length === 0) return fail("JSON이 비어 있습니다.");
  if (raw.length > MAX_CONFIG_CHARS) return fail("설정 파일이 너무 큽니다.");

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fail("JSON 형식이 아닙니다.");
  }
  if (!isRecord(parsed)) return fail("설정 파일의 최상위는 객체여야 합니다.");

  const table = parsed.mcpServers ?? parsed.servers;
  if (!isRecord(table)) return fail("mcpServers 또는 servers 객체가 필요합니다.");

  const entries = Object.entries(table);
  if (entries.length > MAX_SERVERS) return fail(`서버는 ${MAX_SERVERS}개까지 가져올 수 있습니다.`);

  const servers: ServerInput[] = [];
  const names = new Set<string>();
  for (const [name, value] of entries) {
    const server = parseServer(name, value);
    if (!server.ok) return server;
    if (names.has(server.value.name)) return fail(`이름이 중복되었습니다: ${server.value.name}`);
    names.add(server.value.name);
    servers.push(server.value);
  }
  return { ok: true, value: servers };
}

export function parseDraft(draft: ServerDraft, takenNames: string[]): Result<ServerInput> {
  const name = draft.name.trim();
  if (!name || name.length > MAX_NAME || name.includes("\n")) return fail("서버 이름은 1~64자여야 합니다.");
  if (takenNames.includes(name)) return fail("같은 이름의 서버가 이미 있습니다.");

  if (draft.transport === "stdio") {
    const command = draft.command.trim();
    if (!command) return fail("명령을 입력하세요.");
    if (command.length > MAX_TEXT) return fail("명령이 너무 깁니다.");
    const args = draft.argsText
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    if (args.length > MAX_ARGS) return fail("인자가 너무 많습니다.");
    if (args.some((arg) => arg.length > MAX_ARG)) return fail("인자가 너무 깁니다.");
    const cwd = draft.cwd.trim();
    if (cwd.length > MAX_TEXT) return fail("작업 디렉터리가 너무 깁니다.");
    const env = rowsToPairs(draft.envRows, "환경 변수");
    if (!env.ok) return env;
    return {
      ok: true,
      value: { name, transport: "stdio", command, args, cwd, env: env.value, url: "", headers: [] },
    };
  }

  const url = draft.url.trim();
  if (!isHttpUrl(url)) return fail("URL은 http 또는 https 주소여야 합니다.");
  const headers = rowsToPairs(draft.headerRows, "헤더");
  if (!headers.ok) return headers;
  return {
    ok: true,
    value: {
      name,
      transport: "streamable-http",
      command: "",
      args: [],
      cwd: "",
      env: [],
      url,
      headers: headers.value,
    },
  };
}

export function parseConnectionRequest(value: unknown): Result<ServerInput> {
  if (!isRecord(value)) return fail("서버 설정은 객체여야 합니다.");
  const name = typeof value.name === "string" ? value.name : "";
  const transport = value.transport;
  if (transport !== "stdio" && transport !== "streamable-http") {
    return fail("트랜스포트는 STDIO 또는 Streamable HTTP여야 합니다.");
  }

  const config: Record<string, unknown> = { type: transport };
  if (transport === "stdio") {
    config.command = value.command;
    if (value.args !== undefined) config.args = value.args;
    if (typeof value.cwd === "string" && value.cwd.trim()) config.cwd = value.cwd;
    const env = clientPairs(value.env, "환경 변수");
    if (!env.ok) return env;
    if (env.value) config.env = env.value;
  } else {
    config.url = value.url;
    const headers = clientPairs(value.headers, "헤더");
    if (!headers.ok) return headers;
    if (headers.value) config.headers = headers.value;
  }
  return parseServer(name, config);
}

export function serializeConfig(servers: McpServer[]): string {
  const mcpServers: Record<string, unknown> = {};
  for (const server of servers) {
    mcpServers[server.name] = server.transport === "stdio" ? stdioEntry(server) : httpEntry(server);
  }
  return `${JSON.stringify({ mcpServers }, null, 2)}\n`;
}

function stdioEntry(server: McpServer): Record<string, unknown> {
  const entry: Record<string, unknown> = {
    type: "stdio",
    command: server.command,
    args: server.args,
  };
  if (server.cwd) entry.cwd = server.cwd;
  if (server.env.length > 0) entry.env = Object.fromEntries(server.env.map((pair) => [pair.key, pair.value]));
  return entry;
}

function httpEntry(server: McpServer): Record<string, unknown> {
  const entry: Record<string, unknown> = {
    type: "streamable-http",
    url: server.url,
  };
  if (server.headers.length > 0) {
    entry.headers = Object.fromEntries(server.headers.map((pair) => [pair.key, pair.value]));
  }
  return entry;
}

function clientPairs(value: unknown, label: string): Result<Record<string, string> | undefined> {
  if (value === undefined) return { ok: true, value: undefined };
  if (!Array.isArray(value)) return fail(`${label}는 목록이어야 합니다.`);
  const record: Record<string, string> = {};
  for (const item of value) {
    if (!isRecord(item) || typeof item.key !== "string" || typeof item.value !== "string") {
      return fail(`${label}의 키와 값은 문자열이어야 합니다.`);
    }
    record[item.key] = item.value;
  }
  return { ok: true, value: record };
}

function parseServer(name: string, value: unknown): Result<ServerInput> {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > MAX_NAME) return fail("서버 이름은 1~64자여야 합니다.");
  if (!isRecord(value)) return fail(`${trimmed} 설정은 객체여야 합니다.`);

  const transport = resolveTransport(value);
  if (!transport.ok) return transport;

  if (transport.value === "stdio") return parseStdio(trimmed, value);
  return parseHttp(trimmed, value);
}

function parseStdio(name: string, value: Record<string, unknown>): Result<ServerInput> {
  const command = readString(value.command, `${name}의 command`);
  if (!command.ok) return command;
  if (!command.value) return fail(`${name}의 command가 필요합니다.`);
  if (command.value.length > MAX_TEXT) return fail(`${name}의 command가 너무 깁니다.`);

  const args = readArgs(value.args, name);
  if (!args.ok) return args;
  const cwd = readOptionalString(value.cwd, `${name}의 cwd`);
  if (!cwd.ok) return cwd;
  if (cwd.value.length > MAX_TEXT) return fail(`${name}의 cwd가 너무 깁니다.`);
  const env = readPairs(value.env, `${name}의 env`);
  if (!env.ok) return env;

  return {
    ok: true,
    value: {
      name,
      transport: "stdio",
      command: command.value,
      args: args.value,
      cwd: cwd.value,
      env: env.value,
      url: "",
      headers: [],
    },
  };
}

function parseHttp(name: string, value: Record<string, unknown>): Result<ServerInput> {
  const url = readString(value.url, `${name}의 url`);
  if (!url.ok) return url;
  if (!isHttpUrl(url.value)) return fail(`${name}의 url은 http 또는 https 주소여야 합니다.`);
  const headers = readPairs(value.headers, `${name}의 headers`);
  if (!headers.ok) return headers;
  return {
    ok: true,
    value: {
      name,
      transport: "streamable-http",
      command: "",
      args: [],
      cwd: "",
      env: [],
      url: url.value,
      headers: headers.value,
    },
  };
}

function resolveTransport(value: Record<string, unknown>): Result<McpTransport> {
  const type = typeof value.type === "string" ? value.type.trim() : "";
  const hasCommand = typeof value.command === "string";
  const hasUrl = typeof value.url === "string";

  if (type === "sse") {
    return fail("SSE 트랜스포트는 지원하지 않습니다. STDIO 또는 Streamable HTTP만 사용할 수 있습니다.");
  }
  if (type === "stdio") {
    if (hasUrl) return fail("STDIO 서버에는 url을 넣을 수 없습니다.");
    return { ok: true, value: "stdio" };
  }
  if (type === "streamable-http" || type === "http") {
    if (hasCommand) return fail("Streamable HTTP 서버에는 command를 넣을 수 없습니다.");
    return { ok: true, value: "streamable-http" };
  }
  if (type) return fail(`지원하지 않는 트랜스포트입니다: ${type}`);
  if (hasCommand && hasUrl) return fail("한 서버에 command와 url을 함께 둘 수 없습니다.");
  if (hasCommand) return { ok: true, value: "stdio" };
  if (hasUrl) return { ok: true, value: "streamable-http" };
  return fail("command 또는 url이 필요합니다.");
}

function readArgs(value: unknown, name: string): Result<string[]> {
  if (value === undefined) return { ok: true, value: [] };
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    return fail(`${name}의 args는 문자열 배열이어야 합니다.`);
  }
  if (value.length > MAX_ARGS) return fail(`${name}의 args가 너무 많습니다.`);
  if (value.some((item) => item.length > MAX_ARG)) return fail(`${name}의 인자가 너무 깁니다.`);
  return { ok: true, value };
}

function readPairs(value: unknown, label: string): Result<KvPair[]> {
  if (value === undefined) return { ok: true, value: [] };
  if (!isRecord(value)) return fail(`${label}는 객체여야 합니다.`);
  const entries = Object.entries(value);
  if (entries.length > MAX_PAIRS) return fail(`${label} 항목이 너무 많습니다.`);
  const pairs: KvPair[] = [];
  for (const [key, raw] of entries) {
    if (typeof raw !== "string") return fail(`${label}의 값은 문자열이어야 합니다.`);
    if (!key.trim()) return fail(`${label}에 빈 키가 있습니다.`);
    if (key.length > MAX_PAIR || raw.length > MAX_PAIR) return fail(`${label} 항목이 너무 깁니다.`);
    pairs.push({ key, value: raw });
  }
  return { ok: true, value: pairs };
}

function readString(value: unknown, label: string): Result<string> {
  if (typeof value !== "string") return fail(`${label}는 문자열이어야 합니다.`);
  return { ok: true, value: value.trim() };
}

function readOptionalString(value: unknown, label: string): Result<string> {
  if (value === undefined) return { ok: true, value: "" };
  return readString(value, label);
}

function rowsToPairs(rows: { key: string; value: string }[], label: string): Result<KvPair[]> {
  const pairs: KvPair[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const key = row.key.trim();
    if (!key && row.value.length === 0) continue;
    if (!key) return fail(`${label}의 키가 비어 있습니다.`);
    if (seen.has(key)) return fail(`${label} 키가 중복되었습니다: ${key}`);
    if (key.length > MAX_PAIR || row.value.length > MAX_PAIR) return fail(`${label} 항목이 너무 깁니다.`);
    seen.add(key);
    pairs.push({ key, value: row.value });
  }
  if (pairs.length > MAX_PAIRS) return fail(`${label} 항목이 너무 많습니다.`);
  return { ok: true, value: pairs };
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
