"use client";

import { useState } from "react";
import { MapPin } from "lucide-react";
import { SupplementStrip } from "@/components/chat/supplement-strip";
import { cn } from "@/lib/utils";
import { inlinePlain, parseRichContent, type InlineNode, type PlaceItem, type RichImage } from "@/lib/chat/rich-content";

type RichMessageProps = {
  source: string;
};

export function RichMessage({ source }: RichMessageProps) {
  const blocks = parseRichContent(source);
  if (blocks.length === 0) return null;

  return (
    <div className="flex flex-col gap-3">
      {blocks.map((block, index) => {
        if (block.type === "places") return <PlaceList key={index} items={block.items} />;
        if (block.type === "cards") return <SupplementStrip key={index} items={block.items} />;
        if (block.type === "gallery") return <PhotoStrip key={index} images={block.images} />;
        if (block.type === "heading") {
          const Tag = block.level === 2 ? "h2" : "h3";
          return (
            <Tag key={index} className="text-base font-semibold tracking-tight">
              <Inlines nodes={block.inlines} />
            </Tag>
          );
        }
        if (block.type === "paragraph") {
          return (
            <p key={index} className="text-sm leading-6">
              <Inlines nodes={block.inlines} />
            </p>
          );
        }
        if (block.type === "quote") {
          return (
            <blockquote key={index} className="border-l-2 pl-3 text-sm leading-6 text-muted-foreground">
              <Inlines nodes={block.inlines} />
            </blockquote>
          );
        }
        if (block.type === "code") {
          return (
            <pre key={index} className="overflow-x-auto rounded-xl bg-muted px-3 py-2 font-mono text-xs leading-5">
              {block.value}
            </pre>
          );
        }
        const ListTag = block.ordered ? "ol" : "ul";
        return (
          <ListTag key={index} className="overflow-hidden rounded-2xl border bg-card">
            {block.items.map((item, itemIndex) => (
              <li key={itemIndex} className="flex gap-3 border-t px-3 py-2.5 first:border-t-0">
                <span className="mt-0.5 w-4 shrink-0 text-xs font-medium text-muted-foreground">
                  {block.ordered ? itemIndex + 1 : "·"}
                </span>
                <span className="min-w-0 text-sm leading-6">
                  <Inlines nodes={item.inlines} />
                </span>
              </li>
            ))}
          </ListTag>
        );
      })}
    </div>
  );
}

function PlaceList({ items }: { items: PlaceItem[] }) {
  return (
    <div className="flex flex-col gap-2">
      {items.map((item, index) => (
        <PlaceCard key={index} item={item} />
      ))}
    </div>
  );
}

function placeBody(item: PlaceItem): InlineNode[] {
  const nodes = item.href ? item.body.filter((node) => node.type !== "link") : item.body;
  const first = nodes[0];
  const last = nodes[nodes.length - 1];
  if (first?.type === "text") first.value = first.value.trimStart();
  if (last?.type === "text") last.value = last.value.trimEnd();
  return nodes.filter((node) => node.type !== "text" || node.value.trim().length > 0);
}

function PlaceCard({ item }: { item: PlaceItem }) {
  const title = inlinePlain(item.title).trim() || "장소";
  const description = placeBody(item);
  const className = "flex gap-3 rounded-2xl border bg-card p-2 shadow-sm";

  const body = (
    <>
      <Thumbnail image={item.image} title={title} />
      <span className="min-w-0 flex-1 py-0.5">
        <span className="block truncate text-[15px] font-medium leading-5">{title}</span>
        {description.length > 0 ? (
          <span className="mt-1 line-clamp-3 block text-[13px] leading-5 text-muted-foreground">
            <Inlines nodes={description} plain={Boolean(item.href)} />
          </span>
        ) : null}
        {item.extraImages.length > 0 ? <PhotoStrip images={item.extraImages} compact /> : null}
      </span>
    </>
  );

  if (!item.href) {
    return (
      <article aria-label={title} className={className}>
        {body}
      </article>
    );
  }

  return (
    <a
      href={item.href}
      target="_blank"
      rel="noreferrer"
      aria-label={title}
      className={cn(className, "hover:bg-muted/60")}
    >
      {body}
    </a>
  );
}

function PhotoStrip({ images, compact = false }: { images: RichImage[]; compact?: boolean }) {
  return (
    <div className={compact ? "mt-2 flex gap-1.5 overflow-x-auto" : "flex gap-2 overflow-x-auto pb-1"}>
      {images.map((image, index) => (
        <Thumbnail key={`${image.src}-${index}`} image={image} title={image.alt || "사진"} wide={!compact} compact={compact} />
      ))}
    </div>
  );
}

function Thumbnail({
  image,
  title,
  wide = false,
  compact = false,
}: {
  image?: RichImage;
  title: string;
  wide?: boolean;
  compact?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const frame = compact ? "h-14 w-20" : wide ? "h-28 w-40" : "h-[4.5rem] w-[5.5rem]";

  if (!image || failed) {
    return (
      <span className={`flex ${frame} shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground`}>
        <MapPin className="size-5" aria-hidden />
        <span className="sr-only">{title}</span>
      </span>
    );
  }

  return (
    <span className={`relative ${frame} shrink-0 overflow-hidden rounded-xl bg-muted`}>
      {/* Model image URLs are arbitrary and must load in the browser. The image optimizer would fetch them on the server. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={image.src}
        alt={image.alt || title}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="size-full object-cover"
        onError={() => setFailed(true)}
      />
    </span>
  );
}

function Inlines({ nodes, plain = false }: { nodes: InlineNode[]; plain?: boolean }) {
  return nodes.map((node, index) => {
    if (node.type === "strong") {
      return (
        <strong key={index} className="font-semibold">
          {node.value}
        </strong>
      );
    }
    if (node.type === "em") return <em key={index}>{node.value}</em>;
    if (node.type === "code") {
      return (
        <code key={index} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">
          {node.value}
        </code>
      );
    }
    if (node.type === "link") {
      if (plain) return <span key={index}>{node.text}</span>;
      return (
        <a
          key={index}
          href={node.href}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-[#1a73e8] underline-offset-2 hover:underline dark:text-[#8ab4f8]"
        >
          {node.text}
        </a>
      );
    }
    return <span key={index}>{node.value}</span>;
  });
}
