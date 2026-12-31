// screens/LoginScreen.js
import { Ionicons } from "@expo/vector-icons";
import React, { useContext, useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AuthContext } from "../contexts/AuthContext";
import { Button, Field } from "../components/ui";
import { LANGUAGES, useI18n } from "../i18n";
import theme from "../theme";

const { colors, spacing, radius, font } = theme;

export default function LoginScreen({ navigation }) {
  const { signIn } = useContext(AuthContext);
  const { t, language } = useI18n();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const passwordRef = useRef(null);
  const currentLanguage = LANGUAGES.find((l) => l.code === language);

  const onSignIn = async () => {
    if (!email.trim() || !password) {
      setError(t("auth.missingCredentials"));
      return;
    }
    setError(null);
    setLoading(true);
    const result = await signIn(email, password);
    // on success this screen is replaced by the app
    if (!result.ok) {
      setLoading(false);
      setError(result.error || t("auth.failed"));
    }
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.xxl }]}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          style={styles.languageButton}
          onPress={() => navigation.navigate("Language")}
          accessibilityRole="button"
          accessibilityLabel={t("profile.language")}
        >
          <Ionicons name="globe-outline" size={18} color={colors.textSecondary} />
          <Text style={styles.languageText}>{currentLanguage?.nativeName}</Text>
        </Pressable>

        <View style={styles.brand}>
          <View style={styles.logo}>
            <Ionicons name="shield-checkmark" size={30} color={colors.white} />
          </View>
          <Text style={styles.appName}>{t("auth.appName")}</Text>
          <Text style={styles.tagline}>{t("auth.tagline")}</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.formTitle}>{t("auth.welcome")}</Text>
          <Field
            label={t("auth.email")}
            value={email}
            onChangeText={setEmail}
            placeholder={t("auth.emailPlaceholder")}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <Field
            ref={passwordRef}
            label={t("auth.password")}
            value={password}
            onChangeText={setPassword}
            placeholder={t("auth.passwordPlaceholder")}
            secureTextEntry={!showPassword}
            autoComplete="password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={onSignIn}
            right={
              <Pressable
                onPress={() => setShowPassword((v) => !v)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? t("auth.hidePassword") : t("auth.showPassword")}
              >
                <Ionicons name={showPassword ? "eye-off-outline" : "eye-outline"} size={20} color={colors.textMuted} />
              </Pressable>
            }
          />
          {!!error && (
            <View style={styles.error} accessibilityLiveRegion="polite">
              <Ionicons name="alert-circle" size={18} color={colors.dangerDark} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}
          <Button title={t("auth.signIn")} onPress={onSignIn} loading={loading} />
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>{t("auth.noAccount")}</Text>
          <Button title={t("auth.createAccount")} variant="ghost" onPress={() => navigation.navigate("Registration")} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, paddingHorizontal: spacing.xxl },
  languageButton: {
    alignSelf: "flex-end",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  languageText: { fontSize: font.sm, fontWeight: "500", color: colors.textSecondary },
  brand: { alignItems: "center", marginTop: spacing.xxxl, marginBottom: spacing.xxxl },
  logo: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  appName: { marginTop: spacing.lg, fontSize: font.xxl, fontWeight: "700", color: colors.text, letterSpacing: -0.3 },
  tagline: { marginTop: spacing.xs, fontSize: font.md, color: colors.textSecondary, textAlign: "center" },
  form: {
    padding: spacing.xl,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  formTitle: { marginBottom: spacing.xl, fontSize: font.lg, fontWeight: "600", color: colors.text },
  error: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    marginBottom: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
  },
  errorText: { flex: 1, fontSize: font.sm, color: colors.dangerDark, lineHeight: 19 },
  footer: { alignItems: "center", marginTop: spacing.xxl },
  footerText: { fontSize: font.md, color: colors.textSecondary },
});
