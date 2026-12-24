import type { Person } from "@cinq/tmdb";
import { useQuery } from "@tanstack/react-query";
import { FilterSheet } from "@/components/shared/ui/FilterSheet";
import { filmographyQueryOptions } from "@/data-access-layer/tmdb/query-options";
import { useDiscoverStore } from "@/store/discover-store";
import { ACTOR_SORTS, changedActorFilters, DEFAULT_ACTOR_VIEW } from "./actor-titles";

/** Movies, shows or both, and in which order, for the Actors tab. */
export function ActorFiltersSheet({ actor, onDismiss }: { actor: Person; onDismiss: () => void }) {
  const { actorView, setActorView } = useDiscoverStore();
  const { data } = useQuery(filmographyQueryOptions(actor.id));
  const titles = data?.results ?? [];
  const movies = titles.filter((title) => title.media_type === "movie").length;
  const shows = [
    { value: "all", label: `All ${titles.length}` },
    { value: "movie", label: `Movies ${movies}` },
    { value: "tv", label: `Shows ${titles.length - movies}` },
  ] as const;
  return (
    <FilterSheet
      title={`Filter ${actor.name}`}
      sections={[
        {
          title: "Show",
          options: shows.map(({ value, label }) => ({
            key: value,
            label,
            selected: actorView.show === value,
            onPress: () => setActorView({ show: value }),
          })),
        },
        {
          title: "Sort by",
          options: ACTOR_SORTS.map(({ value, label }) => ({
            key: value,
            label,
            selected: actorView.sort === value,
            onPress: () => setActorView({ sort: value }),
          })),
        },
      ]}
      canReset={changedActorFilters(actorView) > 0}
      onReset={() => setActorView(DEFAULT_ACTOR_VIEW)}
      onDismiss={onDismiss}
    />
  );
}
