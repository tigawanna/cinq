import { Redirect, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { FriendsSignedOut } from "@/components/friends/FriendLists";
import { JoinScreen } from "@/components/friends/JoinScreen";
import { toInviteCode } from "@/data-access-layer/friends/friend-lists";
import { useMe } from "@/data-access-layer/friends/queries";
import { useAppTheme } from "@/hooks/theme/use-app-theme";

/** `code` is there when it comes from a link. Signing in first comes back here. */
export default function JoinRoute() {
  const { colors } = useAppTheme();
  const { code = "" } = useLocalSearchParams<{ code?: string }>();
  const { me, available } = useMe();
  if (!available) return <Redirect href="/lists" />;
  if (me !== null) return <JoinScreen me={me} initialCode={toInviteCode(code)} />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <FriendsSignedOut />
    </View>
  );
}
