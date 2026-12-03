import { createFileRoute } from "@tanstack/react-router";
import { DocumentStudio } from "@/components/documents/DocumentStudio";

export const Route = createFileRoute("/quotation")({
  validateSearch: (search: Record<string, unknown>): { id?: string } => {
    const id = search["id"];
    return typeof id === "string" && id ? { id } : {};
  },
  head: () => ({
    meta: [
      { title: "Quotation — Document Studio" },
      { name: "description", content: "Write a quotation, see the A4 page update as you type, and download it as a PDF." },
      { property: "og:title", content: "Quotation — Document Studio" },
      { property: "og:description", content: "Write a quotation, see the A4 page update as you type, and download it as a PDF." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Page,
});

function Page() {
  const { id } = Route.useSearch();
  return <DocumentStudio type="quotation" id={id} />;
}
