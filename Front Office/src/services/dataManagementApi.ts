// src/services/dataManagementApi.ts
import { apiCall, BASE_URL, ApiResponse } from './apiCore';

// Helper to get auth headers specifically for FormData requests (no Content-Type)
const getFormDataAuthHeaders = () => {
  const token = localStorage.getItem('auth_token');
  const headers: HeadersInit = {};
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
};

// Product API
export const productApi = {
  getAllProducts: async (params: { page?: number; limit?: number; sort?: string; order?: string } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/products?${queryString}` : '/api/products';
    return await apiCall(url);
  },
  getProductById: async (productId: string) => {
    return await apiCall(`/api/products/${productId}`);
  },
  getProduct: async (productId: string) => { // Alias
    return await apiCall(`/api/products/${productId}`);
  },
  searchProducts: async (params: { query?: string; page?: number; limit?: number } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/products/search?${queryString}` : '/api/products/search';
    return await apiCall(url);
  },
  createProduct: async (productData: any) => {
    return await apiCall('/api/products', {
      method: 'POST',
      body: JSON.stringify(productData)
    });
  },
  updateProduct: async (productId: string, productData: any) => {
    return await apiCall(`/api/products/${productId}`, {
      method: 'PUT',
      body: JSON.stringify(productData)
    });
  },
  deleteProduct: async (productId: string) => {
    return await apiCall(`/api/products/${productId}`, {
      method: 'DELETE'
    });
  },
  importProducts: async (file: File): Promise<ApiResponse<any>> => {
    const formData = new FormData();
    formData.append('file', file);
    return await fetch(`${BASE_URL}/api/products/import`, {
      method: 'POST',
      headers: getFormDataAuthHeaders(),
      body: formData
    }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Import failed');
      return { success: true, data, status: response.status };
    }).catch(error => {
        return { success: false, data: null, message: error.message, error:error.message, status: 0 };
    });
  },
  exportProducts: async (format: 'csv' | 'xlsx' = 'xlsx') => {
    return await apiCall(`/api/products/export?format=${format}`);
  },
  importFromUrls: async (urls: string[]) => {
    return await apiCall('/api/products/urls', {
      method: 'POST',
      body: JSON.stringify({ urls })
    });
  },
  getProductionOrders: async (params: { page?: number; limit?: number; sort?: string; order?: string } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/products/production?${queryString}` : '/api/products/production';
    return await apiCall(url);
  },
  getProductionOrder: async (productionId: string) => {
    return await apiCall(`/api/products/production/${productionId}`);
  },
  createProductionOrder: async (productData: any) => {
    return await apiCall('/api/products/production', {
      method: 'POST',
      body: JSON.stringify(productData)
    });
  },
  updateProductionOrder: async (productionId: string, productData: any) => {
    return await apiCall(`/api/products/production/${productionId}`, {
      method: 'PUT',
      body: JSON.stringify(productData)
    });
  },
  deleteProductionOrder: async (productionId: string) => {
    return await apiCall(`/api/products/production/${productionId}`, {
      method: 'DELETE'
    });
  },
  searchProductionOrders: async (params: { query?: string; page?: number; limit?: number } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/products/production/search?${queryString}` : '/api/products/production/search';
    return await apiCall(url);
  },
  linkProducts: async (productionId: string, regularProductId: string) => {
    return await apiCall('/api/products/production/link', {
      method: 'POST',
      body: JSON.stringify({ productionId, regularProductId })
    });
  },
  linkRegularToProduction: async (regularProductId: string, productionProductId: string) => {
    return await apiCall('/api/products/link/regular-to-production', {
      method: 'POST',
      body: JSON.stringify({ regularProductId, productionProductId })
    });
  },
  unlinkAnyProduct: async (productId: string, productType: 'regular' | 'production') => {
    return await apiCall('/api/products/unlink', {
      method: 'POST',
      body: JSON.stringify({ productId, productType })
    });
  },
  unlinkProducts: async (productId: string) => {
    return await apiCall(`/api/products/${productId}/unlink`, {
      method: 'POST'
    });
  },
  getLinkedProductDetails: async (productId: string, productType: 'regular' | 'production') => {
    return await apiCall(`/api/products/${productId}/linked?type=${productType}`);
  },
  getLinkedProducts: async (productionId: string) => {
    return await apiCall(`/api/products/production/${productionId}/linked`);
  },
  syncProduct: async (url: string, productId?: string) => {
    return await apiCall('/api/products/sync', {
      method: 'POST',
      body: JSON.stringify({ url, productId })
    });
  },
  getSyncHistory: async (productId: string) => {
    return await apiCall(`/api/products/${productId}/sync-history`);
  },
  manageProduct: async (params: { page?: number; limit?: number; search?: string; category?: string } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/products/manage?${queryString}` : '/api/products/manage';
    return await apiCall(url);
  },
  getCategories: async () => {
    return await apiCall('/api/products/categories');
  },
  createCategory: async (categoryData: { name: string; description?: string }) => {
    return await apiCall('/api/products/categories', {
      method: 'POST',
      body: JSON.stringify(categoryData)
    });
  },
  updateCategory: async (categoryId: string, categoryData: any) => {
    return await apiCall(`/api/products/categories/${categoryId}`, {
      method: 'PUT',
      body: JSON.stringify(categoryData)
    });
  },
  deleteCategory: async (categoryId: string) => {
    return await apiCall(`/api/products/categories/${categoryId}`, {
      method: 'DELETE'
    });
  },
  getProductStats: async () => {
    return await apiCall('/api/products/stats');
  },
  getTopProducts: async (limit: number = 10) => {
    return await apiCall(`/api/products/top?limit=${limit}`);
  },
  getLowStockProducts: async (threshold: number = 10) => {
    return await apiCall(`/api/products/low-stock?threshold=${threshold}`);
  },
  bulkUpdateProducts: async (productIds: string[], updateData: any) => {
    return await apiCall('/api/products/bulk-update', {
      method: 'POST',
      body: JSON.stringify({ productIds, updateData })
    });
  },
  bulkDeleteProducts: async (productIds: string[]) => {
    return await apiCall('/api/products/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ productIds })
    });
  },
  updateInventory: async (productId: string, quantity: number, operation: 'add' | 'subtract' | 'set') => {
    return await apiCall(`/api/products/${productId}/inventory`, {
      method: 'PUT',
      body: JSON.stringify({ quantity, operation })
    });
  },
  getInventoryHistory: async (productId: string, params: { page?: number; limit?: number } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/products/${productId}/inventory/history?${queryString}` : `/api/products/${productId}/inventory/history`;
    return await apiCall(url);
  },
  updatePricing: async (productId: string, pricingData: any) => {
    return await apiCall(`/api/products/${productId}/pricing`, {
      method: 'PUT',
      body: JSON.stringify(pricingData)
    });
  },
  getPricingHistory: async (productId: string) => {
    return await apiCall(`/api/products/${productId}/pricing/history`);
  },
  getProductVariants: async (productId: string) => {
    return await apiCall(`/api/products/${productId}/variants`);
  },
  createProductVariant: async (productId: string, variantData: any) => {
    return await apiCall(`/api/products/${productId}/variants`, {
      method: 'POST',
      body: JSON.stringify(variantData)
    });
  },
  updateProductVariant: async (productId: string, variantId: string, variantData: any) => {
    return await apiCall(`/api/products/${productId}/variants/${variantId}`, {
      method: 'PUT',
      body: JSON.stringify(variantData)
    });
  },
  deleteProductVariant: async (productId: string, variantId: string) => {
    return await apiCall(`/api/products/${productId}/variants/${variantId}`, {
      method: 'DELETE'
    });
  },
  processProductsWithAI: async (productCodes: string[]) => {
    return await apiCall('/api/ai/process-products', {
        method: 'POST',
        body: JSON.stringify({ productCodes })
    });
  },
};

// File API
export const fileApi = {
  uploadFile: async (file: File, type: 'avatar' | 'document' | 'image' = 'document'): Promise<ApiResponse<any>> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('type', type);
    return await fetch(`${BASE_URL}/api/files/upload`, {
      method: 'POST',
      headers: getFormDataAuthHeaders(),
      body: formData
    }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Upload failed');
      return { success: true, data, status: response.status };
    }).catch(error => {
        return { success: false, data: null, message: error.message, error:error.message, status: 0 };
    });
  },
  uploadMultipleFiles: async (files: FileList, type: 'avatar' | 'document' | 'image' = 'document'): Promise<ApiResponse<any>> => {
    const formData = new FormData();
    Array.from(files).forEach(file => {
      formData.append('files', file);
    });
    formData.append('type', type);
    return await fetch(`${BASE_URL}/api/files/upload/multiple`, {
      method: 'POST',
      headers: getFormDataAuthHeaders(),
      body: formData
    }).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Upload failed');
      return { success: true, data, status: response.status };
    }).catch(error => {
        return { success: false, data: null, message: error.message, error:error.message, status: 0 };
    });
  },
  deleteFile: async (fileId: string) => {
    return await apiCall(`/api/files/${fileId}`, {
      method: 'DELETE'
    });
  },
  getFileInfo: async (fileId: string) => {
    return await apiCall(`/api/files/${fileId}`);
  },
  downloadFile: async (fileId: string) => {
    const token = localStorage.getItem('auth_token');
    const url = `${BASE_URL}/api/files/${fileId}/download${token ? `?token=${token}` : ''}`;
    window.open(url, '_blank');
    return { success: true, data: { message: "Download initiated" }, status: 200 };
  },
  getFileList: async (params: { page?: number; limit?: number; type?: string } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/files?${queryString}` : '/api/files';
    return await apiCall(url);
  },
  updateFileMetadata: async (fileId: string, metadata: any) => {
    return await apiCall(`/api/files/${fileId}/metadata`, {
      method: 'PUT',
      body: JSON.stringify(metadata)
    });
  },
  generateThumbnail: async (fileId: string, size: 'small' | 'medium' | 'large' = 'medium') => {
    return await apiCall(`/api/files/${fileId}/thumbnail?size=${size}`, {
      method: 'POST'
    });
  },
  processFilesWithAI: async (files: FileList, processingType?: string, customInstructions?: string): Promise<ApiResponse<any>> => {
    const formData = new FormData();
    Array.from(files).forEach(file => {
        formData.append('files', file);
    });
    if (processingType) formData.append('processingType', processingType);
    if (customInstructions) formData.append('customInstructions', customInstructions);

    return await fetch(`${BASE_URL}/api/ai/process-files`, {
        method: 'POST',
        headers: getFormDataAuthHeaders(),
        body: formData
    }).then(async response => {
        const data = await response.json();
        if (!response.ok && response.status !== 200) {
             return { success: false, data: null, message: data.error || "File processing failed", error: data.error || "Error", status: response.status };
        }
        return { success: data.success !== undefined ? data.success : response.ok, data, status: response.status };
    }).catch(error => {
        return { success: false, data: null, message: error.message, error:error.message, status: 0 };
    });
  },
};

// Reports API
export const reportsApi = {
  generateUserReport: async (startDate: string, endDate: string, format: 'pdf' | 'excel' = 'pdf') => {
    return await apiCall(`/api/reports/users?start=${startDate}&end=${endDate}&format=${format}`);
  },
  generateProductReport: async (startDate: string, endDate: string, format: 'pdf' | 'excel' = 'pdf') => {
    return await apiCall(`/api/reports/products?start=${startDate}&end=${endDate}&format=${format}`);
  },
  generateAIUsageReport: async (startDate: string, endDate: string, format: 'pdf' | 'excel' = 'pdf') => {
    return await apiCall(`/api/reports/ai-usage?start=${startDate}&end=${endDate}&format=${format}`);
  },
  generateCustomReport: async (reportType: string, params: any) => {
    return await apiCall('/api/reports/custom', {
      method: 'POST',
      body: JSON.stringify({ reportType, params })
    });
  },
  getAvailableReports: async () => {
    return await apiCall('/api/reports/available');
  },
  scheduleReport: async (reportConfig: any) => {
    return await apiCall('/api/reports/schedule', {
      method: 'POST',
      body: JSON.stringify(reportConfig)
    });
  },
  generateSalesReport: async (startDate: string, endDate: string, params: any = {}) => {
    const queryString = new URLSearchParams({ startDate, endDate, ...params }).toString();
    return await apiCall(`/api/reports/sales?${queryString}`);
  },
  generateInventoryReport: async (params: any = {}) => {
    const queryString = new URLSearchParams(params).toString();
    const url = queryString ? `/api/reports/inventory?${queryString}` : '/api/reports/inventory';
    return await apiCall(url);
  },
  generatePerformanceReport: async (startDate: string, endDate: string, metrics: string[] = []) => {
    return await apiCall('/api/reports/performance', {
      method: 'POST',
      body: JSON.stringify({ startDate, endDate, metrics })
    });
  },
  getReportHistory: async (params: { page?: number; limit?: number } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/reports/history?${queryString}` : '/api/reports/history';
    return await apiCall(url);
  },
  downloadReport: async (reportId: string) => {
    const token = localStorage.getItem('auth_token');
    const url = `${BASE_URL}/api/reports/${reportId}/download${token ? `?token=${token}` : ''}`;
    window.open(url, '_blank');
    return { success: true, data: { message: "Download initiated" }, status: 200 };
  },
  deleteReport: async (reportId: string) => {
    return await apiCall(`/api/reports/${reportId}`, {
      method: 'DELETE'
    });
  },
  getScheduledReports: async () => {
    return await apiCall('/api/reports/scheduled');
  },
  updateScheduledReport: async (scheduleId: string, config: any) => {
    return await apiCall(`/api/reports/scheduled/${scheduleId}`, {
      method: 'PUT',
      body: JSON.stringify(config)
    });
  },
  deleteScheduledReport: async (scheduleId: string) => {
    return await apiCall(`/api/reports/scheduled/${scheduleId}`, {
      method: 'DELETE'
    });
  }
};

// Analytics API
export const analyticsApi = {
  getOverviewAnalytics: async (period: 'day' | 'week' | 'month' | 'year' = 'week') => {
    return await apiCall(`/api/analytics/overview?period=${period}`);
  },
  getUserAnalytics: async (params: { startDate?: string; endDate?: string; userId?: string } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/analytics/users?${queryString}` : '/api/analytics/users';
    return await apiCall(url);
  },
  getProductAnalytics: async (params: { startDate?: string; endDate?: string; productId?: string } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/analytics/products?${queryString}` : '/api/analytics/products';
    return await apiCall(url);
  },
  getMessageAnalytics: async (params: { startDate?: string; endDate?: string; userId?: string } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/analytics/messages?${queryString}` : '/api/analytics/messages';
    return await apiCall(url);
  },
  getAIAnalytics: async (params: { startDate?: string; endDate?: string } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/analytics/ai?${queryString}` : '/api/analytics/ai';
    return await apiCall(url);
  },
  getRevenueAnalytics: async (params: { startDate?: string; endDate?: string; granularity?: 'day' | 'week' | 'month' } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/analytics/revenue?${queryString}` : '/api/analytics/revenue';
    return await apiCall(url);
  },
  getConversionAnalytics: async (params: { startDate?: string; endDate?: string; funnelType?: string } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/analytics/conversion?${queryString}` : '/api/analytics/conversion';
    return await apiCall(url);
  },
  createCustomEvent: async (eventData: any) => {
    return await apiCall('/api/analytics/events', {
      method: 'POST',
      body: JSON.stringify(eventData)
    });
  },


  
  getCustomEvents: async (params: { startDate?: string; endDate?: string; eventType?: string } = {}) => {
    const queryString = new URLSearchParams(params as any).toString();
    const url = queryString ? `/api/analytics/events?${queryString}` : '/api/analytics/events';
    return await apiCall(url);
  }
};


