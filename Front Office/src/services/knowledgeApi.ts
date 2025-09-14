import axios from 'axios';

// --- Interfaces (โครงสร้างข้อมูล) ---
export interface Knowledge {
  id: string;
  category: string;
  file_name: string;
  language: string;
  namespace: string;
  created_at: string;
  updated_at: string;
  word_count: number;
  tags: string[];
  source: string;
  text?: string;
}

export interface SearchResult extends Knowledge {
  relevance_score: number;
  confidence_score: number;
}

export interface Stats {
  total_knowledge: number;
  total_words: number;
  total_chunks: number;
  by_language: {
    [key: string]: {
      total: number;
      total_words: number;
      categories: { [key: string]: number };
    };
  };
  categories: { [key: string]: number };
}

// --- Axios Instance Setup ---
const API_BASE_URL = 'https://ai-tessw.onrender.com/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
});

apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('auth_token');
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);


// --- API Service Object ---
export const knowledgeApi = {
  // ... (ฟังก์ชันเดิมทั้งหมดคงไว้) ...
  uploadFile: async (formData: FormData) => {
    const { data } = await apiClient.post('/knowledge/upload', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
    return data;
  },
  addText: async (payload: { language: string; category: string; file_name: string; text: string; tags?: string; }) => {
    const { data } = await apiClient.post('/knowledge/add', payload);
    return data;
  },
  search: async (payload: { query: string; topK?: number; scoreThreshold?: number; category?: string; language?: string; crossLanguage?: boolean; }): Promise<{ success: boolean; results: SearchResult[] }> => {
    const { data } = await apiClient.post('/knowledge/search', payload);
    return data;
  },
  getStats: async (): Promise<{ success: boolean; statistics: Stats }> => {
    const { data } = await apiClient.get('/knowledge/system/stats');
    return data;
  },
  listAllKnowledge: async (): Promise<{ success: boolean; knowledge: Knowledge[] }> => {
    const { data } = await apiClient.get('/knowledge/list');
    return data;
  },
  listKnowledgeByLanguage: async (language: string): Promise<{ success: boolean; knowledge: Knowledge[] }> => {
    const { data } = await apiClient.get(`/knowledge/list?language=${language}`);
    return data;
  },
  getKnowledgeById: async (id: string): Promise<{ success: boolean, knowledge: Knowledge }> => {
    const { data } = await apiClient.get(`/knowledge/${id}`);
    return data;
  },
  deleteKnowledge: async (id: string): Promise<{ success: boolean }> => {
    const { data } = await apiClient.delete(`/knowledge/${id}`);
    return data;
  },

  /**
   * [ฟังก์ชันใหม่] อัปเดตข้อมูลเอกสารความรู้
   * @param id - ID ของเอกสารที่จะอัปเดต
   * @param updates - Object ที่มีข้อมูลที่ต้องการอัปเดต
   */
  updateKnowledge: async (id: string, updates: { 
    file_name: string; 
    category: string; 
    tags: string; 
  }): Promise<{ success: boolean }> => {
    // PUT /api/knowledge/:id
    const { data } = await apiClient.put(`/knowledge/${id}`, updates);
    return data;
  },
};