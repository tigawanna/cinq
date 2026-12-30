import { texts } from "@/locales/text";

/** Countries to choose release dates for. Hermes has no Intl.DisplayNames, so the names are here. */
export const COUNTRIES = Object.entries(texts.countries).map(([code, name]) => ({ code, name }));

export const countryName = (code: string): string =>
  COUNTRIES.find((country) => country.code === code)?.name ?? code;
