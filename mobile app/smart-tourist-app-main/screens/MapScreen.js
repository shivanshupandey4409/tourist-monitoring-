// screens/MapScreen.js
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useIsFocused } from "@react-navigation/native";
import * as Location from "expo-location";
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import MapView, { Circle, Marker } from "react-native-maps";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useI18n } from "../i18n";
import { apiRequest } from "../services/api";
import { getSocket } from "../services/socket";
import theme from "../theme";

const { colors, spacing, radius, font } = theme;

const ZONE_COLORS = {
  safe: { stroke: "#079455", fill: "rgba(7,148,85,0.16)" },
  caution: { stroke: "#DC6803", fill: "rgba(220,104,3,0.16)" },
  danger: { stroke: "#D92D20", fill: "rgba(217,45,32,0.18)" },
};
const ZONE_LABEL_KEYS = { safe: "map.safe", caution: "map.caution", danger: "map.danger" };

// Haversine distance in meters
const getDistanceInMeters = (lat1, lon1, lat2, lon2) => {
  const R = 6371e3;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

const LOCATION_UPLOAD_INTERVAL_MS = 15000;
// Fallback only - changes normally arrive instantly over the socket
const GEOFENCE_REFRESH_INTERVAL_MS = 60 * 1000;

export default function MapScreen() {
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  // callbacks below are created once; this keeps their texts in the current language
  const tRef = useRef(t);
  tRef.current = t;
  const [location, setLocation] = useState(null);
  const [geofences, setGeofences] = useState([]);
  const [errorMsg, setErrorMsg] = useState(null);
  const [dangerZoneNames, setDangerZoneNames] = useState([]); // danger zones the user is inside right now

  // Refs so callbacks always see current data without re-subscribing
  const geofencesRef = useRef([]);
  const insideZonesRef = useRef(new Set()); // danger zones the user is currently inside
  const lastCoordsRef = useRef(null);
  const lastUploadRef = useRef(0);
  const latestLocationRef = useRef(null);
  const mapRef = useRef(null);

  // The tab stays mounted: keep checking zones in the background, but only redraw the map while it is visible
  const isFocused = useIsFocused();
  const focusedRef = useRef(isFocused);
  useEffect(() => {
    focusedRef.current = isFocused;
    if (isFocused && latestLocationRef.current) setLocation(latestLocationRef.current);
  }, [isFocused]);

  const refreshDangerBanner = useCallback(() => {
    setDangerZoneNames(
      geofencesRef.current.filter((f) => insideZonesRef.current.has(f._id)).map((f) => f.name)
    );
  }, []);

  // Alert + report only when the user ENTERS a danger zone, not on every GPS tick inside it
  const checkGeofenceBreach = useCallback(({ latitude, longitude }) => {
    let changed = false;
    for (const fence of geofencesRef.current) {
      if (fence.dangerLevel !== "danger") continue;
      const [lng, lat] = fence.location.coordinates;
      const inside = getDistanceInMeters(latitude, longitude, lat, lng) <= fence.radius;
      const wasInside = insideZonesRef.current.has(fence._id);

      if (inside && !wasInside) {
        insideZonesRef.current.add(fence._id);
        changed = true;
        Alert.alert(tRef.current("map.dangerAlertTitle"), tRef.current("map.dangerAlertText", { name: fence.name }));
        apiRequest("/incidents", "POST", {
          type: "Geofence Breach",
          fenceId: fence._id,
          latitude,
          longitude,
        }).catch((err) => console.log("Failed to report geofence breach:", err.message));
      } else if (!inside && wasInside) {
        insideZonesRef.current.delete(fence._id);
        changed = true;
      }
    }
    if (changed) refreshDangerBanner();
  }, [refreshDangerBanner]);

  const recenter = () => {
    const loc = latestLocationRef.current;
    if (!loc || !mapRef.current) return;
    mapRef.current.animateToRegion(
      { latitude: loc.coords.latitude, longitude: loc.coords.longitude, latitudeDelta: 0.02, longitudeDelta: 0.02 },
      500
    );
  };

  const fetchGeofences = useCallback(async () => {
    try {
      const response = await apiRequest("/geofences");
      if (!response.success) return;
      const fences = response.data;
      geofencesRef.current = fences;
      setGeofences(fences);

      // Forget zones that were deleted or are no longer "danger", so they can alert again later
      const dangerIds = new Set(fences.filter((f) => f.dangerLevel === "danger").map((f) => f._id));
      for (const id of insideZonesRef.current) {
        if (!dangerIds.has(id)) insideZonesRef.current.delete(id);
      }
      refreshDangerBanner();

      // Re-check right away: a zone may now cover a user who is standing still
      // (the location watcher only fires after the user moves)
      if (lastCoordsRef.current) checkGeofenceBreach(lastCoordsRef.current);
    } catch (err) {
      console.log("Failed to fetch geofences:", err.message);
    }
  }, [checkGeofenceBreach, refreshDangerBanner]);

  // Reload whenever the Map tab is opened (tabs stay mounted in the background)
  useFocusEffect(
    useCallback(() => {
      fetchGeofences();
    }, [fetchGeofences])
  );

  // Instant updates when an admin creates/edits/deletes a zone
  useEffect(() => {
    const socket = getSocket();
    socket.on("geofences-updated", fetchGeofences);
    socket.on("connect", fetchGeofences); // catch up on anything missed while offline
    return () => {
      socket.off("geofences-updated", fetchGeofences);
      socket.off("connect", fetchGeofences);
    };
  }, [fetchGeofences]);

  // Location watcher - subscribe once; clean up properly when the screen unmounts
  useEffect(() => {
    let subscription = null;
    let cancelled = false;

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        setErrorMsg("permission");
        return;
      }

      const watcher = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 5 },
        (loc) => {
          latestLocationRef.current = loc;
          // Re-render (redraw the map) only while the tab is visible; the first fix is always shown
          setLocation((prev) => (focusedRef.current || !prev ? loc : prev));
          const { latitude, longitude, accuracy } = loc.coords;
          lastCoordsRef.current = { latitude, longitude };
          checkGeofenceBreach({ latitude, longitude });

          // Throttle uploads - the UI updates every 5s but the server doesn't need to
          const now = Date.now();
          if (now - lastUploadRef.current >= LOCATION_UPLOAD_INTERVAL_MS) {
            lastUploadRef.current = now;
            apiRequest("/location/update", "POST", { latitude, longitude, accuracy })
              .catch((err) => console.log("Location upload failed:", err.message));
          }
        }
      );

      // If the screen unmounted while we were awaiting, stop immediately
      if (cancelled) watcher.remove();
      else subscription = watcher;
    })().catch((err) => setErrorMsg(err.message));

    const refreshTimer = setInterval(fetchGeofences, GEOFENCE_REFRESH_INTERVAL_MS);

    return () => {
      cancelled = true;
      subscription?.remove();
      clearInterval(refreshTimer);
    };
  }, [fetchGeofences, checkGeofenceBreach]);

  if (errorMsg) {
    return (
      <View style={[styles.container, styles.center]}>
        <Ionicons name="location-outline" size={36} color={colors.textMuted} />
        <Text style={styles.errorText}>{errorMsg === "permission" ? t("map.permissionDenied") : errorMsg}</Text>
      </View>
    );
  }

  if (!location) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <MapView
        ref={mapRef}
        style={styles.map}
        showsUserLocation
        followsUserLocation
        initialRegion={{
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        }}
      >
        {/* Marker for user */}
        <Marker
          coordinate={{
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
          }}
          title={t("map.youAreHere")}
        />

        {/* Geofences. The key includes updatedAt so an edited zone is re-created:
            react-native-maps often doesn't redraw a Circle whose center/radius/color change. */}
        {geofences.map((fence) => {
          const zone = ZONE_COLORS[fence.dangerLevel] || ZONE_COLORS.safe;
          return (
            <Circle
              key={`${fence._id}-${fence.updatedAt}`}
              center={{
                latitude: fence.location.coordinates[1],
                longitude: fence.location.coordinates[0],
              }}
              radius={fence.radius}
              strokeColor={zone.stroke}
              strokeWidth={2}
              fillColor={zone.fill}
            />
          );
        })}
      </MapView>

      {/* Stays on screen while the tourist is inside a danger zone (the popup only shows once) */}
      {dangerZoneNames.length > 0 && (
        <View style={[styles.dangerBanner, { top: insets.top + spacing.md }]} accessibilityLiveRegion="assertive">
          <Ionicons name="warning" size={20} color={colors.white} />
          <Text style={styles.dangerText}>{t("map.inDangerZone", { names: dangerZoneNames.join(", ") })}</Text>
        </View>
      )}

      <TouchableOpacity
        style={styles.recenterButton}
        onPress={recenter}
        accessibilityRole="button"
        accessibilityLabel={t("map.recenter")}
      >
        <Ionicons name="locate" size={22} color={colors.primary} />
      </TouchableOpacity>

      <View style={styles.legend}>
        {Object.keys(ZONE_LABEL_KEYS).map((level) => (
          <View key={level} style={styles.legendItem}>
            <View style={[styles.legendSwatch, { borderColor: ZONE_COLORS[level].stroke, backgroundColor: ZONE_COLORS[level].fill }]} />
            <Text style={styles.legendText}>{t(ZONE_LABEL_KEYS[level])}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  center: { justifyContent: "center", alignItems: "center", padding: spacing.xxl, gap: spacing.md },
  errorText: { fontSize: font.md, color: colors.textSecondary, textAlign: "center", lineHeight: 21 },
  map: { width: "100%", height: "100%" },
  dangerBanner: {
    position: "absolute",
    left: spacing.md,
    right: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    backgroundColor: colors.danger,
    ...theme.shadow.raised,
  },
  dangerText: { flex: 1, color: colors.white, fontWeight: "600", fontSize: font.sm, lineHeight: 19 },
  recenterButton: {
    position: "absolute",
    right: spacing.md,
    bottom: 72,
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...theme.shadow.raised,
  },
  legend: {
    position: "absolute",
    left: spacing.md,
    bottom: spacing.lg,
    flexDirection: "row",
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    ...theme.shadow.card,
  },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendSwatch: { width: 12, height: 12, borderRadius: 6, borderWidth: 2 },
  legendText: { fontSize: font.xs, color: colors.text, fontWeight: "600" },
});
