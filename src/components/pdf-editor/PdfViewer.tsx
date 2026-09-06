import {
  useEffect,
  useRef,
  useState,
  useCallback,
  forwardRef,
  useImperativeHandle,
} from "react";
import { cn } from "@/lib/utils";
import type { Annotation, PageItem, PdfFile, StampType, TextEdit, Tool } from "@/lib/pdf-types";
import { loadPdfDocument } from "@/lib/pdf-utils";
import { renderPageToCanvas, renderTextLayer } from "@/hooks/usePdfDocument";

interface PdfViewerProps {
  files: PdfFile[];
  pageItem: PageItem | null;
  pageIndex: number;
  tool: Tool;
  color: string;
  stamp?: StampType;
  annotations: Annotation[];
  textEdits: TextEdit[];
  onAnnotationsChange: (annotations: Annotation[]) => void;
  onTextEditsChange: (textEdits: TextEdit[]) => void;
  onAddSignature: (dataUrl: string) => void;
  signatureDataUrl?: string | null;
}

export interface PdfViewerHandle {
  getPageDimensions: () => { width: number; height: number } | null;
}

const SCALE = 1.5;

export const PdfViewer = forwardRef<PdfViewerHandle, PdfViewerProps>(
  (
    {
      files,
      pageItem,
      pageIndex,
      tool,
      color,
      stamp,
      annotations,
      textEdits,
      onAnnotationsChange,
      onTextEditsChange,
      onAddSignature,
      signatureDataUrl,
    },
    ref,
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const pageCanvasRef = useRef<HTMLCanvasElement>(null);
    const textLayerRef = useRef<HTMLDivElement>(null);
    const annotationCanvasRef = useRef<HTMLCanvasElement>(null);
    const [pageSize, setPageSize] = useState<{ width: number; height: number } | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [drawing, setDrawing] = useState(false);
    const [drawStart, setDrawStart] = useState<{ x: number; y: number } | null>(null);
    const [editingText, setEditingText] = useState<TextEdit | null>(null);
    const [editValue, setEditValue] = useState("");

    useImperativeHandle(ref, () => ({
      getPageDimensions: () => pageSize,
    }));

    // Render the PDF page
    useEffect(() => {
      if (!pageItem) return;
      const file = files.find((f) => f.id === pageItem.fileId);
      if (!file) return;

      let cancelled = false;
      setIsLoading(true);

      (async () => {
        try {
          const pdf = await loadPdfDocument(file.arrayBuffer.slice(0));
          if (cancelled) return;
          const page = await pdf.getPage(pageItem.sourcePageNumber);
          if (cancelled) return;

          const viewport = page.getViewport({ scale: SCALE });
          setPageSize({ width: viewport.width, height: viewport.height });

          if (pageCanvasRef.current) {
            await renderPageToCanvas(page, pageCanvasRef.current, SCALE);
          }
          if (textLayerRef.current) {
            await renderTextLayer(page, textLayerRef.current, SCALE);
          }
        } catch (err) {
          console.error("Failed to render page:", err);
        } finally {
          if (!cancelled) setIsLoading(false);
        }
      })();

      return () => {
        cancelled = true;
      };
    }, [files, pageItem]);

    // Redraw annotation canvas when annotations or page changes
    useEffect(() => {
      const canvas = annotationCanvasRef.current;
      const size = pageSize;
      if (!canvas || !size) return;

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dpr = window.devicePixelRatio || 1;
      canvas.width = size.width * dpr;
      canvas.height = size.height * dpr;
      canvas.style.width = `${size.width}px`;
      canvas.style.height = `${size.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.width, size.height);

      const pageAnnotations = annotations.filter((a) => a.pageIndex === pageIndex);
      for (const annotation of pageAnnotations) {
        drawAnnotationOnCanvas(ctx, annotation, size.width, size.height);
      }
    }, [annotations, pageIndex, pageSize]);

    const getNormalizedPoint = useCallback(
      (e: React.MouseEvent<HTMLCanvasElement>) => {
        const canvas = annotationCanvasRef.current;
        if (!canvas || !pageSize) return { x: 0, y: 0 };
        const rect = canvas.getBoundingClientRect();
        const x = (e.clientX - rect.left) / pageSize.width;
        const y = 1 - (e.clientY - rect.top) / pageSize.height;
        return { x, y };
      },
      [pageSize],
    );

    const handleMouseDown = useCallback(
      (e: React.MouseEvent<HTMLCanvasElement>) => {
        if (!pageSize) return;
        const point = getNormalizedPoint(e);

        if (tool === "text") {
          const newAnnotation: Annotation = {
            id: crypto.randomUUID(),
            pageIndex,
            type: "text",
            x: point.x,
            y: point.y,
            color,
            text: "New text",
            fontSize: 16,
          };
          onAnnotationsChange([...annotations, newAnnotation]);
          return;
        }

        if (tool === "stamp" && stamp) {
          const newAnnotation: Annotation = {
            id: crypto.randomUUID(),
            pageIndex,
            type: "stamp",
            x: point.x,
            y: point.y,
            color: "#000000",
            stamp,
          };
          onAnnotationsChange([...annotations, newAnnotation]);
          return;
        }

        if (tool === "sign" && signatureDataUrl) {
          const newAnnotation: Annotation = {
            id: crypto.randomUUID(),
            pageIndex,
            type: "signature",
            x: point.x,
            y: point.y,
            width: 0.2,
            height: 0.08,
            color: "#000000",
            imageData: signatureDataUrl,
          };
          onAnnotationsChange([...annotations, newAnnotation]);
          return;
        }

        if (tool === "highlight" || tool === "rect" || tool === "circle") {
          setDrawing(true);
          setDrawStart(point);
        }
      },
      [annotations, color, getNormalizedPoint, onAnnotationsChange, pageIndex, pageSize, signatureDataUrl, stamp, tool],
    );

    const handleMouseMove = useCallback(
      (e: React.MouseEvent<HTMLCanvasElement>) => {
        if (!drawing || !drawStart || !pageSize) return;
        const point = getNormalizedPoint(e);

        const ctx = annotationCanvasRef.current?.getContext("2d");
        if (!ctx) return;
        ctx.clearRect(0, 0, pageSize.width, pageSize.height);

        // Redraw existing
        const pageAnnotations = annotations.filter((a) => a.pageIndex === pageIndex);
        for (const annotation of pageAnnotations) {
          drawAnnotationOnCanvas(ctx, annotation, pageSize.width, pageSize.height);
        }

        // Draw preview
        const x = Math.min(drawStart.x, point.x) * pageSize.width;
        const y = Math.min(drawStart.y, point.y) * pageSize.height;
        const w = Math.abs(point.x - drawStart.x) * pageSize.width;
        const h = Math.abs(point.y - drawStart.y) * pageSize.height;

        ctx.fillStyle = hexToRgba(color, tool === "highlight" ? 0.3 : 0);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;

        if (tool === "highlight" || tool === "rect") {
          ctx.fillRect(x, y, w, h);
          if (tool === "rect") ctx.strokeRect(x, y, w, h);
        } else if (tool === "circle") {
          ctx.beginPath();
          ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      },
      [annotations, color, drawStart, drawing, getNormalizedPoint, pageIndex, pageSize, tool],
    );

    const handleMouseUp = useCallback(
      (e: React.MouseEvent<HTMLCanvasElement>) => {
        if (!drawing || !drawStart || !pageSize) return;
        setDrawing(false);
        const point = getNormalizedPoint(e);

        const x = Math.min(drawStart.x, point.x);
        const y = Math.min(drawStart.y, point.y);
        const w = Math.abs(point.x - drawStart.x);
        const h = Math.abs(point.y - drawStart.y);

        if (w < 0.005 || h < 0.005) return;

        const newAnnotation: Annotation = {
          id: crypto.randomUUID(),
          pageIndex,
          type: tool as "highlight" | "rect" | "circle",
          x,
          y,
          width: w,
          height: h,
          color,
          opacity: tool === "highlight" ? 0.3 : 1,
        };
        onAnnotationsChange([...annotations, newAnnotation]);
      },
      [annotations, color, drawStart, drawing, getNormalizedPoint, onAnnotationsChange, pageIndex, pageSize, tool],
    );

    const handleTextLayerClick = useCallback(
      (e: React.MouseEvent<HTMLDivElement>) => {
        if (tool !== "edit") return;
        const target = e.target as HTMLElement;
        const text = target.textContent || "";
        if (!text.trim()) return;

        const rect = target.getBoundingClientRect();
        const containerRect = containerRef.current?.getBoundingClientRect();
        if (!containerRect || !pageSize) return;

        const x = (rect.left - containerRect.left) / pageSize.width;
        const y = 1 - (rect.bottom - containerRect.top) / pageSize.height;
        const w = rect.width / pageSize.width;
        const h = rect.height / pageSize.height;

        const edit: TextEdit = {
          id: crypto.randomUUID(),
          pageIndex,
          x,
          y,
          width: w,
          height: h,
          originalText: text,
          newText: text,
          fontSize: parseFloat(target.style.fontSize) || 12,
          color: "#000000",
        };
        setEditingText(edit);
        setEditValue(text);
      },
      [pageIndex, pageSize, tool],
    );

    const saveTextEdit = useCallback(() => {
      if (!editingText) return;
      const updated = { ...editingText, newText: editValue };
      const existingIndex = textEdits.findIndex((e) => e.id === updated.id);
      const next =
        existingIndex >= 0
          ? textEdits.map((e, i) => (i === existingIndex ? updated : e))
          : [...textEdits, updated];
      onTextEditsChange(next);
      setEditingText(null);
    }, [editingText, editValue, onTextEditsChange, textEdits]);

    return (
      <div
        ref={containerRef}
        className="relative flex flex-1 items-center justify-center overflow-auto rounded-xl border bg-card p-6 shadow-sm"
      >
        {!pageItem ? (
          <div className="text-center text-muted-foreground">No PDF loaded</div>
        ) : (
          <div className="relative shadow-lg">
            {isLoading && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/50 text-sm text-muted-foreground">
                Loading page…
              </div>
            )}
            <canvas ref={pageCanvasRef} className="block rounded bg-white" />
            <div
              ref={textLayerRef}
              className={cn(
                "absolute inset-0 text-transparent",
                tool === "edit" ? "cursor-text" : "pointer-events-none",
              )}
              onClick={handleTextLayerClick}
            />
            <canvas
              ref={annotationCanvasRef}
              className={cn(
                "absolute inset-0",
                tool === "select" ? "pointer-events-none" : "cursor-crosshair",
              )}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
            />
            {editingText && (
              <div
                className="absolute z-20"
                style={{
                  left: editingText.x * (pageSize?.width || 0),
                  bottom: editingText.y * (pageSize?.height || 0),
                  width: editingText.width * (pageSize?.width || 0),
                  minHeight: editingText.height * (pageSize?.height || 0),
                }}
              >
                <textarea
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  onBlur={saveTextEdit}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      saveTextEdit();
                    }
                    if (e.key === "Escape") {
                      setEditingText(null);
                    }
                  }}
                  autoFocus
                  className="w-full resize-none border border-primary bg-white p-1 text-black shadow-sm outline-none"
                  style={{
                    fontSize: editingText.fontSize * SCALE,
                    lineHeight: "1.2",
                    fontFamily: "Helvetica, Arial, sans-serif",
                  }}
                />
              </div>
            )}
          </div>
        )}
      </div>
    );
  },
);

PdfViewer.displayName = "PdfViewer";

function drawAnnotationOnCanvas(
  ctx: CanvasRenderingContext2D,
  annotation: Annotation,
  pageWidth: number,
  pageHeight: number,
) {
  const x = annotation.x * pageWidth;
  const y = annotation.y * pageHeight;
  const w = (annotation.width || 0.1) * pageWidth;
  const h = (annotation.height || 0.1) * pageHeight;

  ctx.fillStyle = hexToRgba(annotation.color, annotation.opacity ?? 1);
  ctx.strokeStyle = annotation.color;
  ctx.lineWidth = 2;

  switch (annotation.type) {
    case "highlight":
      ctx.fillRect(x, y, w, h);
      break;
    case "rect":
      ctx.strokeRect(x, y, w, h);
      break;
    case "circle":
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case "text":
      ctx.fillStyle = annotation.color;
      ctx.font = `${annotation.fontSize || 16}px Helvetica, Arial, sans-serif`;
      ctx.fillText(annotation.text || "", x, y + (annotation.fontSize || 16));
      break;
    case "stamp":
      ctx.save();
      ctx.strokeStyle = stampColor(annotation.stamp);
      ctx.fillStyle = "white";
      ctx.lineWidth = 3;
      const text = (annotation.stamp || "").toUpperCase();
      ctx.font = "bold 24px Helvetica, Arial, sans-serif";
      const textWidth = ctx.measureText(text).width;
      const pad = 8;
      ctx.strokeRect(x - pad, y - pad, textWidth + pad * 2, 24 + pad * 2);
      ctx.fillRect(x - pad, y - pad, textWidth + pad * 2, 24 + pad * 2);
      ctx.fillStyle = stampColor(annotation.stamp);
      ctx.fillText(text, x, y + 18);
      ctx.restore();
      break;
    case "signature":
      if (annotation.imageData) {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, x, y, w, h);
        };
        img.src = annotation.imageData;
      }
      break;
  }
}

function hexToRgba(hex: string, alpha: number) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.substring(0, 2), 16);
  const g = parseInt(clean.substring(2, 4), 16);
  const b = parseInt(clean.substring(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function stampColor(stamp?: string) {
  switch (stamp) {
    case "Approved":
      return "#228b22";
    case "Rejected":
      return "#cc3333";
    case "Draft":
      return "#f29900";
    case "Final":
      return "#3366cc";
    case "Copy":
      return "#666666";
    default:
      return "#000000";
  }
}
