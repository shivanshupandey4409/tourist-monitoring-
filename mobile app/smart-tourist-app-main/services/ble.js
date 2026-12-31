// services/ble.js - talks to smart bands / watches over standard Bluetooth Low Energy profiles.
// react-native-ble-plx is a native module: it exists in a full app build, but not in Expo Go,
// so everything here checks bleAvailable() first instead of crashing.
import { NativeModules, PermissionsAndroid, Platform } from "react-native";
import { base64ToBytes, parseBattery, parseHeartRate, parsePlx } from "./bleParsers";

export const UUIDS = {
  heartRateService: "0000180d-0000-1000-8000-00805f9b34fb",
  heartRateMeasurement: "00002a37-0000-1000-8000-00805f9b34fb",
  pulseOximeterService: "00001822-0000-1000-8000-00805f9b34fb",
  plxSpotCheck: "00002a5e-0000-1000-8000-00805f9b34fb",
  plxContinuous: "00002a5f-0000-1000-8000-00805f9b34fb",
  batteryService: "0000180f-0000-1000-8000-00805f9b34fb",
  batteryLevel: "00002a19-0000-1000-8000-00805f9b34fb",
};

export const BLE_ERRORS = { unavailable: "BLE_UNAVAILABLE", notSupported: "NOT_SUPPORTED", permission: "PERMISSION", off: "BLUETOOTH_OFF" };

export const bleAvailable = () => Boolean(NativeModules.BlePlx);

let manager = null;
const getManager = () => {
  if (!bleAvailable()) throw new Error(BLE_ERRORS.unavailable);
  if (!manager) {
    // required lazily: importing it in Expo Go would fail
    const { BleManager } = require("react-native-ble-plx");
    manager = new BleManager();
  }
  return manager;
};

const requestPermissions = async () => {
  if (Platform.OS !== "android") return true;
  const permissions =
    Platform.Version >= 31
      ? [PermissionsAndroid.PERMISSIONS.BLUETOOTH_SCAN, PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT]
      : [PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION];
  const result = await PermissionsAndroid.requestMultiple(permissions);
  return permissions.every((p) => result[p] === PermissionsAndroid.RESULTS.GRANTED);
};

/** Checks support, permissions and that Bluetooth is on. Throws one of BLE_ERRORS. */
export async function prepareBluetooth() {
  const m = getManager();
  if (!(await requestPermissions())) throw new Error(BLE_ERRORS.permission);
  if ((await m.state()) !== "PoweredOn") throw new Error(BLE_ERRORS.off);
  return m;
}

/** Scans for named devices nearby. Returns a stop() function. */
export function startScan(onFound, onError) {
  const m = getManager();
  const seen = new Set();
  m.startDeviceScan(null, { allowDuplicates: false }, (error, device) => {
    if (error) {
      onError?.(error);
      return;
    }
    const name = device?.name || device?.localName;
    if (!device || !name || seen.has(device.id)) return;
    seen.add(device.id);
    const services = (device.serviceUUIDs || []).map((u) => u.toLowerCase());
    onFound({
      id: device.id,
      name,
      rssi: device.rssi,
      heartRate: services.includes(UUIDS.heartRateService),
      oxygen: services.includes(UUIDS.pulseOximeterService),
    });
  });
  return () => m.stopDeviceScan();
}

/**
 * Connects and subscribes to heart rate, SpO2 and battery.
 * onReading receives partial values: { heartRate } / { spo2 } / { battery }.
 * Resolves to { stop() }. Throws BLE_ERRORS.notSupported if the device has neither profile.
 */
export async function connectAndMonitor(deviceId, { onReading, onDisconnected }) {
  const m = getManager();
  const device = await m.connectToDevice(deviceId, { timeout: 15000 });
  await device.discoverAllServicesAndCharacteristics();
  const services = (await device.services()).map((s) => s.uuid.toLowerCase());
  const hasHeartRate = services.includes(UUIDS.heartRateService);
  const hasOximeter = services.includes(UUIDS.pulseOximeterService);
  if (!hasHeartRate && !hasOximeter) {
    await device.cancelConnection().catch(() => {});
    throw new Error(BLE_ERRORS.notSupported);
  }

  const subscriptions = [];
  const watch = (serviceUuid, characteristicUuid, parse) => {
    subscriptions.push(
      device.monitorCharacteristicForService(serviceUuid, characteristicUuid, (error, characteristic) => {
        if (error || !characteristic?.value) return;
        const values = parse(base64ToBytes(characteristic.value));
        if (values) onReading(values);
      })
    );
  };

  if (hasHeartRate) {
    watch(UUIDS.heartRateService, UUIDS.heartRateMeasurement, (bytes) => {
      const heartRate = parseHeartRate(bytes);
      return heartRate ? { heartRate } : null;
    });
  }
  if (hasOximeter) {
    const characteristics = (await device.characteristicsForService(UUIDS.pulseOximeterService)).map((c) => c.uuid.toLowerCase());
    [UUIDS.plxContinuous, UUIDS.plxSpotCheck]
      .filter((uuid) => characteristics.includes(uuid))
      .forEach((uuid) =>
        watch(UUIDS.pulseOximeterService, uuid, (bytes) => {
          const plx = parsePlx(bytes);
          if (!plx) return null;
          // an oximeter's pulse rate stands in for heart rate when there is no heart-rate profile
          return { ...(plx.spo2 !== null ? { spo2: plx.spo2 } : {}), ...(!hasHeartRate && plx.pulse !== null ? { heartRate: plx.pulse } : {}) };
        })
      );
  }
  if (services.includes(UUIDS.batteryService)) {
    try {
      const characteristic = await device.readCharacteristicForService(UUIDS.batteryService, UUIDS.batteryLevel);
      const battery = parseBattery(base64ToBytes(characteristic?.value));
      if (battery !== null) onReading({ battery });
    } catch {
      /* battery level is optional */
    }
  }

  const disconnectSubscription = m.onDeviceDisconnected(deviceId, () => onDisconnected?.());
  return {
    stop: () => {
      subscriptions.forEach((s) => s.remove());
      disconnectSubscription.remove();
      device.cancelConnection().catch(() => {});
    },
  };
}
