import { Redirect, useLocalSearchParams } from "expo-router";
import { FriendListScreen } from "@/components/friends/FriendListScreen";
import { useMe } from "@/data-access-layer/friends/queries";

export default function FriendListRoute() {
  const { uid, listId, name = "", owner = "" } = useLocalSearchParams<{ uid: string; listId: string; name?: string; owner?: string }>();
  const { me } = useMe();
  if (me === null) return <Redirect href="/lists" />;
  return <FriendListScreen key={`${me}/${uid}/${listId}`} me={me} listRef={{ uid, listId }} name={name} owner={owner} />;
}
