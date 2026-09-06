import {
  MousePointer2,
  Type,
  Highlighter,
  Square,
  Circle,
  Stamp,
  Signature,
  RotateCw,
  Download,
  Undo2,
  Redo2,
  Trash2,
  FileText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import type { StampType, Tool } from "@/lib/pdf-types";

interface PdfToolbarProps {
  tool: Tool;
  onToolChange: (tool: Tool) => void;
  stamp?: StampType;
  onStampChange: (stamp: StampType) => void;
  color: string;
  onColorChange: (color: string) => void;
  onRotate: () => void;
  onDownload: () => void;
  onClear: () => void;
  canDownload: boolean;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
}

const COLORS = [
  "#000000",
  "#ef4444",
  "#f97316",
  "#eab308",
  "#22c55e",
  "#3b82f6",
  "#a855f7",
  "#ec4899",
];

const STAMPS: StampType[] = ["Approved", "Rejected", "Draft", "Final", "Copy"];

export function PdfToolbar({
  tool,
  onToolChange,
  stamp,
  onStampChange,
  color,
  onColorChange,
  onRotate,
  onDownload,
  onClear,
  canDownload,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
}: PdfToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2 shadow-sm">
      <ToggleGroup
        type="single"
        value={tool}
        onValueChange={(value) => value && onToolChange(value as Tool)}
        className="flex flex-wrap gap-1"
      >
        <ToggleGroupItem value="select" aria-label="Select" title="Select">
          <MousePointer2 className="h-4 w-4" />
        </ToggleGroupItem>
        <ToggleGroupItem value="edit" aria-label="Edit text" title="Edit text">
          <FileText className="h-4 w-4" />
        </ToggleGroupItem>
        <ToggleGroupItem value="text" aria-label="Add text" title="Add text">
          <Type className="h-4 w-4" />
        </ToggleGroupItem>
        <ToggleGroupItem value="highlight" aria-label="Highlight" title="Highlight">
          <Highlighter className="h-4 w-4" />
        </ToggleGroupItem>
        <ToggleGroupItem value="rect" aria-label="Rectangle" title="Rectangle">
          <Square className="h-4 w-4" />
        </ToggleGroupItem>
        <ToggleGroupItem value="circle" aria-label="Circle" title="Circle">
          <Circle className="h-4 w-4" />
        </ToggleGroupItem>
        <ToggleGroupItem value="stamp" aria-label="Stamp" title="Stamp">
          <Stamp className="h-4 w-4" />
        </ToggleGroupItem>
        <ToggleGroupItem value="sign" aria-label="Signature" title="Signature">
          <Signature className="h-4 w-4" />
        </ToggleGroupItem>
      </ToggleGroup>

      {tool === "stamp" && (
        <div className="flex items-center gap-1 border-l pl-2">
          {STAMPS.map((s) => (
            <Button
              key={s}
              variant={stamp === s ? "default" : "outline"}
              size="sm"
              onClick={() => onStampChange(s)}
              className="h-7 text-xs"
            >
              {s}
            </Button>
          ))}
        </div>
      )}

      {(tool === "text" || tool === "highlight" || tool === "rect" || tool === "circle") && (
        <div className="flex items-center gap-1 border-l pl-2">
          {COLORS.map((c) => (
            <button
              key={c}
              onClick={() => onColorChange(c)}
              className={cn(
                "h-6 w-6 rounded-full border-2",
                color === c ? "border-foreground" : "border-transparent",
              )}
              style={{ backgroundColor: c }}
              aria-label={`Color ${c}`}
            />
          ))}
        </div>
      )}

      <div className="ml-auto flex items-center gap-1">
        {onUndo && (
          <Button variant="ghost" size="icon" onClick={onUndo} disabled={!canUndo} title="Undo">
            <Undo2 className="h-4 w-4" />
          </Button>
        )}
        {onRedo && (
          <Button variant="ghost" size="icon" onClick={onRedo} disabled={!canRedo} title="Redo">
            <Redo2 className="h-4 w-4" />
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={onRotate} title="Rotate page">
          <RotateCw className="mr-1 h-4 w-4" />
          Rotate
        </Button>
        <Button variant="outline" size="sm" onClick={onClear} title="Clear page annotations">
          <Trash2 className="mr-1 h-4 w-4" />
          Clear
        </Button>
        <Button
          variant="default"
          size="sm"
          onClick={onDownload}
          disabled={!canDownload}
          title="Download PDF"
        >
          <Download className="mr-1 h-4 w-4" />
          Save PDF
        </Button>
      </div>
    </div>
  );
}
