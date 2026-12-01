"use client";

import { Cable, LogOut, Pencil, SquarePen, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import type { RoomRecord } from "@/lib/chat/rooms-db";
import { createBrowserSupabase } from "@/lib/supabase/browser";

type ChatHeaderProps = {
  model: string;
  email: string;
  rooms: RoomRecord[];
  selectedId: string | null;
  busy: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onRename: (id: string) => void;
  onDelete: (id: string) => void;
};

export function ChatHeader({
  model,
  email,
  rooms,
  selectedId,
  busy,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}: ChatHeaderProps) {
  const router = useRouter();

  async function logout() {
    const supabase = createBrowserSupabase();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
      <div className="min-w-0">
        <h1 className="text-base font-semibold tracking-tight">AI 채팅</h1>
        <p className="truncate text-xs text-muted-foreground">
          <span className="sr-only">현재 모델 </span>
          {model}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <label className="md:hidden">
          <span className="sr-only">채팅방</span>
          <select
            className="h-8 max-w-36 rounded-lg border bg-background px-2 text-sm"
            value={selectedId ?? ""}
            onChange={(event) => onSelect(event.target.value)}
          >
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.title}
              </option>
            ))}
          </select>
        </label>
        <p className="hidden max-w-40 truncate text-xs text-muted-foreground sm:block">
          <span className="sr-only">계정 </span>
          {email}
        </p>
        <Link href="/inspector" aria-label="MCP 인스펙터" className={buttonVariants({ variant: "outline" })}>
          <Cable />
          인스펙터
        </Link>
        {selectedId ? (
          <div className="flex md:hidden">
            <Button type="button" variant="outline" size="icon" aria-label="선택한 대화 이름 바꾸기" onClick={() => onRename(selectedId)}>
              <Pencil />
            </Button>
            <Button type="button" variant="outline" size="icon" aria-label="선택한 대화 삭제" onClick={() => onDelete(selectedId)}>
              <Trash2 />
            </Button>
          </div>
        ) : null}
        <Button type="button" variant="outline" onClick={onCreate} disabled={busy}>
          <SquarePen />
          새 대화
        </Button>
        <Button type="button" variant="outline" onClick={() => void logout()}>
          <LogOut />
          로그아웃
        </Button>
      </div>
    </header>
  );
}
