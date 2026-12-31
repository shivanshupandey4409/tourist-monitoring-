import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import * as Location from "expo-location";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Button, EmptyState, IconBadge } from "../components/ui";
import { useI18n } from "../i18n";
import { apiRequest } from "../services/api";
import theme from "../theme";

const { colors, spacing, radius, font } = theme;

type Coordinates = { latitude: number; longitude: number };

type Attraction = {
  _id: string;
  name: string;
  description?: string;
  category?: string;
  location?: { coordinates?: Partial<Coordinates>; address?: string };
  openingHours?: { open?: string; close?: string; holidays?: string[] };
  ticketPrice?: { adult?: number; child?: number; foreign?: number };
  ratings?: { average?: number; count?: number };
  facilities?: string[];
  safetyMetrics?: { crowdDensity?: string; securityLevel?: string; emergencyServices?: string };
  nearbyServices?: { name: string; type: string; distance?: number }[];
};

type Row = Attraction & { km: number | null };

type IconName = keyof typeof Ionicons.glyphMap;

const CATEGORIES = ["All", "Historical", "Religious", "Nature", "Adventure", "Cultural"];
const CATEGORY_ICONS: Record<string, IconName> = {
  Historical: "business-outline",
  Religious: "flower-outline",
  Nature: "leaf-outline",
  Adventure: "trail-sign-outline",
  Cultural: "color-palette-outline",
};
const CROWD_COLORS: Record<string, string> = { Low: colors.success, Medium: colors.warning, High: colors.danger };
const SERVICE_ICONS: Record<string, IconName> = {
  Hospital: "medkit-outline",
  "Police Station": "shield-outline",
  Hotel: "bed-outline",
  Restaurant: "restaurant-outline",
};

const toRad = (deg: number) => (deg * Math.PI) / 180;
const distanceKm = (a: Coordinates, b: Coordinates) => {
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
};
const formatKm = (km: number) => (km < 1 ? `${Math.round(km * 1000)} m` : km < 100 ? `${km.toFixed(1)} km` : `${Math.round(km)} km`);

const coordsOf = (a: Attraction): Coordinates | null => {
  const c = a.location?.coordinates;
  return c && Number.isFinite(c.latitude) && Number.isFinite(c.longitude)
    ? { latitude: c.latitude as number, longitude: c.longitude as number }
    : null;
};

function InfoRow({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.infoRow}>
      <Ionicons name={icon} size={16} color={colors.textMuted} />
      <Text style={styles.infoText}>{text}</Text>
    </View>
  );
}

export default function ExploreScreen() {
  const navigation = useNavigation<any>();
  const { t } = useI18n();
  const [attractions, setAttractions] = useState<Attraction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [myLocation, setMyLocation] = useState<Coordinates | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiRequest("/attractions");
      setAttractions(Array.isArray(res) ? res : res?.data ?? []);
      setError(null);
    } catch (err: any) {
      setError(err?.message || t("explore.loadFailed"));
    }
  }, [t]);

  useEffect(() => {
    load().finally(() => setLoading(false));
    // Distances only if location access was already given - this list never asks for it
    (async () => {
      try {
        const { status } = await Location.getForegroundPermissionsAsync();
        if (status !== "granted") return;
        const pos = await Location.getLastKnownPositionAsync({ maxAge: 10 * 60 * 1000 });
        if (pos) setMyLocation({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
      } catch {
        /* distances are optional */
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // Nearest first when we know where the tourist is, otherwise best rated first
  const rows: Row[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = attractions
      .filter((a) => category === "All" || a.category === category)
      .filter((a) => !q || [a.name, a.location?.address, a.category].some((v) => v?.toLowerCase().includes(q)))
      .map((a) => {
        const c = coordsOf(a);
        return { ...a, km: myLocation && c ? distanceKm(myLocation, c) : null };
      });
    return myLocation
      ? list.sort((x, y) => (x.km ?? Infinity) - (y.km ?? Infinity))
      : list.sort((x, y) => (y.ratings?.average ?? 0) - (x.ratings?.average ?? 0));
  }, [attractions, category, query, myLocation]);

  const categoryLabel = (c?: string) => (c ? t(`explore.cat.${c}`) : "");
  const levelLabel = (level?: string) => (level ? t(`explore.level.${level}`) : "");

  const openDirections = (a: Attraction) => {
    const c = coordsOf(a);
    if (!c) return;
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${c.latitude},${c.longitude}`).catch(() =>
      Alert.alert(t("explore.mapsFailed"))
    );
  };

  const askControlRoom = (a: Attraction) =>
    // pop: true goes back to the existing tabs (React Navigation 7 would otherwise push a second copy)
    navigation.navigate("Tabs", { screen: "Chat", params: { draft: t("explore.askDraft", { name: a.name }) } }, { pop: true });

  const renderDetails = (item: Row) => {
    const hours = item.openingHours;
    const tickets = item.ticketPrice;
    const safety = item.safetyMetrics;
    return (
      <View style={styles.details}>
        {!!item.description && <Text style={styles.description}>{item.description}</Text>}
        {!!item.location?.address && <InfoRow icon="location-outline" text={item.location.address} />}
        {!!hours?.open && (
          <InfoRow
            icon="time-outline"
            text={`${t("explore.open", { open: hours.open, close: hours.close ?? "" })}${
              hours.holidays?.length ? ` · ${t("explore.closedOn", { days: hours.holidays.join(", ") })}` : ""
            }`}
          />
        )}
        {!!tickets && (
          <InfoRow
            icon="ticket-outline"
            text={t("explore.tickets", { adult: tickets.adult ?? "-", child: tickets.child ?? "-", foreign: tickets.foreign ?? "-" })}
          />
        )}
        {!!safety && (
          <View style={styles.safetyBox}>
            <Text style={styles.sectionLabel}>{t("explore.safety")}</Text>
            <InfoRow icon="shield-checkmark-outline" text={t("explore.security", { value: safety.securityLevel ?? "-" })} />
            <InfoRow icon="medkit-outline" text={t("explore.emergencyServices", { value: safety.emergencyServices ?? "-" })} />
            <InfoRow icon="people-outline" text={t("explore.crowdLevel", { value: levelLabel(safety.crowdDensity) || "-" })} />
          </View>
        )}
        {!!item.nearbyServices?.length && (
          <View>
            <Text style={styles.sectionLabel}>{t("explore.nearby")}</Text>
            {item.nearbyServices.map((s) => (
              <InfoRow
                key={`${s.type}-${s.name}`}
                icon={SERVICE_ICONS[s.type] || "ellipse-outline"}
                text={`${s.type}: ${s.name}${Number.isFinite(s.distance) ? ` · ${s.distance} km` : ""}`}
              />
            ))}
          </View>
        )}
        {!!item.facilities?.length && (
          <View style={styles.facilities}>
            {item.facilities.map((f) => (
              <Text key={f} style={styles.facility}>{f}</Text>
            ))}
          </View>
        )}
        <View style={styles.actions}>
          {coordsOf(item) && <Button style={styles.flex} size="sm" title={t("explore.directions")} icon="navigate-outline" onPress={() => openDirections(item)} />}
          <Button style={styles.flex} size="sm" variant="secondary" title={t("explore.isItSafe")} icon="chatbubble-ellipses-outline" onPress={() => askControlRoom(item)} />
        </View>
      </View>
    );
  };

  const renderItem = ({ item }: { item: Row }) => {
    const expanded = expandedId === item._id;
    const crowd = item.safetyMetrics?.crowdDensity;
    return (
      <Pressable
        style={({ pressed }) => [styles.card, pressed && styles.pressed]}
        onPress={() => setExpandedId(expanded ? null : item._id)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityHint={t("explore.details")}
      >
        <View style={styles.cardTop}>
          <IconBadge name={CATEGORY_ICONS[item.category ?? ""] || "location-outline"} size={44} />
          <View style={styles.cardBody}>
            <Text style={styles.name} numberOfLines={expanded ? undefined : 1}>{item.name}</Text>
            <View style={styles.metaRow}>
              {!!item.category && <Text style={styles.metaText}>{categoryLabel(item.category)}</Text>}
              {Number.isFinite(item.ratings?.average) && (
                <Text style={styles.metaText}>
                  ★ {item.ratings?.average?.toFixed(1)}
                  {item.ratings?.count ? ` (${item.ratings.count})` : ""}
                </Text>
              )}
              {item.km !== null && <Text style={styles.metaText}>{t("explore.away", { distance: formatKm(item.km) })}</Text>}
            </View>
            {!!crowd && (
              <View style={styles.badgeRow}>
                <View style={[styles.crowdDot, { backgroundColor: CROWD_COLORS[crowd] || colors.textMuted }]} />
                <Text style={styles.badgeText}>{t("explore.crowds", { level: levelLabel(crowd) })}</Text>
              </View>
            )}
          </View>
          <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={20} color={colors.placeholder} />
        </View>
        {expanded && renderDetails(item)}
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.subtitle}>{myLocation ? t("explore.subtitleNear") : t("explore.subtitle")}</Text>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder={t("explore.search")}
            placeholderTextColor={colors.placeholder}
            returnKeyType="search"
            clearButtonMode="while-editing"
          />
          {!!query && Platform.OS === "android" && (
            <Pressable onPress={() => setQuery("")} accessibilityLabel={t("explore.clearSearch")} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </Pressable>
          )}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {CATEGORIES.map((c) => {
            const active = c === category;
            return (
              <Pressable
                key={c}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setCategory(c)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{c === "All" ? t("explore.all") : categoryLabel(c)}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {loading ? (
        <ActivityIndicator style={styles.center} size="large" color={colors.primary} />
      ) : error && !attractions.length ? (
        <EmptyState
          icon="cloud-offline-outline"
          title={error}
          action={
            <Button
              title={t("common.retry")}
              onPress={() => {
                setLoading(true);
                load().finally(() => setLoading(false));
              }}
            />
          }
        />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item) => item._id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          initialNumToRender={8}
          windowSize={7}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
          ListEmptyComponent={
            <EmptyState icon="search-outline" title={attractions.length ? t("explore.noResults") : t("explore.empty")} />
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.85 },
  container: { flex: 1, backgroundColor: colors.background },
  header: { paddingHorizontal: spacing.lg, paddingTop: spacing.xs },
  subtitle: { marginBottom: spacing.md, fontSize: font.md, color: colors.textSecondary },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    height: 46,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  searchInput: { flex: 1, fontSize: font.md, color: colors.text },
  chips: { gap: spacing.sm, paddingVertical: spacing.md },
  chip: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  chipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipText: { fontSize: font.sm, fontWeight: "500", color: colors.text },
  chipTextActive: { color: colors.white },
  listContent: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxxl },
  card: {
    marginBottom: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cardTop: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  cardBody: { flex: 1 },
  name: { fontSize: font.md, fontWeight: "600", color: colors.text },
  metaRow: { flexDirection: "row", flexWrap: "wrap", columnGap: spacing.md, marginTop: 2 },
  metaText: { fontSize: font.sm, color: colors.textSecondary },
  badgeRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: spacing.xs },
  crowdDot: { width: 8, height: 8, borderRadius: 4 },
  badgeText: { fontSize: font.xs, color: colors.textSecondary },
  details: { marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, gap: spacing.sm },
  description: { fontSize: font.sm, color: colors.text, lineHeight: 20 },
  sectionLabel: { marginTop: spacing.xs, marginBottom: spacing.xs, fontSize: font.sm, fontWeight: "600", color: colors.text },
  safetyBox: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.primarySoft },
  infoRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, marginVertical: 2 },
  infoText: { flex: 1, fontSize: font.sm, color: colors.textSecondary, lineHeight: 18 },
  facilities: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  facility: {
    overflow: "hidden",
    paddingVertical: 3,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: "#F2F4F7",
    fontSize: font.xs,
    color: colors.textSecondary,
  },
  actions: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs },
  center: { flex: 1 },
});
