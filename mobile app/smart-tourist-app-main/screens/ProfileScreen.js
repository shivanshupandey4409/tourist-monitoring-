// screens/ProfileScreen.js
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useContext, useEffect, useState } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { AuthContext } from "../contexts/AuthContext";
import { Badge, Button, Card, EmptyState, Field, ListItem, Screen, ScreenHeader, Section, SectionTitle } from "../components/ui";
import { useDevice } from "../contexts/DeviceContext";
import { LANGUAGES, useI18n } from "../i18n";
import { apiRequest } from "../services/api";
import theme from "../theme";

const { colors, spacing, radius, font } = theme;
const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
const MAX_CONTACTS = 5;

// Editable copy of the profile (lists as comma-separated text)
const toForm = (p) => ({
  firstName: p.personalInfo?.firstName || "",
  lastName: p.personalInfo?.lastName || "",
  phoneNumber: p.personalInfo?.phoneNumber || "",
  contacts: (p.emergencyContacts || []).map((c) => ({
    name: c.name || "",
    relationship: c.relationship === "Unknown" ? "" : c.relationship || "",
    phoneNumber: c.phoneNumber || "",
  })),
  bloodGroup: p.healthInfo?.bloodGroup || "",
  allergies: (p.healthInfo?.allergies || []).join(", "),
  medications: (p.healthInfo?.medications || []).join(", "),
  notes: p.healthInfo?.description || "",
});

const splitList = (value) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

export default function ProfileScreen({ navigation }) {
  const { signOut } = useContext(AuthContext);
  const { t, language } = useI18n();
  const { device } = useDevice();
  const [profile, setProfile] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const editing = form !== null;

  const fetchProfile = useCallback(async () => {
    try {
      const response = await apiRequest("/auth/profile");
      if (response.success) {
        setProfile(response.data);
        setLoadError(null);
      }
    } catch (error) {
      setLoadError(error.message);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  const update = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));
  const updateContact = (index, key) => (value) =>
    setForm((f) => ({ ...f, contacts: f.contacts.map((c, i) => (i === index ? { ...c, [key]: value } : c)) }));
  const addContact = () =>
    setForm((f) => (f.contacts.length >= MAX_CONTACTS ? f : { ...f, contacts: [...f.contacts, { name: "", relationship: "", phoneNumber: "" }] }));
  const removeContact = (index) => setForm((f) => ({ ...f, contacts: f.contacts.filter((_, i) => i !== index) }));

  const save = async () => {
    const firstName = form.firstName.trim();
    const lastName = form.lastName.trim();
    const phoneNumber = form.phoneNumber.trim();
    if (!firstName || !lastName || !phoneNumber) {
      Alert.alert(t("profile.saveFailed"), t("profile.nameRequired"));
      return;
    }
    // ignore completely empty rows; a half-filled contact is a mistake worth pointing out
    const contacts = form.contacts
      .map((c) => ({ name: c.name.trim(), relationship: c.relationship.trim(), phoneNumber: c.phoneNumber.trim() }))
      .filter((c) => c.name || c.phoneNumber);
    if (contacts.some((c) => !c.name || !c.phoneNumber)) {
      Alert.alert(t("profile.saveFailed"), t("profile.contactIncomplete"));
      return;
    }

    setSaving(true);
    try {
      const response = await apiRequest("/auth/profile", "PUT", {
        personalInfo: { firstName, lastName, phoneNumber },
        emergencyContacts: contacts.map(({ relationship, ...c }) => (relationship ? { ...c, relationship } : c)),
        healthInfo: {
          bloodGroup: form.bloodGroup,
          allergies: splitList(form.allergies),
          medications: splitList(form.medications),
          description: form.notes.trim(),
          hasHealthCondition: !!form.notes.trim(),
        },
      });
      if (response.success) {
        setProfile(response.data);
        setForm(null);
        Alert.alert(t("profile.title"), t("profile.saved"));
      }
    } catch (error) {
      Alert.alert(t("profile.saveFailed"), error.message);
    } finally {
      setSaving(false);
    }
  };

  const confirmLogout = () =>
    Alert.alert(t("profile.logout"), t("profile.logoutConfirm"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("profile.logout"), style: "destructive", onPress: signOut },
    ]);

  const call = (phone) =>
    Linking.openURL(`tel:${String(phone).replace(/[^\d+]/g, "")}`).catch(() => Alert.alert(t("common.callFailed", { number: phone })));

  if (!profile) {
    return (
      <Screen scroll={false} contentStyle={styles.center}>
        {loadError ? (
          <EmptyState icon="cloud-offline-outline" title={t("profile.loadFailed")} text={loadError} action={<Button title={t("common.retry")} onPress={fetchProfile} />} />
        ) : (
          <ActivityIndicator size="large" color={colors.primary} />
        )}
      </Screen>
    );
  }

  const info = profile.personalInfo || {};
  const health = profile.healthInfo || {};
  const contacts = profile.emergencyContacts || [];
  const fullName = `${info.firstName || ""} ${info.lastName || ""}`.trim();
  const initials = fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
  const languageName = LANGUAGES.find((l) => l.code === language)?.nativeName;

  return (
    <Screen>
      <ScreenHeader
        title={t("profile.title")}
        right={!editing ? <Button title={t("profile.edit")} size="sm" variant="secondary" icon="create-outline" onPress={() => setForm(toForm(profile))} /> : null}
      />

      <Card style={styles.identity}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials || "?"}</Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={1}>{fullName}</Text>
          <Text style={styles.email} numberOfLines={1}>{profile.email}</Text>
          {!!profile.digitalId && (
            <View style={styles.idRow}>
              <Badge label={profile.digitalId} tone="primary" icon="finger-print-outline" />
            </View>
          )}
        </View>
      </Card>

      {editing ? (
        <>
          <SectionTitle>{t("profile.personal")}</SectionTitle>
          <Card style={styles.block}>
            <Field label={t("profile.firstName")} value={form.firstName} onChangeText={update("firstName")} />
            <Field label={t("profile.lastName")} value={form.lastName} onChangeText={update("lastName")} />
            <Field label={t("profile.phone")} value={form.phoneNumber} onChangeText={update("phoneNumber")} keyboardType="phone-pad" style={styles.lastField} />
          </Card>

          <SectionTitle>{t("profile.contacts")}</SectionTitle>
          <Card style={styles.block}>
            <Text style={styles.hint}>{t("profile.contactsHint")}</Text>
            {form.contacts.map((c, index) => (
              <View key={index} style={styles.contactEditor}>
                <View style={styles.contactEditorHeader}>
                  <Text style={styles.contactEditorTitle}>{t("profile.contactN", { n: index + 1 })}</Text>
                  <Pressable onPress={() => removeContact(index)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t("profile.removeContact", { n: index + 1 })}>
                    <Ionicons name="trash-outline" size={20} color={colors.danger} />
                  </Pressable>
                </View>
                <Field placeholder={t("profile.contactName")} value={c.name} onChangeText={updateContact(index, "name")} />
                <Field placeholder={t("profile.contactRelationship")} value={c.relationship} onChangeText={updateContact(index, "relationship")} />
                <Field
                  placeholder={t("profile.contactPhone")}
                  value={c.phoneNumber}
                  onChangeText={updateContact(index, "phoneNumber")}
                  keyboardType="phone-pad"
                  style={styles.lastField}
                />
              </View>
            ))}
            {form.contacts.length < MAX_CONTACTS && <Button title={t("profile.addContact")} variant="ghost" icon="add-circle-outline" onPress={addContact} />}
          </Card>

          <SectionTitle>{t("profile.medical")}</SectionTitle>
          <Card style={styles.block}>
            <Text style={styles.fieldLabel}>{t("profile.bloodGroup")}</Text>
            <View style={styles.chips}>
              {["", ...BLOOD_GROUPS].map((group) => {
                const selected = form.bloodGroup === group;
                return (
                  <Pressable
                    key={group || "unknown"}
                    style={[styles.chip, selected && styles.chipSelected]}
                    onPress={() => update("bloodGroup")(group)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                  >
                    <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{group || t("profile.unknownBlood")}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Field label={t("profile.allergies")} placeholder={t("profile.allergiesPlaceholder")} value={form.allergies} onChangeText={update("allergies")} />
            <Field label={t("profile.medications")} placeholder={t("profile.medicationsPlaceholder")} value={form.medications} onChangeText={update("medications")} />
            <Field
              label={t("profile.notes")}
              placeholder={t("profile.notesPlaceholder")}
              value={form.notes}
              onChangeText={update("notes")}
              multiline
              maxLength={500}
              style={styles.lastField}
            />
          </Card>

          <View style={styles.actions}>
            <Button style={styles.flex} title={t("common.cancel")} variant="secondary" onPress={() => setForm(null)} disabled={saving} />
            <Button style={styles.flex} title={t("profile.save")} onPress={save} loading={saving} />
          </View>
        </>
      ) : (
        <>
          <Section title={t("profile.personal")}>
            <ListItem icon="person-outline" title={t("profile.name")} value={fullName} />
            <ListItem icon="call-outline" title={t("profile.phone")} value={info.phoneNumber || t("common.notProvided")} />
            <ListItem icon="mail-outline" title={t("profile.email")} value={profile.email} />
          </Section>

          <Section title={t("profile.contacts")} footer={t("profile.contactsHint")}>
            {contacts.length === 0 ? (
              <ListItem icon="people-outline" title={t("profile.noContacts")} />
            ) : (
              contacts.map((c, index) => (
                <ListItem
                  key={`${c.phoneNumber}-${index}`}
                  icon="person-circle-outline"
                  title={c.name}
                  subtitle={`${c.relationship && c.relationship !== "Unknown" ? c.relationship : t("profile.contactDefault")} · ${c.phoneNumber}`}
                  onPress={() => call(c.phoneNumber)}
                  showChevron={false}
                  accessibilityLabel={t("profile.callContact", { name: c.name })}
                  right={<Ionicons name="call" size={18} color={colors.primary} />}
                />
              ))
            )}
          </Section>

          <Section title={t("profile.medical")} footer={t("profile.medicalHint")}>
            <ListItem icon="water-outline" title={t("profile.bloodGroup")} value={health.bloodGroup || t("common.notProvided")} />
            <ListItem icon="alert-circle-outline" title={t("profile.allergies")} subtitle={health.allergies?.length ? health.allergies.join(", ") : t("common.none")} />
            <ListItem icon="medical-outline" title={t("profile.medications")} subtitle={health.medications?.length ? health.medications.join(", ") : t("common.none")} />
            <ListItem icon="document-text-outline" title={t("profile.notes")} subtitle={health.description || t("common.none")} />
          </Section>

          <Section title={t("profile.device")}>
            <ListItem
              icon="watch-outline"
              title={device ? device.name : t("profile.device")}
              value={device ? undefined : t("profile.noDevice")}
              onPress={() => navigation.navigate("Device")}
            />
          </Section>

          <Section title={t("profile.preferences")}>
            <ListItem icon="globe-outline" title={t("profile.language")} value={languageName} onPress={() => navigation.navigate("Language")} />
          </Section>

          <Button title={t("profile.logout")} variant="dangerOutline" icon="log-out-outline" onPress={confirmLogout} />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center" },
  identity: { flexDirection: "row", alignItems: "center", gap: spacing.lg, marginBottom: spacing.xl },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primarySoft,
  },
  avatarText: { fontSize: font.xl, fontWeight: "700", color: colors.primaryDark },
  name: { fontSize: font.lg, fontWeight: "700", color: colors.text },
  email: { marginTop: 2, fontSize: font.sm, color: colors.textSecondary },
  idRow: { marginTop: spacing.sm },
  block: { marginBottom: spacing.xl },
  lastField: { marginBottom: 0 },
  hint: { marginBottom: spacing.lg, fontSize: font.sm, color: colors.textSecondary, lineHeight: 19 },
  contactEditor: {
    marginBottom: spacing.lg,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#F9FAFB",
  },
  contactEditorHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.md },
  contactEditorTitle: { fontSize: font.sm, fontWeight: "600", color: colors.textSecondary },
  fieldLabel: { marginBottom: spacing.sm, fontSize: font.sm, fontWeight: "500", color: colors.text },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginBottom: spacing.lg },
  chip: {
    paddingVertical: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  chipSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipText: { fontSize: font.sm, color: colors.text },
  chipTextSelected: { color: colors.white, fontWeight: "600" },
  actions: { flexDirection: "row", gap: spacing.md },
});
