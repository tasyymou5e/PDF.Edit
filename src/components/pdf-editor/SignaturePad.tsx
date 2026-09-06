import { useRef, useState, useCallback, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

interface SignaturePadProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (dataUrl: string) => void;
}

const SIGNATURE_FONTS = [
  { name: "Dancing Script", label: "Flowing" },
  { name: "Great Vibes", label: "Classic" },
  { name: "Sacramento", label: "Delicate" },
  { name: "Caveat", label: "Casual" },
  { name: "Homemade Apple", label: "Handwritten" },
] as const;

export function SignaturePad({ open, onOpenChange, onSave }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawing, setHasDrawing] = useState(false);
  const [mode, setMode] = useState<"draw" | "type">("draw");
  const [typed, setTyped] = useState("");
  const [fontIndex, setFontIndex] = useState(0);

  useEffect(() => {
    if (!open || mode !== "draw") return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * window.devicePixelRatio;
      canvas.height = rect.height * window.devicePixelRatio;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#000000";
      }
    };

    requestAnimationFrame(resize);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [open, mode]);

  const getPoint = useCallback((e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const clientX = "touches" in e ? e.touches[0]?.clientX ?? 0 : e.clientX;
    const clientY = "touches" in e ? e.touches[0]?.clientY ?? 0 : e.clientY;
    return { x: clientX - rect.left, y: clientY - rect.top };
  }, []);

  const startDrawing = useCallback(
    (e: React.MouseEvent | React.TouchEvent) => {
      e.preventDefault();
      setIsDrawing(true);
      const ctx = canvasRef.current?.getContext("2d");
      if (!ctx) return;
      const { x, y } = getPoint(e);
      ctx.beginPath();
      ctx.moveTo(x, y);
    },
    [getPoint],
  );

  const draw = useCallback(
    (e: React.MouseEvent | React.TouchEvent) => {
      e.preventDefault();
      if (!isDrawing) return;
      const ctx = canvasRef.current?.getContext("2d");
      if (!ctx) return;
      const { x, y } = getPoint(e);
      ctx.lineTo(x, y);
      ctx.stroke();
      setHasDrawing(true);
    },
    [isDrawing, getPoint],
  );

  const stopDrawing = useCallback(() => setIsDrawing(false), []);

  const clear = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      ctx.clearRect(
        0,
        0,
        canvas.width / window.devicePixelRatio,
        canvas.height / window.devicePixelRatio,
      );
    }
    setHasDrawing(false);
    setTyped("");
  }, []);

  const renderTypedSignature = useCallback(async () => {
    const font = SIGNATURE_FONTS[fontIndex]!.name;
    const fontSize = 96;
    const spec = `${fontSize}px "${font}"`;
    try {
      await document.fonts.load(spec, typed);
    } catch {
      /* fall back to whatever is available */
    }
    const measureCanvas = document.createElement("canvas");
    const mctx = measureCanvas.getContext("2d");
    if (!mctx) return null;
    mctx.font = spec;
    const width = Math.ceil(mctx.measureText(typed).width) + 40;
    const height = Math.ceil(fontSize * 1.8);

    const scale = 2;
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.scale(scale, scale);
    ctx.font = spec;
    ctx.fillStyle = "#000000";
    ctx.textBaseline = "middle";
    ctx.textAlign = "center";
    ctx.fillText(typed, width / 2, height / 2);
    return canvas.toDataURL("image/png");
  }, [typed, fontIndex]);

  const canSave = mode === "draw" ? hasDrawing : typed.trim().length > 0;

  const save = useCallback(async () => {
    let dataUrl: string | null = null;
    if (mode === "draw") {
      const canvas = canvasRef.current;
      if (!canvas || !hasDrawing) return;
      dataUrl = canvas.toDataURL("image/png");
    } else {
      if (!typed.trim()) return;
      dataUrl = await renderTypedSignature();
    }
    if (!dataUrl) return;
    onSave(dataUrl);
    onOpenChange(false);
    clear();
  }, [mode, hasDrawing, typed, renderTypedSignature, onSave, onOpenChange, clear]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add your signature</DialogTitle>
        </DialogHeader>

        <Tabs value={mode} onValueChange={(v) => setMode(v as "draw" | "type")}>
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="draw">Draw</TabsTrigger>
            <TabsTrigger value="type">Type</TabsTrigger>
          </TabsList>

          <TabsContent value="draw" className="mt-4">
            <div
              className="relative h-48 w-full touch-none rounded-lg border bg-white"
              onMouseDown={startDrawing}
              onMouseMove={draw}
              onMouseUp={stopDrawing}
              onMouseLeave={stopDrawing}
              onTouchStart={startDrawing}
              onTouchMove={draw}
              onTouchEnd={stopDrawing}
            >
              <canvas ref={canvasRef} className="absolute inset-0 h-full w-full cursor-crosshair" />
              {!hasDrawing && (
                <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
                  Sign here
                </span>
              )}
            </div>
          </TabsContent>

          <TabsContent value="type" className="mt-4 space-y-3">
            <Input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="Type your name"
              autoFocus
            />
            <div className="space-y-2">
              {SIGNATURE_FONTS.map((font, i) => (
                <button
                  key={font.name}
                  type="button"
                  onClick={() => setFontIndex(i)}
                  className={cn(
                    "flex h-16 w-full items-center justify-center overflow-hidden rounded-lg border bg-white px-3 transition-colors",
                    fontIndex === i ? "border-primary ring-2 ring-primary/30" : "hover:bg-accent/40",
                  )}
                  style={{ fontFamily: `"${font.name}", cursive` }}
                >
                  <span className="truncate text-3xl leading-tight text-black">
                    {typed.trim() || font.label}
                  </span>
                </button>
              ))}
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter className="flex justify-end gap-2">
          <Button variant="outline" onClick={clear}>
            Clear
          </Button>
          <Button onClick={save} disabled={!canSave}>
            Place signature
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
