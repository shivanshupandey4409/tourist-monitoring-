import "react-native-gesture-handler";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { NavigationContainer, DefaultTheme, createNavigationContainerRef } from "@react-navigation/native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { SafeAreaProvider } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import AsyncStorage from "@react-native-async-storage/async-storage";

import HomeScreen from "./screens/HomeScreen";
import ExploreScreen from "./screens/ExploreScreen";
import ProfileScreen from "./screens/ProfileScreen";
import LoginScreen from "./screens/LoginScreen";
import MapScreen from "./screens/MapScreen";
import RegistrationScreen from "./screens/RegistrationScreen";
import EmergencyScreen from "./screens/EmergencyScreen";
import ChatScreen from "./screens/ChatScreen";
import DeviceScreen from "./screens/DeviceScreen";
import LanguageScreen from "./screens/LanguageScreen";
import { AuthContext } from "./contexts/AuthContext";
import { ChatContext } from "./contexts/ChatContext";
import { DeviceProvider } from "./contexts/DeviceContext";
import { LanguageProvider, useI18n } from "./i18n";
import { apiRequest, setUnauthorizedHandler, TOKEN_KEY } from "./services/api";
import { disconnectSocket, getSocket } from "./services/socket";
import theme from "./theme";

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();
// Lets code outside the screens (the new-message popup) switch tabs
const navigationRef = createNavigationContainerRef();

const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: theme.colors.primary,
    background: theme.colors.background,
    card: theme.colors.surface,
    text: theme.colors.text,
    border: theme.colors.border,
  },
};

const stackScreenOptions = {
  headerShadowVisible: false,
  headerStyle: { backgroundColor: theme.colors.background },
  headerTintColor: theme.colors.text,
  headerTitleStyle: { fontWeight: "600" },
  headerBackButtonDisplayMode: "minimal",
};

// [focused, unfocused] icon names
const TAB_ICONS = {
  Home: ["home", "home-outline"],
  Map: ["map", "map-outline"],
  SOS: ["alert-circle", "alert-circle-outline"],
  Chat: ["chatbubbles", "chatbubbles-outline"],
  Profile: ["person-circle", "person-circle-outline"],
};

function MainTabs() {
  const { t } = useI18n();
  const [unread, setUnread] = useState(0);
  const chatFocusedRef = useRef(false);
  const popupOpenRef = useRef(false);
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    let active = true;
    const refreshUnread = () =>
      apiRequest("/chat/unread")
        .then((res) => {
          if (active && res.success) setUnread(chatFocusedRef.current ? 0 : res.data.count);
        })
        .catch(() => {});

    // A reply from the control room while the tourist is on another tab: badge + popup
    const onMessage = ({ message } = {}) => {
      if (!message || message.sender === "tourist" || message.readAt || chatFocusedRef.current) return;
      setUnread((count) => count + 1);
      if (popupOpenRef.current) return; // one popup at a time
      popupOpenRef.current = true;
      const close = () => {
        popupOpenRef.current = false;
      };
      const tr = tRef.current;
      Alert.alert(
        message.sender === "system" ? tr("chat.safetyUpdate") : tr("chat.newMessageTitle"),
        message.text || tr("chat.locationMessage"),
        [
          { text: tr("chat.later"), style: "cancel", onPress: close },
          {
            text: tr("home.openChat"),
            onPress: () => {
              close();
              // pop: true returns to the existing tabs instead of stacking a second copy on top
              if (navigationRef.isReady()) navigationRef.navigate("Tabs", { screen: "Chat" }, { pop: true });
            },
          },
        ],
        { cancelable: true, onDismiss: close }
      );
    };

    refreshUnread();
    const socket = getSocket();
    socket.on("chat-message", onMessage);
    socket.on("connect", refreshUnread); // catch up after being offline
    return () => {
      active = false;
      socket.off("chat-message", onMessage);
      socket.off("connect", refreshUnread);
    };
  }, []);

  const chatContext = useMemo(
    () => ({
      setChatFocused: (focused) => {
        chatFocusedRef.current = focused;
      },
      clearUnread: () => setUnread(0),
    }),
    []
  );

  return (
    <ChatContext.Provider value={chatContext}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: route.name === "SOS" ? theme.colors.danger : theme.colors.primary,
          tabBarInactiveTintColor: theme.colors.textMuted,
          tabBarHideOnKeyboard: true,
          tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
          tabBarStyle: { borderTopColor: theme.colors.border, backgroundColor: theme.colors.surface },
          tabBarIcon: ({ focused, color, size }) => (
            <Ionicons name={TAB_ICONS[route.name][focused ? 0 : 1]} size={size} color={color} />
          ),
        })}
      >
        <Tab.Screen name="Home" component={HomeScreen} options={{ title: t("tabs.home") }} />
        <Tab.Screen name="Map" component={MapScreen} options={{ title: t("tabs.map") }} />
        <Tab.Screen name="SOS" component={EmergencyScreen} options={{ title: t("tabs.sos") }} />
        <Tab.Screen
          name="Chat"
          component={ChatScreen}
          options={{ title: t("tabs.chat"), tabBarBadge: unread > 0 ? (unread > 99 ? "99+" : unread) : undefined }}
        />
        <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: t("tabs.profile") }} />
      </Tab.Navigator>
    </ChatContext.Provider>
  );
}

function AppStack() {
  const { t } = useI18n();
  return (
    <DeviceProvider>
      <Stack.Navigator screenOptions={stackScreenOptions}>
        <Stack.Screen name="Tabs" component={MainTabs} options={{ headerShown: false }} />
        <Stack.Screen name="Explore" component={ExploreScreen} options={{ title: t("explore.title") }} />
        <Stack.Screen name="Device" component={DeviceScreen} options={{ title: t("device.title") }} />
        <Stack.Screen name="Language" component={LanguageScreen} options={{ title: t("language.title") }} />
      </Stack.Navigator>
    </DeviceProvider>
  );
}

function AuthStack() {
  const { t } = useI18n();
  return (
    <Stack.Navigator screenOptions={stackScreenOptions}>
      <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Registration" component={RegistrationScreen} options={{ title: t("register.title") }} />
      <Stack.Screen name="Language" component={LanguageScreen} options={{ title: t("language.title") }} />
    </Stack.Navigator>
  );
}

function Splash() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: theme.colors.background }}>
      <ActivityIndicator size="large" color={theme.colors.primary} />
    </View>
  );
}

function Root() {
  const { ready } = useI18n();
  const [isLoading, setIsLoading] = useState(true);
  const [userToken, setUserToken] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const token = await AsyncStorage.getItem(TOKEN_KEY);
        if (token) setUserToken(token);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  // signIn / signUp return { ok, error } so the screens can show the problem next to the form
  const authContext = useMemo(() => {
    const storeToken = async (response) => {
      const token = response?.success ? response.data?.token : null;
      if (!token) return false;
      await AsyncStorage.setItem(TOKEN_KEY, token);
      setUserToken(token);
      return true;
    };

    const signOut = async () => {
      await AsyncStorage.removeItem(TOKEN_KEY);
      disconnectSocket(); // the next user must not receive this user's private messages
      setUserToken(null);
    };

    return {
      signIn: async (email, password) => {
        try {
          const ok = await storeToken(await apiRequest("/auth/login", "POST", { email: email.trim(), password }));
          return { ok };
        } catch (error) {
          return { ok: false, error: error.message };
        }
      },
      signUp: async (userData) => {
        try {
          const ok = await storeToken(await apiRequest("/auth/register", "POST", userData));
          return { ok };
        } catch (error) {
          return { ok: false, error: error.message };
        }
      },
      signOut,
    };
  }, []);

  // Expired or invalid token -> back to the login screen
  useEffect(() => {
    setUnauthorizedHandler(() => {
      authContext.signOut();
    });
    return () => setUnauthorizedHandler(null);
  }, [authContext]);

  if (isLoading || !ready) return <Splash />;

  return (
    <AuthContext.Provider value={authContext}>
      <NavigationContainer ref={navigationRef} theme={navigationTheme}>
        {userToken ? <AppStack /> : <AuthStack />}
      </NavigationContainer>
    </AuthContext.Provider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <LanguageProvider>
        <Root />
      </LanguageProvider>
    </SafeAreaProvider>
  );
}
