"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { releaseConnection, requestCall, requestConnect, requestSession } from "@/lib/inspector/browser-api";
import { parseConfig, serializeConfig } from "@/lib/inspector/config";
import { blankDraft, toDraft } from "@/lib/inspector/draft";
import { exampleArgs } from "@/lib/inspector/schema";
import {
  getInspectorServerSnapshot,
  getInspectorSnapshot,
  patchWorkspace,
  subscribeInspector,
  subscribePersist,
  writeInspectorLive,
} from "@/lib/inspector/storage";
import type {
  CallKind,
  CallResult,
  Catalog,
  InspectorTab,
  McpServer,
  ServerDraft,
  ServerInput,
} from "@/lib/inspector/types";

export function useInspector() {
  const live = useSyncExternalStore(subscribeInspector, getInspectorSnapshot, getInspectorServerSnapshot);
  const servers = live.servers;
  const selectedId = live.selectedId;
  const { tab, toolName, toolArgsText, resourceUri, promptName, promptValues } = live.workspace;
  const [draft, setDraft] = useState<ServerDraft | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<CallKind | null>(null);
  const [result, setResult] = useState<CallResult | null>(null);
  const [storageError, setStorageError] = useState(false);
  const generation = useRef(0);
  const serversRef = useRef(servers);
  const selectedIdRef = useRef(selectedId);
  const readyRef = useRef(live.ready);

  useEffect(() => {
    serversRef.current = servers;
    selectedIdRef.current = selectedId;
    readyRef.current = live.ready;
  });

  useEffect(() => subscribePersist((ok) => setStorageError(!ok)), []);

  const selected = servers.find((server) => server.id === selectedId) ?? null;
  const catalog = selected?.status === "connected" ? (selected.catalog ?? null) : null;
  const deleteTarget = servers.find((server) => server.id === deleteId) ?? null;

  function commit(next: McpServer[], nextSelectedId: string | null = selectedIdRef.current) {
    serversRef.current = next;
    selectedIdRef.current = nextSelectedId;
    writeInspectorLive({ servers: next, selectedId: nextSelectedId });
  }

  useEffect(() => {
    if (!live.ready) return;
    const pending = serversRef.current.flatMap((server) => (server.connectionId ? [server] : []));
    if (pending.length === 0) return;
    let cancel = false;
    void (async () => {
      for (const server of pending) {
        const connectionId = server.connectionId;
        if (!connectionId) continue;
        const response = await requestSession(connectionId);
        if (cancel) return;
        if (response.status === "missing") {
          commit(
            serversRef.current.map((item) =>
              item.connectionId === connectionId ? { ...item, ...cleared, status: "idle" as const } : item,
            ),
          );
          continue;
        }
        if (response.status !== "alive") continue;
        commit(
          serversRef.current.map((item) =>
            item.connectionId === connectionId
              ? {
                  ...item,
                  status: "connected" as const,
                  catalog: response.view.catalog,
                  instructions: response.view.instructions,
                  remoteName: response.view.remoteName,
                  remoteVersion: response.view.remoteVersion,
                  error: undefined,
                }
              : item,
          ),
        );
        const restored = response.view.result;
        const focus = getInspectorSnapshot().workspace;
        const sameTool = restored?.kind === "tool" && focus.toolName === restored.title;
        const sameResource = restored?.kind === "resource" && focus.resourceUri === restored.title;
        const samePrompt = restored?.kind === "prompt" && focus.promptName === restored.title;
        if (selectedIdRef.current === server.id && restored && (sameTool || sameResource || samePrompt)) {
          setResult(restored);
        }
      }
    })();
    return () => {
      cancel = true;
    };
  }, [live.ready]);

  function stopCall() {
    generation.current += 1;
    setPending(null);
    setResult(null);
  }

  function showCatalog(next: Catalog) {
    const tool = next.tools[0];
    const resource = next.resources[0];
    const prompt = next.prompts[0];
    patchWorkspace({
      toolName: tool?.name ?? null,
      toolArgsText: tool ? exampleArgs(tool.inputSchema) : "{}",
      resourceUri: resource?.uri ?? "",
      promptName: prompt?.name ?? null,
      promptValues: Object.fromEntries((prompt?.arguments ?? []).map((arg) => [arg.name, ""])),
    });
    stopCall();
  }

  function hideCapabilities() {
    patchWorkspace({ toolName: null, toolArgsText: "{}", resourceUri: "", promptName: null, promptValues: {} });
    stopCall();
  }

  function focusServer(id: string | null, list: McpServer[] = serversRef.current) {
    commit(list, id);
    const next = list.find((server) => server.id === id) ?? null;
    if (next?.status === "connected" && next.catalog) showCatalog(next.catalog);
    else hideCapabilities();
  }

  function releaseAll(list: McpServer[]) {
    for (const server of list) {
      if (server.connectionId) releaseConnection(server.connectionId);
    }
  }

  function selectServer(id: string) {
    if (id === selectedId) return;
    focusServer(id);
  }

  async function connect(id: string) {
    const current = serversRef.current.find((server) => server.id === id);
    if (!current || current.status === "connecting") return;
    const previous = serversRef.current.flatMap((server) => (server.connectionId ? [server.connectionId] : []));
    commit(
      serversRef.current.map((server) => {
        if (server.id === id) return { ...server, ...cleared, status: "connecting" as const };
        if (server.connectionId || server.status === "connected" || server.status === "error") {
          return { ...server, ...cleared, status: "idle" as const };
        }
        return server;
      }),
      id,
    );
    setNotice(null);
    hideCapabilities();
    const token = generation.current;
    for (const connectionId of previous) releaseConnection(connectionId);

    const response = await requestConnect(toInput(current));
    if (generation.current !== token) {
      if (response.ok) releaseConnection(response.value.connectionId);
      return;
    }
    if (!response.ok) {
      commit(
        serversRef.current.map((server) =>
          server.id === id ? { ...server, ...cleared, status: "error" as const, error: response.error } : server,
        ),
      );
      setNotice(response.error);
      return;
    }

    const nextCatalog: Catalog = {
      tools: response.value.tools,
      resources: response.value.resources,
      prompts: response.value.prompts,
    };
    commit(
      serversRef.current.map((server) =>
        server.id === id
          ? {
              ...server,
              status: "connected" as const,
              connectionId: response.value.connectionId,
              catalog: nextCatalog,
              instructions: response.value.instructions,
              remoteName: response.value.remoteName,
              remoteVersion: response.value.remoteVersion,
              error: undefined,
            }
          : server,
      ),
    );
    showCatalog(nextCatalog);
  }

  function disconnect(id: string) {
    const current = serversRef.current.find((server) => server.id === id);
    generation.current += 1;
    if (current?.connectionId) releaseConnection(current.connectionId);
    const next = serversRef.current.map((server) => (server.id === id ? { ...server, ...cleared, status: "idle" as const } : server));
    setNotice(null);
    if (selectedId === id) focusServer(id, next);
    else commit(next);
  }

  function saveServer(input: ServerInput) {
    generation.current += 1;
    releaseAll(serversRef.current);
    const editingId = draft?.id;
    if (editingId) {
      const next = serversRef.current.map((server) =>
        server.id === editingId ? { ...input, id: editingId, ...cleared, status: "idle" as const } : { ...server, ...cleared, status: "idle" as const },
      );
      focusServer(editingId, next);
    } else {
      const id = crypto.randomUUID();
      const next = [
        ...serversRef.current.map((server) => ({ ...server, ...cleared, status: "idle" as const })),
        { ...input, id, status: "idle" as const },
      ];
      focusServer(id, next);
    }
    setDraft(null);
  }

  function importServers(text: string): string | null {
    const parsed = parseConfig(text);
    if (!parsed.ok) return parsed.error;
    if (parsed.value.length === 0) {
      setImportOpen(false);
      setNotice("가져올 서버가 없습니다.");
      return null;
    }

    generation.current += 1;
    releaseAll(serversRef.current);
    const next = serversRef.current.map((server) => ({ ...server, ...cleared, status: "idle" as const }));
    let firstId: string | null = null;
    for (const input of parsed.value) {
      const index = next.findIndex((server) => server.name === input.name);
      if (index >= 0) {
        next[index] = { ...input, id: next[index].id, ...cleared, status: "idle" };
        firstId ??= next[index].id;
      } else {
        const id = crypto.randomUUID();
        next.push({ ...input, id, ...cleared, status: "idle" });
        firstId ??= id;
      }
    }
    if (firstId) focusServer(firstId, next);
    else commit(next);
    setImportOpen(false);
    setNotice(`${parsed.value.length}개 서버를 가져왔습니다. 같은 이름은 덮어쓰고 연결은 해제했습니다.`);
    return null;
  }

  function confirmDelete() {
    if (!deleteId) return;
    const current = serversRef.current.find((server) => server.id === deleteId);
    if (current?.connectionId) releaseConnection(current.connectionId);
    const index = serversRef.current.findIndex((server) => server.id === deleteId);
    const next = serversRef.current.filter((server) => server.id !== deleteId);
    if (selectedId === deleteId) {
      const neighbor = next[Math.min(Math.max(index, 0), next.length - 1)];
      focusServer(neighbor?.id ?? null, next);
    } else {
      commit(next);
    }
    setDeleteId(null);
  }

  function selectTool(name: string) {
    const tool = catalog?.tools.find((item) => item.name === name);
    if (!tool) return;
    patchWorkspace({ toolName: name, toolArgsText: exampleArgs(tool.inputSchema) });
    setResult(null);
  }

  async function runTool() {
    if (!selected || selected.status !== "connected" || !selected.connectionId || !toolName) return;
    const tool = selected.catalog?.tools.find((item) => item.name === toolName);
    if (!tool) return;

    let args: unknown;
    try {
      args = JSON.parse(toolArgsText);
    } catch {
      stopCall();
      setResult({ kind: "tool", title: tool.name, ok: false, body: "인자가 올바른 JSON이 아닙니다." });
      return;
    }
    if (typeof args !== "object" || args === null || Array.isArray(args)) {
      stopCall();
      setResult({ kind: "tool", title: tool.name, ok: false, body: "인자는 JSON 객체여야 합니다." });
      return;
    }
    await execute(selected.connectionId, "tool", tool.name, { kind: "tool", name: tool.name, arguments: args });
  }

  function selectResource(uri: string) {
    patchWorkspace({ resourceUri: uri });
    setResult(null);
  }

  async function readResource() {
    if (!selected || selected.status !== "connected" || !selected.connectionId) return;
    const uri = resourceUri.trim();
    if (!uri) {
      stopCall();
      setResult({ kind: "resource", title: "resources/read", ok: false, body: "URI를 입력하세요." });
      return;
    }
    await execute(selected.connectionId, "resource", uri, { kind: "resource", uri });
  }

  function selectPrompt(name: string) {
    const prompt = catalog?.prompts.find((item) => item.name === name);
    if (!prompt) return;
    patchWorkspace({
      promptName: name,
      promptValues: Object.fromEntries(prompt.arguments.map((arg) => [arg.name, ""])),
    });
    setResult(null);
  }

  function setPromptValue(name: string, value: string) {
    const current = getInspectorSnapshot().workspace.promptValues;
    patchWorkspace({ promptValues: { ...current, [name]: value } });
  }

  async function runPrompt() {
    if (!selected || selected.status !== "connected" || !selected.connectionId || !promptName) return;
    const prompt = selected.catalog?.prompts.find((item) => item.name === promptName);
    if (!prompt) return;
    const missing = prompt.arguments.filter((arg) => arg.required && (promptValues[arg.name] ?? "").trim().length === 0);
    if (missing.length > 0) {
      stopCall();
      setResult({
        kind: "prompt",
        title: prompt.name,
        ok: false,
        body: `필수 인자가 비어 있습니다: ${missing.map((arg) => arg.name).join(", ")}`,
      });
      return;
    }
    const args = Object.fromEntries(
      prompt.arguments.map((arg) => [arg.name, promptValues[arg.name] ?? ""]).filter(([, value]) => value.length > 0),
    );
    await execute(selected.connectionId, "prompt", prompt.name, { kind: "prompt", name: prompt.name, arguments: args });
  }

  async function execute(connectionId: string, kind: CallKind, title: string, body: unknown) {
    const token = ++generation.current;
    setPending(kind);
    setResult(null);
    const response = await requestCall(connectionId, body);
    if (generation.current !== token) return;
    setPending(null);
    if (!response.ok) {
      setResult({ kind, title, ok: false, body: response.error });
      if (response.disconnect) {
        commit(
          serversRef.current.map((server) =>
            server.connectionId === connectionId ? { ...server, ...cleared, status: "error" as const, error: response.error } : server,
          ),
        );
        setNotice(response.error);
      }
      return;
    }
    setResult({
      kind,
      title,
      ok: !response.value.failed,
      body: response.value.body,
      images: response.value.images,
    });
  }

  function exportConfig() {
    downloadConfig(serializeConfig(servers));
    setNotice("mcp.json 다운로드를 시작했습니다.");
  }

  async function copyConfig() {
    try {
      await navigator.clipboard.writeText(serializeConfig(servers));
      setNotice("MCP 설정을 클립보드에 복사했습니다.");
    } catch {
      setNotice("클립보드에 복사하지 못했습니다. 내보내기로 저장하세요.");
    }
  }

  return {
    ready: live.ready,
    storageError,
    servers,
    selected,
    tab,
    setTab: (next: InspectorTab) => patchWorkspace({ tab: next }),
    draft,
    importOpen,
    deleteTarget,
    notice,
    clearNotice: () => setNotice(null),
    pending,
    result,
    catalog,
    toolName,
    toolArgsText,
    setToolArgsText: (value: string) => patchWorkspace({ toolArgsText: value }),
    resourceUri,
    setResourceUri: (value: string) => patchWorkspace({ resourceUri: value }),
    promptName,
    promptValues,
    setPromptValue,
    openCreate: () => setDraft(blankDraft()),
    openEdit: (server: McpServer) => setDraft(toDraft(server)),
    closeDraft: () => setDraft(null),
    saveServer,
    openImport: () => setImportOpen(true),
    closeImport: () => setImportOpen(false),
    importServers,
    exportConfig,
    copyConfig,
    selectServer,
    clearSelection: () => focusServer(null),
    connect,
    disconnect,
    requestDelete: (id: string) => setDeleteId(id),
    cancelDelete: () => setDeleteId(null),
    confirmDelete,
    selectTool,
    runTool,
    selectResource,
    readResource,
    selectPrompt,
    runPrompt,
  };
}

export type InspectorController = ReturnType<typeof useInspector>;

const cleared = {
  connectionId: undefined,
  catalog: undefined,
  error: undefined,
  instructions: undefined,
  remoteName: undefined,
  remoteVersion: undefined,
};

function toInput(server: McpServer): ServerInput {
  return {
    name: server.name,
    transport: server.transport,
    command: server.command,
    args: server.args,
    cwd: server.cwd,
    env: server.env,
    url: server.url,
    headers: server.headers,
  };
}

function downloadConfig(json: string) {
  const blob = new Blob([json], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "mcp.json";
  anchor.click();
  URL.revokeObjectURL(url);
}
