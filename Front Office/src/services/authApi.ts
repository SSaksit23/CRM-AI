// src/services/api.ts
const BASE_URL = process.env.REACT_APP_API_URL || 'localhost:3001';

// Helper function to get auth headers
const getAuthHeaders = () => {
  const token = localStorage.getItem('auth_token');
  return {
    'Content-Type': 'application/json',
    ...(token && { 'Authorization': `Bearer ${token}` })
  };
};

// Generic API call function with proper error handling
const apiCall = async (url: string, options: RequestInit = {}) => {
  try {
    const fullUrl = url.startsWith('http') ? url : `${BASE_URL}${url}`;
    
    const response = await fetch(fullUrl, {
      ...options,
      headers: {
        ...getAuthHeaders(),
        ...options.headers,
      },
    });

    // Handle authentication errors
    if (response.status === 401) {
      // Clear stored auth data
      localStorage.removeItem('auth_token');
      localStorage.removeItem('user_data');
      
      // Redirect to login if we're in a browser environment
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
      
      throw new Error('Session expired');
    }

    // Parse response
    const data = await response.json();
    
    if (!response.ok) {
      throw new Error(data.error || `HTTP ${response.status}: ${response.statusText}`);
    }

    return {
      success: true,
      data: data,
      status: response.status
    };
  } catch (error) {
    console.error('API Call Error:', error);
    
    if (error instanceof Error) {
      throw error;
    }
    
    throw new Error('Network error occurred');
  }
};

// Authentication API
export const authApi = {
  login: async (username: string, password: string) => {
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
  }
};

// AI API
export const aiApi = {
  getStatus: async () => {
    return await apiCall('/api/ai/status');
  },
  
  getConfig: async () => {
    return await apiCall('/api/ai/config');
  },
  
  updateConfig: async (config: any) => {
    return await apiCall('/api/ai/config', {
      method: 'PUT',
      body: JSON.stringify(config)
    });
  },
  
  toggleGlobal: async (enabled: boolean) => {
    return await apiCall('/api/ai/toggle-global', {
      method: 'POST',
      body: JSON.stringify({ enabled })
    });
  },
  
  toggleUser: async (userId: string, enabled: boolean) => {
    return await apiCall('/api/ai/toggle-user', {
      method: 'POST',
      body: JSON.stringify({ userId, enabled })
    });
  }
};

// User API
export const userApi = {
  getAllUsers: async () => {
    return await apiCall('/api/users');
  },
  
  getUserById: async (userId: string) => {
    return await apiCall(`/api/users/${userId}`);
  },
  
  updateUser: async (userId: string, userData: any) => {
    return await apiCall(`/api/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify(userData)
    });
  }
};

// Product API
export const productApi = {
  getAllProducts: async (params: any = {}) => {
    const queryString = new URLSearchParams(params).toString();
    const url = queryString ? `/api/products?${queryString}` : '/api/products';
    return await apiCall(url);
  },
  
  getProductById: async (productId: string) => {
    return await apiCall(`/api/products/${productId}`);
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
  }
};

export const imageApi = {
  getConfig: async () => {
    return await apiCall('/api/images/config');
  },
  
  updateConfig: async (config: any) => {
    return await apiCall('/api/images/config', {
      method: 'POST',
      body: JSON.stringify(config)
    });
  },
  
  getHealth: async () => {
    return await apiCall('/api/images/health');
  },
  
  getUploads: async () => {
    return await apiCall('/api/images/uploads');
  },
  
  getProcessed: async () => {
    return await apiCall('/api/images/processed');
  },
  
  cleanup: async (days: number, type: string) => {
    return await apiCall('/api/images/cleanup', {
      method: 'POST',
      body: JSON.stringify({ days, type })
    });
  }
};

// เพิ่ม systemApi สำหรับ AuthContext
export const systemApi = {
  getSystemHealth: async () => {
    return await apiCall('/api/system/health');
  }
};