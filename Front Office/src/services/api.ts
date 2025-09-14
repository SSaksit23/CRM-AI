// src/services/api.ts

// Import API modules first
import { authApi, userApi, messageApi, notificationApi } from './userRelatedApi';
import { productApi, fileApi, reportsApi, analyticsApi } from './dataManagementApi';
import { aiApi, dashboardApi, settingsApi, systemApi, webhookApi, websocketApi } from './systemIntegration';
import { imageApi } from './imageApi';
import { getConfiguration } from './configurationApi'; // เพิ่ม configuration API
import { aiTestApi } from './aiTestApi'; // เพิ่ม AI test API

// Then, export core functionalities and types from apiCore
export * from './apiCore';

// Consolidate all APIs into a single 'api' object
const api = {
  auth: authApi,
  user: userApi,
  message: messageApi,
  notification: notificationApi,
  product: productApi,
  file: fileApi,
  reports: reportsApi,
  analytics: analyticsApi,
  ai: aiApi,
  dashboard: dashboardApi,
  settings: settingsApi,
  system: systemApi,
  webhook: webhookApi,
  websocket: websocketApi,
  image: imageApi,
  configuration: getConfiguration, // เพิ่ม configuration
  aiTest: aiTestApi // เพิ่ม AI test
};

// Export the consolidated 'api' object as default
export default api;

// Re-export individual APIs for named imports
export {
  authApi,
  userApi,
  messageApi,
  notificationApi,
  productApi,
  fileApi,
  reportsApi,
  analyticsApi,
  aiApi,
  dashboardApi,
  settingsApi,
  systemApi,
  webhookApi,
  websocketApi,
  imageApi,
  getConfiguration, // เพิ่ม export
  aiTestApi // เพิ่ม export
};