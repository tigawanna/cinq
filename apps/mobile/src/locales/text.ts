import en from "./en.json";

/**
 * Every text the app shows is in `en.json`, by the part of the app it is for. `{{name}}` is filled
 * in, and a text that depends on a number has a `_one` and an `_other` form. That is the format of
 * i18next, so a translation is another file with the same keys.
 */
export const texts = en;

type Keys<T, Prefix extends string = ""> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Prefix}${K}`
    : T[K] extends readonly unknown[]
      ? never
      : Keys<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

type WithoutForm<K> = K extends `${infer Base}_one` ? Base : K extends `${string}_other` ? never : K;

export type TextKey = WithoutForm<Keys<typeof en>>;

type Values = Record<string, string | number>;

function find(key: string): string | undefined {
  const [part = "", name = ""] = key.split(".");
  const found = (texts as Record<string, Record<string, unknown>>)[part]?.[name];
  return typeof found === "string" ? found : undefined;
}

/** The text for `key`. `count` picks the form, and is written the way the phone writes numbers. */
export function t(key: TextKey, values: Values = {}): string {
  const { count } = values;
  const form = typeof count === "number" ? find(`${key}_${count === 1 ? "one" : "other"}`) : undefined;
  return (form ?? find(key) ?? key).replace(/\{\{(\w+)\}\}/g, (whole, name: string) => {
    const value = values[name];
    if (value === undefined) return whole;
    return name === "count" ? value.toLocaleString() : String(value);
  });
}
