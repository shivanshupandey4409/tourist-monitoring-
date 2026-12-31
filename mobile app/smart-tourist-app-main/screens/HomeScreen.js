// screens/HomeScreen.js
import { Ionicons } from "@expo/vector-icons";
import * as Location from "expo-location";
import React, { useEffect, useRef, useState } from "react";
import { Alert, Linking, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { VitalsSummary } from "../components/Vitals";
import { Badge, Button, Card, IconBadge, ListItem, Screen, Section, SectionTitle } from "../components/ui";
import { useDevice } from "../contexts/DeviceContext";
import { timeAgo, useI18n } from "../i18n";
import { apiRequest } from "../services/api";
import theme from "../theme";

const { colors, spacing, radius, font } = theme;
const TRACKING_UPLOAD_MS = 25000;

export default function HomeScreen({ navigation }) {
  const { t } = useI18n();
  const { device, latest, link } = useDevice();
  const [firstName, setFirstName] = useState("");
  const [tracking, setTracking] = useState(false);
  const [trackingBusy, setTrackingBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [sosResult, setSosResult] = useState(null); // "sent" | "sentNoLocation"
  const watchRef = useRef(null);
  const lastUploadRef = useRef(0);

  const stopWatching = () => {
    watchRef.current?.remove();
    watchRef.current = null;
  };

  // Continuous location sharing while live protection is on
  const startTracking = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") throw new Error(t("home.locationNeeded"));
    const loc = await Location.getCurrentPositionAsync({});
    await apiRequest("/location/update", "POST", {
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      accuracy: loc.coords.accuracy,
      trackingActive: true,
    });
    lastUploadRef.current = Date.now();
    stopWatching();
    watchRef.current = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.Balanced, timeInterval: 30000, distanceInterval: 25 },
      ({ coords }) => {
        if (Date.now() - lastUploadRef.current < TRACKING_UPLOAD_MS) return;
        lastUploadRef.current = Date.now();
        apiRequest("/location/update", "POST", {
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
        }).catch((err) => console.log("Tracking upload failed:", err.message));
      }
    );
    setTracking(true);
  };

  useEffect(() => {
    apiRequest("/auth/profile")
      .then((res) => {
        if (!res.success) return;
        setFirstName(res.data.personalInfo?.firstName || "");
        if (res.data.trackingActive) startTracking().catch(() => {});
      })
      .catch((err) => console.log("Failed to load profile:", err.message));
    return stopWatching;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleTracking = async (on) => {
    setTrackingBusy(true);
    try {
      if (on) {
        await startTracking();
      } else {
        // stop locally first so it stops even if the request fails
        stopWatching();
        setTracking(false);
        await apiRequest("/location/update", "POST", { trackingActive: false }).catch(() => {});
      }
    } catch (err) {
      stopWatching();
      setTracking(false);
      Alert.alert(t("home.protectionFailed"), err.message);
    } finally {
      setTrackingBusy(false);
    }
  };

  const sendSOS = async () => {
    setSending(true);
    try {
      // never block an SOS on location: send it with or without coordinates
      let location;
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === "granted") {
          const loc =
            (await Location.getLastKnownPositionAsync({ maxAge: 60000 })) ||
            (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }));
          if (loc) location = { latitude: loc.coords.latitude, longitude: loc.coords.longitude, accuracy: loc.coords.accuracy };
        }
      } catch {
        location = undefined;
      }
      await apiRequest("/emergency/panic", "POST", { reason: "Panic button pressed", location });
      setSosResult(location ? "sent" : "sentNoLocation");
    } catch (err) {
      Alert.alert(t("home.sosFailed"), t("home.sosFailedText", { error: err.message }), [
        { text: t("common.close"), style: "cancel" },
        { text: t("home.call112"), onPress: () => Linking.openURL("tel:112").catch(() => {}) },
      ]);
    } finally {
      setSending(false);
    }
  };

  // One accidental tap must not send a real emergency alert
  const confirmSOS = () =>
    Alert.alert(t("home.sosConfirmTitle"), t("home.sosConfirmText"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("home.sosButton"), style: "destructive", onPress: sendSOS },
    ]);

  const initials = firstName ? firstName.trim()[0].toUpperCase() : "";

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text style={styles.title} accessibilityRole="header">
            {firstName ? t("home.greeting", { name: firstName }) : t("home.greetingFallback")}
          </Text>
          <Text style={styles.subtitle}>{t("home.subtitle")}</Text>
        </View>
        <Pressable
          style={styles.avatar}
          onPress={() => navigation.navigate("Profile")}
          accessibilityRole="button"
          accessibilityLabel={t("tabs.profile")}
        >
          {initials ? <Text style={styles.avatarText}>{initials}</Text> : <Ionicons name="person" size={20} color={colors.primary} />}
        </Pressable>
      </View>

      {sosResult ? (
        <Card style={styles.sentCard}>
          <View style={styles.sentHeader}>
            <Ionicons name="checkmark-circle" size={24} color={colors.success} />
            <Text style={styles.sentTitle}>{t("home.sosSentTitle")}</Text>
          </View>
          <Text style={styles.sentText}>{sosResult === "sent" ? t("home.sosSentText") : t("home.sosSentNoLocation")}</Text>
          <View style={styles.sentActions}>
            <Button style={styles.flex} title={t("home.openChat")} icon="chatbubbles-outline" onPress={() => navigation.navigate("Chat")} />
            <Button style={styles.flex} title={t("home.dismiss")} variant="secondary" onPress={() => setSosResult(null)} />
          </View>
        </Card>
      ) : (
        <View style={styles.sosCard}>
          <View style={styles.sosText}>
            <Text style={styles.sosTitle}>{t("home.sosTitle")}</Text>
            <Text style={styles.sosBody}>{t("home.sosText")}</Text>
          </View>
          <Button title={t("home.sosButton")} variant="inverse" icon="alert-circle" onPress={confirmSOS} loading={sending} />
        </View>
      )}

      <Card style={styles.block}>
        <View style={styles.protectionRow}>
          <IconBadge
            name={tracking ? "shield-checkmark" : "shield-outline"}
            color={tracking ? colors.success : colors.textSecondary}
            background={tracking ? colors.successSoft : "#F2F4F7"}
          />
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>{t("home.protection")}</Text>
            <Text style={styles.cardText}>{tracking ? t("home.protectionOn") : t("home.protectionOff")}</Text>
          </View>
          <Switch
            value={tracking}
            onValueChange={toggleTracking}
            disabled={trackingBusy}
            trackColor={{ true: colors.primary, false: colors.borderStrong }}
            thumbColor={colors.white}
            accessibilityLabel={t("home.protection")}
          />
        </View>
      </Card>

      {device ? (
        <Card style={styles.block} onPress={() => navigation.navigate("Device")} accessibilityLabel={t("home.health")}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>{t("home.health")}</Text>
            <Badge
              label={link === "live" ? t("device.statusLive") : link === "connecting" ? t("device.statusConnecting") : t("device.statusOffline")}
              tone={link === "live" ? "success" : link === "connecting" ? "warning" : "neutral"}
            />
          </View>
          <VitalsSummary latest={latest} />
          <Text style={styles.meta}>
            {device.name}
            {latest?.timestamp ? ` · ${t("vitals.updated", { time: timeAgo(t, latest.timestamp) })}` : ""}
          </Text>
        </Card>
      ) : (
        <Section>
          <ListItem
            icon="watch-outline"
            title={t("home.connectDevice")}
            subtitle={t("home.connectDeviceText")}
            onPress={() => navigation.navigate("Device")}
          />
        </Section>
      )}

      <SectionTitle>{t("home.quickActions")}</SectionTitle>
      <View style={styles.grid}>
        {[
          { icon: "compass-outline", label: t("home.actionExplore"), onPress: () => navigation.navigate("Explore") },
          { icon: "chatbubbles-outline", label: t("home.actionChat"), onPress: () => navigation.navigate("Chat") },
          { icon: "map-outline", label: t("home.actionMap"), onPress: () => navigation.navigate("Map") },
          { icon: "call-outline", label: t("home.actionNumbers"), onPress: () => navigation.navigate("SOS") },
        ].map((action) => (
          <Pressable
            key={action.label}
            onPress={action.onPress}
            style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={action.label}
          >
            <IconBadge name={action.icon} size={36} />
            <Text style={styles.tileLabel} numberOfLines={2}>{action.label}</Text>
          </Pressable>
        ))}
      </View>

      <Section title={t("home.tips")}>
        <ListItem icon="battery-charging-outline" iconColor={colors.textSecondary} iconBackground="#F2F4F7" title={t("home.tip1")} />
        <ListItem
          icon="people-outline"
          iconColor={colors.textSecondary}
          iconBackground="#F2F4F7"
          title={t("home.tip2")}
          onPress={() => navigation.navigate("Profile")}
        />
        <ListItem icon="car-outline" iconColor={colors.textSecondary} iconBackground="#F2F4F7" title={t("home.tip3")} />
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.85 },
  header: { flexDirection: "row", alignItems: "center", marginBottom: spacing.xl },
  title: { fontSize: font.xxl, fontWeight: "700", color: colors.text, letterSpacing: -0.3 },
  subtitle: { marginTop: 2, fontSize: font.md, color: colors.textSecondary },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primarySoft,
  },
  avatarText: { fontSize: font.lg, fontWeight: "700", color: colors.primaryDark },
  sosCard: {
    padding: spacing.xl,
    marginBottom: spacing.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.danger,
    gap: spacing.lg,
  },
  sosText: { gap: spacing.xs },
  sosTitle: { fontSize: font.xl, fontWeight: "700", color: colors.white },
  sosBody: { fontSize: font.md, color: "rgba(255,255,255,0.9)", lineHeight: 21 },
  sentCard: { marginBottom: spacing.lg, borderColor: "#ABEFC6", backgroundColor: colors.successSoft },
  sentHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  sentTitle: { fontSize: font.lg, fontWeight: "700", color: colors.text },
  sentText: { marginTop: spacing.sm, fontSize: font.md, color: colors.textSecondary, lineHeight: 21 },
  sentActions: { flexDirection: "row", gap: spacing.md, marginTop: spacing.lg },
  block: { marginBottom: spacing.lg },
  protectionRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: spacing.md },
  cardTitle: { fontSize: font.md, fontWeight: "600", color: colors.text },
  cardText: { marginTop: 2, fontSize: font.sm, color: colors.textSecondary, lineHeight: 18 },
  meta: { marginTop: spacing.md, fontSize: font.sm, color: colors.textMuted },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.md, marginBottom: spacing.xl },
  tile: {
    width: "47.5%",
    flexGrow: 1,
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tileLabel: { fontSize: font.md, fontWeight: "600", color: colors.text },
});
