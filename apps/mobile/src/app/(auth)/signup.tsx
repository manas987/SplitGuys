import { Link } from "expo-router";
import { useState } from "react";
import { Button, Input, Screen, Text } from "@/ui";

// Placeholder: phase 2 calls the signup endpoint and passes the returned token to signIn.
export default function Signup() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  return (
    <Screen testID="signup-screen">
      <Text variant="display">Create your account</Text>
      <Input testID="signup-name" label="Name" value={name} onChangeText={setName} autoComplete="name" />
      <Input testID="signup-email" label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Input testID="signup-password" label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" />
      <Button testID="signup-submit" label="Sign up" onPress={() => {}} disabled />
      <Link href="/login" testID="signup-to-login">
        <Text color="accent">Already have an account? Log in</Text>
      </Link>
    </Screen>
  );
}
