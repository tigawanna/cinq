import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { useWindowSize } from "@/hooks/use-window-size";
import { ExpandingSwitch } from "@/components/shared/ui/ExpandingSwitch";
import { DISCOVER_TABS, SEARCH_PLACEHOLDER, type DiscoverHeaderProps } from "./DiscoverHeader.types";
import { FilterButton } from "@/components/shared/ui/FilterButton";
import { t } from "@/locales/text";

/** iOS/web fallback for the Compose Discover header. Functional, not fancy. */
export function DiscoverHeader(props: DiscoverHeaderProps) {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  // Beside each other, also because a phone on its side has little height.
  const { isMedium } = useWindowSize();
  const [menuOpen, setMenuOpen] = useState(false);
  const { account } = props;

  return (
    <View style={[styles.container, { paddingTop: top + 8, backgroundColor: colors.surface }]}>
      <View style={[styles.bar, isMedium && styles.oneRow]}>
        <View style={[styles.search, isMedium && styles.searchBeside, { backgroundColor: colors.surfaceContainerHigh }]}>
          <AppIcon name="search" color={colors.onSurfaceVariant} />
          <TextInput
            value={props.query}
            onChangeText={props.onQueryChange}
            placeholder={SEARCH_PLACEHOLDER[props.tab]}
            placeholderTextColor={colors.onSurfaceVariant}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
            style={[styles.searchInput, { color: colors.onSurface }]}
          />
          {props.query ? (
            <Pressable onPress={props.onQueryClear} hitSlop={8} style={styles.iconButton}>
              <AppIcon name="close" size={22} color={colors.onSurfaceVariant} />
            </Pressable>
          ) : (
            <Pressable onPress={props.onToggleOrientation} hitSlop={8} style={styles.iconButton}>
              <AppIcon
                name={props.orientation === "grid" ? "view_list" : "view_module"}
                color={colors.onSurfaceVariant}
              />
            </Pressable>
          )}
          <Pressable onPress={() => setMenuOpen(true)} hitSlop={8} style={styles.iconButton}>
            <AppIcon name="account_circle" size={26} color={colors.onSurfaceVariant} />
          </Pressable>
        </View>

        <View style={styles.switchRow}>
          <ExpandingSwitch options={DISCOVER_TABS} value={props.tab} onChange={props.onTabChange} />
          {props.canFilter ? <FilterButton count={props.filterCount} onPress={props.onOpenFilters} /> : null}
        </View>
      </View>

      {props.summary}

      <Modal transparent visible={menuOpen} animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuOpen(false)}>
          <View style={[styles.menu, { top: top + 64, backgroundColor: colors.surfaceContainer }]}>
            {account.user ? (
              <>
                <Text style={[styles.menuItem, { color: colors.onSurfaceVariant }]}>
                  {account.user.displayName || account.user.email || t("discover.signedIn")}
                </Text>
                <Pressable
                  onPress={() => {
                    setMenuOpen(false);
                    account.onSignOut();
                  }}
                >
                  <Text style={[styles.menuItem, { color: colors.onSurface }]}>{t("common.signOut")}</Text>
                </Pressable>
              </>
            ) : (
              <Pressable
                disabled={!account.available}
                onPress={() => {
                  setMenuOpen(false);
                  account.onSignIn();
                }}
              >
                <Text style={[styles.menuItem, { color: colors.onSurface }]}>
                  {account.available ? t("common.signIn") : t("discover.signInUnavailable")}
                </Text>
              </Pressable>
            )}
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 16, paddingBottom: 8, gap: 14 },
  bar: { gap: 14 },
  oneRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  searchBeside: { flex: 1, maxWidth: 720 },
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  iconButton: { padding: 6 },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 56,
    borderRadius: 28,
    paddingLeft: 16,
    paddingRight: 6,
  },
  searchInput: { flex: 1, fontSize: 16 },
  menuBackdrop: { flex: 1 },
  menu: { position: "absolute", right: 12, minWidth: 200, borderRadius: 12, paddingVertical: 8 },
  menuItem: { paddingHorizontal: 16, paddingVertical: 12, fontSize: 15 },
});
