import type { AppPalette, ColorSchemeName, PaletteSource } from "./palette-types";

/**
 * iOS / web fallback: the static Material 3 baseline palette (there is no
 * wallpaper-derived palette off Android). Same roles as Compose's
 * `MaterialTheme.colorScheme`, so every screen can read one shape.
 */
const fixed = {
  primaryFixed: "#EADDFF",
  primaryFixedDim: "#D0BCFF",
  onPrimaryFixed: "#21005D",
  onPrimaryFixedVariant: "#4F378B",
  secondaryFixed: "#E8DEF8",
  secondaryFixedDim: "#CCC2DC",
  onSecondaryFixed: "#1D192B",
  onSecondaryFixedVariant: "#4A4458",
  tertiaryFixed: "#FFD8E4",
  tertiaryFixedDim: "#EFB8C8",
  onTertiaryFixed: "#31111D",
  onTertiaryFixedVariant: "#633B48",
} as const;

const baselineLight: AppPalette = {
  primary: "#6750A4",
  onPrimary: "#FFFFFF",
  primaryContainer: "#EADDFF",
  onPrimaryContainer: "#4F378B",
  inversePrimary: "#D0BCFF",
  secondary: "#625B71",
  onSecondary: "#FFFFFF",
  secondaryContainer: "#E8DEF8",
  onSecondaryContainer: "#4A4458",
  tertiary: "#7D5260",
  onTertiary: "#FFFFFF",
  tertiaryContainer: "#FFD8E4",
  onTertiaryContainer: "#633B48",
  background: "#FEF7FF",
  onBackground: "#1D1B20",
  surface: "#FEF7FF",
  onSurface: "#1D1B20",
  surfaceVariant: "#E7E0EC",
  onSurfaceVariant: "#49454F",
  surfaceTint: "#6750A4",
  inverseSurface: "#322F35",
  inverseOnSurface: "#F5EFF7",
  error: "#B3261E",
  onError: "#FFFFFF",
  errorContainer: "#F9DEDC",
  onErrorContainer: "#8C1D18",
  outline: "#79747E",
  outlineVariant: "#CAC4D0",
  scrim: "#000000",
  surfaceBright: "#FEF7FF",
  surfaceDim: "#DED8E1",
  surfaceContainer: "#F3EDF7",
  surfaceContainerHigh: "#ECE6F0",
  surfaceContainerHighest: "#E6E0E9",
  surfaceContainerLow: "#F7F2FA",
  surfaceContainerLowest: "#FFFFFF",
  ...fixed,
};

const baselineDark: AppPalette = {
  primary: "#D0BCFF",
  onPrimary: "#381E72",
  primaryContainer: "#4F378B",
  onPrimaryContainer: "#EADDFF",
  inversePrimary: "#6750A4",
  secondary: "#CCC2DC",
  onSecondary: "#332D41",
  secondaryContainer: "#4A4458",
  onSecondaryContainer: "#E8DEF8",
  tertiary: "#EFB8C8",
  onTertiary: "#492532",
  tertiaryContainer: "#633B48",
  onTertiaryContainer: "#FFD8E4",
  background: "#141218",
  onBackground: "#E6E0E9",
  surface: "#141218",
  onSurface: "#E6E0E9",
  surfaceVariant: "#49454F",
  onSurfaceVariant: "#CAC4D0",
  surfaceTint: "#D0BCFF",
  inverseSurface: "#E6E0E9",
  inverseOnSurface: "#322F35",
  error: "#F2B8B5",
  onError: "#601410",
  errorContainer: "#8C1D18",
  onErrorContainer: "#F9DEDC",
  outline: "#938F99",
  outlineVariant: "#49454F",
  scrim: "#000000",
  surfaceBright: "#3B383E",
  surfaceDim: "#141218",
  surfaceContainer: "#211F26",
  surfaceContainerHigh: "#2B2930",
  surfaceContainerHighest: "#36343B",
  surfaceContainerLow: "#1D1B20",
  surfaceContainerLowest: "#0F0D13",
  ...fixed,
};

/**
 * No palette generator off Android: the baseline with the seed's role
 * overrides on top (the Cinq brand theme carries full overrides).
 */
export function readMaterialPalette(scheme: ColorSchemeName, source: PaletteSource): AppPalette {
  const base = scheme === "dark" ? baselineDark : baselineLight;
  return source.kind === "seed" && source.overrides ? { ...base, ...source.overrides } : base;
}

export const isDynamicPalette = false;

/** Only the brand theme (which ships full overrides) is available here. */
export const supportsSeedPalettes = false;
