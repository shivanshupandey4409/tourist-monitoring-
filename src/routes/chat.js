import express from 'express';
import rateLimit from 'express-rate-limit';
import { protect } from '../middleware/auth.js';
import { validate, validateChatMessage } from '../middleware/validation.js';
import Tourist from '../models/Tourist.js';
import {
  countUnread,
  countUnreadForAdmins,
  createMessage,
  getMessages,
  isObjectId,
  listConversations,
  markConversationRead,
  MAX_PAGE_SIZE,
  TOURIST_CHAT_FIELDS
} from '../services/chatService.js';

const parseLimit = (value, fallback = 50) => Math.min(Math.max(parseInt(value, 10) || fallback, 1), MAX_PAGE_SIZE);

const messageInput = (body) => ({
  text: typeof body.text === 'string' ? body.text.trim() : '',
  location: body.location ? { latitude: body.location.latitude, longitude: body.location.longitude } : undefined
});

// ---------------------------------------------------------------------------
// Tourist app: /api/chat  (always the logged-in tourist's own conversation)
// ---------------------------------------------------------------------------
export const touristChatRoutes = express.Router();
touristChatRoutes.use(protect);

// Per tourist, so one phone can't flood the control room
const sendLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  keyGenerator: (req) => String(req.tourist._id),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, error: 'You are sending messages too fast. Please wait a moment.' }
});

// @route   GET /api/chat/messages?before=<messageId>&limit=
touristChatRoutes.get('/messages', async (req, res) => {
  try {
    const { messages, hasMore } = await getMessages(req.tourist._id, {
      before: req.query.before,
      limit: parseLimit(req.query.limit)
    });
    res.json({ success: true, data: messages, hasMore });
  } catch (error) {
    console.error('Chat history error:', error);
    res.status(500).json({ success: false, error: 'Failed to load messages' });
  }
});

// @route   POST /api/chat/messages   { text?, location?: {latitude, longitude} }
touristChatRoutes.post('/messages', sendLimiter, validate(validateChatMessage), async (req, res) => {
  try {
    const message = await createMessage({ tourist: req.tourist, sender: 'tourist', ...messageInput(req.body) });
    res.status(201).json({ success: true, data: message });
  } catch (error) {
    console.error('Chat send error:', error);
    res.status(500).json({ success: false, error: 'Failed to send message' });
  }
});

// @route   POST /api/chat/read   - tourist opened the chat
touristChatRoutes.post('/read', async (req, res) => {
  try {
    const updated = await markConversationRead(req.tourist._id, 'tourist');
    res.json({ success: true, data: { updated } });
  } catch (error) {
    console.error('Chat read error:', error);
    res.status(500).json({ success: false, error: 'Failed to update messages' });
  }
});

// @route   GET /api/chat/unread   - badge count for the app's Chat tab
touristChatRoutes.get('/unread', async (req, res) => {
  try {
    res.json({ success: true, data: { count: await countUnread(req.tourist._id, 'tourist') } });
  } catch (error) {
    console.error('Chat unread error:', error);
    res.status(500).json({ success: false, error: 'Failed to count messages' });
  }
});

// ---------------------------------------------------------------------------
// Control room: mounted by routes/admin.js at /api/admin/chats (after protectAdmin)
// ---------------------------------------------------------------------------
export const adminChatRoutes = express.Router();

// Loads the tourist for every /:touristId route
adminChatRoutes.param('touristId', async (req, res, next, id) => {
  if (!isObjectId(id)) return res.status(404).json({ success: false, error: 'Tourist not found' });
  try {
    req.chatTourist = await Tourist.findById(id, TOURIST_CHAT_FIELDS).lean();
  } catch (error) {
    return next(error);
  }
  if (!req.chatTourist) return res.status(404).json({ success: false, error: 'Tourist not found' });
  next();
});

// @route   GET /api/admin/chats?limit=   - inbox: latest conversations + unread counts
adminChatRoutes.get('/', async (req, res) => {
  try {
    const [conversations, totalUnread] = await Promise.all([
      listConversations({ limit: parseLimit(req.query.limit) }),
      countUnreadForAdmins()
    ]);
    res.json({ success: true, data: conversations, totalUnread });
  } catch (error) {
    console.error('Chat inbox error:', error);
    res.status(500).json({ success: false, error: 'Failed to load conversations' });
  }
});

// @route   GET /api/admin/chats/:touristId/messages?before=&limit=
adminChatRoutes.get('/:touristId/messages', async (req, res) => {
  try {
    const { messages, hasMore } = await getMessages(req.chatTourist._id, {
      before: req.query.before,
      limit: parseLimit(req.query.limit)
    });
    res.json({ success: true, data: messages, hasMore });
  } catch (error) {
    console.error('Admin chat history error:', error);
    res.status(500).json({ success: false, error: 'Failed to load messages' });
  }
});

// @route   POST /api/admin/chats/:touristId/messages   { text?, location? }
adminChatRoutes.post('/:touristId/messages', validate(validateChatMessage), async (req, res) => {
  try {
    const message = await createMessage({
      tourist: req.chatTourist,
      sender: 'admin',
      senderName: req.admin.username,
      ...messageInput(req.body)
    });
    res.status(201).json({ success: true, data: message });
  } catch (error) {
    console.error('Admin chat send error:', error);
    res.status(500).json({ success: false, error: 'Failed to send message' });
  }
});

// @route   POST /api/admin/chats/:touristId/read   - admin opened the conversation
adminChatRoutes.post('/:touristId/read', async (req, res) => {
  try {
    const updated = await markConversationRead(req.chatTourist._id, 'admin');
    res.json({ success: true, data: { updated } });
  } catch (error) {
    console.error('Admin chat read error:', error);
    res.status(500).json({ success: false, error: 'Failed to update messages' });
  }
});
