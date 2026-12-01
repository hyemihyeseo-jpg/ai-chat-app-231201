"use client";

import { useEffect, useRef } from "react";
import { Send, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { messageFromDraft, showsPromptHint } from "@/lib/chat/draft";
import { CHAT_LIMITS } from "@/lib/chat/types";

type ChatComposerProps = {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  streaming: boolean;
  disabled: boolean;
};

export function ChatComposer({ value, onChange, onSubmit, onStop, streaming, disabled }: ChatComposerProps) {
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const canSend = !disabled && !streaming && messageFromDraft(value).kind === "message";
  const hintVisible = showsPromptHint(value);

  useEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    field.style.height = "0px";
    field.style.height = `${Math.min(field.scrollHeight, 160)}px`;
  }, [value]);

  useEffect(() => {
    if (!disabled) fieldRef.current?.focus();
  }, [disabled]);

  return (
    <div className="border-t bg-background">
      <form
        className="mx-auto w-full max-w-3xl px-4 pt-3 pb-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (streaming || !canSend) return;
          onSubmit();
          fieldRef.current?.focus();
        }}
      >
        {hintVisible ? (
          <div className="mb-2 rounded-xl border bg-muted px-3 py-2 text-sm leading-6 text-muted-foreground" role="note">
            <p className="font-medium text-foreground">프롬프트 힌트</p>
            <p className="mt-1">
              슬래시 뒤에 역할, 맥락, 원하는 형식을 적으면 그 내용만 전송됩니다. 예: /회의 내용을 결정 사항과 할 일로
              정리해 줘
            </p>
          </div>
        ) : null}
        <div className="flex items-end gap-2 rounded-2xl border bg-background px-3 py-2 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50">
          <label htmlFor="chat-input" className="sr-only">
            메시지
          </label>
          <textarea
            ref={fieldRef}
            id="chat-input"
            rows={1}
            value={value}
            maxLength={CHAT_LIMITS.maxTurnChars}
            disabled={disabled}
            placeholder="메시지를 입력하세요"
            enterKeyHint="send"
            aria-describedby="chat-input-hint"
            className="max-h-40 min-h-8 flex-1 resize-none bg-transparent py-1 text-sm leading-6 outline-none placeholder:text-muted-foreground disabled:opacity-50"
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing || streaming) return;
              event.preventDefault();
              if (!canSend) return;
              onSubmit();
            }}
          />
          {streaming ? (
            <Button type="button" variant="outline" onClick={onStop}>
              <Square />
              중지
            </Button>
          ) : (
            <Button type="submit" disabled={!canSend}>
              <Send />
              보내기
            </Button>
          )}
        </div>
        <p id="chat-input-hint" className="px-1 pt-2 text-xs text-muted-foreground">
          Enter로 전송하고 Shift+Enter로 줄을 바꿉니다. / 는 프롬프트 전용입니다.
        </p>
      </form>
    </div>
  );
}
