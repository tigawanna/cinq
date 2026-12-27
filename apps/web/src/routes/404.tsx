import { NotFound } from "@/components/NotFound";
import { createFileRoute } from "@tanstack/react-router";

/** Built to 404.html, which Firebase Hosting shows for every unknown address. */
export const Route = createFileRoute("/404")({
  head: () => ({
    meta: [{ title: "Page not found · Cinq" }, { name: "robots", content: "noindex" }],
  }),
  component: NotFound,
});
