import type { MediaType, Paged } from "../../contract";

type Raw = Record<string, unknown>;

export function tagResults<T extends Raw>(data: Paged<T>, mediaType: MediaType) {
  return {
    ...data,
    results: (data.results ?? []).map((r) => ({ ...r, media_type: mediaType })),
  };
}

/** For `/search/multi` and mixed lists: keep only movie and tv, drop `person`. */
export function keepMovieAndTv<T extends Raw>(data: Paged<T>) {
  return {
    ...data,
    results: (data.results ?? []).filter((r) => r.media_type === "movie" || r.media_type === "tv"),
  };
}
