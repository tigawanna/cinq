import { useState } from "react";
import { View } from "react-native";
import { HelperText, TextInput, type TextInputProps } from "react-native-paper";
import { t } from "@/locales/text";
import { useFieldContext } from "./form-context";

type FieldProps = Omit<TextInputProps, "value" | "onChangeText" | "onBlur" | "error" | "mode">;

/** Text input bound to the surrounding `form.AppField`, with its validation error below. */
export function TextField(props: FieldProps) {
  const field = useFieldContext<string>();
  const error = field.state.meta.errors.find(Boolean) as { message?: string } | string | undefined;
  const message = typeof error === "string" ? error : error?.message;
  return (
    <View>
      <TextInput
        mode="outlined"
        {...props}
        value={field.state.value}
        onChangeText={field.handleChange}
        onBlur={field.handleBlur}
        error={!!message}
      />
      {message ? (
        <HelperText type="error" visible>
          {message}
        </HelperText>
      ) : null}
    </View>
  );
}

export function EmailField(props: FieldProps) {
  return (
    <TextField
      label={t("auth.email")}
      autoCapitalize="none"
      autoComplete="email"
      keyboardType="email-address"
      {...props}
    />
  );
}

/** Hidden text with a show/hide button. Also used for API keys. */
export function PasswordField(props: FieldProps) {
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      label={t("auth.password")}
      autoCapitalize="none"
      autoCorrect={false}
      {...props}
      secureTextEntry={!visible}
      right={
        <TextInput.Icon
          icon={visible ? "eye-off" : "eye"}
          accessibilityLabel={visible ? t("auth.hide") : t("auth.show")}
          onPress={() => setVisible((v) => !v)}
        />
      }
    />
  );
}
