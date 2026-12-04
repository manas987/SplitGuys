import { useLogin, useSignup } from "@repo/api-client/react";
import { Link } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@/features/format";
import { useAuth } from "@/state/AuthProvider";
import { Button, Input, Screen, Text } from "@/ui";

// One form for both: signup adds the name field. Token goes to tokenStore via signIn.
export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const { signIn } = useAuth();
  const login = useLogin();
  const signup = useSignup();
  const m = mode === "login" ? login : signup;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const p = mode; // testID prefix
  const valid = email.trim() && password && (mode === "login" || (name.trim() && password.length >= 8));

  const submit = () => {
    const onSuccess = (r: { token?: string }) => (r.token ? signIn(r.token) : undefined);
    if (mode === "login") login.mutate({ email: email.trim(), password, client: "mobile" }, { onSuccess });
    else signup.mutate({ name: name.trim(), email: email.trim(), password, client: "mobile" }, { onSuccess });
  };

  return (
    <Screen testID={`${p}-screen`}>
      <View style={{ height: 80 }} />
      <Text variant="display">{mode === "login" ? "Split it, calmly." : "Create your account"}</Text>
      <Text color="textMuted">{mode === "login" ? "Log in to see who owes what." : "Track shared expenses with friends."}</Text>
      {mode === "signup" ? <Input testID="signup-name" label="Name" value={name} onChangeText={setName} autoComplete="name" /> : null}
      <Input testID={`${p}-email`} label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Input
        testID={`${p}-password`} label="Password" value={password} onChangeText={setPassword} secureTextEntry
        autoComplete={mode === "login" ? "password" : "new-password"}
        placeholder={mode === "signup" ? "At least 8 characters" : undefined}
        onSubmitEditing={valid ? submit : undefined}
      />
      {m.error ? <Text testID={`${p}-error`} color="danger">{errorMessage(m.error)}</Text> : null}
      <Button testID={`${p}-submit`} label={mode === "login" ? "Log in" : "Sign up"} onPress={submit} disabled={!valid} loading={m.isPending} />
      <Link href={mode === "login" ? "/signup" : "/login"} testID={mode === "login" ? "login-to-signup" : "signup-to-login"}>
        <Text color="accent">{mode === "login" ? "New here? Create an account" : "Already have an account? Log in"}</Text>
      </Link>
    </Screen>
  );
}
