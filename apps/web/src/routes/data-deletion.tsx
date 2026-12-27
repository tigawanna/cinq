import { LegalPage } from "@/components/LegalPage";
import { dataDeletion } from "@/content/legal";
import { pageHead } from "@/lib/head";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/data-deletion")({
  head: () =>
    pageHead({
      path: "/data-deletion",
      title: `${dataDeletion.title} · Cinq`,
      description: dataDeletion.description,
    }),
  component: DataDeletionPage,
});

function DataDeletionPage() {
  return <LegalPage document={dataDeletion} />;
}
