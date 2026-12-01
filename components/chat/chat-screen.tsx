"use client";

import { ChatComposer } from "@/components/chat/chat-composer";
import { ChatHeader } from "@/components/chat/chat-header";
import { MessageList } from "@/components/chat/message-list";
import { SecurityBanner } from "@/components/chat/security-banner";
import { useChat } from "@/hooks/use-chat";

type ChatScreenProps = {
  model: string;
};

export function ChatScreen({ model }: ChatScreenProps) {
  const chat = useChat();

  return (
    <main className="flex h-full min-h-0 flex-col">
      <ChatHeader model={model} canClear={chat.messages.length > 0} onClear={chat.clear} />
      <SecurityBanner />
      {chat.storageError ? (
        <p role="alert" className="border-b bg-destructive/10 px-4 py-2 text-center text-sm text-destructive">
          대화를 Supabase에 저장하지 못했습니다. 다시 시도해 주세요.
        </p>
      ) : null}
      <p className="sr-only" role="status">
        {chat.announcement}
      </p>
      {chat.ready ? (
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
        disabled={!chat.ready}
      />
    </main>
  );
}
