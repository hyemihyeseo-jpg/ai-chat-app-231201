import { Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RoomRecord } from "@/lib/chat/rooms-db";

type RoomListProps = {
  rooms: RoomRecord[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onRename: (id: string) => void;
  onDelete: (id: string) => void;
};

export function RoomList({ rooms, selectedId, onSelect, onRename, onDelete }: RoomListProps) {
  return (
    <nav aria-label="채팅방" className="hidden h-full w-64 shrink-0 flex-col border-r md:flex">
      <p className="px-4 py-3 text-xs font-medium text-muted-foreground">내 대화</p>
      <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
        {rooms.map((room) => {
          const selected = room.id === selectedId;
          return (
            <li key={room.id} className="flex items-center gap-1">
              <button
                type="button"
                aria-current={selected ? "page" : undefined}
                className={`min-w-0 flex-1 truncate rounded-lg px-2 py-2 text-left text-sm ${selected ? "bg-muted font-medium" : "hover:bg-muted/60"}`}
                onClick={() => onSelect(room.id)}
              >
                {room.title}
              </button>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`${room.title} 이름 바꾸기`} onClick={() => onRename(room.id)}>
                <Pencil />
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`${room.title} 삭제`} onClick={() => onDelete(room.id)}>
                <Trash2 />
              </Button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
