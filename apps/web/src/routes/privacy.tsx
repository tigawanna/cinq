import { LegalPage } from "@/components/LegalPage";
import { privacy } from "@/content/legal";
import { pageHead } from "@/lib/head";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  head: () =>
    pageHead({
      path: "/privacy",
      title: `${privacy.title} · Cinq`,
      description: privacy.description,
    }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return <LegalPage document={privacy} />;
}
