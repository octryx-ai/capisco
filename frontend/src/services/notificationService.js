import axios from 'axios';
import { devLog } from '../utils/logger';

// Helper to get backend URL
const getBackendUrl = () => {
  return process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081';
};

// Helper to get auth headers
const getAuthHeaders = () => {
  const token = localStorage.getItem('auth_token');
  return {
    headers: {
      'Authorization': token || '',
      'Content-Type': 'application/json'
    }
  };
};

/** What the panel shows, and what the contract calls the default. */
export const DEFAULT_LIMIT = 20;
/** The server's ceiling. Asking for more is answered with less, so we do not ask. */
export const MAX_LIMIT = 50;

/**
 * The in-app notifications behind the bell, read from `/api/notifications` (one row per recipient, resolved when the
 * event was created). `/api/workflow-events` is the separate wait/resume path of running workflows.
 */
const notificationService = {
  /**
   * The newest notifications for the signed-in user, newest first.
   * The server decides who may see what; the limit is only how many we draw.
   */
  list: async (limit = DEFAULT_LIMIT) => {
    const wanted = Number(limit);
    const capped = Number.isFinite(wanted)
      ? Math.min(Math.max(1, Math.trunc(wanted)), MAX_LIMIT)
      : DEFAULT_LIMIT;
    const response = await axios.get(`${getBackendUrl()}/api/notifications`, {
      ...getAuthHeaders(),
      params: { limit: capped }
    });
    // A bell that renders `undefined.map` is worse than a bell that renders nothing.
    return Array.isArray(response.data) ? response.data : [];
  },

  /**
   * The unread count - the one number the poll asks for every minute.
   * The contract answers `{"unread": <int>}`; anything else counts as no news
   * rather than as a number the badge would then have to interpret.
   */
  getUnreadCount: async () => {
    const response = await axios.get(
      `${getBackendUrl()}/api/notifications/unread-count`,
      getAuthHeaders()
    );
    const unread = Number(response?.data?.unread);
    return Number.isFinite(unread) && unread >= 0 ? Math.trunc(unread) : 0;
  },

  /**
   * Mark one notification as read. Answers 204 - there is no body to return,
   * and a 404 means the row is not the caller's, which is the caller's problem
   * to handle, not something to swallow here.
   */
  markRead: async (id) => {
    devLog('Marking notification as read:', id);
    await axios.post(
      `${getBackendUrl()}/api/notifications/${id}/read`,
      {},
      getAuthHeaders()
    );
  }
};

export default notificationService;
