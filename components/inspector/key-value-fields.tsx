"use client";

import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { controlClass } from "@/components/inspector/controls";
import type { KvRow } from "@/lib/inspector/types";

type KeyValueFieldsProps = {
  label: string;
  hint: string;
  rows: KvRow[];
  keyPlaceholder: string;
  valuePlaceholder: string;
  onChange: (rows: KvRow[]) => void;
};

export function KeyValueFields({ label, hint, rows, keyPlaceholder, valuePlaceholder, onChange }: KeyValueFieldsProps) {
  function update(id: string, patch: Partial<KvRow>) {
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="text-sm font-medium">{label}</legend>
      <p className="text-xs leading-5 text-muted-foreground">{hint}</p>
      {rows.map((row, index) => (
        <div key={row.id} className="flex items-center gap-2">
          <input
            value={row.key}
            aria-label={`${label} ${index + 1} 키`}
            placeholder={keyPlaceholder}
            autoComplete="off"
            spellCheck={false}
            className={`${controlClass} h-8`}
            onChange={(event) => update(row.id, { key: event.target.value })}
          />
          <input
            value={row.value}
            aria-label={`${label} ${index + 1} 값`}
            placeholder={valuePlaceholder}
            autoComplete="off"
            spellCheck={false}
            className={`${controlClass} h-8`}
            onChange={(event) => update(row.id, { value: event.target.value })}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={`${label} ${index + 1} 삭제`}
            onClick={() => onChange(rows.filter((item) => item.id !== row.id))}
          >
            <X />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="outline"
        className="self-start"
        onClick={() => onChange([...rows, { id: crypto.randomUUID(), key: "", value: "" }])}
      >
        <Plus />
        항목 추가
      </Button>
    </fieldset>
  );
}
