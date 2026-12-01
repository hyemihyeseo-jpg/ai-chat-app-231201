"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { chatError } from "@/lib/chat/errors";
import { messageFromDraft } from "@/lib/chat/draft";
import { loadRoom, saveRoom } from "@/lib/chat/storage";
import { streamChat } from "@/lib/chat/stream-client";
import { titleFromMessages } from "@/lib/chat/title";
import { createMessage, selectTurns, trimMessages } from "@/lib/chat/turns";
import type { ChatImage, ChatMessage, ChatSession, ChatTurn } from "@/lib/chat/types";

export function useChat(roomId: string | null, onSaved?: (session: ChatSession) => void) {
  const [session, setSession] = useState<ChatSession | null>(null);
  const [draft, setDraft] = useState("");
  const [storageError, setStorageError] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const sessionRef = useRef<ChatSession | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(false);
  const persistRef = useRef(false);
  const skipSaveRef = useRef(true);
  const saveGenRef = useRef(0);
  const onSavedRef = useRef(onSaved);

  useEffect(() => {
    onSavedRef.current = onSaved;
  }, [onSaved]);

  const commit = useCallback((next: ChatSession | null) => {
    sessionRef.current = next;
    if (mountedRef.current) setSession(next);
  }, []);

  const remember = useCallback((saved: ChatSession, ok: boolean) => {
    if (mountedRef.current) setStorageError(!ok);
    if (ok) onSavedRef.current?.(saved);
  }, []);

  const patchMessage = useCallback(
    (id: string, patch: Partial<ChatMessage>) => {
      const current = sessionRef.current;
      if (!current) return;
      const index = current.messages.findIndex((message) => message.id === id);
      if (index < 0) return;
      const messages = current.messages.slice();
      const currentMessage = messages[index];
      if (!currentMessage) return;
      messages[index] = { ...currentMessage, ...patch };
      commit({ ...current, updatedAt: new Date().toISOString(), messages });
    },
    [commit],
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!roomId) {
      persistRef.current = false;
      commit(null);
      return;
    }

    let cancel = false;
    abortRef.current?.abort();
    abortRef.current = null;
    skipSaveRef.current = true;
    persistRef.current = false;
    commit(null);
    void loadRoom(roomId).then((loaded) => {
      if (cancel) return;
      persistRef.current = !loaded.failed && loaded.session !== null;
      if (mountedRef.current) setStorageError(loaded.failed || loaded.session === null);
      commit(loaded.session);
    });

    return () => {
      cancel = true;
      const current = sessionRef.current;
      if (current && current.id === roomId && persistRef.current) void saveRoom(settle(current), true);
    };
  }, [commit, roomId]);

  useEffect(() => {
    if (!session || !persistRef.current) return;
    if (skipSaveRef.current) {
      skipSaveRef.current = false;
      return;
    }
    const generation = saveGenRef.current;
    const timer = window.setTimeout(() => {
      if (generation !== saveGenRef.current || !persistRef.current) return;
      void saveRoom(session).then((ok) => remember(session, ok));
    }, 200);
    return () => window.clearTimeout(timer);
  }, [remember, session]);

  useEffect(() => {
    const flush = () => {
      if (persistRef.current && sessionRef.current) void saveRoom(settle(sessionRef.current), true);
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  const announce = useCallback((text: string) => {
    if (mountedRef.current) setAnnouncement(text);
  }, []);

  const finish = useCallback(
    (id: string, patch: Partial<ChatMessage>, text: string) => {
      patchMessage(id, patch);
      if (persistRef.current && sessionRef.current) {
        const saved = sessionRef.current;
        void saveRoom(saved).then((ok) => remember(saved, ok));
      }
      announce(text);
    },
    [announce, patchMessage, remember],
  );

  const run = useCallback(
    async (turns: ChatTurn[]) => {
      if (abortRef.current || !sessionRef.current) return;

      const assistant = createMessage("assistant", "", "streaming");
      const current = sessionRef.current;
      commit({
        ...current,
        updatedAt: new Date().toISOString(),
        messages: trimMessages([...current.messages, assistant]),
      });

      const controller = new AbortController();
      abortRef.current = controller;
      announce("응답을 생성하는 중입니다.");
      let content = "";
      const images: ChatImage[] = [];

      const result = await streamChat({
        turns,
        signal: controller.signal,
        onDelta: (text) => {
          content += text;
          patchMessage(assistant.id, { content, images: images.length > 0 ? [...images] : undefined });
        },
        onImage: (image) => {
          images.push(image);
          patchMessage(assistant.id, { content, images: [...images] });
        },
        onStatus: announce,
      });

      if (abortRef.current === controller) abortRef.current = null;
      const stillVisible = sessionRef.current?.messages.some((message) => message.id === assistant.id) ?? false;
      if (!stillVisible) return;

      if (result.status === "aborted") {
        finish(assistant.id, { content, status: "cancelled" }, "응답 생성을 중지했습니다.");
        return;
      }

      if (result.status === "error") {
        finish(assistant.id, { content, status: "error", error: result.error }, result.error.message);
        return;
      }

      if (!content.trim() && images.length === 0) {
        const error = chatError("UPSTREAM", "응답이 비어 있습니다. 다시 시도해 주세요.");
        finish(assistant.id, { status: "error", error }, error.message);
        return;
      }

      const caption = content.trim() ? content : "이미지를 만들었습니다.";
      finish(
        assistant.id,
        { content: caption, images: images.length > 0 ? images : undefined, status: "complete" },
        images.length > 0 ? "이미지를 만들었습니다." : "응답이 도착했습니다.",
      );
    },
    [announce, commit, finish, patchMessage],
  );

  const send = useCallback(() => {
    const current = sessionRef.current;
    if (!current || abortRef.current) return;

    const interpreted = messageFromDraft(draft);
    if (interpreted.kind !== "message") return;

    const user = createMessage("user", interpreted.content, "complete");
    const messages = trimMessages([...current.messages, user]);
    const next = {
      ...current,
      title: titleFromMessages(messages, current.title),
      updatedAt: new Date().toISOString(),
      messages,
    };
    commit(next);
    setDraft("");

    const turns = selectTurns(messages);
    if (turns.at(-1)?.role !== "user") {
      const error = chatError("INVALID_REQUEST");
      const failed = { ...createMessage("assistant", "", "error"), error };
      commit({ ...next, messages: trimMessages([...messages, failed]) });
      announce(error.message);
      return;
    }

    void run(turns);
  }, [announce, commit, draft, run]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const retry = useCallback(
    (assistantId: string) => {
      const current = sessionRef.current;
      if (!current || abortRef.current) return;

      const index = current.messages.findIndex((message) => message.id === assistantId);
      const target = current.messages[index];
      if (!target || target.role !== "assistant") return;
      const retryable = target.status === "error" || (target.status === "cancelled" && !target.content.trim());
      if (!retryable) return;

      const messages = current.messages.slice(0, index);
      const turns = selectTurns(messages);
      if (turns.at(-1)?.role !== "user") return;

      commit({ ...current, updatedAt: new Date().toISOString(), messages });
      void run(turns);
    },
    [commit, run],
  );

  const release = useCallback(() => {
    saveGenRef.current += 1;
    persistRef.current = false;
    abortRef.current?.abort();
  }, []);

  const setTitle = useCallback(
    (title: string) => {
      const current = sessionRef.current;
      if (!current) return;
      commit({ ...current, title, updatedAt: new Date().toISOString() });
    },
    [commit],
  );

  return {
    ready: session !== null,
    messages: session?.messages ?? [],
    draft,
    setDraft,
    streaming: session?.messages.some((message) => message.status === "streaming") ?? false,
    storageError,
    announcement,
    send,
    stop,
    retry,
    release,
    setTitle,
  };
}

function settle(session: ChatSession): ChatSession {
  return {
    ...session,
    messages: session.messages.map((message) =>
      message.status === "streaming" ? { ...message, status: "cancelled" } : message,
    ),
  };
}
