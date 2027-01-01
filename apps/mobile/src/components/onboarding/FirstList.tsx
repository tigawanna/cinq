import { revalidateLogic } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { z } from "zod";
import { MAX_LIST_NAME } from "@/data-access-layer/library/lists";
import { useLibraryDb } from "@/data-access-layer/library/provider";
import { createWatchlistMutation } from "@/data-access-layer/library/watchlist-queries";
import { useAppTheme, withAlpha } from "@/hooks/theme/use-app-theme";
import { useAppForm } from "@/lib/tanstack/form";
import { t } from "@/locales/text";

const nameSchema = z.object({ name: z.string().trim().min(1, t("lists.giveTheListAName")).max(MAX_LIST_NAME) });

const IDEAS = [t("lists.watchlist"), t("onboarding.ideaWeekend"), t("onboarding.ideaMovieNight")];

/** The form of the step that makes the first list. Its button is at the bottom of the page, so it is apart from the fields. */
export function useFirstListForm(onCreated: () => void) {
  const { mutateAsync: create, isError } = useMutation(createWatchlistMutation(useLibraryDb()));
  const form = useAppForm({
    defaultValues: { name: "" },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: nameSchema },
    onSubmit: async ({ value }) => {
      try {
        await create({ name: value.name.trim() });
        onCreated();
      } catch {
        // `isError` says so below the field.
      }
    },
  });
  return { form, isError };
}

export function FirstListFields({ form, isError }: ReturnType<typeof useFirstListForm>) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.fields}>
      <form.AppField name="name">
        {(field) => (
          <>
            <field.TextField
              label={t("lists.name")}
              maxLength={MAX_LIST_NAME}
              autoCapitalize="sentences"
              returnKeyType="done"
              onSubmitEditing={() => void form.handleSubmit()}
            />
            <View style={styles.ideas}>
              {IDEAS.map((idea) => (
                <Pressable
                  key={idea}
                  onPress={() => field.handleChange(idea)}
                  accessibilityRole="button"
                  android_ripple={{ color: withAlpha(colors.onSurface, 0.12) }}
                  style={[styles.idea, { backgroundColor: colors.surfaceContainerHigh }]}
                >
                  <Text style={[styles.ideaText, { color: colors.onSurface }]}>{idea}</Text>
                </Pressable>
              ))}
            </View>
          </>
        )}
      </form.AppField>
      {isError ? (
        <Text accessibilityLiveRegion="polite" style={[styles.error, { color: colors.error }]}>
          {t("lists.couldntSave")}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fields: { gap: 12 },
  ideas: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  idea: { minHeight: 40, justifyContent: "center", borderRadius: 20, paddingHorizontal: 16, overflow: "hidden" },
  ideaText: { fontSize: 14, fontWeight: "600" },
  error: { fontSize: 13 },
});
