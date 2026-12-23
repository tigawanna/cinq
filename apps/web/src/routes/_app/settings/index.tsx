import { useLocalLibrary } from "#/data-access-layer/tmdb/local-library-provider";
import { ConfirmDialog } from "#/components/common/ConfirmDialog";
import { AppConfig } from "#/utils/system";
import { Button } from "@/components/ui/button";
import { useLiveQuery } from "@tanstack/react-db";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/settings/")({
  head: () => ({
    meta: [{ title: `${AppConfig.name} | Settings` }],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const library = useLocalLibrary();
  const [clearDialogOpen, setClearDialogOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const { data: favorites } = useLiveQuery((query) =>
    query
      .from({ favorite: library.favorites })
      .select(({ favorite }) => ({ movieId: favorite.movieId })),
  );
  const { data: watchlist } = useLiveQuery((query) =>
    query
      .from({ watchlist: library.watchlist })
      .select(({ watchlist }) => ({ movieId: watchlist.movieId })),
  );

  async function handleClearLibrary() {
    setClearing(true);
    try {
      await Promise.all([
        ...favorites.map((item) => library.favorites.delete(item.movieId).when("settled")),
        ...watchlist.map((item) => library.watchlist.delete(item.movieId).when("settled")),
      ]);
      toast.success("Local library cleared.");
    } catch {
      toast.error("Could not clear the local library. Try again.");
    } finally {
      setClearing(false);
      setClearDialogOpen(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl">
      <div className="mb-4 sm:mb-8">
        <p className="island-kicker mb-2">Preferences</p>
        <h1 className="display-title text-3xl font-bold tracking-tight text-foreground sm:text-4xl lg:text-5xl">
          Settings
        </h1>
      </div>

      <div className="island-shell space-y-6 rounded-3xl p-4 sm:p-6 lg:p-8">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Library</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Your favorites ({favorites.length}) and watchlist ({watchlist.length}) are stored only
            in this browser.
          </p>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            className="mt-4"
            disabled={favorites.length === 0 && watchlist.length === 0}
            onClick={() => setClearDialogOpen(true)}
          >
            Clear local library
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={clearDialogOpen}
        onOpenChange={setClearDialogOpen}
        title="Clear your local library?"
        description="This removes every favorite and watchlist entry stored in this browser. It cannot be undone."
        confirmLabel="Clear library"
        confirmVariant="destructive"
        isConfirming={clearing}
        onConfirm={() => {
          void handleClearLibrary();
        }}
      />
    </section>
  );
}
