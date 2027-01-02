import { Redirect } from "expo-router";
import { FriendsScreen } from "@/components/friends/FriendsScreen";
import { useMe } from "@/data-access-layer/friends/queries";

export default function FriendsRoute() {
  const { me } = useMe();
  return me === null ? <Redirect href="/lists" /> : <FriendsScreen me={me} />;
}
