import * as SecureStore from "expo-secure-store";

export const TOKEN_KEY = "sw.token";

// Never AsyncStorage: the session token is a bearer credential.
export const tokenStore = {
  get: () => SecureStore.getItemAsync(TOKEN_KEY),
  set: (token: string) => SecureStore.setItemAsync(TOKEN_KEY, token),
  clear: () => SecureStore.deleteItemAsync(TOKEN_KEY),
};
