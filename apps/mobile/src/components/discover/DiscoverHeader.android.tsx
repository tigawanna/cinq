import { AppHost } from "@/components/shared/ui/AppHost";
import {
  DropdownMenu,
  DropdownMenuItem,
  FilterChip,
  Icon,
  IconButton,
  Row,
  Text,
  TextField,
  type TextFieldRef,
} from "@expo/ui/jetpack-compose";
import { background, clip, fillMaxWidth, horizontalScroll, Shapes, weight } from "@expo/ui/jetpack-compose/modifiers";
import { useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { composeIcons } from "@/components/shared/icons/app-icons";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { MediaTypeTabs } from "@/components/shared/ui/MediaTypeTabs";
import type { AccountMenuState, DiscoverHeaderProps } from "./DiscoverHeader.types";
import { FilterButton } from "./FilterButton";

function AccountMenu({ account }: { account: AccountMenuState }) {
  const { colors } = useAppTheme();
  const [expanded, setExpanded] = useState(false);
  const close = () => setExpanded(false);
  const name = account.user?.displayName || account.user?.email || "Signed in";

  return (
    <DropdownMenu expanded={expanded} onDismissRequest={close} color={colors.surfaceContainer}>
      <DropdownMenu.Trigger>
        <IconButton onClick={() => setExpanded(true)}>
          <Icon source={composeIcons.account_circle} size={26} contentDescription="Account" />
        </IconButton>
      </DropdownMenu.Trigger>
      <DropdownMenu.Items>
        {account.user ? (
          <>
            <DropdownMenuItem enabled={false}>
              <DropdownMenuItem.LeadingIcon>
                <Icon source={composeIcons.account_circle} size={20} />
              </DropdownMenuItem.LeadingIcon>
              <DropdownMenuItem.Text>
                <Text color={colors.onSurface}>{name}</Text>
              </DropdownMenuItem.Text>
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                close();
                account.onSignOut();
              }}
            >
              <DropdownMenuItem.LeadingIcon>
                <Icon source={composeIcons.logout} size={20} />
              </DropdownMenuItem.LeadingIcon>
              <DropdownMenuItem.Text>
                <Text>Sign out</Text>
              </DropdownMenuItem.Text>
            </DropdownMenuItem>
          </>
        ) : (
          <DropdownMenuItem
            enabled={account.available}
            onClick={() => {
              close();
              account.onSignIn();
            }}
          >
            <DropdownMenuItem.LeadingIcon>
              <Icon source={composeIcons.login} size={20} />
            </DropdownMenuItem.LeadingIcon>
            <DropdownMenuItem.Text>
              <Text>{account.available ? "Sign in" : "Sign in unavailable in this build"}</Text>
            </DropdownMenuItem.Text>
          </DropdownMenuItem>
        )}
      </DropdownMenu.Items>
    </DropdownMenu>
  );
}

/**
 * Discover chrome: a Compose pill search bar carrying the screen actions, the
 * RN Movies/Shows switch with the filters button beside it, then Compose sort
 * chips.
 */
export function DiscoverHeader(props: DiscoverHeaderProps) {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const searchRef = useRef<TextFieldRef>(null);
  const placeholder = props.mediaType === "movie" ? "Search movies" : "Search shows";

  const clearSearch = () => {
    void searchRef.current?.clear();
    props.onQueryChange("");
  };

  return (
    <View style={[styles.container, { paddingTop: top + 8, backgroundColor: colors.surface }]}>
      <AppHost matchContents={{ vertical: true }} style={{ width: "100%" }}>
        <Row
          modifiers={[fillMaxWidth(), clip(Shapes.RoundedCorner(28)), background(colors.surfaceContainerHigh)]}
          verticalAlignment="center"
        >
          <TextField
            ref={searchRef}
            singleLine
            onValueChange={props.onQueryChange}
            keyboardOptions={{ imeAction: "search", capitalization: "none" }}
            colors={{
              focusedContainerColor: "transparent",
              unfocusedContainerColor: "transparent",
              focusedIndicatorColor: "transparent",
              unfocusedIndicatorColor: "transparent",
            }}
            modifiers={[weight(1)]}
          >
            <TextField.Placeholder>
              <Text color={colors.onSurfaceVariant}>{placeholder}</Text>
            </TextField.Placeholder>
            <TextField.LeadingIcon>
              <Icon source={composeIcons.search} size={24} tint={colors.onSurfaceVariant} />
            </TextField.LeadingIcon>
          </TextField>
          {props.query ? (
            <IconButton onClick={clearSearch}>
              <Icon source={composeIcons.close} size={22} contentDescription="Clear search" />
            </IconButton>
          ) : (
            <IconButton onClick={props.onToggleOrientation}>
              <Icon
                source={props.orientation === "grid" ? composeIcons.view_list : composeIcons.view_module}
                size={24}
                contentDescription={props.orientation === "grid" ? "Show as list" : "Show as grid"}
              />
            </IconButton>
          )}
          <AccountMenu account={props.account} />
        </Row>
      </AppHost>

      <View style={styles.switchRow}>
        <MediaTypeTabs value={props.mediaType} onChange={props.onMediaTypeChange} />
        {props.searching ? null : <FilterButton count={props.filterCount} onPress={props.onOpenFilters} />}
      </View>

      {props.searching ? null : (
        <AppHost matchContents={{ vertical: true }} style={{ width: "100%" }}>
          <Row modifiers={[fillMaxWidth(), horizontalScroll()]} horizontalArrangement={{ spacedBy: 8 }}>
            {props.sortOptions.map((option) => (
              <FilterChip
                key={option.value}
                selected={props.sortBy === option.value}
                onClick={() => props.onSortChange(option.value)}
              >
                <FilterChip.Label>
                  <Text>{option.label}</Text>
                </FilterChip.Label>
              </FilterChip>
            ))}
          </Row>
        </AppHost>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 16, paddingBottom: 8, gap: 14 },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});
