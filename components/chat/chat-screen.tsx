"use client";

import { ChatComposer } from "@/components/chat/chat-composer";
import { ChatHeader } from "@/components/chat/chat-header";
import { MessageList } from "@/components/chat/message-list";
import { RoomList } from "@/components/chat/room-list";
import { SecurityBanner } from "@/components/chat/security-banner";
import { useChat } from "@/hooks/use-chat";
import { useRooms } from "@/hooks/use-rooms";

type ChatScreenProps = {
  model: string;
  email: string;
};

export function ChatScreen({ model, email }: ChatScreenProps) {
  const rooms = useRooms();
  const chat = useChat(rooms.selectedId, rooms.noteSession);

  function remove(id: string) {
    if (!window.confirm("이 대화를 삭제할까요?")) return;
    if (id === rooms.selectedId) chat.release();
    void rooms.remove(id);
  }

  async function rename(id: string) {
    const room = await rooms.rename(id);
    if (room && room.id === rooms.selectedId) chat.setTitle(room.title);
  }

  return (
    <div className="flex h-full min-h-0">
      <RoomList
        rooms={rooms.rooms}
        selectedId={rooms.selectedId}
        onSelect={rooms.select}
        onRename={(id) => void rename(id)}
        onDelete={remove}
      />
      <main className="flex h-full min-h-0 min-w-0 flex-1 flex-col">
        <ChatHeader
          model={model}
          email={email}
          rooms={rooms.rooms}
          selectedId={rooms.selectedId}
          busy={rooms.busy}
          onSelect={rooms.select}
          onCreate={() => void rooms.create()}
          onRename={(id) => void rename(id)}
          onDelete={remove}
        />
        <SecurityBanner />
        {rooms.error ? (
          <p role="alert" className="border-b bg-destructive/10 px-4 py-2 text-center text-sm text-destructive">
            {rooms.error}
          </p>
        ) : null}
        {chat.storageError ? (
          <p role="alert" className="border-b bg-destructive/10 px-4 py-2 text-center text-sm text-destructive">
            대화를 Supabase에 저장하지 못했습니다. 다시 시도해 주세요.
          </p>
        ) : null}
        <p className="sr-only" role="status">
          {chat.announcement}
        </p>
        {rooms.ready && chat.ready ? (
          <MessageList messages={chat.messages} onRetry={chat.retry} />
        ) : (
          <div className="flex flex-1 items-center justify-center text-sm text-muted-foreground">대화를 불러오는 중…</div>
        )}
        <ChatComposer
          value={chat.draft}
          onChange={chat.setDraft}
          onSubmit={chat.send}
          onStop={chat.stop}
          streaming={chat.streaming}
          disabled={!rooms.ready || !chat.ready}
        />
      </main>
    </div>
  );
}
