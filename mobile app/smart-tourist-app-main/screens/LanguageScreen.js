// screens/LanguageScreen.js - pick the app language (available before and after login)
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { ListItem, Screen, Section } from "../components/ui";
import { LANGUAGES, useI18n } from "../i18n";
import theme from "../theme";

export default function LanguageScreen({ navigation }) {
  const { t, language, setLanguage } = useI18n();

  const choose = (code) => {
    setLanguage(code);
    navigation.goBack();
  };

  return (
    <Screen insetTop={false}>
      <Section title={t("language.subtitle")} footer={t("language.note")}>
        {LANGUAGES.map((lang) => {
          const selected = lang.code === language;
          return (
            <ListItem
              key={lang.code}
              title={lang.nativeName}
              subtitle={lang.nativeName === lang.name ? undefined : lang.name}
              onPress={() => choose(lang.code)}
              showChevron={false}
              accessibilityLabel={`${lang.name}${selected ? ", selected" : ""}`}
              right={selected ? <Ionicons name="checkmark-circle" size={22} color={theme.colors.primary} /> : null}
            />
          );
        })}
      </Section>
    </Screen>
  );
}
