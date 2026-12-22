import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import { RNChip } from "@/components/shared/ui/RNChip";
import { useAppTheme } from "@/hooks/theme/use-app-theme";
import { MediaTypeTabs } from "@/components/shared/ui/MediaTypeTabs";
import type { DiscoverHeaderProps } from "./DiscoverHeader.types";
import { FilterButton } from "./FilterButton";

/** iOS/web fallback for the Compose Discover header. Functional, not fancy. */
export function DiscoverHeader(props: DiscoverHeaderProps) {
  const { colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  const { account } = props;

  return (
    <View style={[styles.container, { paddingTop: top + 8, backgroundColor: colors.surface }]}>
      <View style={[styles.search, { backgroundColor: colors.surfaceContainerHigh }]}>
        <AppIcon name="search" color={colors.onSurfaceVariant} />
        <TextInput
          value={props.query}
          onChangeText={props.onQueryChange}
          placeholder={props.mediaType === "movie" ? "Search movies" : "Search shows"}
          placeholderTextColor={colors.onSurfaceVariant}
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          style={[styles.searchInput, { color: colors.onSurface }]}
        />
        {props.query ? (
          <Pressable onPress={() => props.onQueryChange("")} hitSlop={8} style={styles.iconButton}>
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
        <MediaTypeTabs value={props.mediaType} onChange={props.onMediaTypeChange} />
        {props.searching ? null : <FilterButton count={props.filterCount} onPress={props.onOpenFilters} />}
      </View>

      {props.searching ? null : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {props.sortOptions.map((option) => (
            <RNChip
              key={option.value}
              label={option.label}
              selected={props.sortBy === option.value}
              onPress={() => props.onSortChange(option.value)}
            />
          ))}
        </ScrollView>
      )}

      <Modal transparent visible={menuOpen} animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuOpen(false)}>
          <View style={[styles.menu, { top: top + 64, backgroundColor: colors.surfaceContainer }]}>
            {account.user ? (
              <>
                <Text style={[styles.menuItem, { color: colors.onSurfaceVariant }]}>
                  {account.user.displayName || account.user.email || "Signed in"}
                </Text>
                <Pressable
                  onPress={() => {
                    setMenuOpen(false);
                    account.onSignOut();
                  }}
                >
                  <Text style={[styles.menuItem, { color: colors.onSurface }]}>Sign out</Text>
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
                  {account.available ? "Sign in" : "Sign in unavailable in this build"}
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
  switchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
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
  chips: { gap: 8 },
  menuBackdrop: { flex: 1 },
  menu: { position: "absolute", right: 12, minWidth: 200, borderRadius: 12, paddingVertical: 8 },
  menuItem: { paddingHorizontal: 16, paddingVertical: 12, fontSize: 15 },
});
