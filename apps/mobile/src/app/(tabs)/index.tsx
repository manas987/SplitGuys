import { Card, Screen, Text } from "@/ui";

// Placeholder: phase 2 adds the balance hero and the Friends | Groups segmented list.
export default function Home() {
  return (
    <Screen testID="home-screen">
      <Text variant="micro" color="textMuted">Total balance</Text>
      <Text variant="display" color="settled" testID="home-balance">settled up</Text>
      <Card style={{ padding: 20 }}>
        <Text color="textMuted">Friends and groups with balances show up here.</Text>
      </Card>
    </Screen>
  );
}
