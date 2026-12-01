"use client";

import { ArrowLeft, Pencil, Plug, Trash, Unplug } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { PromptPanel } from "@/components/inspector/prompt-panel";
import { ResourcePanel } from "@/components/inspector/resource-panel";
import { ToolPanel } from "@/components/inspector/tool-panel";
import type { InspectorController } from "@/hooks/use-inspector";
import { endpointSummary, statusLabel, transportLabel } from "@/lib/inspector/format";
import type { InspectorTab } from "@/lib/inspector/types";

const TABS: { id: InspectorTab; label: string }[] = [
  { id: "tools", label: "Tools" },
  { id: "resources", label: "Resources" },
  { id: "prompts", label: "Prompts" },
];

export function ServerWorkspace({ inspector }: { inspector: InspectorController }) {
  const server = inspector.selected;
  if (!server) {
    return (
      <div className="flex flex-1 items-center justify-center px-6 text-center">
        <div className="max-w-sm">
          <p className="text-sm font-medium">서버를 선택하세요</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            왼쪽에서 서버를 고르거나 새로 추가하면 연결과 테스트 화면이 열립니다.
          </p>
        </div>
      </div>
    );
  }

  const catalog = inspector.catalog;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <Button type="button" variant="ghost" size="sm" className="mb-2 -ml-2 md:hidden" onClick={inspector.clearSelection}>
              <ArrowLeft />
              서버
            </Button>
            <h2 className="truncate text-base font-semibold">{server.name}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {transportLabel(server.transport)}
              <span aria-hidden> · </span>
              {statusLabel(server.status)}
              {server.status === "connected" && server.remoteName ? ` · ${server.remoteName}` : ""}
              {server.status === "connected" && server.remoteVersion ? ` ${server.remoteVersion}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {server.status === "connected" ? (
              <Button type="button" variant="outline" onClick={() => inspector.disconnect(server.id)}>
                <Unplug />
                연결 해제
              </Button>
            ) : (
              <Button type="button" disabled={server.status === "connecting"} onClick={() => inspector.connect(server.id)}>
                <Plug />
                {server.status === "connecting" ? "연결 중…" : server.status === "error" ? "다시 연결" : "연결"}
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => inspector.openEdit(server)}>
              <Pencil />
              수정
            </Button>
            <Button type="button" variant="outline" onClick={() => inspector.requestDelete(server.id)}>
              <Trash />
              삭제
            </Button>
          </div>
        </div>
        <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">{server.transport === "stdio" ? "명령" : "URL"}</dt>
            <dd className="mt-0.5 font-mono break-all">{endpointSummary(server)}</dd>
          </div>
          {server.cwd ? (
            <div className="sm:col-span-2">
              <dt className="text-muted-foreground">작업 디렉터리</dt>
              <dd className="mt-0.5 font-mono break-all">{server.cwd}</dd>
            </div>
          ) : null}
          {server.env.length > 0 ? (
            <div>
              <dt className="text-muted-foreground">환경 변수</dt>
              <dd className="mt-0.5 font-mono break-all">{server.env.map((item) => item.key).join(", ")}</dd>
            </div>
          ) : null}
          {server.headers.length > 0 ? (
            <div>
              <dt className="text-muted-foreground">헤더</dt>
              <dd className="mt-0.5 font-mono break-all">{server.headers.map((item) => item.key).join(", ")}</dd>
            </div>
          ) : null}
        </dl>
      </div>
      <p className="border-b bg-muted/70 px-4 py-2 text-xs leading-5 text-pretty text-muted-foreground">
        {server.status === "connecting"
          ? "서버에 연결하고 tools, resources, prompts를 가져오는 중입니다."
          : server.status === "error"
            ? (server.error ?? "연결에 실패했습니다. 다시 연결해 주세요.")
            : server.status === "connected"
              ? (server.instructions ?? "연결된 서버의 tools, resources, prompts를 실행할 수 있습니다.")
              : "연결하면 이 서버의 tools, resources, prompts를 불러옵니다."}
      </p>
      <div role="tablist" aria-label="MCP 기능" className="flex gap-1 border-b px-2">
        {TABS.map((tab) => {
          const selected = inspector.tab === tab.id;
          const count = countFor(tab.id, catalog);
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`inspector-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`inspector-panel-${tab.id}`}
              className={cn(
                "border-b-2 px-3 py-2 text-sm",
                selected ? "border-foreground font-medium" : "border-transparent text-muted-foreground",
              )}
              onClick={() => inspector.setTab(tab.id)}
            >
              {tab.label}
              {count === null ? null : <span className="ml-1.5 text-xs text-muted-foreground">{count}</span>}
            </button>
          );
        })}
      </div>
      <div
        role="tabpanel"
        id={`inspector-panel-${inspector.tab}`}
        aria-labelledby={`inspector-tab-${inspector.tab}`}
        className="flex min-h-0 flex-1 flex-col"
      >
        {inspector.tab === "tools" ? (
          <ToolPanel
            tools={catalog?.tools ?? null}
            selectedName={inspector.toolName}
            argsText={inspector.toolArgsText}
            pending={inspector.pending === "tool"}
            result={inspector.result?.kind === "tool" ? inspector.result : null}
            onSelect={inspector.selectTool}
            onArgsChange={inspector.setToolArgsText}
            onRun={inspector.runTool}
          />
        ) : null}
        {inspector.tab === "resources" ? (
          <ResourcePanel
            resources={catalog?.resources ?? null}
            uri={inspector.resourceUri}
            pending={inspector.pending === "resource"}
            result={inspector.result?.kind === "resource" ? inspector.result : null}
            onSelect={inspector.selectResource}
            onUriChange={inspector.setResourceUri}
            onRead={inspector.readResource}
          />
        ) : null}
        {inspector.tab === "prompts" ? (
          <PromptPanel
            prompts={catalog?.prompts ?? null}
            selectedName={inspector.promptName}
            values={inspector.promptValues}
            pending={inspector.pending === "prompt"}
            result={inspector.result?.kind === "prompt" ? inspector.result : null}
            onSelect={inspector.selectPrompt}
            onValueChange={inspector.setPromptValue}
            onRun={inspector.runPrompt}
          />
        ) : null}
      </div>
    </div>
  );
}

function countFor(tab: InspectorTab, catalog: InspectorController["catalog"]): number | null {
  if (!catalog) return null;
  if (tab === "tools") return catalog.tools.length;
  if (tab === "resources") return catalog.resources.length;
  return catalog.prompts.length;
}
