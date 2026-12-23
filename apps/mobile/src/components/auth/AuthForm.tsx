import { revalidateLogic } from "@tanstack/react-form";
import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { Button, HelperText, Text } from "react-native-paper";
import { z } from "zod";
import {
  describeAuthError,
  signInWithEmail,
  signUpWithEmail,
} from "@/data-access-layer/auth/auth-api";
import { useAuthUser } from "@/data-access-layer/auth/use-auth-user";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { useAppForm } from "@/lib/tanstack/form";

const authSchema = z.object({
  email: z.email("Enter a valid email"),
  password: z.string().min(6, "At least 6 characters"),
  /** Sign-up only; stays empty when signing in. */
  displayName: z.string().trim().max(60, "At most 60 characters"),
});

/**
 * Email/password auth against Firebase. The API reads the Firebase ID token,
 * so signing in raises the user's rate limit. react-native-paper is kept here
 * only, themed from the Material 3 palette.
 */
export function AuthForm({ mode }: { mode: "signin" | "signup" }) {
  const { colors } = useAppTheme();
  const router = useRouter();
  const { available } = useAuthUser();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const isSignUp = mode === "signup";

  const form = useAppForm({
    defaultValues: { email: "", password: "", displayName: "" },
    // Validate on submit first, then on every change.
    validationLogic: revalidateLogic(),
    validators: { onDynamic: authSchema },
    onSubmit: async ({ value: { email, password, displayName } }) => {
      setSubmitError(null);
      try {
        if (isSignUp) {
          await signUpWithEmail({ email, password, displayName: displayName.trim() || undefined });
        } else {
          await signInWithEmail(email, password);
        }
        if (router.canGoBack()) router.back();
        else router.replace("/");
      } catch (error) {
        setSubmitError(describeAuthError(error));
      }
    },
  });

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: colors.surface }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text variant="headlineMedium" style={{ color: colors.onSurface }}>
          {isSignUp ? "Create your account" : "Welcome back"}
        </Text>
        <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
          {isSignUp
            ? "Browse without an account, or sign up for a higher request limit."
            : "Sign in for a higher request limit. Browsing works without it too."}
        </Text>

        {!available ? (
          <HelperText type="error" visible>
            Firebase isn&apos;t configured for this build, so sign in is unavailable.
          </HelperText>
        ) : null}

        <View style={styles.fields}>
          {isSignUp ? (
            <form.AppField name="displayName">
              {(field) => <field.TextField label="Name (optional)" autoComplete="name" />}
            </form.AppField>
          ) : null}
          <form.AppField name="email">{(field) => <field.EmailField />}</form.AppField>
          <form.AppField name="password">
            {(field) => (
              <field.PasswordField autoComplete={isSignUp ? "new-password" : "current-password"} />
            )}
          </form.AppField>
        </View>

        {submitError ? (
          <HelperText type="error" visible>
            {submitError}
          </HelperText>
        ) : null}

        <form.AppForm>
          <form.SubmitButton label={isSignUp ? "Create account" : "Sign in"} disabled={!available} />
        </form.AppForm>

        <Link href={isSignUp ? "/signin" : "/signup"} replace asChild>
          <Button mode="text">
            {isSignUp ? "Already have an account? Sign in" : "New here? Create an account"}
          </Button>
        </Link>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: 24, gap: 12, flexGrow: 1, justifyContent: "center" },
  fields: { gap: 12, marginTop: 12 },
});
