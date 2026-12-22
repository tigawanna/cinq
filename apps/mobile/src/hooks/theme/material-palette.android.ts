import { getMaterialColors, isDynamicColorAvailable } from "@expo/ui/jetpack-compose";
import type { AppPalette, ColorSchemeName, PaletteSource } from "./palette-types";

/**
 * Android: the real Material 3 palette from Compose. `dynamic` follows the
 * wallpaper (Material You); a seed is expanded with `SchemeTonalSpot`, which
 * works on every API level.
 */
export function readMaterialPalette(scheme: ColorSchemeName, source: PaletteSource): AppPalette {
  if (source.kind === "dynamic") return getMaterialColors({ scheme });
  return { ...getMaterialColors({ scheme, seedColor: source.seed }), ...source.overrides };
}

/** Wallpaper colours exist (Android 12+). */
export const isDynamicPalette = isDynamicColorAvailable;

/** Any seed colour can be turned into a palette here. */
export const supportsSeedPalettes = true;
