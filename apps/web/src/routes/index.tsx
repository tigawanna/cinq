import { browseSearchDefaults } from "#/types/browse";
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    throw redirect({ to: "/browse", search: browseSearchDefaults });
  },
});
