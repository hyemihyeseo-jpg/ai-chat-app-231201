"use client";

import { Plus } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import type { InspectorController } from "@/hooks/use-inspector";
import { endpointSummary, statusLabel, transportLabel } from "@/lib/inspector/format";

export function ServerSidebar({ inspector }: { inspector: InspectorController }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col pb-14">
      <div className="flex items-center justify-between px-4 py-3">
        <h2 className="text-sm font-semibold">서버</h2>
        <span className="text-xs text-muted-foreground">{inspector.servers.length}</span>
      </div>
      {!inspector.ready ? (
        <p className="flex flex-1 items-center justify-center px-6 text-center text-sm text-muted-foreground">
          서버 목록을 불러오는 중…
        </p>
      ) : inspector.servers.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <p className="text-sm font-medium">등록된 서버가 없습니다</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            STDIO 또는 Streamable HTTP 서버를 추가하거나 JSON 설정을 가져오세요.
          </p>
        </div>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-2" aria-label="MCP 서버">
          {inspector.servers.map((server) => {
            const selected = inspector.selected?.id === server.id;
            return (
              <li key={server.id}>
                <button
                  type="button"
                  aria-current={selected ? "true" : undefined}
                  className={cn(
                    "flex w-full flex-col gap-1 rounded-lg px-2.5 py-2 text-left",
                    selected ? "bg-muted" : "hover:bg-muted/60",
                  )}
                  onClick={() => inspector.selectServer(server.id)}
                >
                  <span className="flex items-center gap-2">
                    <span
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        server.status === "connected" && "bg-foreground",
                        server.status === "connecting" && "animate-pulse bg-muted-foreground",
                        server.status === "error" && "bg-destructive",
                        server.status === "idle" && "border border-muted-foreground",
                      )}
                      aria-hidden
                    />
                    <span className="truncate text-sm font-medium">{server.name}</span>
                  </span>
                  <span className="truncate pl-4 text-xs text-muted-foreground">
                    <span className="tracking-wide uppercase">{transportLabel(server.transport)}</span>
                    <span aria-hidden> · </span>
                    {statusLabel(server.status)}
                  </span>
                  <span className="truncate pl-4 font-mono text-xs text-muted-foreground">{endpointSummary(server)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="border-t p-3">
        <Button type="button" className="w-full" disabled={!inspector.ready} onClick={inspector.openCreate}>
          <Plus />
          서버 추가
        </Button>
      </div>
    </div>
  );
}
