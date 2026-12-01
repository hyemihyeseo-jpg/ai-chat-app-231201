import type { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import type { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import type { CallResult, Catalog } from "@/lib/inspector/types";

const IDLE_MS = 15 * 60 * 1000;
const MAX_SESSIONS = 8;

export type SessionKind = "stdio" | "streamable-http";
export type SessionTransport = StdioClientTransport | StreamableHTTPClientTransport;

export type SessionView = {
  remoteName?: string;
  remoteVersion?: string;
  instructions?: string;
  catalog: Catalog;
  result: CallResult | null;
};

type LiveSession = {
  client: Client;
  transport: SessionTransport;
  kind: SessionKind;
  touchedAt: number;
  view?: SessionView;
  closing?: Promise<void>;
};

type SessionStore = Map<string, LiveSession>;

const GLOBAL_KEY = "__inspectorMcpSessions";

function store(): SessionStore {
  const host = globalThis as typeof globalThis & { [GLOBAL_KEY]?: SessionStore };
  host[GLOBAL_KEY] ??= new Map();
  return host[GLOBAL_KEY];
}

let gate: Promise<unknown> = Promise.resolve();

function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const run = gate.then(work, work);
  gate = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export function rememberSession(session: Omit<LiveSession, "touchedAt">): Promise<string> {
  return enqueue(async () => {
    await evictExpired();
    const sessions = store();
    while (sessions.size >= MAX_SESSIONS) {
      const oldest = oldestId(sessions);
      if (!oldest) break;
      await closeSessionNow(oldest);
    }
    const id = crypto.randomUUID();
    sessions.set(id, { ...session, touchedAt: Date.now() });
    return id;
  });
}

export function touchSession(id: string): LiveSession | undefined {
  const session = store().get(id);
  if (!session || session.closing) return undefined;
  if (Date.now() - session.touchedAt > IDLE_MS) {
    void closeSession(id);
    return undefined;
  }
  session.touchedAt = Date.now();
  void enqueue(() => evictExpired());
  return session;
}

export function writeSessionView(id: string, view: SessionView): void {
  const session = store().get(id);
  if (!session || session.closing) return;
  session.view = view;
  session.touchedAt = Date.now();
}

export function readSession(id: string): SessionView | undefined {
  const session = touchSession(id);
  return session?.view;
}

export function listSessionViews(): { id: string; touchedAt: number; view?: SessionView }[] {
  const now = Date.now();
  const listed: { id: string; touchedAt: number; view?: SessionView }[] = [];
  for (const [id, session] of store()) {
    if (session.closing || now - session.touchedAt > IDLE_MS) continue;
    listed.push({ id, touchedAt: session.touchedAt, view: session.view });
  }
  return listed;
}

export function closeSession(id: string): Promise<void> {
  return enqueue(() => closeSessionNow(id));
}

async function evictExpired(): Promise<void> {
  const now = Date.now();
  const expired = [...store()].filter(([, session]) => now - session.touchedAt > IDLE_MS).map(([id]) => id);
  for (const id of expired) await closeSessionNow(id);
}

async function closeSessionNow(id: string): Promise<void> {
  const session = store().get(id);
  if (!session) return;
  store().delete(id);
  if (session.closing) {
    await session.closing;
    return;
  }
  session.closing = shutdown(session);
  await session.closing;
}

async function shutdown(session: LiveSession): Promise<void> {
  if (session.kind === "streamable-http") {
    const transport = session.transport as StreamableHTTPClientTransport;
    if (transport.sessionId) {
      try {
        await transport.terminateSession();
      } catch {
        // A server may reject session termination. Closing the client still drops the local session.
      }
    }
  }
  try {
    await session.client.close();
  } catch {
    // The child process or HTTP session may already be gone.
  }
}

function oldestId(sessions: SessionStore): string | undefined {
  let oldest: string | undefined;
  let oldestTime = Infinity;
  for (const [id, session] of sessions) {
    if (session.touchedAt < oldestTime) {
      oldest = id;
      oldestTime = session.touchedAt;
    }
  }
  return oldest;
}
