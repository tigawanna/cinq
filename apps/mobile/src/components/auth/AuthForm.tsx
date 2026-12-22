import { zodResolver } from "@hookform/resolvers/zod";
import { Link, useRouter } from "expo-router";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { Button, HelperText, Text, TextInput } from "react-native-paper";
import { z } from "zod";
import {
  describeAuthError,
  signInWithEmail,
  signUpWithEmail,
} from "@/data-access-layer/auth/auth-api";
import { useAuthUser } from "@/data-access-layer/auth/use-auth-user";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

const signInSchema = z.object({
  email: z.email("Enter a valid email"),
  password: z.string().min(6, "At least 6 characters"),
});

const signUpSchema = signInSchema.extend({
  displayName: z.string().trim().max(60).optional(),
});

type SignUpValues = z.infer<typeof signUpSchema>;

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
  const [showPassword, setShowPassword] = useState(false);
  const isSignUp = mode === "signup";

  const form = useForm<SignUpValues>({
    resolver: zodResolver(isSignUp ? signUpSchema : signInSchema),
    defaultValues: { email: "", password: "", displayName: "" },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setSubmitError(null);
    try {
      if (isSignUp) {
        await signUpWithEmail(values);
      } else {
        await signInWithEmail(values.email, values.password);
      }
      if (router.canGoBack()) router.back();
      else router.replace("/");
    } catch (error) {
      setSubmitError(describeAuthError(error));
    }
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
            <Controller
              control={form.control}
              name="displayName"
              render={({ field }) => (
                <TextInput
                  mode="outlined"
                  label="Name (optional)"
                  value={field.value ?? ""}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  autoComplete="name"
                />
              )}
            />
          ) : null}
          <Controller
            control={form.control}
            name="email"
            render={({ field, fieldState }) => (
              <View>
                <TextInput
                  mode="outlined"
                  label="Email"
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  error={!!fieldState.error}
                />
                <HelperText type="error" visible={!!fieldState.error}>
                  {fieldState.error?.message}
                </HelperText>
              </View>
            )}
          />
          <Controller
            control={form.control}
            name="password"
            render={({ field, fieldState }) => (
              <View>
                <TextInput
                  mode="outlined"
                  label="Password"
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  secureTextEntry={!showPassword}
                  autoComplete={isSignUp ? "new-password" : "current-password"}
                  error={!!fieldState.error}
                  right={
                    <TextInput.Icon
                      icon={showPassword ? "eye-off" : "eye"}
                      onPress={() => setShowPassword((v) => !v)}
                    />
                  }
                />
                <HelperText type="error" visible={!!fieldState.error}>
                  {fieldState.error?.message}
                </HelperText>
              </View>
            )}
          />
        </View>

        {submitError ? (
          <HelperText type="error" visible>
            {submitError}
          </HelperText>
        ) : null}

        <Button
          mode="contained"
          onPress={() => void onSubmit()}
          loading={form.formState.isSubmitting}
          disabled={!available || form.formState.isSubmitting}
          contentStyle={styles.buttonContent}
        >
          {isSignUp ? "Create account" : "Sign in"}
        </Button>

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
  fields: { gap: 4, marginTop: 12 },
  buttonContent: { height: 48 },
});
