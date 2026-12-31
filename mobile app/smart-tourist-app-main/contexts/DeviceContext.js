// contexts/DeviceContext.js - the tourist's health device (smart band / watch), shared by all screens.
//  - ble:  the phone reads the band over Bluetooth and uploads readings every few seconds
//  - wifi: the band posts readings itself; the app shows them live via the socket
//  - demo: the app simulates a band (for trying the feature without hardware)
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { apiRequest } from "../services/api";
import { BLE_ERRORS, bleAvailable, connectAndMonitor } from "../services/ble";
import { getSocket } from "../services/socket";

const DeviceContext = createContext(null);
export const useDevice = () => useContext(DeviceContext);

const READING_INTERVAL_MS = 5000;
const RECONNECT_DELAY_MS = 15000;
const WIFI_STALE_MS = 2 * 60 * 1000;
const HISTORY_SIZE = 20;

const toReading = (r) => ({
  heartRate: r?.heartbeat ?? r?.heartRate ?? null,
  spo2: r?.spo2 ?? null,
  battery: r?.battery ?? null,
  timestamp: r?.timestamp || new Date().toISOString(),
});

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const randomStep = (size) => Math.round((Math.random() * 2 - 1) * size);

export function DeviceProvider({ children }) {
  const [device, setDevice] = useState(null);
  const [latest, setLatest] = useState(null);
  const [history, setHistory] = useState([]); // newest first
  const [link, setLink] = useState("idle"); // idle | connecting | live | offline
  const [error, setError] = useState(null); // last Bluetooth error code (see BLE_ERRORS), if any
  const [loading, setLoading] = useState(true);
  const latestRef = useRef(null);
  const appActive = useRef(AppState.currentState === "active");
  const demo = useRef({ heartRate: 74, spo2: 98, battery: 92 });

  const applyReading = useCallback((raw) => {
    const reading = toReading(raw);
    setLatest((prev) => {
      const next = {
        heartRate: reading.heartRate ?? prev?.heartRate ?? null,
        spo2: reading.spo2 ?? prev?.spo2 ?? null,
        battery: reading.battery ?? prev?.battery ?? null,
        timestamp: reading.timestamp,
      };
      latestRef.current = next;
      return next;
    });
    setHistory((prev) => [reading, ...prev].slice(0, HISTORY_SIZE));
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [current, readings] = await Promise.all([apiRequest("/devices"), apiRequest(`/devices/readings?limit=${HISTORY_SIZE}`)]);
      setDevice(current.data?.device || null);
      const last = current.data?.latest ? toReading(current.data.latest) : null;
      latestRef.current = last;
      setLatest(last);
      setHistory((readings.data || []).map(toReading));
    } catch (err) {
      console.log("Could not load the health device:", err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener("change", (state) => {
      const wasActive = appActive.current;
      appActive.current = state === "active";
      if (!wasActive && appActive.current) refresh(); // catch up after being in the background
    });
    return () => sub.remove();
  }, [refresh]);

  // Sends a reading relayed by the phone (Bluetooth or demo) and shows what the server stored
  const upload = useCallback(
    async (values) => {
      try {
        const res = await apiRequest("/devices/readings", "POST", values);
        applyReading(res.data.reading);
        return res.data;
      } catch (err) {
        console.log("Reading upload failed:", err.message);
        return null;
      }
    },
    [applyReading]
  );

  // Demo band: a realistic reading every few seconds while the app is open
  useEffect(() => {
    if (device?.type !== "demo") return undefined;
    setLink("live");
    const tick = () => {
      if (!appActive.current) return;
      const d = demo.current;
      d.heartRate = clamp(d.heartRate + randomStep(3), 62, 96);
      d.spo2 = clamp(d.spo2 + randomStep(1), 95, 99);
      if (Math.random() < 0.05) d.battery = Math.max(5, d.battery - 1);
      upload({ heartRate: d.heartRate, spo2: d.spo2, battery: d.battery });
    };
    tick();
    const timer = setInterval(tick, READING_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [device?.type, device?.deviceId, upload]);

  // Bluetooth band: connect, collect values, upload the newest values every few seconds, reconnect if lost
  useEffect(() => {
    if (device?.type !== "ble") return undefined;
    if (!bleAvailable()) {
      setLink("offline");
      return undefined;
    }
    let cancelled = false;
    let session = null;
    let retryTimer = null;
    let pending = {};

    const connect = async () => {
      setLink("connecting");
      try {
        session = await connectAndMonitor(device.deviceId, {
          onReading: (values) => {
            pending = { ...pending, ...values };
          },
          onDisconnected: () => {
            if (cancelled) return;
            setLink("offline");
            retryTimer = setTimeout(connect, RECONNECT_DELAY_MS);
          },
        });
        if (cancelled) session.stop();
        else {
          setError(null);
          setLink("live");
        }
      } catch (err) {
        if (cancelled) return;
        console.log("Bluetooth connection failed:", err.message);
        setError(err.message);
        setLink("offline");
        // a device without heart-rate / oxygen profiles will never work: don't keep retrying
        if (err.message !== BLE_ERRORS.notSupported) retryTimer = setTimeout(connect, RECONNECT_DELAY_MS);
      }
    };
    connect();

    const flush = setInterval(() => {
      if (!Object.keys(pending).length) return;
      const values = pending;
      pending = {};
      upload(values);
    }, READING_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
      clearInterval(flush);
      session?.stop();
    };
  }, [device?.type, device?.deviceId, upload]);

  // Wi-Fi band: readings arrive from the server as they come in
  useEffect(() => {
    if (device?.type !== "wifi") return undefined;
    const socket = getSocket();
    const onVitals = (reading) => {
      if (reading?.deviceId && reading.deviceId !== device.deviceId) return;
      applyReading(reading);
      setLink("live");
    };
    const checkStale = () => {
      const last = latestRef.current?.timestamp || device.lastSeenAt;
      setLink(last && Date.now() - new Date(last).getTime() < WIFI_STALE_MS ? "live" : "offline");
    };
    socket.on("vitals-update", onVitals);
    checkStale();
    const timer = setInterval(checkStale, 30000);
    return () => {
      socket.off("vitals-update", onVitals);
      clearInterval(timer);
    };
  }, [device?.type, device?.deviceId, device?.lastSeenAt, applyReading]);

  useEffect(() => {
    if (!device) setLink("idle");
    setError(null);
  }, [device?.deviceId]);

  const pair = useCallback(async ({ type, deviceId, name }) => {
    const res = await apiRequest("/devices", "POST", { type, deviceId, name });
    latestRef.current = null;
    setLatest(null);
    setHistory([]);
    setDevice(res.data.device);
    return res.data; // a Wi-Fi device also gets { deviceKey, endpoint }, shown once
  }, []);

  const unpair = useCallback(async () => {
    await apiRequest("/devices", "DELETE");
    latestRef.current = null;
    setDevice(null);
    setLatest(null);
    setHistory([]);
  }, []);

  // Demo only: send an abnormal reading straight away, to see the alert flow
  const simulate = useCallback(
    (kind) => {
      const d = demo.current;
      return upload({
        heartRate: kind === "heart" ? 152 : d.heartRate,
        spo2: kind === "oxygen" ? 86 : d.spo2,
        battery: d.battery,
      });
    },
    [upload]
  );

  const value = useMemo(
    () => ({ device, latest, history, link, error, loading, bleSupported: bleAvailable(), pair, unpair, refresh, simulate }),
    [device, latest, history, link, error, loading, pair, unpair, refresh, simulate]
  );

  return <DeviceContext.Provider value={value}>{children}</DeviceContext.Provider>;
}
