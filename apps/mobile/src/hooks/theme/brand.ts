import { t } from "@/locales/text";
import type { AppPalette, ColorSchemeName } from "./palette-types";

/**
 * Cinq's own look: the red of the 3D-glasses icon on its slate background.
 *
 * On Android the whole Material 3 palette is generated from `BRAND_SEED`
 * (Compose `SchemeTonalSpot`, the same algorithm Material You uses), then the
 * roles below replace the generated ones so the primary red stays vivid and
 * the surfaces stay slate instead of the warm grey a red seed produces.
 */
export const BRAND_SEED = "#E0352B";

/**
 * The native splash screen, repeated in JS so StartupScreen can continue it.
 * Keep in step with the expo-splash-screen plugin in app.config.ts and
 * assets/images/splash-icon.png.
 */
export const SPLASH = {
  background: "#3D3846",
  logo: "#F00A0A",
  /** The glasses fill 620 of the 1024px image, which is drawn 200dp wide. */
  logoWidth: (200 * 620) / 1024,
} as const;

type RoleOverrides = Partial<AppPalette>;

export const BRAND_OVERRIDES: Record<ColorSchemeName, RoleOverrides> = {
  dark: {
    primary: "#FF5C50",
    onPrimary: "#2B0703",
    primaryContainer: "#5A1814",
    onPrimaryContainer: "#FFDAD5",
    inversePrimary: "#B3261E",
    surfaceTint: "#FF5C50",
    secondaryContainer: "#41363C",
    onSecondaryContainer: "#F4DDE2",
    background: "#16141B",
    onBackground: "#EEE8F2",
    surface: "#16141B",
    onSurface: "#EEE8F2",
    surfaceVariant: "#3D3948",
    onSurfaceVariant: "#ADA6B8",
    surfaceDim: "#16141B",
    surfaceBright: "#3B3742",
    surfaceContainerLowest: "#110F15",
    surfaceContainerLow: "#1D1A23",
    surfaceContainer: "#23202A",
    surfaceContainerHigh: "#2C2834",
    surfaceContainerHighest: "#36323F",
    outline: "#8A8396",
    outlineVariant: "#3D3948",
    inverseSurface: "#EEE8F2",
    inverseOnSurface: "#2C2834",
  },
  light: {
    primary: "#C0281F",
    onPrimary: "#FFFFFF",
    primaryContainer: "#FFDAD5",
    onPrimaryContainer: "#410001",
    inversePrimary: "#FFB4A9",
    surfaceTint: "#C0281F",
    secondaryContainer: "#F2DEE1",
    onSecondaryContainer: "#3A2A2E",
    background: "#FBF8FC",
    onBackground: "#1C1A21",
    surface: "#FBF8FC",
    onSurface: "#1C1A21",
    surfaceVariant: "#E6E1EC",
    onSurfaceVariant: "#4A4553",
    surfaceDim: "#DCD8DF",
    surfaceBright: "#FBF8FC",
    surfaceContainerLowest: "#FFFFFF",
    surfaceContainerLow: "#F5F2F7",
    surfaceContainer: "#EFECF2",
    surfaceContainerHigh: "#E9E6EC",
    surfaceContainerHighest: "#E3E0E7",
    outline: "#7B7585",
    outlineVariant: "#CBC5D3",
    inverseSurface: "#312F36",
    inverseOnSurface: "#F3EFF5",
  },
};

/** Accent choices in Settings. `cinq` is the shipped brand theme above. */
export const ACCENTS = [
  { id: "cinq", label: "Cinq", seed: BRAND_SEED },
  { id: "amber", label: t("settings.amber"), seed: "#E8932A" },
  { id: "lime", label: t("settings.lime"), seed: "#8DB33A" },
  { id: "teal", label: t("settings.teal"), seed: "#1E9E8A" },
  { id: "blue", label: t("settings.blue"), seed: "#2F6FD6" },
  { id: "violet", label: t("settings.violet"), seed: "#7E57C2" },
] as const;

export type AccentId = (typeof ACCENTS)[number]["id"];

export function accentById(id: AccentId) {
  return ACCENTS.find((accent) => accent.id === id) ?? ACCENTS[0];
}
