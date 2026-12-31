import { createContext } from "react";

// { signIn(email, password), signUp(userData), signOut() } - provided by App.js
export const AuthContext = createContext(null);
