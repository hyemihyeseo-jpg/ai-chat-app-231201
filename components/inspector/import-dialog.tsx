"use client";

import { useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { FileUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { controlClass, Field } from "@/components/inspector/controls";
import { DialogFrame } from "@/components/inspector/dialog-frame";

type ImportDialogProps = {
  onClose: () => void;
  onImport: (text: string) => string | null;
};

const PLACEHOLDER = `{
  "mcpServers": {
    "filesystem": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "."]
    }
  }
}`;

export function ImportDialog({ onClose, onImport }: ImportDialogProps) {
  const fieldId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = onImport(text);
    if (message) setError(message);
  }

  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 200_000) {
      setError("설정 파일이 너무 큽니다.");
      return;
    }
    void file.text().then(
      (contents) => {
        setText(contents);
        setFileName(file.name);
        setError(null);
      },
      () => setError("파일을 읽지 못했습니다."),
    );
  }

  return (
    <DialogFrame
      title="설정 가져오기"
      description="mcpServers 또는 servers 키를 읽습니다. 같은 이름의 서버는 덮어씁니다."
      onClose={onClose}
      closeOnBackdrop
    >
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
          {error ? (
            <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" onChange={chooseFile} />
            <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}>
              <FileUp />
              JSON 파일 선택
            </Button>
            {fileName ? <span className="truncate text-xs text-muted-foreground">{fileName}</span> : null}
          </div>
          <Field label="JSON" htmlFor={fieldId}>
            <textarea
              id={fieldId}
              value={text}
              autoFocus
              rows={12}
              spellCheck={false}
              placeholder={PLACEHOLDER}
              className={`${controlClass} resize-y py-2 font-mono text-xs leading-5`}
              onChange={(event) => setText(event.target.value)}
            />
          </Field>
        </div>
        <div className="flex justify-end gap-2 border-t px-4 py-3">
          <Button type="button" variant="outline" onClick={onClose}>
            취소
          </Button>
          <Button type="submit" disabled={text.trim().length === 0}>
            가져오기
          </Button>
        </div>
      </form>
    </DialogFrame>
  );
}
