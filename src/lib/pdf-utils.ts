import type { PDFDocument, PDFPage, PDFImage, PDFEmbeddedPage } from "pdf-lib";
import type { Annotation, PageItem, PdfFile, StampType, TextEdit } from "./pdf-types";

export async function loadPdfDocument(arrayBuffer: ArrayBuffer) {
  const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist");
  // Use the bundled worker
  GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  return getDocument({ data: arrayBuffer }).promise;
}

export async function getPageCount(arrayBuffer: ArrayBuffer): Promise<number> {
  const pdf = await loadPdfDocument(arrayBuffer);
  return pdf.numPages;
}

export async function buildOutputPdf(
  files: PdfFile[],
  pages: PageItem[],
  annotations: Annotation[],
  textEdits: TextEdit[],
) {
  const { PDFDocument, rgb, degrees, StandardFonts } = await import("pdf-lib");

  // Load all source PDFs
  const loadedPdfs = new Map<string, PDFDocument>();
  for (const file of files) {
    const doc = await PDFDocument.load(file.arrayBuffer.slice(0));
    loadedPdfs.set(file.id, doc);
  }

  const output = await PDFDocument.create();

  for (let pageIndex = 0; pageIndex < pages.length; pageIndex++) {
    const pageItem = pages[pageIndex];
    if (!pageItem) continue;

    const sourceDoc = loadedPdfs.get(pageItem.fileId);
    if (!sourceDoc) continue;

    const embeddedPages = await output.embedPdf(sourceDoc, [pageItem.sourcePageNumber - 1]);
    const embeddedPage = embeddedPages[0];
    if (!embeddedPage) continue;

    const sourcePage = sourceDoc.getPage(pageItem.sourcePageNumber - 1);
    const { width, height } = sourcePage.getSize();

    const newPage = output.addPage([width, height]);
    newPage.drawPage(embeddedPage, {
      x: 0,
      y: 0,
      width,
      height,
    });

    // Apply rotation
    if (pageItem.rotation !== 0) {
      newPage.setRotation(degrees(pageItem.rotation));
    }

    // Apply text edits
    const pageTextEdits = textEdits.filter((e) => e.pageIndex === pageIndex);
    for (const edit of pageTextEdits) {
      await drawTextEdit(newPage, edit, width, height, StandardFonts, rgb);
    }

    // Apply annotations
    const pageAnnotations = annotations.filter((a) => a.pageIndex === pageIndex);
    for (const annotation of pageAnnotations) {
      await drawAnnotation(newPage, annotation, width, height, output, StandardFonts, rgb);
    }
  }

  return output.save();
}

async function drawTextEdit(
  page: PDFPage,
  edit: TextEdit,
  pageWidth: number,
  pageHeight: number,
  StandardFonts: typeof import("pdf-lib").StandardFonts,
  rgb: typeof import("pdf-lib").rgb,
) {
  const font = await page.doc.embedFont(StandardFonts.Helvetica);
  const fontSize = edit.fontSize || 12;

  // Draw white rect to cover original text
  page.drawRectangle({
    x: edit.x * pageWidth,
    y: edit.y * pageHeight,
    width: edit.width * pageWidth,
    height: edit.height * pageHeight,
    color: rgb(1, 1, 1),
  });

  page.drawText(edit.newText, {
    x: edit.x * pageWidth,
    y: edit.y * pageHeight + edit.height * pageHeight - fontSize * 0.35,
    size: fontSize,
    font,
    color: hexToRgb(edit.color, rgb),
  });
}

async function drawAnnotation(
  page: PDFPage,
  annotation: Annotation,
  pageWidth: number,
  pageHeight: number,
  outputDoc: PDFDocument,
  StandardFonts: typeof import("pdf-lib").StandardFonts,
  rgb: typeof import("pdf-lib").rgb,
) {
  const x = annotation.x * pageWidth;
  const y = annotation.y * pageHeight;
  const w = (annotation.width || 0.1) * pageWidth;
  const h = (annotation.height || 0.1) * pageHeight;
  const color = hexToRgb(annotation.color, rgb);
  const opacity = annotation.opacity ?? 1;

  switch (annotation.type) {
    case "highlight": {
      page.drawRectangle({
        x,
        y,
        width: w,
        height: h,
        color,
        opacity: opacity * 0.3,
      });
      break;
    }
    case "rect": {
      page.drawRectangle({
        x,
        y,
        width: w,
        height: h,
        borderColor: color,
        borderWidth: 2,
        opacity,
      });
      break;
    }
    case "circle": {
      page.drawEllipse({
        x: x + w / 2,
        y: y + h / 2,
        xScale: w / 2,
        yScale: h / 2,
        borderColor: color,
        borderWidth: 2,
        opacity,
      });
      break;
    }
    case "text": {
      if (!annotation.text) break;
      const font = await page.doc.embedFont(StandardFonts.Helvetica);
      const fontSize = annotation.fontSize || 16;
      page.drawText(annotation.text, {
        x,
        y: y + h - fontSize * 0.35,
        size: fontSize,
        font,
        color,
        opacity,
      });
      break;
    }
    case "stamp": {
      if (!annotation.stamp) break;
      const font = await page.doc.embedFont(StandardFonts.HelveticaBold);
      const stampColor = stampColorFor(annotation.stamp, rgb);
      const fontSize = 24;
      const text = annotation.stamp.toUpperCase();
      const textWidth = font.widthOfTextAtSize(text, fontSize);
      const pad = 8;
      page.drawRectangle({
        x: x - pad,
        y: y - pad,
        width: textWidth + pad * 2,
        height: fontSize + pad * 2,
        borderColor: stampColor,
        borderWidth: 3,
        color: rgb(1, 1, 1),
        opacity: 0.9,
      });
      page.drawText(text, {
        x,
        y: y + fontSize * 0.7,
        size: fontSize,
        font,
        color: stampColor,
      });
      break;
    }
    case "signature": {
      if (!annotation.imageData) break;
      const image = await outputDoc.embedPng(annotation.imageData);
      page.drawImage(image, {
        x,
        y,
        width: w,
        height: h,
        opacity,
      });
      break;
    }
  }
}

function hexToRgb(hex: string, rgb: typeof import("pdf-lib").rgb) {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.substring(0, 2), 16) / 255;
  const g = parseInt(clean.substring(2, 4), 16) / 255;
  const b = parseInt(clean.substring(4, 6), 16) / 255;
  return rgb(r, g, b);
}

function stampColorFor(stamp: StampType, rgb: typeof import("pdf-lib").rgb) {
  switch (stamp) {
    case "Approved":
      return rgb(0.13, 0.55, 0.13);
    case "Rejected":
      return rgb(0.8, 0.13, 0.13);
    case "Draft":
      return rgb(0.95, 0.6, 0.1);
    case "Final":
      return rgb(0.1, 0.4, 0.8);
    case "Copy":
      return rgb(0.4, 0.4, 0.4);
    default:
      return rgb(0.2, 0.2, 0.2);
  }
}

export function downloadBlob(bytes: Uint8Array, filename: string) {
  const blob = new Blob([bytes as unknown as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
