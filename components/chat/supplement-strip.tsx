"use client";

import { useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import type { CardItem } from "@/lib/chat/cards";

type SupplementStripProps = {
  items: CardItem[];
};

export function SupplementStrip({ items }: SupplementStripProps) {
  const signature = items.map((item) => `${item.query}\n${item.src ?? ""}`).join("\n");
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const [thumbs, setThumbs] = useState<Record<string, string | null>>({});

  useEffect(() => {
    const pending = itemsRef.current.filter((item) => !item.src);
    if (pending.length === 0) return;
    const controller = new AbortController();
    let cancel = false;

    void Promise.all(
      pending.map(async (item) => {
        try {
          const response = await fetch(`/api/chat/thumb?q=${encodeURIComponent(item.query)}`, {
            signal: controller.signal,
          });
          const body: unknown = await response.json();
          const src = isRecord(body) && typeof body.src === "string" ? body.src : null;
          return [item.query, src] as const;
        } catch {
          return [item.query, null] as const;
        }
      }),
    ).then((pairs) => {
      if (cancel) return;
      setThumbs(Object.fromEntries(pairs));
    });

    return () => {
      cancel = true;
      controller.abort();
    };
  }, [signature]);

  if (items.length === 0) return null;

  return (
    <section aria-label="보조 자료" className="flex gap-3 overflow-x-auto pb-1">
      {items.map((item) => (
        <a
          key={`${item.title}-${item.query}`}
          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.query)}`}
          target="_blank"
          rel="noreferrer"
          className="w-44 shrink-0 overflow-hidden rounded-2xl border bg-card shadow-sm hover:bg-muted/50"
        >
          <Thumb src={item.src ?? thumbs[item.query]} title={item.title} />
          <span className="block px-3 py-2.5">
            <span className="block truncate text-sm font-medium leading-5">{item.title}</span>
            {item.text ? (
              <span className="mt-1 line-clamp-2 block text-xs leading-5 text-muted-foreground">{item.text}</span>
            ) : null}
          </span>
        </a>
      ))}
    </section>
  );
}

function Thumb({ src, title }: { src: string | null | undefined; title: string }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <span className="flex h-28 items-center justify-center bg-muted text-muted-foreground">
        {src === undefined && !failed ? <span className="size-8 animate-pulse rounded-full bg-muted-foreground/20" /> : <MapPin className="size-5" aria-hidden />}
        <span className="sr-only">{title}</span>
      </span>
    );
  }

  return (
    <span className="block h-28 bg-muted">
      {/* Thumbnail hosts are chosen by the server and are not remote optimizer targets. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        className="size-full object-cover"
        onError={() => setFailed(true)}
      />
    </span>
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
