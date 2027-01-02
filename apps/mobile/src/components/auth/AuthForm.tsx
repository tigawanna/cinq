import { revalidateLogic } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { Button, HelperText, Text } from "react-native-paper";
import { z } from "zod";
import {
  describeAuthError,
  sendPasswordReset,
  signInWithEmail,
  signUpWithEmail,
} from "@/data-access-layer/auth/auth-api";
import { useAuthUser } from "@/data-access-layer/auth/use-auth-user";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { contentWidth } from "@/hooks/use-window-size";
import { useAppForm } from "@/lib/tanstack/form";
import { t } from "@/locales/text";

const emailSchema = z.email(t("auth.enterAValidEmail"));

const authSchema = z.object({
  email: emailSchema,
  password: z.string().min(6, t("auth.atLeast6Characters")),
  /** Sign-up only; stays empty when signing in. */
  displayName: z.string().trim().max(60, t("auth.atMost60Characters")),
});

/**
 * Email/password auth against Firebase. react-native-paper is kept here only, themed from the Material 3
 * palette.
 */
export function AuthForm({ mode }: { mode: "signin" | "signup" }) {
  const { colors } = useAppTheme();
  const router = useRouter();
  const { available } = useAuthUser();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const isSignUp = mode === "signup";
  const resetting = useMutation({
    mutationFn: sendPasswordReset,
    onMutate: () => setSubmitError(null),
    onError: (error) => setSubmitError(describeAuthError(error)),
  });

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
        // Shows the account, on a fresh start of all screens.
        router.back();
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
      <ScrollView contentContainerStyle={[contentWidth.form, styles.content]} keyboardShouldPersistTaps="handled">
        <Text variant="headlineMedium" style={{ color: colors.onSurface }}>
          {isSignUp ? t("auth.createYourAccount") : t("auth.welcomeBack")}
        </Text>
        <Text variant="bodyMedium" style={{ color: colors.onSurfaceVariant }}>
          {isSignUp
            ? t("auth.signUpHint")
            : t("auth.signInHint")}
        </Text>

        {!available ? (
          <HelperText type="error" visible>
            {t("auth.notConfigured")}
          </HelperText>
        ) : null}

        <View style={styles.fields}>
          {isSignUp ? (
            <form.AppField name="displayName">
              {(field) => <field.TextField label={t("auth.nameOptional")} autoComplete="name" />}
            </form.AppField>
          ) : null}
          <form.AppField name="email">{(field) => <field.EmailField />}</form.AppField>
          <form.AppField name="password">
            {(field) => (
              <field.PasswordField autoComplete={isSignUp ? "new-password" : "current-password"} />
            )}
          </form.AppField>
        </View>

        {resetting.isSuccess ? (
          <HelperText type="info" visible>
            {t("auth.resetSent", { email: resetting.variables.trim() })}
          </HelperText>
        ) : null}
        {submitError ? (
          <HelperText type="error" visible>
            {submitError}
          </HelperText>
        ) : null}

        <form.AppForm>
          <form.SubmitButton label={isSignUp ? t("auth.createAccount") : t("common.signIn")} disabled={!available} />
        </form.AppForm>

        {isSignUp ? null : (
          <Button
            mode="text"
            disabled={!available || resetting.isPending}
            onPress={() => {
              const email = emailSchema.safeParse(form.state.values.email.trim());
              if (email.success) resetting.mutate(email.data);
              else setSubmitError(t("auth.resetNeedsEmail"));
            }}
          >
            {t("auth.forgotPassword")}
          </Button>
        )}

        <Link href={isSignUp ? "/signin" : "/signup"} replace asChild>
          <Button mode="text">
            {isSignUp ? t("auth.haveAccount") : t("auth.newHereCreateAnAccount")}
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
