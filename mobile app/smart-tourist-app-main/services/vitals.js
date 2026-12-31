// Same limits the server uses to alert the control room.
export const heartRateStatus = (bpm) => {
  if (!Number.isFinite(bpm)) return null;
  if (bpm < 50) return { key: "vitals.low", tone: "danger" };
  if (bpm > 140) return { key: "vitals.high", tone: "danger" };
  return { key: "vitals.normal", tone: "success" };
};

export const spo2Status = (percent) => {
  if (!Number.isFinite(percent)) return null;
  if (percent < 90) return { key: "vitals.veryLow", tone: "danger" };
  if (percent < 95) return { key: "vitals.low", tone: "warning" };
  return { key: "vitals.normal", tone: "success" };
};
