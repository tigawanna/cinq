import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import { Appearance, AppState, useColorScheme } from "react-native";
import { DEFAULT_SETTINGS, type Settings } from "@/data-access-layer/library/settings/settings-rows";
import { accentById, BRAND_OVERRIDES, BRAND_SEED } from "./brand";
import { isDynamicPalette, readMaterialPalette, supportsSeedPalettes } from "./material-palette";
import type { AppPalette, ColorSchemeName, HostThemeProps, PaletteSource } from "./palette-types";

export type { AppPalette, ColorSchemeName, HostThemeProps } from "./palette-types";

export interface AppTheme {
  colors: AppPalette;
  scheme: ColorSchemeName;
  isDark: boolean;
  /** True when the palette currently follows the wallpaper (Material You). */
  isDynamic: boolean;
  /** Spread onto every Expo UI `<Host>` so Compose matches the RN palette. */
  host: HostThemeProps;
}

function paletteSource(scheme: ColorSchemeName, dynamicColor: boolean, accentId: Parameters<typeof accentById>[0]): PaletteSource {
  if (dynamicColor && isDynamicPalette) return { kind: "dynamic" };
  const accent = supportsSeedPalettes ? accentById(accentId) : accentById("cinq");
  if (accent.seed === BRAND_SEED) return { kind: "seed", seed: BRAND_SEED, overrides: BRAND_OVERRIDES[scheme] };
  return { kind: "seed", seed: accent.seed };
}

/** The part of the settings that decides how the app looks. */
export type Look = Pick<Settings, "appearance" | "dynamicColor" | "accent">;

function useResolvedTheme({ appearance, dynamicColor, accent }: Look): AppTheme {
  const [foregroundCount, setForegroundCount] = useState(0);

  // Forcing light/dark at the native level keeps system UI (keyboard, dialogs)
  // and `useColorScheme()` in step with the choice.
  useEffect(() => {
    Appearance.setColorScheme(appearance === "system" ? "unspecified" : appearance);
  }, [appearance]);
  const scheme: ColorSchemeName = useColorScheme() === "dark" ? "dark" : "light";

  useEffect(() => {
    if (!isDynamicPalette) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setForegroundCount((n) => n + 1);
    });
    return () => sub.remove();
  }, []);

  return useMemo(
    () => {
      const source = paletteSource(scheme, dynamicColor, accent);
      const host: HostThemeProps =
        source.kind === "dynamic"
          ? { colorScheme: scheme }
          : { colorScheme: scheme, seedColor: source.seed, colorOverrides: source.overrides };
      return {
        colors: readMaterialPalette(scheme, source),
        scheme,
        isDark: scheme === "dark",
        isDynamic: source.kind === "dynamic",
        host,
      };
    },
    // foregroundCount only forces a re-read of the wallpaper palette.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scheme, dynamicColor, accent, foregroundCount],
  );
}

const AppThemeContext = createContext<AppTheme | null>(null);
const SetLookContext = createContext<((look: Look) => void) | null>(null);

/**
 * Resolves the Material 3 palette once for the whole tree, from the theme
 * settings: wallpaper colours (Android 12+) when enabled, otherwise the
 * chosen accent seed, with the Cinq brand theme as the default. The same
 * source is handed to every Compose `<Host>` (see `host`), so RN views and
 * Compose chrome always match. The wallpaper palette is re-read when the app
 * returns to the foreground.
 *
 * The settings are in the library, which opens below this. Until `useApplyLook` hands them over, the
 * startup screen covers everything.
 */
export function AppThemeProvider({ children }: { children: ReactNode }) {
  const [look, setLook] = useState<Look>(DEFAULT_SETTINGS);
  const theme = useResolvedTheme(look);
  return (
    <SetLookContext value={setLook}>
      <AppThemeContext value={theme}>{children}</AppThemeContext>
    </SetLookContext>
  );
}

/** Makes the whole app look like this, before anything is drawn. */
export function useApplyLook(look: Look) {
  const setLook = useContext(SetLookContext);
  useLayoutEffect(() => setLook?.(look), [setLook, look]);
}

/** The one theme hook for RN code (and for colours passed into Compose). */
export function useAppTheme(): AppTheme {
  const theme = useContext(AppThemeContext);
  if (!theme) throw new Error("useAppTheme must be used inside <AppThemeProvider>");
  return theme;
}

/** Adds an alpha channel to a `#RRGGBB` / `#RRGGBBAA` colour. */
export function withAlpha(color: string, alpha: number): string {
  const rgb = color.replace("#", "").slice(0, 6);
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, "0");
  return `#${rgb}${a}`;
}
