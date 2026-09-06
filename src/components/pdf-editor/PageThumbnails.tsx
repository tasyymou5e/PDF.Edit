import { useEffect, useRef, useState } from "react";
import { RotateCw, X, GripVertical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { PageItem, PdfFile } from "@/lib/pdf-types";
import { loadPdfDocument } from "@/lib/pdf-utils";
import { renderPageToCanvas } from "@/hooks/usePdfDocument";

interface PageThumbnailsProps {
  files: PdfFile[];
  pages: PageItem[];
  activePageIndex: number;
  onPageClick: (index: number) => void;
  onRotate: (index: number) => void;
  onRemove: (index: number) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
}

export function PageThumbnails({
  files,
  pages,
  activePageIndex,
  onPageClick,
  onRotate,
  onRemove,
  onReorder,
}: PageThumbnailsProps) {
  const [draggingIndex, setDraggingIndex] = useState<number | null>(null);

  return (
    <div className="flex h-full flex-col gap-2 overflow-y-auto rounded-xl border bg-card p-3 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        Pages ({pages.length})
      </p>
      {pages.map((page, index) => (
        <ThumbnailItem
          key={page.id}
          page={page}
          files={files}
          index={index}
          isActive={index === activePageIndex}
          isDragging={draggingIndex === index}
          onClick={() => onPageClick(index)}
          onRotate={(e) => {
            e.stopPropagation();
            onRotate(index);
          }}
          onRemove={(e) => {
            e.stopPropagation();
            onRemove(index);
          }}
          onDragStart={() => setDraggingIndex(index)}
          onDragEnd={() => setDraggingIndex(null)}
          onDrop={(targetIndex) => {
            if (draggingIndex !== null && draggingIndex !== targetIndex) {
              onReorder(draggingIndex, targetIndex);
            }
            setDraggingIndex(null);
          }}
        />
      ))}
    </div>
  );
}

interface ThumbnailItemProps {
  page: PageItem;
  files: PdfFile[];
  index: number;
  isActive: boolean;
  isDragging: boolean;
  onClick: () => void;
  onRotate: (e: React.MouseEvent) => void;
  onRemove: (e: React.MouseEvent) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDrop: (targetIndex: number) => void;
}

function ThumbnailItem({
  page,
  files,
  index,
  isActive,
  isDragging,
  onClick,
  onRotate,
  onRemove,
  onDragStart,
  onDragEnd,
  onDrop,
}: ThumbnailItemProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const file = files.find((f) => f.id === page.fileId);

  useEffect(() => {
    if (!file || !canvasRef.current) return;
    let cancelled = false;

    loadPdfDocument(file.arrayBuffer.slice(0))
      .then(async (pdf) => {
        if (cancelled) return;
        const pdfPage = await pdf.getPage(page.sourcePageNumber);
        await renderPageToCanvas(pdfPage, canvasRef.current!, 0.3);
      })
      .catch(() => {
        // ignore thumbnail errors
      });

    return () => {
      cancelled = true;
    };
  }, [file, page.sourcePageNumber]);

  return (
    <div
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        onDrop(index);
      }}
      onClick={onClick}
      className={cn(
        "group relative flex cursor-pointer flex-col items-center gap-1 rounded-lg border p-2 transition-colors",
        isActive ? "border-primary bg-primary/5" : "border-border hover:bg-accent",
        isDragging && "opacity-50",
      )}
    >
      <div className="flex w-full items-center justify-between">
        <GripVertical className="h-3 w-3 text-muted-foreground" />
        <span className="text-xs font-medium text-muted-foreground">{index + 1}</span>
      </div>
      <div className="relative overflow-hidden rounded border bg-white">
        <canvas ref={canvasRef} className="block max-h-32 w-auto" />
      </div>
      <div className="flex w-full justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100">
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onRotate}>
          <RotateCw className="h-3 w-3" />
        </Button>
        <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onRemove}>
          <X className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
}
