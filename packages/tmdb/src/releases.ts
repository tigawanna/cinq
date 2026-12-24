import type { CountryReleases } from "./types";

const THEATRICAL = [2, 3];
const DIGITAL = 4;
/** Where to look when the viewer's own country has no dates. */
export const FALLBACK_COUNTRY = "US";

/** A calendar date, YYYY-MM-DD, and the country it is for. */
export interface ReleaseDate {
  date: string;
  country: string;
}

export interface MovieReleases {
  theatrical: ReleaseDate | null;
  digital: ReleaseDate | null;
}

/** The first date of these types. Later ones are often anniversary screenings. */
function firstDate(
  countries: readonly CountryReleases[],
  country: string,
  types: readonly number[],
): ReleaseDate | null {
  const dates = countries
    .filter((entry) => entry.iso_3166_1 === country)
    .flatMap((entry) => entry.release_dates)
    .filter((release) => types.includes(release.type) && release.release_date)
    // TMDB sends midnight UTC. Turning that into a local time could move it to the day before.
    .map((release) => release.release_date.slice(0, 10))
    .sort();
  return dates[0] ? { date: dates[0], country } : null;
}

/**
 * When a movie comes to theatres and out on digital in `region`, or in the US if
 * TMDB has no date there. Premieres don't count: nobody can buy a ticket for those.
 */
export function resolveReleases(
  countries: readonly CountryReleases[],
  region: string,
): MovieReleases {
  const theatrical =
    firstDate(countries, region, THEATRICAL) ?? firstDate(countries, FALLBACK_COUNTRY, THEATRICAL);
  const digital = firstDate(countries, region, [DIGITAL]);
  if (digital) return { theatrical, digital };

  const elsewhere = firstDate(countries, FALLBACK_COUNTRY, [DIGITAL]);
  // Not when it is still to open in theatres here by then: that would be news from another market.
  const tooEarly = elsewhere && theatrical && elsewhere.date < theatrical.date;
  return { theatrical, digital: tooEarly ? null : elsewhere };
}
