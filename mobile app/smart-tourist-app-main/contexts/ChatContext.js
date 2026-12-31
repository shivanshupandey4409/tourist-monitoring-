import { createContext } from 'react';

// Lets the Chat screen tell the tab bar when it is open and when messages were read,
// so the unread badge and "new message" popups stay correct.
export const ChatContext = createContext({
  setChatFocused: () => {},
  clearUnread: () => {},
});
