import { cn } from "cn";
import { isRenderableImage } from "@/lib/inspector/result-view";
import type { CallResult } from "@/lib/inspector/types";

export function ResultBlock({ result }: { result: CallResult | null }) {
  const images = result?.images?.filter(isRenderableImage) ?? [];
  return (
    <section aria-live="polite" className="mt-4">
      <h3 className="text-xs font-medium text-muted-foreground">{result ? (result.ok ? "결과" : "실패") : "결과"}</h3>
      {images.map((image, index) => (
        <figure key={`${image.mimeType}-${index}`} className="mt-2">
          {/* Data URLs are built from the tool's base64 image and are not remote optimizer targets. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image.src}
            alt={`생성된 이미지 ${index + 1}`}
            className="max-h-96 max-w-full rounded-lg border bg-muted/40 object-contain"
          />
          <figcaption className="mt-1 text-xs text-muted-foreground">{image.mimeType}</figcaption>
        </figure>
      ))}
      {result ? (
        <pre
          className={cn(
            "mt-2 max-h-72 overflow-auto rounded-lg border bg-muted/40 p-3 font-mono text-xs leading-5 whitespace-pre-wrap break-all",
            !result.ok && "border-destructive/40 text-destructive",
          )}
        >
          {result.body}
        </pre>
      ) : (
        <div className="mt-2 rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
          실행 결과가 여기에 표시됩니다.
        </div>
      )}
    </section>
  );
}
