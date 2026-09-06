import { useCallback, useRef, useState } from "react";
import { Shield, Lock, CreditCard, HardDrive } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { PdfUploader } from "./PdfUploader";
import { PdfToolbar } from "./PdfToolbar";
import { PageThumbnails } from "./PageThumbnails";
import { PdfViewer, type PdfViewerHandle } from "./PdfViewer";
import { SignaturePad } from "./SignaturePad";
import { buildOutputPdf, downloadBlob } from "@/lib/pdf-utils";
import { getPageCount } from "@/lib/pdf-utils";
import type { Annotation, PageItem, PdfFile, StampType, TextEdit, Tool } from "@/lib/pdf-types";

interface HistoryState {
  pages: PageItem[];
  annotations: Annotation[];
  textEdits: TextEdit[];
}

const DEFAULT_STAMP: StampType = "Approved";

export function PdfEditor() {
  const [files, setFiles] = useState<PdfFile[]>([]);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [activePageIndex, setActivePageIndex] = useState(0);
  const [tool, setTool] = useState<Tool>("select");
  const [color, setColor] = useState("#000000");
  const [stamp, setStamp] = useState<StampType>(DEFAULT_STAMP);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [textEdits, setTextEdits] = useState<TextEdit[]>([]);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [signatureOpen, setSignatureOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const [history, setHistory] = useState<HistoryState[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  const viewerRef = useRef<PdfViewerHandle>(null);

  const pushHistory = useCallback(
    (next: HistoryState) => {
      const trimmed = history.slice(0, historyIndex + 1);
      trimmed.push(next);
      // keep last 50
      if (trimmed.length > 50) trimmed.shift();
      setHistory(trimmed);
      setHistoryIndex(trimmed.length - 1);
    },
    [history, historyIndex],
  );

  const recordState = useCallback(() => {
    pushHistory({ pages, annotations, textEdits });
  }, [pages, annotations, textEdits, pushHistory]);

  const undo = useCallback(() => {
    if (historyIndex < 0) return;
    const state = history[historyIndex];
    if (!state) return;
    setPages(state.pages);
    setAnnotations(state.annotations);
    setTextEdits(state.textEdits);
    setHistoryIndex(historyIndex - 1);
  }, [history, historyIndex]);

  const redo = useCallback(() => {
    if (historyIndex >= history.length - 1) return;
    const state = history[historyIndex + 1];
    if (!state) return;
    setPages(state.pages);
    setAnnotations(state.annotations);
    setTextEdits(state.textEdits);
    setHistoryIndex(historyIndex + 1);
  }, [history, historyIndex]);

  const handleUpload = useCallback(
    async (fileList: FileList) => {
      const newFiles: PdfFile[] = [];
      const newPages: PageItem[] = [];

      for (const file of Array.from(fileList)) {
        if (file.type !== "application/pdf") {
          toast.error(`${file.name} is not a PDF`);
          continue;
        }
        try {
          const arrayBuffer = await file.arrayBuffer();
          const numPages = await getPageCount(arrayBuffer.slice(0));
          const id = crypto.randomUUID();
          newFiles.push({ id, name: file.name, arrayBuffer, numPages });

          for (let i = 1; i <= numPages; i++) {
            newPages.push({
              id: crypto.randomUUID(),
              fileId: id,
              sourcePageNumber: i,
              rotation: 0,
            });
          }
        } catch (err) {
          toast.error(`Could not read ${file.name}`);
        }
      }

      if (newFiles.length === 0) return;

      const nextFiles = [...files, ...newFiles];
      const nextPages = [...pages, ...newPages];
      setFiles(nextFiles);
      setPages(nextPages);
      if (pages.length === 0) {
        setActivePageIndex(0);
      }
      recordState();
      toast.success(`Added ${newFiles.length} PDF(s)`);
    },
    [files, pages, recordState],
  );

  const handleRotate = useCallback(() => {
    setPages((prev) => {
      const next = [...prev];
      const page = next[activePageIndex];
      if (page) {
        next[activePageIndex] = { ...page, rotation: ((page.rotation + 90) % 360) as 0 | 90 | 180 | 270 };
      }
      return next;
    });
    recordState();
  }, [activePageIndex, recordState]);

  const handlePageClick = useCallback((index: number) => {
    setActivePageIndex(index);
  }, []);

  const handlePageRotate = useCallback(
    (index: number) => {
      setPages((prev) => {
        const next = [...prev];
        const page = next[index];
        if (page) {
          next[index] = { ...page, rotation: ((page.rotation + 90) % 360) as 0 | 90 | 180 | 270 };
        }
        return next;
      });
      recordState();
    },
    [recordState],
  );

  const handlePageRemove = useCallback(
    (index: number) => {
      setPages((prev) => {
        const next = prev.filter((_, i) => i !== index);
        if (activePageIndex >= next.length) {
          setActivePageIndex(Math.max(0, next.length - 1));
        }
        return next;
      });
      recordState();
    },
    [activePageIndex, recordState],
  );

  const handleReorder = useCallback(
    (fromIndex: number, toIndex: number) => {
      setPages((prev) => {
        const next = [...prev];
        const [moved] = next.splice(fromIndex, 1);
        if (!moved) return prev;
        next.splice(toIndex, 0, moved);
        return next;
      });
      setActivePageIndex(toIndex);
      recordState();
    },
    [recordState],
  );

  const handleClearPage = useCallback(() => {
    setAnnotations((prev) => prev.filter((a) => a.pageIndex !== activePageIndex));
    setTextEdits((prev) => prev.filter((e) => e.pageIndex !== activePageIndex));
    recordState();
    toast.info("Cleared annotations on this page");
  }, [activePageIndex, recordState]);

  const handleDownload = useCallback(async () => {
    if (pages.length === 0 || files.length === 0) return;
    setIsSaving(true);
    try {
      const bytes = await buildOutputPdf(files, pages, annotations, textEdits);
      downloadBlob(bytes, "edited.pdf");
      toast.success("PDF downloaded");
    } catch (err) {
      console.error(err);
      toast.error("Failed to save PDF");
    } finally {
      setIsSaving(false);
    }
  }, [files, pages, annotations, textEdits]);

  const handleSignatureSave = useCallback(
    (dataUrl: string) => {
      setSignatureDataUrl(dataUrl);
      setTool("sign");
      toast.info("Click on the page to place your signature");
    },
    [],
  );

  const activePage = pages[activePageIndex] || null;

  return (
    <div className="flex min-h-screen flex-col" style={{ backgroundColor: "#fcfbf8" }}>
      <header className="border-b bg-card px-6 py-4">
        <div className="mx-auto flex max-w-7xl items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Quick PDF Editor
            </h1>
            <p className="text-sm text-muted-foreground">
              Merge. Edit. Sign. Done — entirely in your browser.
            </p>
          </div>
          <div className="hidden items-center gap-4 text-xs text-muted-foreground md:flex">
            <span className="flex items-center gap-1">
              <Shield className="h-3.5 w-3.5" /> No account required
            </span>
            <span className="flex items-center gap-1">
              <Lock className="h-3.5 w-3.5" /> Private & secure
            </span>
            <span className="flex items-center gap-1">
              <CreditCard className="h-3.5 w-3.5" /> Free, no subscriptions
            </span>
            <span className="flex items-center gap-1">
              <HardDrive className="h-3.5 w-3.5" /> No file storage
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 p-4 lg:flex-row">
        <div className="flex flex-1 flex-col gap-4">
          <PdfUploader onUpload={handleUpload} hasFiles={files.length > 0} />

          {files.length > 0 && (
            <>
              <PdfToolbar
                tool={tool}
                onToolChange={setTool}
                stamp={stamp}
                onStampChange={setStamp}
                color={color}
                onColorChange={setColor}
                onRotate={handleRotate}
                onDownload={handleDownload}
                onClear={handleClearPage}
                canDownload={pages.length > 0 && !isSaving}
                canUndo={historyIndex >= 0}
                canRedo={historyIndex < history.length - 1}
                onUndo={undo}
                onRedo={redo}
              />

              <PdfViewer
                ref={viewerRef}
                files={files}
                pageItem={activePage}
                pageIndex={activePageIndex}
                tool={tool}
                color={color}
                stamp={stamp}
                annotations={annotations}
                textEdits={textEdits}
                onAnnotationsChange={(next) => {
                  setAnnotations(next);
                  recordState();
                }}
                onTextEditsChange={(next) => {
                  setTextEdits(next);
                  recordState();
                }}
                onAddSignature={handleSignatureSave}
                signatureDataUrl={signatureDataUrl}
              />

              <div className="flex items-center justify-between text-sm text-muted-foreground">
                <span>
                  Page {activePageIndex + 1} of {pages.length}
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={activePageIndex <= 0}
                    onClick={() => setActivePageIndex((i) => i - 1)}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={activePageIndex >= pages.length - 1}
                    onClick={() => setActivePageIndex((i) => i + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>

        {files.length > 0 && (
          <aside className="w-full shrink-0 lg:w-64">
            <PageThumbnails
              files={files}
              pages={pages}
              activePageIndex={activePageIndex}
              onPageClick={handlePageClick}
              onRotate={handlePageRotate}
              onRemove={handlePageRemove}
              onReorder={handleReorder}
            />
          </aside>
        )}
      </main>

      <SignaturePad open={signatureOpen} onOpenChange={setSignatureOpen} onSave={handleSignatureSave} />

      {files.length > 0 && tool === "sign" && !signatureDataUrl && (
        <div className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground shadow-lg">
          <Button variant="link" className="h-auto p-0 text-primary-foreground" onClick={() => setSignatureOpen(true)}>
            Open signature pad
          </Button>
        </div>
      )}
    </div>
  );
}
