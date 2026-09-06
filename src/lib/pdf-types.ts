export type Tool =
  | "select"
  | "text"
  | "highlight"
  | "rect"
  | "circle"
  | "stamp"
  | "sign"
  | "edit";

export type StampType = "Approved" | "Rejected" | "Draft" | "Final" | "Copy";

export type AnnotationType = "text" | "highlight" | "rect" | "circle" | "stamp" | "signature";

export interface PdfFile {
  id: string;
  name: string;
  arrayBuffer: ArrayBuffer;
  numPages: number;
}

export interface PageItem {
  id: string;
  fileId: string;
  sourcePageNumber: number;
  rotation: 0 | 90 | 180 | 270;
}

export interface Annotation {
  id: string;
  pageIndex: number;
  type: AnnotationType;
  // Normalized coordinates (0-1) relative to unrotated page width/height
  x: number;
  y: number;
  width?: number;
  height?: number;
  color: string;
  text?: string;
  fontSize?: number;
  stamp?: StampType;
  imageData?: string;
  opacity?: number;
}

export interface TextEdit {
  id: string;
  pageIndex: number;
  // Normalized coordinates
  x: number;
  y: number;
  width: number;
  height: number;
  originalText: string;
  newText: string;
  fontSize: number;
  color: string;
}
