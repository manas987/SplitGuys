import { useAuth } from "@/state/AuthProvider";
import { Button, Screen, Text } from "@/ui";

export default function Account() {
  const { signOut } = useAuth();
  return (
    <Screen testID="account-screen">
      <Text variant="title1">Account</Text>
      <Button testID="account-signout" label="Sign out" variant="danger" onPress={signOut} />
    </Screen>
  );
}
