import { AppHost } from "@/components/shared/ui/AppHost";
import { FlowRow, SuggestionChip, Text } from "@expo/ui/jetpack-compose";
import type { GenreChipsProps } from "./GenreChips.types";

export function GenreChips({ genres }: GenreChipsProps) {
  if (genres.length === 0) return null;
  return (
    <AppHost matchContents={{ vertical: true }} style={{ width: "100%" }}>
      <FlowRow horizontalArrangement={{ spacedBy: 8 }} verticalArrangement={{ spacedBy: 4 }}>
        {genres.map((genre) => (
          <SuggestionChip key={genre.id}>
            <SuggestionChip.Label>
              <Text>{genre.name}</Text>
            </SuggestionChip.Label>
          </SuggestionChip>
        ))}
      </FlowRow>
    </AppHost>
  );
}
