import { RotateCcw } from "lucide-react";
import { RichMessage } from "@/components/chat/rich-message";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { isRenderableImage } from "@/lib/inspector/result-view";
import type { ChatMessage } from "@/lib/chat/types";

type MessageBubbleProps = {
  message: ChatMessage;
  onRetry: (id: string) => void;
};

function GeneratedImages({ images }: { images: { mimeType: string; src: string }[] }) {
  return (
    <div className="mb-3 flex flex-col gap-2">
      {images.map((image, index) => (
        <figure key={`${image.mimeType}-${index}`} className="overflow-hidden rounded-2xl border bg-card">
          {/* Data URLs come from the connected image tool and are not remote optimizer targets. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image.src}
            alt={`생성된 이미지 ${index + 1}`}
            className="max-h-96 w-full bg-muted/40 object-contain"
          />
        </figure>
      ))}
    </div>
  );
}

export function MessageBubble({ message, onRetry }: MessageBubbleProps) {
  const isUser = message.role === "user";
  const images = message.images?.filter(isRenderableImage) ?? [];
  const canRetry =
    !isUser && (message.status === "error" || (message.status === "cancelled" && message.content.trim() === ""));

  return (
    <article
      aria-busy={message.status === "streaming"}
      aria-label={isUser ? "나" : "Gemini"}
      className={cn(
        "text-sm leading-6",
        isUser
          ? "ml-auto max-w-[85%] rounded-2xl bg-primary px-4 py-2.5 wrap-break-word whitespace-pre-wrap text-primary-foreground"
          : "w-full text-foreground",
      )}
    >
      {message.status === "streaming" && message.content.length === 0 && images.length === 0 ? (
        <span className="text-muted-foreground">응답을 생성하는 중…</span>
      ) : isUser ? (
        message.content
      ) : (
        <>
          {images.length > 0 ? <GeneratedImages images={images} /> : null}
          {message.content ? <RichMessage source={message.content} /> : null}
        </>
      )}
      {message.status === "streaming" && (message.content.length > 0 || images.length > 0) ? (
        <span aria-hidden className="ml-1 inline-block h-4 w-px animate-pulse bg-current align-middle" />
      ) : null}
      {message.status === "cancelled" ? (
        <p className={message.content.trim() ? "mt-2 text-xs text-muted-foreground" : "text-xs text-muted-foreground"}>
          생성이 중단되었습니다.
        </p>
      ) : null}
      {message.status === "error" && message.error ? (
        <div className={message.content ? "mt-3 border-t border-border/70 pt-3" : undefined}>
          <p className="text-destructive">{message.error.message}</p>
        </div>
      ) : null}
      {canRetry ? (
        <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => onRetry(message.id)}>
          <RotateCcw />
          다시 시도
        </Button>
      ) : null}
    </article>
  );
}
