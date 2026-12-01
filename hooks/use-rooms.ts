"use client";

import { useCallback, useEffect, useState } from "react";
import type { RoomRecord } from "@/lib/chat/rooms-db";
import { clearLegacySession, createRoom, deleteRoom, listRooms, renameRoom } from "@/lib/chat/storage";
import { normalizeTitle } from "@/lib/chat/title";
import type { ChatSession } from "@/lib/chat/types";

export function useRooms() {
  const [rooms, setRooms] = useState<RoomRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancel = false;
    clearLegacySession();
    void listRooms().then(async (listed) => {
      if (cancel) return;
      if (!listed.ok) {
        setError("채팅방을 불러오지 못했습니다.");
        setReady(true);
        return;
      }
      let next = listed.rooms;
      if (next.length === 0) {
        const created = await createRoom();
        if (cancel) return;
        if (!created.ok) {
          setError(created.error);
          setReady(true);
          return;
        }
        next = [created.room];
      }
      setRooms(next);
      setSelectedId(next[0]?.id ?? null);
      setReady(true);
    });
    return () => {
      cancel = true;
    };
  }, []);

  const select = useCallback((id: string) => {
    setSelectedId(id);
    setError("");
  }, []);

  const create = useCallback(async () => {
    setBusy(true);
    setError("");
    const created = await createRoom();
    setBusy(false);
    if (!created.ok) {
      setError(created.error);
      return;
    }
    setRooms((current) => [created.room, ...current.filter((room) => room.id !== created.room.id)]);
    setSelectedId(created.room.id);
  }, []);

  const remove = useCallback(
    async (id: string) => {
      setBusy(true);
      setError("");
      const removed = await deleteRoom(id);
      if (!removed) {
        setBusy(false);
        setError("대화를 삭제하지 못했습니다.");
        return;
      }
      const rest = rooms.filter((room) => room.id !== id);
      if (rest.length > 0) {
        setRooms(rest);
        if (selectedId === id) setSelectedId(rest[0]?.id ?? null);
        setBusy(false);
        return;
      }
      const created = await createRoom();
      setBusy(false);
      if (!created.ok) {
        setRooms([]);
        setSelectedId(null);
        setError(created.error);
        return;
      }
      setRooms([created.room]);
      setSelectedId(created.room.id);
    },
    [rooms, selectedId],
  );

  const rename = useCallback(async (id: string) => {
    const current = rooms.find((room) => room.id === id);
    const title = normalizeTitle(window.prompt("대화 이름", current?.title ?? ""));
    if (!title) return;
    const room = await renameRoom(id, title);
    if (!room) {
      setError("대화 이름을 바꾸지 못했습니다.");
      return;
    }
    setRooms((current) => current.map((item) => (item.id === room.id ? room : item)));
    return room;
  }, [rooms]);

  const noteSession = useCallback((session: ChatSession) => {
    setRooms((current) => {
      const next = current.map((room) =>
        room.id === session.id ? { ...room, title: session.title, updatedAt: session.updatedAt } : room,
      );
      return next.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    });
  }, []);

  return { rooms, selectedId, ready, busy, error, select, create, remove, rename, noteSession };
}
