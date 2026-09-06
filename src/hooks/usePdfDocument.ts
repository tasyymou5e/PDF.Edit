import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import { loadPdfDocument } from "@/lib/pdf-utils";

// Polyfill for Map.prototype.getOrInsertComputed, used by pdfjs-dist v6
// in browsers that haven't implemented the TC39 proposal yet.
declare global {
  interface Map<K, V> {
    getOrInsertComputed(key: K, callback: (key: K) => V): V;
  }
}

if (!Map.prototype.getOrInsertComputed) {
  Object.defineProperty(Map.prototype, "getOrInsertComputed", {
    value: function <K, V>(this: Map<K, V>, key: K, callback: (key: K) => V): V {
      if (this.has(key)) {
        return this.get(key) as V;
      }
      const value = callback(key);
      this.set(key, value);
      return value;
    },
    configurable: true,
    writable: true,
  });
}

export interface LoadedPdf {
  fileId: string;
  pdf: PDFDocumentProxy;
  numPages: number;
}

export function usePdfDocument(fileId: string, arrayBuffer?: ArrayBuffer) {
  const [loadedPdf, setLoadedPdf] = useState<LoadedPdf | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (!arrayBuffer) {
      setLoadedPdf(null);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setError(null);

    loadPdfDocument(arrayBuffer)
      .then((pdf) => {
        if (!cancelled) {
          setLoadedPdf({ fileId, pdf, numPages: pdf.numPages });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err : new Error(String(err)));
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fileId, arrayBuffer]);

  return { loadedPdf, error, isLoading };
}

export async function renderPageToCanvas(
  page: PDFPageProxy,
  canvas: HTMLCanvasElement,
  scale = 1.5,
) {
  const context = canvas.getContext("2d");
  if (!context) return;

  const viewport = page.getViewport({ scale });
  const dpr = window.devicePixelRatio || 1;
  canvas.width = viewport.width * dpr;
  canvas.height = viewport.height * dpr;
  canvas.style.width = `${viewport.width}px`;
  canvas.style.height = `${viewport.height}px`;

  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  await page.render({ canvasContext: context, viewport, canvas }).promise;
}

export async function renderTextLayer(
  page: PDFPageProxy,
  container: HTMLDivElement,
  scale = 1.5,
) {
  const { TextLayer } = await import("pdfjs-dist");
  const viewport = page.getViewport({ scale });
  container.style.width = `${viewport.width}px`;
  container.style.height = `${viewport.height}px`;
  container.innerHTML = "";

  const textContent = await page.getTextContent();
  const textLayer = new TextLayer({
    textContentSource: textContent,
    container,
    viewport,
  });
  await textLayer.render();
}
