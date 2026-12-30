import { AppHost } from "@/components/shared/ui/AppHost";
import {
  DropdownMenu,
  DropdownMenuItem,
  Icon,
  IconButton,
  Row,
  Text,
  TextField,
  type TextFieldRef,
} from "@expo/ui/jetpack-compose";
import { background, clip, fillMaxWidth, Shapes, weight } from "@expo/ui/jetpack-compose/modifiers";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { composeIcons } from "@/components/shared/icons/app-icons";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { ExpandingSwitch } from "@/components/shared/ui/ExpandingSwitch";
import { DISCOVER_TABS, SEARCH_PLACEHOLDER, type AccountMenuState, type DiscoverHeaderProps } from "./DiscoverHeader.types";
import { FilterButton } from "@/components/shared/ui/FilterButton";
import { t } from "@/locales/text";

function AccountMenu({ account }: { account: AccountMenuState }) {
  const { colors } = useAppTheme();
  const [expanded, setExpanded] = useState(false);
  const close = () => setExpanded(false);
  const name = account.user?.displayName || account.user?.email || t("discover.signedIn");

  return (
    <DropdownMenu expanded={expanded} onDismissRequest={close} color={colors.surfaceContainer}>
      <DropdownMenu.Trigger>
        <IconButton onClick={() => setExpanded(true)}>
          <Icon source={composeIcons.account_circle} size={26} contentDescription={t("discover.account")} />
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
                <Text>{t("common.signOut")}</Text>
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
              <Text>{account.available ? t("common.signIn") : t("discover.signInUnavailable")}</Text>
            </DropdownMenuItem.Text>
          </DropdownMenuItem>
        )}
      </DropdownMenu.Items>
    </DropdownMenu>
  );
}

/**
 * Discover chrome: a Compose pill search bar carrying the screen actions, the
 * RN Movies/Shows/Actors switch with the filters button beside it, then a line
 * saying how the feed is sorted and filtered.
 */
export function DiscoverHeader(props: DiscoverHeaderProps) {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const searchRef = useRef<TextFieldRef>(null);

  // The native field keeps its own text, so it has to be told.
  const { queryClears } = props;
  const lastClear = useRef(queryClears);
  useEffect(() => {
    if (lastClear.current === queryClears) return;
    lastClear.current = queryClears;
    void searchRef.current?.clear();
  }, [queryClears]);

  return (
    <View style={[styles.container, { paddingTop: top + 8, backgroundColor: colors.surface }]}>
      <View style={styles.bar}>
        <AppHost matchContents={{ vertical: true }} style={styles.search}>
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
                <Text color={colors.onSurfaceVariant}>{SEARCH_PLACEHOLDER[props.tab]}</Text>
              </TextField.Placeholder>
              <TextField.LeadingIcon>
                <Icon source={composeIcons.search} size={24} tint={colors.onSurfaceVariant} />
              </TextField.LeadingIcon>
            </TextField>
            {props.query ? (
              <IconButton onClick={props.onQueryClear}>
                <Icon source={composeIcons.close} size={22} contentDescription={t("common.clearSearch")} />
              </IconButton>
            ) : (
              <IconButton onClick={props.onToggleOrientation}>
                <Icon
                  source={props.orientation === "grid" ? composeIcons.view_list : composeIcons.view_module}
                  size={24}
                  contentDescription={props.orientation === "grid" ? t("discover.showAsList") : t("discover.showAsGrid")}
                />
              </IconButton>
            )}
            <AccountMenu account={props.account} />
          </Row>
        </AppHost>

        <View style={styles.switchRow}>
          <ExpandingSwitch options={DISCOVER_TABS} value={props.tab} onChange={props.onTabChange} />
          {props.canFilter ? <FilterButton count={props.filterCount} onPress={props.onOpenFilters} /> : null}
        </View>
      </View>

      {props.summary}
    </View>
  );
}

/** Narrower than this it gets a row of its own. */
const SEARCH_WIDTH = 280;

const styles = StyleSheet.create({
  container: { paddingHorizontal: 16, paddingBottom: 8, gap: 14 },
  // Beside each other where both fit, also because a phone on its side has little height. By layout alone, so that
  // it is right at once after a turn.
  bar: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 14 },
  search: { flexGrow: 1000, flexShrink: 1, flexBasis: SEARCH_WIDTH, maxWidth: 960 },
  switchRow: { flexGrow: 1, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
});
