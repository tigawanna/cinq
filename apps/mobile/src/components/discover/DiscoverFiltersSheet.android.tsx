import { AppHost } from "@/components/shared/ui/AppHost";
import {
  Button,
  Column,
  FilterChip,
  FlowRow,
  Icon,
  LoadingIndicator,
  ModalBottomSheet,
  OutlinedButton,
  Row,
  Text,
  type ModalBottomSheetRef,
} from "@expo/ui/jetpack-compose";
import { fillMaxWidth, padding, verticalScroll, weight } from "@expo/ui/jetpack-compose/modifiers";
import { useRef } from "react";
import { composeIcons } from "@/components/shared/icons/app-icons";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { LANGUAGE_OPTIONS, MIN_VOTE_OPTIONS, SORT_OPTIONS } from "@/store/discover-store";
import { minVotesLabel, type DiscoverFiltersSheetProps } from "./DiscoverFiltersSheet.types";
import { useFilterDraft } from "./use-filter-draft";

function Chip({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <FilterChip selected={selected} onClick={onClick}>
      {selected ? (
        <FilterChip.LeadingIcon>
          <Icon source={composeIcons.check} size={18} />
        </FilterChip.LeadingIcon>
      ) : null}
      <FilterChip.Label>
        <Text>{label}</Text>
      </FilterChip.Label>
    </FilterChip>
  );
}

function SectionTitle({ children }: { children: string }) {
  const { colors } = useAppTheme();
  return (
    <Text color={colors.onSurfaceVariant} style={{ typography: "titleSmall" }}>
      {children}
    </Text>
  );
}

/** Material 3 modal bottom sheet with sort, genre, language and vote filters. */
export function DiscoverFiltersSheet(props: DiscoverFiltersSheetProps) {
  return props.visible ? <FiltersSheetContent {...props} /> : null;
}

function FiltersSheetContent({ type, feed, onApply, onDismiss }: DiscoverFiltersSheetProps) {
  const { colors } = useAppTheme();
  const sheetRef = useRef<ModalBottomSheetRef>(null);
  const { draft, genres, selectedGenres, setSort, toggleGenre, setLanguage, setMinVotes, reset } =
    useFilterDraft(type, feed);

  const apply = async () => {
    onApply(draft);
    await sheetRef.current?.hide();
    onDismiss();
  };

  const flowSpacing = { spacedBy: 8 } as const;

  return (
    <AppHost matchContents>
      <ModalBottomSheet
        ref={sheetRef}
        onDismissRequest={onDismiss}
        containerColor={colors.surfaceContainerLow}
      >
        <Column
          modifiers={[fillMaxWidth(), verticalScroll(), padding(24, 0, 24, 24)]}
          verticalArrangement={{ spacedBy: 16 }}
        >
          <Text color={colors.onSurface} style={{ typography: "headlineSmall" }}>
            {type === "movie" ? "Filter movies" : "Filter shows"}
          </Text>

          <SectionTitle>Sort by</SectionTitle>
          <FlowRow horizontalArrangement={flowSpacing} verticalArrangement={flowSpacing}>
            {SORT_OPTIONS[type].map((option) => (
              <Chip
                key={option.value}
                label={option.label}
                selected={draft.sort_by === option.value}
                onClick={() => setSort(option.value)}
              />
            ))}
          </FlowRow>

          <SectionTitle>Genres</SectionTitle>
          {genres.isPending ? (
            <LoadingIndicator color={colors.primary} />
          ) : genres.isError ? (
            <Text color={colors.error}>Couldn&apos;t load genres.</Text>
          ) : (
            <FlowRow horizontalArrangement={flowSpacing} verticalArrangement={flowSpacing}>
              {(genres.data ?? []).map((genre) => (
                <Chip
                  key={genre.id}
                  label={genre.name}
                  selected={selectedGenres.includes(genre.id)}
                  onClick={() => toggleGenre(genre.id)}
                />
              ))}
            </FlowRow>
          )}

          <SectionTitle>Original language</SectionTitle>
          <FlowRow horizontalArrangement={flowSpacing} verticalArrangement={flowSpacing}>
            {LANGUAGE_OPTIONS.map((lang) => (
              <Chip
                key={lang.value}
                label={lang.label}
                selected={draft.with_original_language === lang.value}
                onClick={() => setLanguage(lang.value)}
              />
            ))}
          </FlowRow>

          <SectionTitle>Minimum votes</SectionTitle>
          <FlowRow horizontalArrangement={flowSpacing} verticalArrangement={flowSpacing}>
            {MIN_VOTE_OPTIONS.map((votes) => (
              <Chip
                key={votes}
                label={minVotesLabel(votes)}
                selected={draft.vote_count_gte === votes}
                onClick={() => setMinVotes(votes)}
              />
            ))}
          </FlowRow>

          <Row modifiers={[fillMaxWidth(), padding(0, 8, 0, 0)]} horizontalArrangement={{ spacedBy: 12 }}>
            <OutlinedButton onClick={reset} modifiers={[weight(1)]}>
              <Text>Reset</Text>
            </OutlinedButton>
            <Button onClick={() => void apply()} modifiers={[weight(1)]}>
              <Text>Show results</Text>
            </Button>
          </Row>
        </Column>
      </ModalBottomSheet>
    </AppHost>
  );
}
