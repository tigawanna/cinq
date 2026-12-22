import type { MaterialColors } from "@expo/ui/jetpack-compose";

/** Every Material 3 colour role, as `#RRGGBB(AA)` strings usable by RN and Compose. */
export type AppPalette = MaterialColors;

export type ColorSchemeName = "light" | "dark";

/**
 * Where the palette comes from: the device wallpaper (Material You, Android
 * 12+), or a seed colour expanded into a full Material 3 scheme, optionally
 * with some roles replaced (the Cinq brand theme does this).
 */
export type PaletteSource =
  | { kind: "dynamic" }
  | { kind: "seed"; seed: string; overrides?: Partial<AppPalette> };

/** Props every Expo UI `<Host>` needs so Compose draws with the same palette as RN. */
export interface HostThemeProps {
  colorScheme: ColorSchemeName;
  seedColor?: string;
  colorOverrides?: Partial<AppPalette>;
}
