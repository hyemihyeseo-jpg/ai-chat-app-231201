"use client";

import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CapabilityList, CapabilityPlaceholder } from "@/components/inspector/capability-list";
import { controlClass, Field } from "@/components/inspector/controls";
import { ResultBlock } from "@/components/inspector/result-block";
import type { CallResult, ToolDef } from "@/lib/inspector/types";

type ToolPanelProps = {
  tools: ToolDef[] | null;
  selectedName: string | null;
  argsText: string;
  pending: boolean;
  result: CallResult | null;
  onSelect: (name: string) => void;
  onArgsChange: (value: string) => void;
  onRun: () => void;
};

export function ToolPanel({ tools, selectedName, argsText, pending, result, onSelect, onArgsChange, onRun }: ToolPanelProps) {
  if (!tools) {
    return (
      <CapabilityPlaceholder
        title="Tools"
        body="연결하면 서버의 tools가 여기에 나타납니다. 항목을 고르고 JSON 인자를 넣어 실행할 수 있습니다."
      />
    );
  }

  const selected = tools.find((tool) => tool.name === selectedName) ?? null;

  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <div className="flex max-h-52 min-h-0 flex-col overflow-hidden border-b md:max-h-none md:w-60 md:shrink-0 md:border-r md:border-b-0">
        <CapabilityList
          label="Tools"
          selectedKey={selectedName}
          onSelect={onSelect}
          items={tools.map((tool) => ({ key: tool.name, label: tool.name, meta: tool.description }))}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {selected ? (
          <div>
            <h3 className="font-mono text-sm font-medium">{selected.name}</h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{selected.description}</p>
            <details className="mt-4 rounded-lg border">
              <summary className="cursor-pointer px-3 py-2 text-xs font-medium">inputSchema</summary>
              <pre className="overflow-auto border-t bg-muted/40 p-3 font-mono text-xs leading-5">
                {JSON.stringify(selected.inputSchema, null, 2)}
              </pre>
            </details>
            <form
              className="mt-4"
              onSubmit={(event) => {
                event.preventDefault();
                onRun();
              }}
            >
              <Field label="인자" htmlFor={`tool-args-${selected.name}`} hint="JSON 객체로 입력합니다.">
                <textarea
                  id={`tool-args-${selected.name}`}
                  value={argsText}
                  rows={8}
                  spellCheck={false}
                  className={`${controlClass} resize-y py-2 font-mono text-xs leading-5`}
                  onChange={(event) => onArgsChange(event.target.value)}
                />
              </Field>
              <div className="mt-3 flex items-center gap-3">
                <Button type="submit" disabled={pending}>
                  <Play />
                  {pending ? "실행 중…" : "실행"}
                </Button>
                <p className="text-xs text-muted-foreground">서버가 돌려준 결과를 표시합니다.</p>
              </div>
            </form>
            <ResultBlock result={result} />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">tool을 선택하세요.</p>
        )}
      </div>
    </div>
  );
}
