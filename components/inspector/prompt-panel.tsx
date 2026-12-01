"use client";

import { MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CapabilityList, CapabilityPlaceholder } from "@/components/inspector/capability-list";
import { controlClass, Field } from "@/components/inspector/controls";
import { ResultBlock } from "@/components/inspector/result-block";
import type { CallResult, PromptDef } from "@/lib/inspector/types";

type PromptPanelProps = {
  prompts: PromptDef[] | null;
  selectedName: string | null;
  values: Record<string, string>;
  pending: boolean;
  result: CallResult | null;
  onSelect: (name: string) => void;
  onValueChange: (name: string, value: string) => void;
  onRun: () => void;
};

export function PromptPanel({
  prompts,
  selectedName,
  values,
  pending,
  result,
  onSelect,
  onValueChange,
  onRun,
}: PromptPanelProps) {
  if (!prompts) {
    return (
      <CapabilityPlaceholder
        title="Prompts"
        body="연결하면 서버의 prompts가 여기에 나타납니다. 인자를 채우면 프롬프트 메시지를 미리 볼 수 있습니다."
      />
    );
  }

  const selected = prompts.find((prompt) => prompt.name === selectedName) ?? null;

  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <div className="flex max-h-52 min-h-0 flex-col overflow-hidden border-b md:max-h-none md:w-60 md:shrink-0 md:border-r md:border-b-0">
        <CapabilityList
          label="Prompts"
          selectedKey={selectedName}
          onSelect={onSelect}
          items={prompts.map((prompt) => ({ key: prompt.name, label: prompt.name, meta: prompt.description }))}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {selected ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              onRun();
            }}
          >
            <h3 className="font-mono text-sm font-medium">{selected.name}</h3>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">{selected.description}</p>
            <div className="mt-4 flex flex-col gap-3">
              {selected.arguments.map((arg) => (
                <Field
                  key={arg.name}
                  label={`${arg.name}${arg.required ? " (필수)" : ""}`}
                  htmlFor={`prompt-${selected.name}-${arg.name}`}
                  hint={arg.description}
                >
                  <textarea
                    id={`prompt-${selected.name}-${arg.name}`}
                    value={values[arg.name] ?? ""}
                    rows={arg.name === "diff" ? 6 : 3}
                    className={`${controlClass} resize-y py-2`}
                    onChange={(event) => onValueChange(arg.name, event.target.value)}
                  />
                </Field>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-3">
              <Button type="submit" disabled={pending}>
                <MessageSquareText />
                {pending ? "가져오는 중…" : "프롬프트 가져오기"}
              </Button>
              <p className="text-xs text-muted-foreground">서버가 돌려준 메시지를 표시합니다.</p>
            </div>
            <ResultBlock result={result} />
          </form>
        ) : (
          <p className="text-sm text-muted-foreground">prompt를 선택하세요.</p>
        )}
      </div>
    </div>
  );
}
