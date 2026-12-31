// screens/ChatScreen.js - chat with the safety control room (the admin dashboard)
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native";
import * as Location from "expo-location";
import { memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, EmptyState } from "../components/ui";
import { ChatContext } from "../contexts/ChatContext";
import { useI18n } from "../i18n";
import { apiRequest } from "../services/api";
import { getSocket } from "../services/socket";
import theme from "../theme";

const { colors, spacing, radius, font } = theme;
const PAGE_SIZE = 30;

// Message ids are MongoDB ObjectIds: comparing them as strings sorts by creation time
const byId = (a, b) => (a._id < b._id ? -1 : a._id > b._id ? 1 : 0);
const keyOf = (m) => String(m._id);

const formatStamp = (value, locale) => {
  const date = new Date(value);
  const time = date.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  return date.toDateString() === new Date().toDateString()
    ? time
    : `${date.toLocaleDateString(locale, { day: "numeric", month: "short" })}, ${time}`;
};

const openInMaps = ({ latitude, longitude }, t) =>
  Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`).catch(() =>
    Alert.alert(t("chat.mapsFailed"))
  );

// One message. Memoised, so typing in the box re-renders the screen but not every message in the list.
const MessageItem = memo(function MessageItem({ item, seen, t, locale }) {
  if (item.sender === "system") {
    return (
      <View style={styles.systemRow}>
        <Ionicons name="information-circle-outline" size={16} color={colors.warning} />
        <View style={styles.flex}>
          <Text style={styles.systemText}>{item.text}</Text>
          <Text style={styles.systemTime}>{formatStamp(item.createdAt, locale)}</Text>
        </View>
      </View>
    );
  }

  const mine = item.sender === "tourist";
  return (
    <View style={[styles.messageRow, mine ? styles.rowMine : styles.rowTheirs]}>
      {!mine && <Text style={styles.author}>{t("chat.controlRoom")}</Text>}
      <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleTheirs]}>
        {!!item.text && <Text style={[styles.messageText, mine && styles.textMine]}>{item.text}</Text>}
        {item.location && (
          <Pressable
            style={styles.locationBox}
            onPress={() => openInMaps(item.location, t)}
            accessibilityRole="link"
            accessibilityLabel={t("chat.openInMaps")}
          >
            <Ionicons name="location" size={20} color={mine ? colors.white : colors.primary} />
            <View>
              <Text style={[styles.locationTitle, mine && styles.textMine]}>
                {mine ? t("chat.youSharedLocation") : t("chat.sharedLocation")}
              </Text>
              <Text style={[styles.locationHint, mine && styles.textMineSoft]}>{t("chat.openInMaps")}</Text>
            </View>
          </Pressable>
        )}
      </View>
      <Text style={styles.meta}>
        {formatStamp(item.createdAt, locale)}
        {mine && seen ? `  ·  ${t("chat.seen")}` : ""}
      </Text>
    </View>
  );
});

export default function ChatScreen() {
  const { t, locale } = useI18n();
  const insets = useSafeAreaInsets();
  const { setChatFocused, clearUnread } = useContext(ChatContext);
  const navigation = useNavigation();
  const route = useRoute();
  const [messages, setMessages] = useState([]); // oldest first
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [sharing, setSharing] = useState(false);
  const focusedRef = useRef(false);

  // Other screens can open the chat with a question ready to send (e.g. "Is this place safe?")
  const draft = route.params?.draft;
  useEffect(() => {
    if (!draft) return;
    setText((current) => current || draft);
    navigation.setParams({ draft: undefined });
  }, [draft, navigation]);

  // A message can arrive twice (API response + socket): keep one copy, in order
  const mergeMessages = useCallback((incoming) => {
    if (!incoming?.length) return;
    setMessages((prev) => {
      const map = new Map(prev.map((m) => [m._id, m]));
      incoming.forEach((m) => map.set(m._id, { ...map.get(m._id), ...m }));
      return [...map.values()].sort(byId);
    });
  }, []);

  const markRead = useCallback(() => {
    apiRequest("/chat/read", "POST")
      .then(() => clearUnread())
      .catch((err) => console.log("Mark as read failed:", err.message));
  }, [clearUnread]);

  const loadMessages = useCallback(
    async ({ initial = false } = {}) => {
      try {
        const res = await apiRequest(`/chat/messages?limit=${PAGE_SIZE}`);
        mergeMessages(res.data);
        if (initial) setHasMore(!!res.hasMore);
        setLoadError(null);
        if (focusedRef.current) markRead();
      } catch (err) {
        if (initial) setLoadError(err.message);
      } finally {
        if (initial) setLoading(false);
      }
    },
    [mergeMessages, markRead]
  );

  const loadOlder = useCallback(async () => {
    if (!hasMore || loadingOlder || !messages.length) return;
    setLoadingOlder(true);
    try {
      const res = await apiRequest(`/chat/messages?limit=${PAGE_SIZE}&before=${messages[0]._id}`);
      mergeMessages(res.data);
      setHasMore(!!res.hasMore);
    } catch (err) {
      console.log("Loading older messages failed:", err.message);
    } finally {
      setLoadingOlder(false);
    }
  }, [hasMore, loadingOlder, messages, mergeMessages]);

  useEffect(() => {
    loadMessages({ initial: true });
  }, [loadMessages]);

  // While this tab is open, new messages count as read
  useFocusEffect(
    useCallback(() => {
      focusedRef.current = true;
      setChatFocused(true);
      markRead();
      return () => {
        focusedRef.current = false;
        setChatFocused(false);
      };
    }, [setChatFocused, markRead])
  );

  // Live updates from the control room
  useEffect(() => {
    const socket = getSocket();
    const onMessage = ({ message } = {}) => {
      if (!message) return;
      mergeMessages([message]);
      if (message.sender !== "tourist" && !message.readAt && focusedRef.current) markRead();
    };
    // The control room read our messages: show "Seen"
    const onRead = ({ reader, readAt } = {}) => {
      if (reader !== "admin") return;
      setMessages((prev) => prev.map((m) => (m.sender === "tourist" && !m.readAt ? { ...m, readAt } : m)));
    };
    // Catch up on anything missed while offline
    const onConnect = () => loadMessages();

    socket.on("chat-message", onMessage);
    socket.on("chat-read", onRead);
    socket.on("connect", onConnect);
    return () => {
      socket.off("chat-message", onMessage);
      socket.off("chat-read", onRead);
      socket.off("connect", onConnect);
    };
  }, [mergeMessages, markRead, loadMessages]);

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      const res = await apiRequest("/chat/messages", "POST", { text: body });
      mergeMessages([res.data]);
      setText((current) => (current.trim() === body ? "" : current)); // keep anything typed meanwhile
    } catch (err) {
      Alert.alert(t("chat.sendFailed"), err.message);
    } finally {
      setSending(false);
    }
  };

  const shareLocation = async () => {
    setSharing(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(t("chat.shareFailed"), t("chat.locationPermission"));
        return;
      }
      const loc =
        (await Location.getLastKnownPositionAsync({ maxAge: 60000 })) ||
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }));
      const res = await apiRequest("/chat/messages", "POST", {
        location: { latitude: loc.coords.latitude, longitude: loc.coords.longitude },
      });
      mergeMessages([res.data]);
    } catch (err) {
      Alert.alert(t("chat.shareFailed"), err.message);
    } finally {
      setSharing(false);
    }
  };

  const confirmShareLocation = () => {
    if (sharing) return;
    Alert.alert(t("chat.shareLocationTitle"), t("chat.shareLocationText"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("chat.share"), onPress: shareLocation },
    ]);
  };

  // Newest first, for the inverted list (which keeps the latest message at the bottom)
  const listData = useMemo(() => [...messages].reverse(), [messages]);
  const lastSeenId = useMemo(() => listData.find((m) => m.sender === "tourist" && m.readAt)?._id, [listData]);

  // Stable between keystrokes, so the list does not redraw its rows while typing
  const renderItem = useCallback(
    ({ item }) => <MessageItem item={item} seen={item._id === lastSeenId} t={t} locale={locale} />,
    [lastSeenId, t, locale]
  );
  const listFooter = useMemo(
    () => (loadingOlder ? <ActivityIndicator style={styles.olderSpinner} color={colors.primary} /> : null),
    [loadingOlder]
  );

  const renderBody = () => {
    if (loading) {
      return (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      );
    }
    if (loadError && !messages.length) {
      return (
        <EmptyState
          icon="cloud-offline-outline"
          title={loadError}
          action={
            <Button
              title={t("common.retry")}
              onPress={() => {
                setLoading(true);
                loadMessages({ initial: true });
              }}
            />
          }
        />
      );
    }
    if (!messages.length) {
      return <EmptyState icon="chatbubbles-outline" title={t("chat.emptyTitle")} text={t("chat.emptyText")} />;
    }
    return (
      <FlatList
        data={listData}
        inverted
        keyExtractor={keyOf}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        onEndReached={loadOlder}
        onEndReachedThreshold={0.3}
        ListFooterComponent={listFooter}
        keyboardShouldPersistTaps="handled"
      />
    );
  };

  const canSend = !!text.trim() && !sending;

  return (
    <KeyboardAvoidingView style={styles.container} behavior="padding">
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <View style={styles.headerIcon}>
          <Ionicons name="shield-checkmark" size={20} color={colors.white} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.headerTitle} accessibilityRole="header">{t("chat.title")}</Text>
          <Text style={styles.headerSubtitle}>{t("chat.subtitle")}</Text>
        </View>
      </View>

      <View style={styles.banner}>
        <Ionicons name="warning-outline" size={16} color={colors.warning} />
        <Text style={styles.bannerText}>{t("chat.dangerBanner")}</Text>
        <Pressable
          style={styles.bannerButton}
          onPress={() => Linking.openURL("tel:112").catch(() => Alert.alert(t("common.callFailed", { number: "112" })))}
          accessibilityRole="button"
          accessibilityLabel={t("home.call112")}
        >
          <Ionicons name="call" size={14} color={colors.white} />
          <Text style={styles.bannerButtonText}>112</Text>
        </Pressable>
      </View>

      <View style={styles.flex}>{renderBody()}</View>

      <View style={styles.inputBar}>
        <Pressable
          style={styles.iconButton}
          onPress={confirmShareLocation}
          disabled={sharing}
          accessibilityRole="button"
          accessibilityLabel={t("chat.shareLocation")}
        >
          {sharing ? <ActivityIndicator size="small" color={colors.primary} /> : <Ionicons name="location-outline" size={24} color={colors.primary} />}
        </Pressable>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          placeholder={t("chat.placeholder")}
          placeholderTextColor={colors.placeholder}
          multiline
          maxLength={2000}
        />
        <Pressable
          style={[styles.sendButton, !canSend && styles.sendButtonDisabled]}
          onPress={send}
          disabled={!canSend}
          accessibilityRole="button"
          accessibilityLabel={t("chat.send")}
        >
          {sending ? <ActivityIndicator size="small" color={colors.white} /> : <Ionicons name="arrow-up" size={20} color={colors.white} />}
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingBottom: spacing.md,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  headerTitle: { fontSize: font.lg, fontWeight: "700", color: colors.text },
  headerSubtitle: { marginTop: 1, fontSize: font.sm, color: colors.textSecondary },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    backgroundColor: colors.warningSoft,
    borderBottomWidth: 1,
    borderBottomColor: "#FEDF89",
  },
  bannerText: { flex: 1, fontSize: font.sm, color: colors.warning },
  bannerButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.danger,
  },
  bannerButtonText: { fontSize: font.sm, fontWeight: "700", color: colors.white },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  listContent: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  olderSpinner: { marginVertical: spacing.md },
  messageRow: { marginVertical: 4, maxWidth: "82%" },
  rowMine: { alignSelf: "flex-end", alignItems: "flex-end" },
  rowTheirs: { alignSelf: "flex-start", alignItems: "flex-start" },
  author: { marginBottom: 2, marginLeft: 4, fontSize: font.xs, fontWeight: "600", color: colors.primary },
  bubble: { paddingVertical: 9, paddingHorizontal: 13, borderRadius: 16 },
  bubbleMine: { backgroundColor: colors.primary, borderBottomRightRadius: 4 },
  bubbleTheirs: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderBottomLeftRadius: 4 },
  messageText: { fontSize: font.md, color: colors.text, lineHeight: 21 },
  textMine: { color: colors.white },
  textMineSoft: { color: "rgba(255,255,255,0.85)" },
  locationBox: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: 2 },
  locationTitle: { fontSize: font.sm, fontWeight: "600", color: colors.text },
  locationHint: { fontSize: font.xs, color: colors.textSecondary },
  meta: { marginTop: 3, marginHorizontal: 4, fontSize: 11, color: colors.textMuted },
  systemRow: {
    flexDirection: "row",
    alignSelf: "center",
    gap: spacing.sm,
    maxWidth: "92%",
    marginVertical: 6,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: "#FEDF89",
    backgroundColor: colors.warningSoft,
  },
  systemText: { fontSize: font.sm, color: colors.text, lineHeight: 19 },
  systemTime: { marginTop: 2, fontSize: 11, color: colors.textMuted },
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  iconButton: { width: 42, height: 44, alignItems: "center", justifyContent: "center" },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    paddingHorizontal: spacing.md,
    paddingTop: Platform.OS === "ios" ? 12 : 9,
    paddingBottom: Platform.OS === "ios" ? 12 : 9,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
    fontSize: font.md,
    color: colors.text,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  sendButtonDisabled: { opacity: 0.4 },
});
