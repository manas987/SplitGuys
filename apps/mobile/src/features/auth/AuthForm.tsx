import { isApiError } from "@repo/api-client";
import { useAuthStart, useVerifyCode } from "@repo/api-client/react";
import { useEffect, useState } from "react";
import { BackHandler, Pressable, View } from "react-native";
import { retryText } from "@/features/dates";
import { errorMessage } from "@/features/format";
import { useAuth } from "@/state/AuthProvider";
import { Button, Halftone, Input, Screen, Text, radius, toast, useColors } from "@/ui";
import { Email } from "@repo/validator";

// The server's own schema: a looser regex let through addresses the API then rejects with a generic error.
const validEmail = (s: string) => Email.safeParse(s).success;

// Passwordless: email → emailed 6-digit code (+ name the first time) → token to tokenStore via signIn.
export function AuthForm() {
  const c = useColors();
  const auth = useAuth();
  const notice = auth.status === "signedOut" ? auth.notice : undefined;
  const start = useAuthStart();
  const verify = useVerifyCode();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [sent, setSent] = useState<{ newUser: boolean; to: string }>(); // kept across resends; `to` = address the code went to
  const [lockedUntil, setLockedUntil] = useState(0);
  const addr = email.trim().toLowerCase();
  const newUser = sent?.newUser ?? false;
  const m = sent ? verify : start;

  // On the code step a failed resend (start) must show too, not only verify's errors.
  const err = m.error ?? (sent ? start.error : null);
  // Rate limited: disable submit until Retry-After passes. Only when submit itself was limited: a limited
  // resend must not lock "Sign in" with a code already in hand (hunt #50).
  const limited = isApiError(m.error, "RATE_LIMITED") ? m.error : null;
  useEffect(() => {
    if (!limited) return;
    const ms = (limited.retryAfterSec ?? 300) * 1000;
    setLockedUntil(Date.now() + ms);
    const t = setTimeout(() => setLockedUntil(0), ms);
    // Cleared too when the error goes away (back / resend reset it): otherwise submit stays disabled for good.
    return () => { clearTimeout(t); setLockedUntil(0); };
  }, [limited]);

  // Android Back on the code step goes back to the email step instead of leaving the app (hunt #52). Not while
  // signing in: reset() would drop the session the server may already have made with the spent code (review).
  const back = () => { if (verify.isPending) return; setSent(undefined); start.reset(); verify.reset(); };
  useEffect(() => {
    if (!sent) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { back(); return true; });
    return () => sub.remove();
  }, [sent, verify.isPending]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = () => {
    if (start.isPending || verify.isPending) return; // a resend mid sign-in would drop the sign-in
    verify.reset();
    setCode("");
    const resend = !!sent;
    const to = sent?.to ?? addr; // the email typed when sending, even if edited while it was in flight (hunt #49)
    start.mutate({ email: to }, { onSuccess: (r) => { setSent({ ...r, to }); if (resend) toast("New code sent"); } });
  };
  const valid = !sent ? validEmail(addr) : /^\d{6}$/.test(code) && (!newUser || name.trim().length > 0);
  const submit = () => {
    // Keyboard "done" + button: only the last call's callbacks run, so a second one would lose the session (hunt #48).
    if (verify.isPending || start.isPending) return;
    if (!sent) return send();
    verify.mutate(
      { email: sent.to, code, name: newUser ? name.trim() : undefined, client: "mobile" },
      { onSuccess: (r) => (r.token ? auth.signIn(r.token) : undefined), onError: (e) => { if (isApiError(e, "INVALID_CODE")) setCode(""); } },
    );
  };
  const msg = limited ? `${errorMessage(limited)} ${retryText(limited.retryAfterSec)}.` : errorMessage(err);

  return (
    <Screen testID="login-screen"
      footer={
        <View style={{ gap: 12 }}>
          <Button testID="auth-submit" label={!sent ? "Continue" : newUser ? "Create account" : "Sign in"} onPress={submit}
            disabled={!valid || lockedUntil > 0} loading={m.isPending} />
          {sent ? (
            <Pressable testID="auth-resend" accessibilityRole="button" onPress={send} disabled={start.isPending} style={{ alignSelf: "center", padding: 8 }}>
              <Text color="textMuted">Didn't get it? <Text variant="bodyStrong" style={{ textDecorationLine: "underline" }}>Send a new code</Text></Text>
            </Pressable>
          ) : null}
        </View>
      }>
      <Halftone height={sent ? 120 : 240} opacity={0.75} />
      {!sent ? (
        <>
          <Text variant="display">Who owes what, <Text variant="display" color="textFaint">sorted.</Text></Text>
          <Text color="textMuted">Sign in or create your account with just your email. No passwords.</Text>
        </>
      ) : (
        <>
          <Pressable testID="auth-back" accessibilityRole="button" onPress={back} disabled={verify.isPending} hitSlop={10}>
            <Text variant="bodyStrong" color="textMuted">← Use a different email</Text>
          </Pressable>
          <Text variant="display">Check your email</Text>
          <Text color="textMuted">We sent a 6-digit code to <Text variant="bodyStrong">{sent.to}</Text>. It expires in 10 minutes.</Text>
        </>
      )}
      {notice && !sent ? (
        <View testID="login-notice" accessibilityLiveRegion="polite" style={{ backgroundColor: c.bgSubtle, borderRadius: radius.md, padding: 16 }}>
          <Text>{notice}</Text>
        </View>
      ) : null}
      {!sent ? (
        <Input testID="auth-email" label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address"
          autoComplete="email" error={m.error ? (msg ?? undefined) : undefined} onSubmitEditing={valid ? submit : undefined} />
      ) : (
        <>
          <Input testID="auth-code" label="Code" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, "").slice(0, 6))}
            keyboardType="number-pad" autoComplete="one-time-code" error={err ? (msg ?? undefined) : undefined}
            onSubmitEditing={valid ? submit : undefined} />
          {newUser ? (
            <Input testID="auth-name" label="Your name" hint="New here: this is how friends will see you." value={name} onChangeText={setName} autoComplete="name" />
          ) : null}
        </>
      )}
    </Screen>
  );
}
