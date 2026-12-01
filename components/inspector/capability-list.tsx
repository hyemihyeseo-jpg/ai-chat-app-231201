"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import { cn } from "cn";
import { controlClass } from "@/components/inspector/controls";

export type CapabilityItem = {
  key: string;
  label: string;
  meta: string;
};

type CapabilityListProps = {
  label: string;
  items: CapabilityItem[];
  selectedKey: string | null;
  onSelect: (key: string) => void;
};

export function CapabilityList({ label, items, selectedKey, onSelect }: CapabilityListProps) {
  const [query, setQuery] = useState("");
  const needle = query.trim().toLowerCase();
  const visible = needle
    ? items.filter((item) => item.label.toLowerCase().includes(needle) || item.meta.toLowerCase().includes(needle))
    : items;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-b p-2">
        <label className="relative block">
          <span className="sr-only">{label} 검색</span>
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            placeholder="이름 검색"
            className={`${controlClass} h-8 pl-7`}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>
      {visible.length === 0 ? (
        <p className="px-3 py-6 text-center text-xs text-muted-foreground">검색 결과가 없습니다.</p>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto p-1.5" aria-label={label}>
          {visible.map((item) => {
            const selected = item.key === selectedKey;
            return (
              <li key={item.key}>
                <button
                  type="button"
                  aria-current={selected ? "true" : undefined}
                  className={cn(
                    "flex w-full flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left",
                    selected ? "bg-muted" : "hover:bg-muted/60",
                  )}
                  onClick={() => onSelect(item.key)}
                >
                  <span className="truncate font-mono text-xs">{item.label}</span>
                  <span className="truncate text-xs text-muted-foreground">{item.meta}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function CapabilityPlaceholder({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <p className="text-sm font-medium">{title}</p>
      <p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">{body}</p>
    </div>
  );
}
