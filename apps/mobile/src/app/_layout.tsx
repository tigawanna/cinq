import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect, useMemo } from "react";
import { PaperProvider } from "react-native-paper";
import { createPaperTheme } from "@/hooks/theme/paper-theme";
import { AppThemeProvider, useAppTheme } from "@/hooks/theme/use-app-theme";
import { useAnalyticsScreenTracking } from "@/lib/react-native-firebase/analytics";
import { useRegisterCrashalytics } from "@/lib/react-native-firebase/crashalytics/use-register-crashalytics";
import { TanstackQueryProvider } from "@/lib/tanstack/query/query-provider";

// StartupScreen takes over from the native splash and hides it.
void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  useRegisterCrashalytics();
  useAnalyticsScreenTracking();
  return (
    <AppThemeProvider>
      <ThemedRoot />
    </AppThemeProvider>
  );
}

function ThemedRoot() {
  const { colors, isDark } = useAppTheme();

  const paperTheme = useMemo(() => createPaperTheme(colors, isDark), [colors, isDark]);
  const navigationTheme = useMemo(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.primary,
        background: colors.surface,
        card: colors.surface,
        text: colors.onSurface,
        border: colors.outlineVariant,
        notification: colors.error,
      },
    };
  }, [colors, isDark]);

  useEffect(() => {
    // Root view colour behind screens/transitions, so nothing flashes white in dark mode.
    void SystemUI.setBackgroundColorAsync(colors.surface);
  }, [colors.surface]);

  return (
    <TanstackQueryProvider>
      <ThemeProvider value={navigationTheme}>
        <PaperProvider theme={paperTheme}>
          <StatusBar style={isDark ? "light" : "dark"} />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.surface } }}>
            <Stack.Screen name="(container)" />
          </Stack>
        </PaperProvider>
      </ThemeProvider>
    </TanstackQueryProvider>
  );
}
