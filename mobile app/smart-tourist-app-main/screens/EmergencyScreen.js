// screens/EmergencyScreen.js - SOS tab: press-and-hold alert, vitals, helpline numbers
import { Ionicons } from "@expo/vector-icons";
import { useIsFocused } from "@react-navigation/native";
import { useAudioPlayer } from "expo-audio";
import * as Location from "expo-location";
import React, { useEffect, useRef, useState } from "react";
import { Alert, Animated, Easing, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { VitalsSummary } from "../components/Vitals";
import { Button, Card, ListItem, Screen, ScreenHeader, Section } from "../components/ui";
import { useDevice } from "../contexts/DeviceContext";
import { timeAgo, useI18n } from "../i18n";
import { apiRequest } from "../services/api";
import theme from "../theme";

const { colors, spacing, radius, font } = theme;
const HOLD_MS = 2000;
const BUTTON_SIZE = 200;

// India's national helplines (dialled without an area code)
const NUMBERS = [
  { number: "112", key: "sos.emergency", icon: "alert-circle-outline" },
  { number: "100", key: "sos.police", icon: "shield-outline" },
  { number: "108", key: "sos.ambulance", icon: "medkit-outline" },
  { number: "101", key: "sos.fire", icon: "flame-outline" },
  { number: "1363", key: "sos.tourist", icon: "information-circle-outline" },
  { number: "1091", key: "sos.women", icon: "woman-outline" },
];

export default function EmergencyScreen({ navigation }) {
  const { t } = useI18n();
  const isFocused = useIsFocused();
  const { device, latest } = useDevice();
  const [phase, setPhase] = useState("idle"); // idle | holding | sending
  const [result, setResult] = useState(null); // "sent" | "sentNoLocation"
  const progress = useRef(new Animated.Value(0)).current;
  const holdAnimation = useRef(null);
  const sendingRef = useRef(false);
  const sosPlayer = useAudioPlayer(require("../assets/sos-alert.mp3"));

  const callNumber = (number) =>
    Linking.openURL(`tel:${number}`).catch(() => Alert.alert(t("common.callFailed", { number })));

  const resetProgress = (duration = 200) =>
    Animated.timing(progress, { toValue: 0, duration, useNativeDriver: false }).start();

  const getLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") return undefined;
      const loc =
        (await Location.getLastKnownPositionAsync({ maxAge: 60000 })) ||
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }));
      return loc ? { latitude: loc.coords.latitude, longitude: loc.coords.longitude, accuracy: loc.coords.accuracy } : undefined;
    } catch {
      return undefined;
    }
  };

  const sendSOS = async () => {
    if (sendingRef.current) return; // never send twice
    sendingRef.current = true;
    setPhase("sending");
    try {
      sosPlayer.seekTo(0);
      sosPlayer.play();
    } catch {
      /* sound is optional */
    }
    try {
      const location = await getLocation();
      await apiRequest("/emergency/panic", "POST", { reason: "SOS button held", location });
      setResult(location ? "sent" : "sentNoLocation");
    } catch (error) {
      Alert.alert(t("home.sosFailed"), t("home.sosFailedText", { error: error.message }), [
        { text: t("common.close"), style: "cancel" },
        { text: t("home.call112"), onPress: () => callNumber("112") },
      ]);
    } finally {
      sendingRef.current = false;
      setPhase("idle");
      resetProgress(300);
    }
  };

  const onPressIn = () => {
    if (sendingRef.current) return;
    setPhase("holding");
    progress.setValue(0);
    holdAnimation.current = Animated.timing(progress, {
      toValue: 1,
      duration: HOLD_MS,
      easing: Easing.linear,
      useNativeDriver: false, // animates height
    });
    holdAnimation.current.start(({ finished }) => {
      holdAnimation.current = null;
      if (finished) sendSOS();
    });
  };

  // Released too early: nothing is sent
  const onPressOut = () => {
    if (!holdAnimation.current) return;
    holdAnimation.current.stop();
    holdAnimation.current = null;
    setPhase("idle");
    resetProgress();
  };

  // Leaving the tab cancels a hold in progress
  useEffect(() => {
    if (!isFocused) onPressOut();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFocused]);
  useEffect(() => () => holdAnimation.current?.stop(), []);

  const caption = phase === "sending" ? t("sos.sending") : phase === "holding" ? t("sos.keepHolding") : t("sos.hold");

  return (
    <Screen>
      <ScreenHeader title={t("sos.title")} subtitle={t("sos.subtitle")} />

      <View style={styles.buttonArea}>
        <View style={[styles.halo, phase === "holding" && styles.haloActive]}>
          <Pressable
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            disabled={phase === "sending"}
            accessibilityRole="button"
            accessibilityLabel={t("sos.buttonLabel")}
            style={styles.sosButton}
          >
            <Animated.View
              style={[styles.fill, { height: progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }]}
            />
            <Text style={styles.sosLabel}>SOS</Text>
            <Text style={styles.sosCaption}>{caption}</Text>
          </Pressable>
        </View>
      </View>

      {!!result && (
        <Card style={styles.resultCard}>
          <View style={styles.resultHeader}>
            <Ionicons name="checkmark-circle" size={22} color={colors.success} />
            <Text style={styles.resultTitle}>{t("sos.sentTitle")}</Text>
          </View>
          <Text style={styles.resultText}>{result === "sent" ? t("sos.sentText") : t("sos.sentNoLocation")}</Text>
          <View style={styles.resultActions}>
            <Button style={styles.flex} title={t("home.openChat")} icon="chatbubbles-outline" onPress={() => navigation.navigate("Chat")} />
            <Button style={styles.flex} title={t("home.dismiss")} variant="secondary" onPress={() => setResult(null)} />
          </View>
        </Card>
      )}

      {device ? (
        <Card style={styles.block} onPress={() => navigation.navigate("Device")} accessibilityLabel={t("sos.yourVitals")}>
          <Text style={styles.cardTitle}>{t("sos.yourVitals")}</Text>
          <VitalsSummary latest={latest} />
          {!!latest?.timestamp && <Text style={styles.meta}>{t("vitals.updated", { time: timeAgo(t, latest.timestamp) })}</Text>}
        </Card>
      ) : (
        <Section>
          <ListItem icon="watch-outline" title={t("sos.connectDevice")} subtitle={t("home.connectDeviceText")} onPress={() => navigation.navigate("Device")} />
        </Section>
      )}

      <Section title={t("sos.numbers")}>
        {NUMBERS.map((item) => (
          <ListItem
            key={item.number}
            icon={item.icon}
            iconColor={colors.dangerDark}
            iconBackground={colors.dangerSoft}
            title={t(item.key)}
            value={item.number}
            onPress={() => callNumber(item.number)}
            showChevron={false}
            accessibilityLabel={`${t(item.key)}, ${item.number}`}
            right={<Ionicons name="call" size={18} color={colors.primary} />}
          />
        ))}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  buttonArea: { alignItems: "center", marginVertical: spacing.lg },
  halo: { padding: 14, borderRadius: (BUTTON_SIZE + 28) / 2, backgroundColor: colors.dangerSoft },
  haloActive: { backgroundColor: "#FEE4E2" },
  sosButton: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.danger,
    ...theme.shadow.raised,
  },
  fill: { position: "absolute", left: 0, right: 0, bottom: 0, backgroundColor: colors.dangerDark },
  sosLabel: { fontSize: 44, fontWeight: "800", color: colors.white, letterSpacing: 2 },
  sosCaption: { marginTop: spacing.xs, fontSize: font.sm, fontWeight: "600", color: "rgba(255,255,255,0.92)" },
  resultCard: { marginBottom: spacing.lg, borderColor: "#ABEFC6", backgroundColor: colors.successSoft },
  resultHeader: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  resultTitle: { fontSize: font.lg, fontWeight: "700", color: colors.text },
  resultText: { marginTop: spacing.sm, fontSize: font.md, color: colors.textSecondary, lineHeight: 21 },
  resultActions: { flexDirection: "row", gap: spacing.md, marginTop: spacing.lg },
  block: { marginBottom: spacing.xl },
  cardTitle: { marginBottom: spacing.md, fontSize: font.md, fontWeight: "600", color: colors.text },
  meta: { marginTop: spacing.md, fontSize: font.sm, color: colors.textMuted },
});
