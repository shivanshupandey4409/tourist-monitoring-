import mongoose from 'mongoose';

// Each tourist has one conversation with the control room (the admin dashboard).
// A message comes from the tourist, from an admin, or is an automatic system notice
// (e.g. "SOS sent", "the control room acknowledged your alert").
export const MESSAGE_SENDERS = ['tourist', 'admin', 'system'];

const messageSchema = new mongoose.Schema({
  touristId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tourist',
    required: true
  },
  sender: {
    type: String,
    enum: MESSAGE_SENDERS,
    required: true
  },
  // Which admin replied (for the audit trail); empty for tourist/system messages
  senderName: {
    type: String,
    trim: true,
    maxlength: 100
  },
  text: {
    type: String,
    trim: true,
    maxlength: 2000,
    default: ''
  },
  // Optional "share my location" attachment
  location: {
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 }
  },
  // When the other side read it: the control room reads tourist messages,
  // the tourist reads admin and system messages
  readAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

messageSchema.pre('validate', function (next) {
  const hasLocation = Number.isFinite(this.location?.latitude) && Number.isFinite(this.location?.longitude);
  if (!this.text && !hasLocation) this.invalidate('text', 'A message needs text or a location');
  next();
});

// Conversation history, newest first (also used for "load earlier" paging)
messageSchema.index({ touristId: 1, _id: -1 });
// Unread counts and "mark as read" for one conversation
messageSchema.index({ touristId: 1, sender: 1, readAt: 1 });
// Total unread for the control room
messageSchema.index({ sender: 1, readAt: 1 });

export default mongoose.model('Message', messageSchema);
