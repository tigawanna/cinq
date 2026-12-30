import {
  Column,
  FilterChip,
  Icon,
  LoadingIndicator,
  ModalBottomSheet,
  Row,
  Text,
  TextButton,
} from "@expo/ui/jetpack-compose";
import {
  fillMaxWidth,
  height,
  horizontalScroll,
  padding,
  verticalScroll,
  weight,
} from "@expo/ui/jetpack-compose/modifiers";
import { composeIcons } from "@/components/shared/icons/app-icons";
import { AppHost } from "@/components/shared/ui/AppHost";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { t } from "@/locales/text";
import { toRows, type FilterOption, type FilterSection, type FilterSheetProps } from "./FilterSheet.types";

function Chip({ label, selected, onPress }: FilterOption) {
  const { colors } = useAppTheme();
  return (
    <FilterChip
      selected={selected}
      onClick={onPress}
      colors={{
        containerColor: colors.surfaceContainerHigh,
        labelColor: colors.onSurface,
        selectedContainerColor: colors.primary,
        selectedLabelColor: colors.onPrimary,
        selectedLeadingIconColor: colors.onPrimary,
      }}
      border={{ width: 0, color: "transparent" }}
    >
      {selected ? (
        <FilterChip.LeadingIcon>
          <Icon source={composeIcons.check} size={18} tint={colors.onPrimary} />
        </FilterChip.LeadingIcon>
      ) : null}
      <FilterChip.Label>
        <Text>{label}</Text>
      </FilterChip.Label>
    </FilterChip>
  );
}

function Options({ section }: { section: FilterSection }) {
  const { colors } = useAppTheme();
  if (section.state) {
    return (
      // As high as the chips, so the sheet doesn't jump when they come in.
      <Column modifiers={[height(section.inTwoRows ? 96 : 48)]} verticalArrangement="center">
        {section.state === "loading" ? (
          <LoadingIndicator color={colors.primary} />
        ) : (
          <Text color={colors.error}>{t("filters.couldntLoadThese")}</Text>
        )}
      </Column>
    );
  }
  return (
    <>
      {toRows(section).map((row, index) => (
        <Row key={index} horizontalArrangement={{ spacedBy: 8 }}>
          {row.map(({ key, ...option }) => (
            <Chip key={key} {...option} />
          ))}
        </Row>
      ))}
    </>
  );
}

/**
 * The bottom sheet for every filter in the app. Mount it to open it. What is behind it follows
 * every tap, so there is nothing to confirm. Chips scroll sideways, so all filters are in view.
 */
export function FilterSheet({ title, sections, canReset, onReset, onDismiss }: FilterSheetProps) {
  const { colors } = useAppTheme();
  return (
    <AppHost matchContents>
      {/* Not half open first: everything fits, and Back then closes it at once. */}
      <ModalBottomSheet skipPartiallyExpanded onDismissRequest={onDismiss} containerColor={colors.surfaceContainerLow}>
        <Column
          modifiers={[fillMaxWidth(), verticalScroll(), padding(0, 0, 0, 16)]}
          verticalArrangement={{ spacedBy: 8 }}
        >
          <Row modifiers={[fillMaxWidth(), padding(24, 0, 12, 0)]} verticalAlignment="center">
            <Text color={colors.onSurface} style={{ typography: "titleLarge" }} modifiers={[weight(1)]}>
              {title}
            </Text>
            <TextButton onClick={onReset} enabled={canReset} colors={{ contentColor: colors.primary }}>
              <Text>{t("filters.reset")}</Text>
            </TextButton>
          </Row>
          {sections.map((section) => (
            <Column key={section.title} modifiers={[fillMaxWidth()]}>
              <Text
                color={colors.onSurfaceVariant}
                style={{ typography: "titleSmall" }}
                modifiers={[padding(24, 0, 24, 0)]}
              >
                {section.title}
              </Text>
              <Column modifiers={[horizontalScroll(), padding(24, 0, 24, 0)]}>
                <Options section={section} />
              </Column>
            </Column>
          ))}
        </Column>
      </ModalBottomSheet>
    </AppHost>
  );
}
