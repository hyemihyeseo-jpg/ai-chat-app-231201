"use client";

import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CapabilityList, CapabilityPlaceholder } from "@/components/inspector/capability-list";
import { controlClass, Field } from "@/components/inspector/controls";
import { ResultBlock } from "@/components/inspector/result-block";
import type { CallResult, ResourceDef } from "@/lib/inspector/types";

type ResourcePanelProps = {
  resources: ResourceDef[] | null;
  uri: string;
  pending: boolean;
  result: CallResult | null;
  onSelect: (uri: string) => void;
  onUriChange: (uri: string) => void;
  onRead: () => void;
};

export function ResourcePanel({ resources, uri, pending, result, onSelect, onUriChange, onRead }: ResourcePanelProps) {
  if (!resources) {
    return (
      <CapabilityPlaceholder
        title="Resources"
        body="연결하면 서버의 resources가 여기에 나타납니다. URI를 고르거나 직접 입력해 내용을 읽을 수 있습니다."
      />
    );
  }

  const selected = resources.find((resource) => resource.uri === uri) ?? null;

  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <div className="flex max-h-52 min-h-0 flex-col overflow-hidden border-b md:max-h-none md:w-60 md:shrink-0 md:border-r md:border-b-0">
        <CapabilityList
          label="Resources"
          selectedKey={selected?.uri ?? null}
          onSelect={onSelect}
          items={resources.map((resource) => ({ key: resource.uri, label: resource.name, meta: resource.uri }))}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            onRead();
          }}
        >
          {selected ? (
            <div className="mb-4">
              <h3 className="text-sm font-medium">{selected.name}</h3>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{selected.description}</p>
              <p className="mt-1 font-mono text-xs text-muted-foreground">{selected.mimeType}</p>
            </div>
          ) : null}
          <Field label="URI" htmlFor="resource-uri" hint="목록에 없는 URI도 입력해 볼 수 있습니다.">
            <input
              id="resource-uri"
              value={uri}
              spellCheck={false}
              autoComplete="off"
              placeholder="memo://welcome"
              className={`${controlClass} h-8 font-mono`}
              onChange={(event) => onUriChange(event.target.value)}
            />
          </Field>
          <div className="mt-3 flex items-center gap-3">
            <Button type="submit" disabled={pending}>
              <BookOpen />
              {pending ? "읽는 중…" : "읽기"}
            </Button>
            <p className="text-xs text-muted-foreground">서버가 돌려준 내용을 표시합니다.</p>
          </div>
        </form>
        <ResultBlock result={result} />
      </div>
    </div>
  );
}
