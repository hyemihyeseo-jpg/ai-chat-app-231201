"use client";

import { useId, useState, type FormEvent } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { controlClass, Field } from "@/components/inspector/controls";
import { DialogFrame } from "@/components/inspector/dialog-frame";
import { KeyValueFields } from "@/components/inspector/key-value-fields";
import { parseDraft } from "@/lib/inspector/config";
import type { McpTransport, ServerDraft, ServerInput } from "@/lib/inspector/types";

type ServerFormDialogProps = {
  initial: ServerDraft;
  takenNames: string[];
  onClose: () => void;
  onSubmit: (input: ServerInput) => void;
};

const TRANSPORTS: { value: McpTransport; label: string; hint: string }[] = [
  { value: "stdio", label: "STDIO", hint: "로컬 프로세스를 명령으로 실행합니다." },
  { value: "streamable-http", label: "Streamable HTTP", hint: "HTTP 엔드포인트에 연결합니다." },
];

export function ServerFormDialog({ initial, takenNames, onClose, onSubmit }: ServerFormDialogProps) {
  const formId = useId();
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const transport = TRANSPORTS.find((item) => item.value === draft.transport) ?? TRANSPORTS[0];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseDraft(draft, takenNames);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    onSubmit(parsed.value);
  }

  return (
    <DialogFrame
      title={initial.id ? "서버 수정" : "서버 추가"}
      description="STDIO는 명령, Streamable HTTP는 URL로 구분합니다. 환경 변수와 헤더도 Supabase에 저장됩니다."
      onClose={onClose}
    >
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
          {error ? (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <Field label="이름" htmlFor={`${formId}-name`} hint="설정 파일의 서버 키가 됩니다.">
            <input
              id={`${formId}-name`}
              value={draft.name}
              autoFocus
              autoComplete="off"
              spellCheck={false}
              placeholder="filesystem"
              className={`${controlClass} h-8`}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            />
          </Field>
          <fieldset className="flex flex-col gap-2">
            <legend className="text-sm font-medium">트랜스포트</legend>
            <div role="radiogroup" aria-label="트랜스포트" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
              {TRANSPORTS.map((option) => {
                const selected = draft.transport === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={cn(
                      "rounded-md px-2 py-1.5 text-sm",
                      selected ? "bg-background font-medium shadow-sm" : "text-muted-foreground",
                    )}
                    onClick={() => setDraft({ ...draft, transport: option.value })}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">{transport.hint}</p>
          </fieldset>
          {draft.transport === "stdio" ? (
            <>
              <Field label="명령" htmlFor={`${formId}-command`}>
                <input
                  id={`${formId}-command`}
                  value={draft.command}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="npx"
                  className={`${controlClass} h-8 font-mono`}
                  onChange={(event) => setDraft({ ...draft, command: event.target.value })}
                />
              </Field>
              <Field label="인자" htmlFor={`${formId}-args`} hint="한 줄에 하나씩 입력합니다.">
                <textarea
                  id={`${formId}-args`}
                  value={draft.argsText}
                  rows={4}
                  spellCheck={false}
                  placeholder={"-y\n@modelcontextprotocol/server-filesystem\n."}
                  className={`${controlClass} resize-y py-2 font-mono`}
                  onChange={(event) => setDraft({ ...draft, argsText: event.target.value })}
                />
              </Field>
              <Field label="작업 디렉터리" htmlFor={`${formId}-cwd`} hint="비워 두면 지정하지 않습니다.">
                <input
                  id={`${formId}-cwd`}
                  value={draft.cwd}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="C:\project"
                  className={`${controlClass} h-8 font-mono`}
                  onChange={(event) => setDraft({ ...draft, cwd: event.target.value })}
                />
              </Field>
              <KeyValueFields
                label="환경 변수"
                hint="민감한 값일 수 있습니다. Supabase와 내보내기 파일에 그대로 남습니다."
                rows={draft.envRows}
                keyPlaceholder="API_KEY"
                valuePlaceholder="값"
                onChange={(envRows) => setDraft({ ...draft, envRows })}
              />
            </>
          ) : (
            <>
              <Field label="URL" htmlFor={`${formId}-url`}>
                <input
                  id={`${formId}-url`}
                  value={draft.url}
                  inputMode="url"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="https://example.com/mcp"
                  className={`${controlClass} h-8 font-mono`}
                  onChange={(event) => setDraft({ ...draft, url: event.target.value })}
                />
              </Field>
              <KeyValueFields
                label="헤더"
                hint="인증 헤더는 민감합니다. Supabase와 내보내기 파일에 그대로 남습니다."
                rows={draft.headerRows}
                keyPlaceholder="Authorization"
                valuePlaceholder="Bearer …"
                onChange={(headerRows) => setDraft({ ...draft, headerRows })}
              />
            </>
          )}
        </div>
        <div className="flex justify-end gap-2 border-t px-4 py-3">
          <Button type="button" variant="outline" onClick={onClose}>
            취소
          </Button>
          <Button type="submit">{initial.id ? "저장" : "추가"}</Button>
        </div>
      </form>
    </DialogFrame>
  );
}
