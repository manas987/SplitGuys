import { Redirect } from "expo-router";

// The FAB intercepts tabPress (see _layout), so this only renders on a deep link.
export default function Add() {
  return <Redirect href="/expenses/new" />;
}
