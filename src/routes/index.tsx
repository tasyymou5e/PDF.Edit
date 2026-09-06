import { createFileRoute } from "@tanstack/react-router";
import { PdfEditor } from "@/components/pdf-editor/PdfEditor";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Quick PDF Editor — Merge, Edit & Sign PDFs" },
      {
        name: "description",
        content:
          "A simple, private PDF editor. Merge, reorder, rotate, edit, annotate, and sign PDFs in your browser. No account, no subscriptions, no file storage.",
      },
      { property: "og:title", content: "Quick PDF Editor — Merge, Edit & Sign PDFs" },
      {
        property: "og:description",
        content:
          "A simple, private PDF editor. Merge, reorder, rotate, edit, annotate, and sign PDFs in your browser.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return <PdfEditor />;
}
