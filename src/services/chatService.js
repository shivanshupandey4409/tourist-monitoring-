import mongoose from 'mongoose';
import Message from '../models/Message.js';
import Tourist from '../models/Tourist.js';
import { emitSafe, emitToTourist } from '../socket/socket.js';
import { fullName } from './incidentService.js';

export const MAX_PAGE_SIZE = 100;
const OBJECT_ID = /^[a-f\d]{24}$/i;

export const isObjectId = (value) => typeof value === 'string' && OBJECT_ID.test(value);

// Who has to read whose messages: the control room reads what the tourist sends,
// the tourist reads what the control room and the system send.
const unreadFilter = (touristId, reader) => ({
  touristId,
  sender: reader === 'admin' ? 'tourist' : { $in: ['admin', 'system'] },
  readAt: null
});

const hasLocation = (loc) => Number.isFinite(loc?.latitude) && Number.isFinite(loc?.longitude);

export const serializeMessage = (m) => ({
  _id: m._id,
  touristId: m.touristId,
  sender: m.sender,
  senderName: m.senderName || null,
  text: m.text || '',
  location: hasLocation(m.location) ? { latitude: m.location.latitude, longitude: m.location.longitude } : null,
  readAt: m.readAt || null,
  createdAt: m.createdAt
});

// Fields the dashboard needs to label a conversation
export const TOURIST_CHAT_FIELDS = 'digitalId personalInfo.firstName personalInfo.lastName status riskLevel';

const touristSummary = (tourist) => ({
  id: tourist._id,
  name: fullName(tourist),
  digitalId: tourist.digitalId,
  status: tourist.status,
  riskLevel: tourist.riskLevel
});

/**
 * Saves a message in the tourist's conversation and pushes it in real time to the
 * tourist's app and to admin dashboards.
 * `alreadyRead` is for notices about something the tourist just did themselves (e.g. their own SOS).
 */
export const createMessage = async ({ tourist, sender, senderName, text = '', location, alreadyRead = false }) => {
  const message = await Message.create({
    touristId: tourist._id,
    sender,
    senderName,
    text,
    location: hasLocation(location) ? location : undefined,
    readAt: alreadyRead ? new Date() : null
  });

  const payload = serializeMessage(message);
  emitToTourist(tourist._id, 'chat-message', { message: payload });
  emitSafe('chat-message', { message: payload, tourist: touristSummary(tourist) });
  return payload;
};

/**
 * Automatic notice in the tourist's chat. Never throws: a chat problem must not
 * break the emergency flow that triggered it.
 */
export const postSystemMessage = async (tourist, text, { alreadyRead = false } = {}) => {
  try {
    return await createMessage({ tourist, sender: 'system', text, alreadyRead });
  } catch (err) {
    console.error('System chat message failed:', err.message);
    return null;
  }
};

/** Marks everything the other side sent as read and tells both sides (for "Seen" ticks and badges). */
export const markConversationRead = async (touristId, reader) => {
  const readAt = new Date();
  const { modifiedCount } = await Message.updateMany(unreadFilter(touristId, reader), { $set: { readAt } });
  if (modifiedCount > 0) {
    const payload = { touristId: String(touristId), reader, readAt };
    emitToTourist(touristId, 'chat-read', payload);
    emitSafe('chat-read', payload);
  }
  return modifiedCount;
};

export const countUnread = (touristId, reader) => Message.countDocuments(unreadFilter(touristId, reader));

export const countUnreadForAdmins = () => Message.countDocuments({ sender: 'tourist', readAt: null });

/** One page of a conversation in chronological order. `before` is a message id (for "load earlier"). */
export const getMessages = async (touristId, { before, limit = 50 } = {}) => {
  const filter = { touristId };
  if (isObjectId(before)) filter._id = { $lt: new mongoose.Types.ObjectId(before) };

  const docs = await Message.find(filter).sort({ _id: -1 }).limit(limit + 1).lean();
  const hasMore = docs.length > limit;
  return { messages: docs.slice(0, limit).reverse().map(serializeMessage), hasMore };
};

/** Control room inbox: one row per tourist, latest conversation first. */
export const listConversations = async ({ limit = 50 } = {}) => {
  const rows = await Message.aggregate([
    { $sort: { _id: -1 } },
    {
      $group: {
        _id: '$touristId',
        lastMessage: { $first: '$$ROOT' },
        unread: {
          $sum: {
            $cond: [
              { $and: [{ $eq: ['$sender', 'tourist'] }, { $eq: [{ $ifNull: ['$readAt', null] }, null] }] },
              1,
              0
            ]
          }
        }
      }
    },
    { $sort: { 'lastMessage._id': -1 } },
    { $limit: limit }
  ]);

  const tourists = await Tourist.find({ _id: { $in: rows.map((r) => r._id) } }, TOURIST_CHAT_FIELDS).lean();
  const byId = new Map(tourists.map((t) => [String(t._id), t]));

  return rows
    .filter((r) => byId.has(String(r._id))) // skip conversations of deleted tourists
    .map((r) => ({
      tourist: touristSummary(byId.get(String(r._id))),
      lastMessage: serializeMessage(r.lastMessage),
      unread: r.unread
    }));
};
