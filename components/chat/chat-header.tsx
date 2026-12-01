import { Cable, SquarePen } from "lucide-react";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";

type ChatHeaderProps = {
  model: string;
  canClear: boolean;
  onClear: () => void;
};

export function ChatHeader({ model, canClear, onClear }: ChatHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
      <div className="min-w-0">
        <h1 className="text-base font-semibold tracking-tight">AI 채팅</h1>
        <p className="truncate text-xs text-muted-foreground">
          <span className="sr-only">현재 모델 </span>
          {model}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Link href="/inspector" aria-label="MCP 인스펙터" className={buttonVariants({ variant: "outline" })}>
          <Cable />
          인스펙터
        </Link>
        <Button type="button" variant="outline" onClick={onClear} disabled={!canClear}>
          <SquarePen />
          새 대화
        </Button>
      </div>
    </header>
  );
}
