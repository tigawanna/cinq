import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { AppIcon } from "@/components/shared/icons/AppIcon";
import type { AppIconName } from "@/components/shared/icons/app-icons";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

/** Building blocks shared by the sections of the Settings screen. */

export function Section({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View style={settingsStyles.section}>
      <Text style={[settingsStyles.sectionTitle, { color: colors.onSurfaceVariant }]}>{title}</Text>
      <View style={[settingsStyles.card, { backgroundColor: colors.surfaceContainerLow }]}>{children}</View>
    </View>
  );
}

export function Row({
  icon,
  title,
  subtitle,
  trailing,
  disabled,
}: {
  icon: AppIconName;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  disabled?: boolean;
}) {
  const { colors } = useAppTheme();
  return (
    <View style={[settingsStyles.row, disabled && settingsStyles.disabled]}>
      <View style={[settingsStyles.rowIcon, { backgroundColor: colors.secondaryContainer }]}>
        <AppIcon name={icon} size={20} color={colors.onSecondaryContainer} />
      </View>
      <View style={settingsStyles.rowText}>
        <Text style={[settingsStyles.rowTitle, { color: colors.onSurface }]}>{title}</Text>
        {subtitle ? <Text style={[settingsStyles.rowSubtitle, { color: colors.onSurfaceVariant }]}>{subtitle}</Text> : null}
      </View>
      {trailing}
    </View>
  );
}

export function Divider() {
  const { colors } = useAppTheme();
  return <View style={[settingsStyles.divider, { backgroundColor: colors.outlineVariant }]} />;
}

export const settingsStyles = StyleSheet.create({
  section: { gap: 8 },
  sectionTitle: { fontSize: 13, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", paddingHorizontal: 8 },
  card: { borderRadius: 24, overflow: "hidden" },
  block: { padding: 16, gap: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
  rowIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontSize: 16, fontWeight: "600" },
  rowSubtitle: { fontSize: 13, lineHeight: 18 },
  disabled: { opacity: 0.55 },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 16 },
});
