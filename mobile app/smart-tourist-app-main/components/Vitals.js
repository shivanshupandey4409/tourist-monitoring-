// components/Vitals.js - heart rate + blood oxygen tiles, used on Home, SOS and the device screen
import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { useI18n } from "../i18n";
import { heartRateStatus, spo2Status } from "../services/vitals";
import theme from "../theme";
import { TONES } from "./ui";

const { colors, spacing, radius, font } = theme;

function VitalTile({ icon, iconColor, label, value, unit, status }) {
  const { t } = useI18n();
  const tone = status ? TONES[status.tone] : TONES.neutral;
  const hasValue = Number.isFinite(value);
  return (
    <View style={styles.tile} accessible accessibilityLabel={`${label}: ${hasValue ? `${value} ${unit}` : t("vitals.noReading")}`}>
      <View style={styles.tileTop}>
        <Ionicons name={icon} size={16} color={iconColor} />
        <Text style={styles.label}>{label}</Text>
      </View>
      <Text style={styles.value}>
        {hasValue ? value : "–"}
        <Text style={styles.unit}> {unit}</Text>
      </Text>
      <Text style={[styles.status, { color: hasValue ? tone.foreground : colors.textMuted }]}>
        {hasValue && status ? t(status.key) : t("vitals.noReading")}
      </Text>
    </View>
  );
}

export function VitalsSummary({ latest }) {
  const { t } = useI18n();
  return (
    <View style={styles.row}>
      <VitalTile
        icon="heart"
        iconColor={colors.danger}
        label={t("vitals.heartRate")}
        value={latest?.heartRate}
        unit={t("vitals.bpm")}
        status={heartRateStatus(latest?.heartRate)}
      />
      <VitalTile
        icon="water"
        iconColor={colors.primary}
        label={t("vitals.oxygen")}
        value={latest?.spo2}
        unit="%"
        status={spo2Status(latest?.spo2)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: spacing.md },
  tile: {
    flex: 1,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: colors.border,
  },
  tileTop: { flexDirection: "row", alignItems: "center", gap: 6 },
  label: { fontSize: font.sm, color: colors.textSecondary },
  value: { marginTop: spacing.xs, fontSize: font.display, fontWeight: "700", color: colors.text, letterSpacing: -0.5 },
  unit: { fontSize: font.md, fontWeight: "500", color: colors.textSecondary },
  status: { marginTop: 2, fontSize: font.sm, fontWeight: "600" },
});
