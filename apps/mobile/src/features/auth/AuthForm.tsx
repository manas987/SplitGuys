import { isApiError } from "@repo/api-client";
import { useLogin, useSignup } from "@repo/api-client/react";
import { Link } from "expo-router";
import Eye from "lucide-react-native/icons/eye";
import EyeOff from "lucide-react-native/icons/eye-off";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { retryText } from "@/features/dates";
import { errorMessage } from "@/features/format";
import { useAuth } from "@/state/AuthProvider";
import { Button, Halftone, Header, Input, Screen, Text, fonts, radius, useColors } from "@/ui";

// One form for both: signup adds the name field. Token goes to tokenStore via signIn.
export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const c = useColors();
  const auth = useAuth();
  const { signIn } = auth;
  const notice = auth.status === "signedOut" ? auth.notice : undefined;
  const login = useLogin();
  const signup = useSignup();
  const m = mode === "login" ? login : signup;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [lockedUntil, setLockedUntil] = useState(0);
  const p = mode; // testID prefix
  const valid = email.trim() && password && (mode === "login" || (name.trim() && password.length >= 8));

  // Rate limited: disable submit until Retry-After passes.
  const limited = isApiError(m.error, "RATE_LIMITED") ? m.error : null;
  useEffect(() => {
    if (!limited) return;
    const ms = (limited.retryAfterSec ?? 300) * 1000;
    setLockedUntil(Date.now() + ms);
    const t = setTimeout(() => setLockedUntil(0), ms);
    return () => clearTimeout(t);
  }, [limited]);

  const submit = () => {
    const onSuccess = (r: { token?: string }) => (r.token ? signIn(r.token) : undefined);
    if (mode === "login") login.mutate({ email: email.trim(), password, client: "mobile" }, { onSuccess });
    else signup.mutate({ name: name.trim(), email: email.trim(), password, client: "mobile" }, { onSuccess });
  };
  // Errors sit on the field they belong to; the CTA is a sticky footer so nothing jumps.
  const msg = limited ? `${errorMessage(limited)} ${retryText(limited.retryAfterSec)}.` : errorMessage(m.error);
  const emailErr = isApiError(m.error, "EMAIL_TAKEN") ? msg! : undefined;
  const passErr = m.error && !emailErr ? msg! : undefined;

  return (
    <Screen testID={`${p}-screen`}
      footer={
        <View style={{ gap: 12 }}>
          {mode === "signup" && password && password.length < 8 ? <Text testID="signup-password-hint" variant="caption" color="textMuted" style={{ textAlign: "center" }}>Password needs at least 8 characters ({password.length}/8)</Text> : null}
          <Button testID={`${p}-submit`} label={mode === "login" ? "Log in" : "Sign up"} onPress={submit} disabled={!valid || lockedUntil > 0} loading={m.isPending} />
          <Link href={mode === "login" ? "/signup" : "/login"} testID={mode === "login" ? "login-to-signup" : "signup-to-login"} style={{ alignSelf: "center", padding: 8 }}>
            <Text color="textMuted">{mode === "login" ? "New here? " : "Already have an account? "}
              <Text variant="bodyStrong" style={{ textDecorationLine: "underline" }}>{mode === "login" ? "Create an account" : "Log in"}</Text>
            </Text>
          </Link>
        </View>
      }>
      {mode === "signup" ? <Header testID="signup-back" /> : <Halftone height={240} opacity={0.75} />}
      {mode === "login" ? (
        <Text variant="display">Split it, <Text variant="display" style={{ fontFamily: fonts.serifItalic }}>calmly.</Text></Text>
      ) : <Text variant="display">Create your account</Text>}
      <Text color="textMuted">{mode === "login" ? "Log in to see who owes what." : "Track shared expenses with friends."}</Text>
      {mode === "login" && notice ? (
        <View testID="login-notice" accessibilityLiveRegion="polite" style={{ backgroundColor: c.bgSubtle, borderRadius: radius.md, padding: 16 }}>
          <Text>{notice}</Text>
        </View>
      ) : null}
      {mode === "signup" ? <Input testID="signup-name" label="Name" value={name} onChangeText={setName} autoComplete="name" /> : null}
      <Input testID={`${p}-email`} label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" error={emailErr} />
      <Input
        testID={`${p}-password`} label="Password" value={password} onChangeText={setPassword} secureTextEntry={!show}
        autoComplete={mode === "login" ? "password" : "new-password"}
        hint={mode === "signup" ? "At least 8 characters" : undefined} error={passErr}
        onSubmitEditing={valid ? submit : undefined}
        trailing={
          <Pressable testID={`${p}-password-toggle`} accessibilityRole="button" accessibilityLabel={show ? "Hide password" : "Show password"} hitSlop={10} onPress={() => setShow(!show)}>
            {show ? <EyeOff color={c.textMuted} size={20} /> : <Eye color={c.textMuted} size={20} />}
          </Pressable>
        }
      />
      {mode === "login" ? (
        <Link href={{ pathname: "/forgot-password", params: email.trim() ? { email: email.trim() } : {} }} testID="login-forgot" style={{ alignSelf: "flex-end", padding: 8 }}>
          <Text variant="bodyStrong" color="textMuted" style={{ textDecorationLine: "underline" }}>Forgot password?</Text>
        </Link>
      ) : null}
    </Screen>
  );
}
