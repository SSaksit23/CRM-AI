// src/services/userRelatedApi.ts
import { apiCall, BASE_URL } from './apiCore';

// Authentication API
export const authApi = {
  login: async (username: string, password: string): Promise<any> => {
    const response = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ username, password })
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Login failed');
    }
    return data;
  },
  getProfile: async () => {
    return await apiCall('/api/auth/profile');
  },
  changePassword: async (currentPassword: string, newPassword: string) => {
    return await apiCall('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword })
    });
  },
  logout: async () => {
    return await apiCall('/api/auth/logout', {
      method: 'POST'
    });
  },
  refreshToken: async () => {
    return await apiCall('/api/auth/refresh', {
      method: 'POST'
    });
  }
};

// User API
export const userApi = {
  getAllUsers: async (params: { page?: number; limit?: number; sort?: string; order?: string } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/users?${queryString}` : '/api/users';
    return await apiCall(url);
  },
  getUserById: async (userId: string) => {
    return await apiCall(`/api/users/${userId}`);
  },
  updateUser: async (userId: string, userData: any) => {
    return await apiCall(`/api/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(userData)
    });
  },
  createUser: async (userData: any) => {
    return await apiCall('/api/users', {
      method: 'POST',
      body: JSON.stringify(userData)
    });
  },
  deleteUser: async (userId: string) => {
    return await apiCall(`/api/users/${userId}`, {
      method: 'DELETE'
    });
  },
  searchUsers: async (params: { query?: string; page?: number; limit?: number } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/users/search?${queryString}` : '/api/users/search';
    return await apiCall(url);
  },
  getUserStats: async (userId: string) => {
    return await apiCall(`/api/users/${userId}/stats`);
  },
  updateUserRole: async (userId: string, role: string) => {
    return await apiCall(`/api/users/${userId}/role`, {
      method: 'PUT',
      body: JSON.stringify({ role })
    });
  }
};

// Message API
export const messageApi = {
  getMessages: async (userId?: string) => {
    const url = userId ? `/api/messages/${userId}` : '/api/messages';
    return await apiCall(url);
  },
  getChatHistory: async (userId: string, type: string = 'api') => {
    return await apiCall(`/api/chat/history/${userId}?type=${type}`);
  },
  markAsRead: async (userId: string) => {
    return await apiCall(`/api/messages/read/${userId}`, {
      method: 'POST'
    });
  },
  sendMessage: async (userId: string, messageContent: string) => {
    return await apiCall('/api/messages/send', {
      method: 'POST',
      body: JSON.stringify({ userId, message: { content: messageContent } })
    });
  },
  deleteMessage: async (messageId: string) => {
    return await apiCall(`/api/messages/${messageId}`, {
      method: 'DELETE'
    });
  },
  getMessageStats: async (userId?: string) => {
    const url = userId ? `/api/chat/stats/${userId}` : '/api/messages/stats';
    return await apiCall(url);
  },
  searchMessages: async (params: { query?: string; userId?: string; startDate?: string; endDate?: string } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/messages/search?${queryString}` : '/api/messages/search';
    return await apiCall(url);
  },
  exportChatHistory: async (userId: string, format: 'json' | 'csv' = 'json') => {
    return await apiCall(`/api/chat/export/${userId}?format=${format}`);
  },
  bulkDeleteMessages: async (messageIds: string[]) => {
    return await apiCall('/api/messages/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ messageIds })
    });
  },
  getMessageAnalytics: async (params: { startDate?: string; endDate?: string; userId?: string } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/messages/analytics?${queryString}` : '/api/messages/analytics';
    return await apiCall(url);
  },
  archiveMessages: async (messageIds: string[]) => {
    return await apiCall('/api/messages/archive', {
      method: 'POST',
      body: JSON.stringify({ messageIds })
    });
  },
  unarchiveMessages: async (messageIds: string[]) => {
    return await apiCall('/api/messages/unarchive', {
      method: 'POST',
      body: JSON.stringify({ messageIds })
    });
  },
  broadcastMessage: async (userIds: string[], messageContent: string) => {
    return await apiCall('/api/messages/broadcast', {
        method: 'POST',
        body: JSON.stringify({ userIds, message: { content: messageContent } })
    });
  },
  notifyViaWebSocket: async (userId: string, message: any) => {
    return await apiCall('/api/messages/notify', {
        method: 'POST',
        body: JSON.stringify({ userId, message })
    });
  },
  updateMessageHandlerConfig: async (config: any) => {
    return await apiCall('/api/messages/config', {
        method: 'POST',
        body: JSON.stringify(config)
    });
  },
  getUnreadMessages: async (userId: string) => {
    return await apiCall(`/api/messages/unread/${userId}`);
  },
};

// Notification API
export const notificationApi = {
  getNotifications: async (userId: string, params: { page?: number; limit?: number; unreadOnly?: boolean } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/notifications/${userId}?${queryString}` : `/api/notifications/${userId}`;
    return await apiCall(url);
  },
  markNotificationAsRead: async (notificationId: string) => {
    return await apiCall(`/api/notifications/${notificationId}/read`, {
      method: 'PUT'
    });
  },
  markAllNotificationsAsRead: async (userId: string) => {
    return await apiCall(`/api/notifications/${userId}/read-all`, {
      method: 'PUT'
    });
  },
  deleteNotification: async (notificationId: string) => {
    return await apiCall(`/api/notifications/${notificationId}`, {
      method: 'DELETE'
    });
  },
  sendNotification: async (notificationData: any) => {
    return await apiCall('/api/notifications/send', {
      method: 'POST',
      body: JSON.stringify(notificationData)
    });
  },
  getNotificationSettings: async (userId: string) => {
    return await apiCall(`/api/notifications/settings/${userId}`);
  },
  updateNotificationSettings: async (userId: string, settings: any) => {
    return await apiCall(`/api/notifications/settings/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(settings)
    });
  },
  createNotificationTemplate: async (template: any) => {
    return await apiCall('/api/notifications/templates', {
      method: 'POST',
      body: JSON.stringify(template)
    });
  },
  getNotificationTemplates: async () => {
    return await apiCall('/api/notifications/templates');
  },
  updateNotificationTemplate: async (templateId: string, template: any) => {
    return await apiCall(`/api/notifications/templates/${templateId}`, {
      method: 'PUT',
      body: JSON.stringify(template)
    });
  },
  deleteNotificationTemplate: async (templateId: string) => {
    return await apiCall(`/api/notifications/templates/${templateId}`, {
      method: 'DELETE'
    });
  },
  sendBulkNotification: async (userIds: string[], notificationData: any) => {
    return await apiCall('/api/notifications/bulk', {
      method: 'POST',
      body: JSON.stringify({ userIds, ...notificationData })
    });
  },
  getNotificationStats: async (params: { startDate?: string; endDate?: string } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/notifications/stats?${queryString}` : '/api/notifications/stats';
    return await apiCall(url);
  },
  subscribeToChannel: async (userId: string, channel: string) => {
    return await apiCall('/api/notifications/subscribe', {
      method: 'POST',
      body: JSON.stringify({ userId, channel })
    });
  },
  unsubscribeFromChannel: async (userId: string, channel: string) => {
    return await apiCall('/api/notifications/unsubscribe', {
      method: 'POST',
      body: JSON.stringify({ userId, channel })
    });
  }
};
