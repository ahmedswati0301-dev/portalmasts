import { createFileRoute } from "@tanstack/react-router";
import { StatementOfAccountStudio } from "@/components/documents/StatementOfAccountStudio";

export const Route = createFileRoute("/statement-of-account")({
  head: () => ({
    meta: [
      { title: "Statement of Account — Document Studio" },
      {
        name: "description",
        content: "Create a statement of account from saved invoices and download it as an A4 PDF.",
      },
    ],
  }),
  component: StatementOfAccountStudio,
});
