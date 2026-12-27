import { LegalPage } from "@/components/LegalPage";
import { terms } from "@/content/legal";
import { pageHead } from "@/lib/head";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/terms")({
  head: () =>
    pageHead({ path: "/terms", title: `${terms.title} · Cinq`, description: terms.description }),
  component: TermsPage,
});

function TermsPage() {
  return <LegalPage document={terms} />;
}
