// i18n/index.js - app languages. Each language file has the same keys as en.js;
// a missing key falls back to English, so a half-translated file never shows blanks.
import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import bn from "./bn";
import en from "./en";
import hi from "./hi";
import mr from "./mr";
import ta from "./ta";
import te from "./te";

export const LANGUAGES = [
  { code: "en", name: "English", nativeName: "English" },
  { code: "hi", name: "Hindi", nativeName: "हिन्दी" },
  { code: "bn", name: "Bengali", nativeName: "বাংলা" },
  { code: "mr", name: "Marathi", nativeName: "मराठी" },
  { code: "ta", name: "Tamil", nativeName: "தமிழ்" },
  { code: "te", name: "Telugu", nativeName: "తెలుగు" },
];

const STRINGS = { en, hi, bn, mr, ta, te };
const STORAGE_KEY = "app_language";

const interpolate = (template, vars) =>
  vars
    ? template.replace(/\{(\w+)\}/g, (match, name) => (vars[name] === undefined || vars[name] === null ? match : String(vars[name])))
    : template;

const translate = (language, key, vars) => interpolate(STRINGS[language]?.[key] ?? en[key] ?? key, vars);

const LanguageContext = createContext({
  language: "en",
  locale: "en-IN",
  ready: true,
  setLanguage: () => {},
  t: (key, vars) => translate("en", key, vars),
});

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState("en");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved && STRINGS[saved]) setLanguageState(saved);
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const setLanguage = useCallback((code) => {
    if (!STRINGS[code]) return;
    setLanguageState(code);
    AsyncStorage.setItem(STORAGE_KEY, code).catch(() => {});
  }, []);

  const value = useMemo(
    () => ({
      language,
      locale: `${language}-IN`, // dates and times in the chosen language
      ready,
      setLanguage,
      t: (key, vars) => translate(language, key, vars),
    }),
    [language, ready, setLanguage]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export const useI18n = () => useContext(LanguageContext);

/** "5 min ago" in the current language. */
export const timeAgo = (t, value) => {
  if (!value) return t("common.never");
  const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  if (seconds < 45) return t("common.justNow");
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return t("common.minutesAgo", { n: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return t("common.hoursAgo", { n: hours });
  return t("common.daysAgo", { n: Math.round(hours / 24) });
};
