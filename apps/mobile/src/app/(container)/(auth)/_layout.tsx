import { Stack } from "expo-router";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { t } from "@/locales/text";

export default function AuthLayout() {
  const { colors } = useAppTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.onSurface,
        contentStyle: { backgroundColor: colors.surface },
      }}
    >
      <Stack.Screen name="signin" options={{ title: t("common.signIn") }} />
      <Stack.Screen name="signup" options={{ title: t("auth.signUp") }} />
      <Stack.Screen name="other-account" options={{ title: t("account.yourAccount") }} />
    </Stack>
  );
}
