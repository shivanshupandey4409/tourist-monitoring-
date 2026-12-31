import { Server } from "socket.io";
import { verifyToken } from "../config/jwt.js";

let io;

const ADMIN_ROOM = "admins";

// Private room for one tourist's devices (chat replies, notices about their alerts)
const touristRoom = (touristId) => `tourist:${touristId}`;

export function initSocket(server) {
  io = new Server(server, {
    cors: {
      origin: process.env.FRONTEND_URL || "*",
      methods: ["GET", "POST"],
    },
  });

  io.on("connection", (socket) => {
    // Dashboards authenticate with their admin JWT to receive tourist data (names, phones, locations).
    // The tourist app sends its own JWT and only ever joins its own room.
    const token = socket.handshake.auth?.token;
    if (token) {
      try {
        const decoded = verifyToken(token);
        if (decoded.role === "admin") socket.join(ADMIN_ROOM);
        else if (decoded.id) socket.join(touristRoom(decoded.id));
      } catch {
        // invalid token: stays connected but receives nothing sensitive
      }
    }

    if (process.env.NODE_ENV === "development") {
      console.log("⚡ Client connected:", socket.id);
      socket.on("disconnect", () => console.log("❌ Client disconnected:", socket.id));
    }
  });

  console.log("✅ Socket.IO initialized");
  return io;
}

export function getIO() {
  if (!io) {
    throw new Error("Socket.io not initialized! Call initSocket(server) first.");
  }
  return io;
}

/**
 * Broadcasts a non-sensitive event to every connected client (dashboards and tourist apps).
 * Only use for public signals such as "geofences changed" - never for personal data.
 */
export function emitPublic(event, payload = {}) {
  try {
    io?.emit(event, payload);
  } catch (err) {
    console.error(`Socket emit "${event}" failed:`, err.message);
  }
}

/**
 * Emits an event to authenticated admin dashboards. Never throws, so a socket
 * problem can't make an emergency API call fail.
 */
export function emitSafe(event, payload) {
  try {
    io?.to(ADMIN_ROOM).emit(event, payload);
  } catch (err) {
    console.error(`Socket emit "${event}" failed:`, err.message);
  }
}

/**
 * Emits an event only to one tourist's connected app(s). Never throws.
 */
export function emitToTourist(touristId, event, payload) {
  try {
    io?.to(touristRoom(touristId)).emit(event, payload);
  } catch (err) {
    console.error(`Socket emit "${event}" to tourist failed:`, err.message);
  }
}
