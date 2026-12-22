import { MD3DarkTheme, MD3LightTheme, type MD3Theme } from "react-native-paper";
import type { AppPalette } from "./palette-types";

/**
 * react-native-paper only remains for the auth forms. Theme it from the same
 * Material 3 palette so it follows the wallpaper like everything else.
 */
export function createPaperTheme(colors: AppPalette, isDark: boolean): MD3Theme {
  const base = isDark ? MD3DarkTheme : MD3LightTheme;
  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      onPrimary: colors.onPrimary,
      primaryContainer: colors.primaryContainer,
      onPrimaryContainer: colors.onPrimaryContainer,
      secondary: colors.secondary,
      onSecondary: colors.onSecondary,
      secondaryContainer: colors.secondaryContainer,
      onSecondaryContainer: colors.onSecondaryContainer,
      tertiary: colors.tertiary,
      onTertiary: colors.onTertiary,
      tertiaryContainer: colors.tertiaryContainer,
      onTertiaryContainer: colors.onTertiaryContainer,
      error: colors.error,
      onError: colors.onError,
      errorContainer: colors.errorContainer,
      onErrorContainer: colors.onErrorContainer,
      background: colors.background,
      onBackground: colors.onBackground,
      surface: colors.surface,
      onSurface: colors.onSurface,
      surfaceVariant: colors.surfaceVariant,
      onSurfaceVariant: colors.onSurfaceVariant,
      outline: colors.outline,
      outlineVariant: colors.outlineVariant,
      inverseSurface: colors.inverseSurface,
      inverseOnSurface: colors.inverseOnSurface,
      inversePrimary: colors.inversePrimary,
      scrim: colors.scrim,
      surfaceDisabled: `${colors.onSurface.slice(0, 7)}1F`,
      onSurfaceDisabled: `${colors.onSurface.slice(0, 7)}61`,
      backdrop: `${colors.scrim.slice(0, 7)}66`,
      elevation: {
        level0: "transparent",
        level1: colors.surfaceContainerLow,
        level2: colors.surfaceContainer,
        level3: colors.surfaceContainerHigh,
        level4: colors.surfaceContainerHigh,
        level5: colors.surfaceContainerHighest,
      },
    },
  };
}
