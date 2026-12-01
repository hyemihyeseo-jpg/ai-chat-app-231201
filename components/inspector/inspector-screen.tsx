"use client";

import { ArrowLeft, Copy, Download, Upload, X } from "lucide-react";
import Link from "next/link";
import { cn } from "cn";
import { Button, buttonVariants } from "@/components/ui/button";
import { DialogFrame } from "@/components/inspector/dialog-frame";
import { ImportDialog } from "@/components/inspector/import-dialog";
import { ServerFormDialog } from "@/components/inspector/server-form-dialog";
import { ServerSidebar } from "@/components/inspector/server-sidebar";
import { ServerWorkspace } from "@/components/inspector/server-workspace";
import { useInspector } from "@/hooks/use-inspector";

export function InspectorScreen() {
  const inspector = useInspector();
  const takenNames = inspector.servers.filter((server) => server.id !== inspector.draft?.id).map((server) => server.name);

  return (
    <main className="flex h-full min-h-0 flex-col">
      <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <Link href="/" aria-label="채팅으로 돌아가기" className={buttonVariants({ variant: "ghost", size: "icon" })}>
            <ArrowLeft />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold tracking-tight">MCP Inspector</h1>
            <p className="truncate text-xs text-muted-foreground">서버 연결과 tools, resources, prompts 테스트</p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <Button type="button" variant="outline" size="sm" onClick={inspector.openImport}>
            <Upload />
            <span className="hidden sm:inline">가져오기</span>
            <span className="sr-only sm:hidden">가져오기</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => void inspector.copyConfig()}>
            <Copy />
            <span className="hidden sm:inline">복사</span>
            <span className="sr-only sm:hidden">복사</span>
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={inspector.exportConfig}>
            <Download />
            <span className="hidden md:inline">내보내기</span>
            <span className="sr-only md:hidden">내보내기</span>
          </Button>
        </div>
      </header>
      <p className="border-b bg-muted/70 px-4 py-2 text-center text-xs leading-5 text-pretty text-muted-foreground">
        서버 설정은 Supabase에 저장되고, 실행 중인 연결은 이 서버 프로세스에 남습니다. 민감정보는 남기지 마세요.
      </p>
      {inspector.storageError ? (
        <p role="alert" className="border-b bg-destructive/10 px-4 py-2 text-center text-sm text-destructive">
          서버 설정을 Supabase에 저장하지 못했습니다. 다시 시도해 주세요.
        </p>
      ) : null}
      {inspector.notice ? (
        <div className="flex items-center justify-between gap-3 border-b px-4 py-2">
          <p role="status" className="text-xs">
            {inspector.notice}
          </p>
          <Button type="button" variant="ghost" size="icon-xs" aria-label="알림 닫기" onClick={inspector.clearNotice}>
            <X />
          </Button>
        </div>
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <aside
          className={cn(
            "min-h-0 w-full flex-1 flex-col md:w-80 md:flex-none md:border-r",
            inspector.selected ? "hidden md:flex" : "flex",
          )}
        >
          <ServerSidebar inspector={inspector} />
        </aside>
        <section className={cn("min-h-0 min-w-0 flex-1 flex-col", inspector.selected ? "flex" : "hidden md:flex")}>
          <ServerWorkspace inspector={inspector} />
        </section>
      </div>
      {inspector.draft ? (
        <ServerFormDialog
          key={inspector.draft.id ?? "new"}
          initial={inspector.draft}
          takenNames={takenNames}
          onClose={inspector.closeDraft}
          onSubmit={inspector.saveServer}
        />
      ) : null}
      {inspector.importOpen ? <ImportDialog onClose={inspector.closeImport} onImport={inspector.importServers} /> : null}
      {inspector.deleteTarget ? (
        <DialogFrame
          title="서버 삭제"
          description={`${inspector.deleteTarget.name} 설정을 목록에서 삭제합니다.`}
          onClose={inspector.cancelDelete}
          closeOnBackdrop
          className="max-w-md"
        >
          <div className="flex justify-end gap-2 px-4 py-3">
            <Button type="button" variant="outline" autoFocus onClick={inspector.cancelDelete}>
              취소
            </Button>
            <Button type="button" variant="destructive" onClick={inspector.confirmDelete}>
              삭제
            </Button>
          </div>
        </DialogFrame>
      ) : null}
    </main>
  );
}
