import { useForgotPassword } from "@repo/api-client/react";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Button, Header, Input, Screen, Text } from "@/ui";
import { FORGOT_SENT, forgotEmail, forgotError } from "./forgot";

const toLogin = () => (router.canGoBack() ? router.back() : router.replace("/login"));

// Request a reset link. The link opens the web /reset-password page, so the app only needs this screen.
export function ForgotPasswordScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(params.email ?? "");
  const forgot = useForgotPassword();
  const valid = forgotEmail(email);
  const submit = () => valid && forgot.mutate({ email: valid });

  if (forgot.isSuccess) {
    return (
      <Screen testID="forgot-sent" footer={<Button testID="forgot-back-to-login" label="Back to log in" onPress={toLogin} />}>
        <Header testID="forgot-back" onBack={toLogin} />
        <Text variant="display">Check your email</Text>
        <Text color="textMuted">{FORGOT_SENT}</Text>
      </Screen>
    );
  }
  return (
    <Screen testID="forgot-screen"
      footer={<Button testID="forgot-submit" label="Send reset link" onPress={submit} disabled={!valid} loading={forgot.isPending} />}>
      <Header testID="forgot-back" onBack={toLogin} />
      <Text variant="display">Reset your password</Text>
      <Text color="textMuted">Enter your account email and we'll send you a link to choose a new password.</Text>
      <Input testID="forgot-email" label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address"
        autoComplete="email" autoFocus={!email} error={forgotError(forgot.error) ?? undefined} onSubmitEditing={submit} returnKeyType="send" />
    </Screen>
  );
}
