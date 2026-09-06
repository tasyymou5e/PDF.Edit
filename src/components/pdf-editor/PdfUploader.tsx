import { useCallback, useState } from "react";
import { Upload, FilePlus } from "lucide-react";
import { cn } from "@/lib/utils";

interface PdfUploaderProps {
  onUpload: (files: FileList) => void;
  hasFiles?: boolean;
}

export function PdfUploader({ onUpload, hasFiles }: PdfUploaderProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragging(false);
      if (e.dataTransfer.files.length > 0) {
        onUpload(e.dataTransfer.files);
      }
    },
    [onUpload],
  );

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      if (e.target.files && e.target.files.length > 0) {
        onUpload(e.target.files);
        e.target.value = "";
      }
    },
    [onUpload],
  );

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        "relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 transition-colors",
        isDragging
          ? "border-primary bg-primary/5"
          : "border-border bg-card hover:border-primary/50 hover:bg-accent",
      )}
    >
      <input
        type="file"
        accept="application/pdf"
        multiple
        onChange={handleChange}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
        {hasFiles ? (
          <FilePlus className="h-8 w-8 text-primary" />
        ) : (
          <Upload className="h-8 w-8 text-primary" />
        )}
      </div>
      <p className="mt-4 text-lg font-medium text-foreground">
        {hasFiles ? "Add more PDFs" : "Drag & drop your PDF here"}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">or click to browse</p>
      <p className="mt-3 text-xs text-muted-foreground">
        Merge, reorder & rotate files of any size. To edit, upload up to 200 MB.
      </p>
    </div>
  );
}
