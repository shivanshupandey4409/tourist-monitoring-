// screens/DeviceScreen.js - pair a smart band / watch and see its heart rate and blood oxygen
import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, Platform, Share, StyleSheet, Text, View } from "react-native";
import { VitalsSummary } from "../components/Vitals";
import { Badge, Button, Card, Field, IconBadge, ListItem, Screen, Section } from "../components/ui";
import { useDevice } from "../contexts/DeviceContext";
import { timeAgo, useI18n } from "../i18n";
import { API_BASE } from "../services/api";
import { BLE_ERRORS, prepareBluetooth, startScan } from "../services/ble";
import { heartRateStatus, spo2Status } from "../services/vitals";
import theme from "../theme";

const { colors, spacing, radius, font } = theme;
const SCAN_SECONDS = 20;

const TYPE_ICONS = { ble: "watch-outline", wifi: "wifi", demo: "flask-outline" };

function SetupRow({ label, value }) {
  return (
    <View style={styles.setupRow}>
      <Text style={styles.setupLabel}>{label}</Text>
      <Text style={styles.setupValue} selectable>{value}</Text>
    </View>
  );
}

function ReadingRow({ reading, locale, isLast }) {
  const { t } = useI18n();
  const toneColor = (status) => (status ? { danger: colors.danger, warning: colors.warning, success: colors.text }[status.tone] : colors.text);
  return (
    <View style={[styles.readingRow, !isLast && styles.readingDivider]}>
      <Text style={styles.readingTime}>
        {new Date(reading.timestamp).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
      </Text>
      <Text style={[styles.readingValue, { color: toneColor(heartRateStatus(reading.heartRate)) }]}>
        {Number.isFinite(reading.heartRate) ? `${reading.heartRate} ${t("vitals.bpm")}` : "–"}
      </Text>
      <Text style={[styles.readingValue, { color: toneColor(spo2Status(reading.spo2)) }]}>
        {Number.isFinite(reading.spo2) ? `${reading.spo2}%` : "–"}
      </Text>
    </View>
  );
}

export default function DeviceScreen() {
  const { t, locale } = useI18n();
  const { device, latest, history, link, error, loading, bleSupported, pair, unpair, simulate } = useDevice();
  const [panel, setPanel] = useState(null); // null | "ble" | "wifi"
  const [scanning, setScanning] = useState(false);
  const [found, setFound] = useState([]);
  const [connectingId, setConnectingId] = useState(null);
  const [wifiForm, setWifiForm] = useState({ deviceId: "", name: "" });
  const [wifiError, setWifiError] = useState(null);
  const [setup, setSetup] = useState(null); // details to enter in a Wi-Fi band, shown once after pairing
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState(null);
  const stopScanRef = useRef(null);
  const scanTimer = useRef(null);

  const bleMessage = (code) =>
    ({
      [BLE_ERRORS.unavailable]: t("device.bleUnavailableText"),
      [BLE_ERRORS.permission]: t("device.blePermission"),
      [BLE_ERRORS.off]: t("device.bluetoothOff"),
      [BLE_ERRORS.notSupported]: t("device.notSupported"),
    }[code]);

  const stopScan = useCallback(() => {
    clearTimeout(scanTimer.current);
    stopScanRef.current?.();
    stopScanRef.current = null;
    setScanning(false);
  }, []);
  useEffect(() => stopScan, [stopScan]); // stop scanning when leaving the screen

  const startBleScan = async () => {
    if (!bleSupported) {
      Alert.alert(t("device.bleUnavailableTitle"), t("device.bleUnavailableText"));
      return;
    }
    stopScan();
    setPanel("ble");
    setFound([]);
    try {
      await prepareBluetooth();
      setScanning(true);
      stopScanRef.current = startScan(
        (d) =>
          setFound((list) =>
            // devices that advertise heart rate / oxygen first, then the strongest signal
            [...list, d].sort((a, b) => Number(b.heartRate || b.oxygen) - Number(a.heartRate || a.oxygen) || (b.rssi ?? -127) - (a.rssi ?? -127))
          ),
        (err) => {
          stopScan();
          Alert.alert(t("device.connectFailed"), err.message);
        }
      );
      scanTimer.current = setTimeout(stopScan, SCAN_SECONDS * 1000); // scanning drains the battery
    } catch (err) {
      setScanning(false);
      Alert.alert(t("device.connectFailed"), bleMessage(err.message) || err.message);
    }
  };

  const connectFound = async (candidate) => {
    stopScan();
    setConnectingId(candidate.id);
    try {
      await pair({ type: "ble", deviceId: candidate.id, name: candidate.name });
      setPanel(null);
    } catch (err) {
      Alert.alert(t("device.pairFailed"), err.message);
    } finally {
      setConnectingId(null);
    }
  };

  const pairWifi = async () => {
    const deviceId = wifiForm.deviceId.trim();
    if (!deviceId) {
      setWifiError(t("validation.required"));
      return;
    }
    setBusy("wifi");
    setWifiError(null);
    try {
      const data = await pair({ type: "wifi", deviceId, name: wifiForm.name.trim() || undefined });
      setSetup({ deviceId, deviceKey: data.deviceKey, endpoint: `${API_BASE}/sensor/sensor-data` });
      setPanel(null);
    } catch (err) {
      setWifiError(err.message);
    } finally {
      setBusy(null);
    }
  };

  const pairDemo = async () => {
    setBusy("demo");
    try {
      await pair({ type: "demo" });
    } catch (err) {
      Alert.alert(t("device.pairFailed"), err.message);
    } finally {
      setBusy(null);
    }
  };

  const confirmRemove = () =>
    Alert.alert(t("device.remove"), t("device.removeConfirm", { name: device.name }), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.remove"),
        style: "destructive",
        onPress: async () => {
          setBusy("remove");
          try {
            await unpair();
            setSetup(null);
            setNotice(null);
          } catch (err) {
            Alert.alert(t("device.remove"), err.message);
          } finally {
            setBusy(null);
          }
        },
      },
    ]);

  const runTest = async (kind) => {
    setBusy(kind);
    const result = await simulate(kind);
    setBusy(null);
    if (result) setNotice(t("device.testSent"));
  };

  const shareSetup = () =>
    Share.share({
      message: `${t("device.wifiIdLabel")}: ${setup.deviceId}\n${t("device.keyLabel")}: ${setup.deviceKey}\n${t("device.serverUrl")}: ${setup.endpoint}`,
    }).catch(() => {});

  if (loading) {
    return (
      <Screen insetTop={false} scroll={false} contentStyle={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </Screen>
    );
  }

  // ----- No device yet: choose how to connect -----
  if (!device) {
    return (
      <Screen insetTop={false}>
        <Card style={styles.intro}>
          <IconBadge name="watch-outline" size={48} />
          <Text style={styles.introTitle}>{t("device.introTitle")}</Text>
          <Text style={styles.introText}>{t("device.introText")}</Text>
        </Card>

        <Section title={t("device.choose")}>
          <ListItem icon="bluetooth" title={t("device.ble")} subtitle={t("device.bleText")} onPress={startBleScan} />
          <ListItem icon="wifi" title={t("device.wifi")} subtitle={t("device.wifiText")} onPress={() => setPanel(panel === "wifi" ? null : "wifi")} />
          <ListItem
            icon="flask-outline"
            title={t("device.demo")}
            subtitle={t("device.demoText")}
            onPress={pairDemo}
            right={busy === "demo" ? <ActivityIndicator color={colors.primary} /> : null}
          />
        </Section>

        {panel === "ble" && (
          <Section title={scanning ? t("device.scanning") : t("device.ble")} footer={t("device.scanHint")}>
            {found.length === 0 ? (
              <ListItem
                title={scanning ? t("device.scanning") : t("device.noneFound")}
                right={scanning ? <ActivityIndicator color={colors.primary} /> : null}
              />
            ) : (
              found.map((d) => (
                <ListItem
                  key={d.id}
                  icon="watch-outline"
                  title={d.name}
                  subtitle={[d.heartRate && t("device.supportsHr"), d.oxygen && t("device.supportsSpo2")].filter(Boolean).join(" · ") || undefined}
                  onPress={() => connectFound(d)}
                  showChevron={false}
                  right={connectingId === d.id ? <ActivityIndicator color={colors.primary} /> : <Text style={styles.link}>{t("device.connect")}</Text>}
                />
              ))
            )}
            <ListItem
              title={scanning ? t("device.stopScan") : t("device.scanAgain")}
              onPress={scanning ? stopScan : startBleScan}
              showChevron={false}
              icon={scanning ? "stop-circle-outline" : "refresh"}
            />
          </Section>
        )}

        {panel === "wifi" && (
          <Card>
            <Field
              label={t("device.wifiIdLabel")}
              hint={t("device.wifiIdHint")}
              value={wifiForm.deviceId}
              onChangeText={(text) => setWifiForm((f) => ({ ...f, deviceId: text }))}
              autoCapitalize="characters"
              autoCorrect={false}
              error={wifiError}
            />
            <Field label={t("device.wifiNameLabel")} value={wifiForm.name} onChangeText={(text) => setWifiForm((f) => ({ ...f, name: text }))} />
            <Button title={t("device.pair")} icon="link-outline" onPress={pairWifi} loading={busy === "wifi"} />
          </Card>
        )}
      </Screen>
    );
  }

  // ----- Paired device -----
  const typeLabel = { ble: t("device.typeBle"), wifi: t("device.typeWifi"), demo: t("device.typeDemo") }[device.type];
  const [statusKey, statusTone] =
    link === "live" ? ["device.statusLive", "success"] : link === "connecting" ? ["device.statusConnecting", "warning"] : ["device.statusOffline", "neutral"];
  const battery = latest?.battery ?? device.battery;

  return (
    <Screen insetTop={false}>
      <Card style={styles.block}>
        <View style={styles.deviceHeader}>
          <IconBadge name={TYPE_ICONS[device.type] || "watch-outline"} />
          <View style={styles.flex}>
            <Text style={styles.deviceName} numberOfLines={1}>{device.name}</Text>
            <Text style={styles.deviceType}>{typeLabel}</Text>
          </View>
          <Badge label={t(statusKey)} tone={statusTone} />
        </View>

        {device.type === "ble" && !!error && (
          <View style={styles.errorBox}>
            <Ionicons name="alert-circle" size={18} color={colors.dangerDark} />
            <Text style={styles.errorText}>{bleMessage(error) || t("device.connectFailed")}</Text>
          </View>
        )}

        <VitalsSummary latest={latest} />
        <Text style={styles.meta}>
          {latest?.timestamp ? t("device.lastReading", { time: timeAgo(t, latest.timestamp) }) : t("device.noReadingYet")}
          {Number.isFinite(battery) ? ` · ${t("vitals.battery", { value: battery })}` : ""}
        </Text>
      </Card>

      {!!setup && (
        <Card style={styles.block}>
          <Text style={styles.cardTitle}>{t("device.keyTitle")}</Text>
          <Text style={styles.cardText}>{t("device.keyText")}</Text>
          <SetupRow label={t("device.wifiIdLabel")} value={setup.deviceId} />
          <SetupRow label={t("device.keyLabel")} value={setup.deviceKey} />
          <SetupRow label={t("device.serverUrl")} value={setup.endpoint} />
          <Button style={styles.shareButton} title={t("device.shareSetup")} variant="secondary" icon="share-outline" onPress={shareSetup} />
        </Card>
      )}

      {device.type === "demo" && (
        <Section title={t("device.test")} footer={notice || t("device.testText")}>
          <ListItem
            icon="heart-outline"
            iconColor={colors.dangerDark}
            iconBackground={colors.dangerSoft}
            title={t("device.simulateHeart")}
            onPress={() => runTest("heart")}
            showChevron={false}
            right={busy === "heart" ? <ActivityIndicator color={colors.primary} /> : null}
          />
          <ListItem
            icon="water-outline"
            iconColor={colors.dangerDark}
            iconBackground={colors.dangerSoft}
            title={t("device.simulateOxygen")}
            onPress={() => runTest("oxygen")}
            showChevron={false}
            right={busy === "oxygen" ? <ActivityIndicator color={colors.primary} /> : null}
          />
        </Section>
      )}

      <Section title={t("device.recent")} footer={t("device.ranges")}>
        {history.length === 0 ? (
          <ListItem title={t("device.noReadings")} />
        ) : (
          <View>
            <View style={[styles.readingRow, styles.readingHead, styles.readingDivider]}>
              <Text style={[styles.readingTime, styles.headText]} />
              <Text style={[styles.readingValue, styles.headText]}>{t("vitals.heartRate")}</Text>
              <Text style={[styles.readingValue, styles.headText]}>{t("vitals.oxygen")}</Text>
            </View>
            {history.slice(0, 8).map((reading, index, list) => (
              <ReadingRow key={`${reading.timestamp}-${index}`} reading={reading} locale={locale} isLast={index === list.length - 1} />
            ))}
          </View>
        )}
      </Section>

      <Button title={t("device.remove")} variant="dangerOutline" icon="trash-outline" onPress={confirmRemove} loading={busy === "remove"} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center" },
  intro: { alignItems: "center", marginBottom: spacing.xl, paddingVertical: spacing.xxl, gap: spacing.sm },
  introTitle: { marginTop: spacing.sm, fontSize: font.lg, fontWeight: "700", color: colors.text, textAlign: "center" },
  introText: { fontSize: font.md, color: colors.textSecondary, textAlign: "center", lineHeight: 21 },
  link: { fontSize: font.md, fontWeight: "600", color: colors.primary },
  block: { marginBottom: spacing.xl },
  deviceHeader: { flexDirection: "row", alignItems: "center", gap: spacing.md, marginBottom: spacing.lg },
  deviceName: { fontSize: font.lg, fontWeight: "600", color: colors.text },
  deviceType: { marginTop: 2, fontSize: font.sm, color: colors.textSecondary },
  meta: { marginTop: spacing.md, fontSize: font.sm, color: colors.textMuted },
  errorBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
    padding: spacing.md,
    marginBottom: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.dangerSoft,
  },
  errorText: { flex: 1, fontSize: font.sm, color: colors.dangerDark, lineHeight: 19 },
  cardTitle: { fontSize: font.md, fontWeight: "600", color: colors.text },
  cardText: { marginTop: spacing.xs, marginBottom: spacing.md, fontSize: font.sm, color: colors.textSecondary, lineHeight: 19 },
  setupRow: { paddingVertical: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderStrong },
  setupLabel: { fontSize: font.xs, fontWeight: "600", color: colors.textMuted, textTransform: "uppercase", letterSpacing: 0.5 },
  setupValue: { marginTop: 2, fontSize: font.md, color: colors.text, fontFamily: Platform.select({ ios: "Menlo", default: "monospace" }) },
  shareButton: { marginTop: spacing.md },
  readingRow: { flexDirection: "row", alignItems: "center", paddingVertical: spacing.md, paddingHorizontal: spacing.lg },
  readingHead: { paddingVertical: spacing.sm, backgroundColor: "#F9FAFB" },
  headText: { fontSize: font.xs, fontWeight: "600", color: colors.textMuted },
  readingDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderStrong },
  readingTime: { flex: 1.2, fontSize: font.sm, color: colors.textSecondary },
  readingValue: { flex: 1, fontSize: font.md, fontWeight: "600", textAlign: "right" },
});
