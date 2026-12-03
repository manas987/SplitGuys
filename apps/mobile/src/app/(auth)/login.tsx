import { Link } from "expo-router";
import { useState } from "react";
import { Button, Input, Screen, Text } from "@/ui";

// Placeholder: phase 2 calls the login endpoint and passes the returned token to signIn.
export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  return (
    <Screen testID="login-screen">
      <Text variant="display">Split it, calmly.</Text>
      <Input testID="login-email" label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Input testID="login-password" label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
      <Button testID="login-submit" label="Log in" onPress={() => {}} disabled />
      <Link href="/signup" testID="login-to-signup">
        <Text color="accent">New here? Create an account</Text>
      </Link>
    </Screen>
  );
}
