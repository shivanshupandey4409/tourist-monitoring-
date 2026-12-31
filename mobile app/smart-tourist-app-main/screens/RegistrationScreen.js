// screens/RegistrationScreen.js - three short steps: personal details, login details, ID document
import { Ionicons } from "@expo/vector-icons";
import React, { useContext, useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AuthContext } from "../contexts/AuthContext";
import { Button, Field, SegmentedControl } from "../components/ui";
import { useI18n } from "../i18n";
import theme from "../theme";

const { colors, spacing, radius, font } = theme;
const TOTAL_STEPS = 3;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// "DD/MM/YYYY" -> "YYYY-MM-DD", or null if it is not a real, plausible birth date
const parseBirthDate = (value) => {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const [, dd, mm, yyyy] = match.map(Number);
  const date = new Date(Date.UTC(yyyy, mm - 1, dd));
  const valid = date.getUTCFullYear() === yyyy && date.getUTCMonth() === mm - 1 && date.getUTCDate() === dd;
  const age = (Date.now() - date.getTime()) / (365.25 * 24 * 3600 * 1000);
  return valid && age > 0 && age < 120 ? `${yyyy}-${String(mm).padStart(2, "0")}-${String(dd).padStart(2, "0")}` : null;
};

// Adds the slashes while typing: 01011990 -> 01/01/1990
const formatBirthDateInput = (text) => {
  const digits = text.replace(/\D/g, "").slice(0, 8);
  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join("/");
};

// 10-digit Indian mobile, or an international number starting with +
const normalizePhone = (value) => value.replace(/[\s-]/g, "");
const validPhone = (value) => /^(\+[1-9]\d{7,14}|[6-9]\d{9})$/.test(normalizePhone(value));

export default function RegistrationScreen({ navigation }) {
  const { signUp } = useContext(AuthContext);
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    dob: "",
    nationality: "Indian",
    phone: "",
    email: "",
    password: "",
    confirmPassword: "",
    documentType: "passport",
    documentNumber: "",
  });

  const set = (key) => (value) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: null }));
  };

  const validate = (current) => {
    const e = {};
    const required = (key) => {
      if (!String(form[key]).trim()) e[key] = t("validation.required");
    };
    if (current === 1) {
      ["firstName", "lastName", "nationality"].forEach(required);
      if (!parseBirthDate(form.dob)) e.dob = t("validation.dob");
      if (!validPhone(form.phone)) e.phone = t("validation.phone");
    }
    if (current === 2) {
      if (!EMAIL_PATTERN.test(form.email.trim())) e.email = t("validation.email");
      if (form.password.length < 6) e.password = t("validation.passwordLength");
      if (form.confirmPassword !== form.password) e.confirmPassword = t("validation.passwordMatch");
    }
    if (current === 3) required("documentNumber");
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const next = () => {
    if (validate(step)) setStep((s) => s + 1);
  };

  const back = () => {
    setErrors({});
    if (step > 1) setStep((s) => s - 1);
    else navigation.goBack();
  };

  const submit = async () => {
    if (!validate(3)) return;
    setServerError(null);
    setLoading(true);
    const result = await signUp({
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      dateOfBirth: parseBirthDate(form.dob),
      nationality: form.nationality.trim(),
      phoneNumber: normalizePhone(form.phone),
      email: form.email.trim(),
      password: form.password,
      documentType: form.documentType,
      documentNumber: form.documentNumber.trim(),
    });
    if (!result.ok) {
      setLoading(false);
      setServerError(result.error || t("register.failed"));
    }
  };

  const stepTitles = [t("register.stepPersonal"), t("register.stepAccount"), t("register.stepId")];

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xxl }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.stepLabel}>{t("register.step", { current: step, total: TOTAL_STEPS })}</Text>
        <Text style={styles.stepTitle}>{stepTitles[step - 1]}</Text>
        <View style={styles.progress}>
          {[1, 2, 3].map((n) => (
            <View key={n} style={[styles.progressPart, n <= step && styles.progressPartActive]} />
          ))}
        </View>

        <View style={styles.card}>
          {step === 1 && (
            <>
              <View style={styles.row}>
                <Field style={styles.half} label={t("register.firstName")} value={form.firstName} onChangeText={set("firstName")} error={errors.firstName} autoComplete="given-name" />
                <Field style={styles.half} label={t("register.lastName")} value={form.lastName} onChangeText={set("lastName")} error={errors.lastName} autoComplete="family-name" />
              </View>
              <Field
                label={t("register.dob")}
                value={form.dob}
                onChangeText={(text) => set("dob")(formatBirthDateInput(text))}
                placeholder={t("register.dobPlaceholder")}
                keyboardType="number-pad"
                maxLength={10}
                error={errors.dob}
              />
              <Field label={t("register.nationality")} value={form.nationality} onChangeText={set("nationality")} error={errors.nationality} />
              <Field
                label={t("register.phone")}
                value={form.phone}
                onChangeText={set("phone")}
                keyboardType="phone-pad"
                autoComplete="tel"
                hint={t("register.phoneHint")}
                error={errors.phone}
              />
            </>
          )}

          {step === 2 && (
            <>
              <Field
                label={t("auth.email")}
                value={form.email}
                onChangeText={set("email")}
                placeholder={t("auth.emailPlaceholder")}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
                error={errors.email}
              />
              <Field
                label={t("auth.password")}
                value={form.password}
                onChangeText={set("password")}
                secureTextEntry={!showPassword}
                autoComplete="new-password"
                hint={t("register.passwordHint")}
                error={errors.password}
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
              <Field
                label={t("register.confirmPassword")}
                value={form.confirmPassword}
                onChangeText={set("confirmPassword")}
                secureTextEntry={!showPassword}
                autoComplete="new-password"
                error={errors.confirmPassword}
              />
            </>
          )}

          {step === 3 && (
            <>
              <Text style={styles.fieldLabel}>{t("register.documentType")}</Text>
              <SegmentedControl
                value={form.documentType}
                onChange={set("documentType")}
                options={[
                  { value: "passport", label: t("register.passport") },
                  { value: "aadhaar", label: t("register.aadhaar") },
                  { value: "driving_license", label: t("register.drivingLicence") },
                ]}
              />
              <Field
                style={styles.documentField}
                label={t("register.documentNumber")}
                value={form.documentNumber}
                onChangeText={set("documentNumber")}
                autoCapitalize="characters"
                error={errors.documentNumber}
              />
              <View style={styles.note}>
                <Ionicons name="lock-closed-outline" size={16} color={colors.textSecondary} />
                <Text style={styles.noteText}>{t("register.privacyNote")}</Text>
              </View>
            </>
          )}

          {!!serverError && (
            <View style={styles.error} accessibilityLiveRegion="polite">
              <Ionicons name="alert-circle" size={18} color={colors.dangerDark} />
              <Text style={styles.errorText}>{serverError}</Text>
            </View>
          )}

          <View style={styles.actions}>
            {step > 1 && <Button style={styles.flex} title={t("common.back")} variant="secondary" onPress={back} disabled={loading} />}
            {step < TOTAL_STEPS ? (
              <Button style={styles.flex} title={t("common.continue")} onPress={next} />
            ) : (
              <Button style={styles.flex} title={t("register.submit")} onPress={submit} loading={loading} />
            )}
          </View>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>{t("register.haveAccount")}</Text>
          <Button title={t("auth.signIn")} variant="ghost" onPress={() => navigation.navigate("Login")} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
  stepLabel: { fontSize: font.sm, fontWeight: "500", color: colors.textMuted },
  stepTitle: { marginTop: 2, fontSize: font.xl, fontWeight: "700", color: colors.text },
  progress: { flexDirection: "row", gap: 6, marginTop: spacing.md, marginBottom: spacing.xl },
  progressPart: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.border },
  progressPartActive: { backgroundColor: colors.primary },
  card: {
    padding: spacing.xl,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  row: { flexDirection: "row", gap: spacing.md },
  half: { flex: 1 },
  fieldLabel: { marginBottom: 6, fontSize: font.sm, fontWeight: "500", color: colors.text },
  documentField: { marginTop: spacing.lg },
  note: {
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
    marginBottom: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: "#F9FAFB",
  },
  noteText: { flex: 1, fontSize: font.sm, color: colors.textSecondary, lineHeight: 19 },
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
  actions: { flexDirection: "row", gap: spacing.md, marginTop: spacing.sm },
  footer: { alignItems: "center", marginTop: spacing.xl },
  footerText: { fontSize: font.md, color: colors.textSecondary },
});
