"use client";

import { useEffect, useRef } from "react";
import { MessageBubble } from "@/components/chat/message-bubble";
import type { ChatMessage } from "@/lib/chat/types";

type MessageListProps = {
  messages: ChatMessage[];
  onRetry: (id: string) => void;
};

export function MessageList({ messages, onRetry }: MessageListProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef(true);
  const lastMessage = messages.at(-1);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (lastMessage?.role === "user") pinnedRef.current = true;
    if (!pinnedRef.current) return;
    container.scrollTop = container.scrollHeight;
  }, [lastMessage?.content, lastMessage?.id, lastMessage?.images?.length, lastMessage?.role, lastMessage?.status, messages.length]);

  useEffect(() => {
    const container = containerRef.current;
    const content = container?.firstElementChild;
    if (!container || !content) return;
    const observer = new ResizeObserver(() => {
      if (pinnedRef.current) container.scrollTop = container.scrollHeight;
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={containerRef}
      role="log"
      aria-label="대화"
      onScroll={() => {
        const container = containerRef.current;
        if (!container) return;
        pinnedRef.current = container.scrollHeight - container.scrollTop - container.clientHeight < 80;
      }}
      className="min-h-0 flex-1 overflow-y-auto"
    >
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6">
        {messages.length === 0 ? (
          <div className="px-6 py-24 text-center">
            <h2 className="text-lg font-semibold">무엇을 물어볼까요?</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              메시지를 보내면 답변이 이어서 나타납니다. 이미지 도구가 연결된 서버가 있으면 그림을 그려 달라고 할 수 있습니다.
            </p>
          </div>
        ) : (
          messages.map((message) => <MessageBubble key={message.id} message={message} onRetry={onRetry} />)
        )}
      </div>
    </div>
  );
}
