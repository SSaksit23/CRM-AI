// src/services/aiTestApi.ts

import { apiCall } from './apiCore';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  metadata?: {
    tokens?: number;
    processingTime?: number;
    model?: string;
    knowledgeUsed?: boolean;
    error?: boolean;
    sources?: any[];
  };
}

export interface ChatOptions {
  useKnowledge: boolean;
  includeProducts: boolean;
  temperature: number;
  maxTokens: number;
  topK: number;
  model: string;
  scoreThreshold?: number;
}

export interface ChatWithKnowledgeParams {
  query: string;
  userId: string;
  useKnowledge?: boolean;
  knowledgeOptions?: {
    topK?: number;
    scoreThreshold?: number;
    filter?: any;
  };
  productOptions?: {
    includeProducts?: boolean;
    products?: any[];
  };
  generationConfig?: {
    temperature?: number;
    maxOutputTokens?: number;
    topP?: number;
    topK?: number;
  };
}

export interface ChatResponse {
  success: boolean;
  response?: string;
  tokens?: {
    input: number;
    output: number;
  };
  metadata?: {
    productsCount?: number;
    isFollowupQuery?: boolean;
    confidence?: number;
    language?: {
      detected: string;
      previous: string;
      changed: boolean;
    };
    modelUsed?: string;
    apiVersion?: string;
    processingTime?: number;
    knowledgeUsed?: {
      enabled: boolean;
      resultsFound: number;
      categories: string[];
      avgConfidence: number;
    };
  };
  knowledge?: {
    used: boolean;
    sources: any[];
    contextLength: number;
  };
  error?: string;
}

export interface KnowledgeSearchParams {
  query: string;
  options?: {
    topK?: number;
    scoreThreshold?: number;
    filter?: any;
    maxContentLength?: number;
  };
}

export interface KnowledgeContextParams {
  query: string;
  options?: {
    topK?: number;
    scoreThreshold?: number;
    filter?: any;
  };
}

export const aiTestApi = {
  // Chat with AI using knowledge
  chatWithKnowledge: async (params: ChatWithKnowledgeParams): Promise<ChatResponse> => {
    try {
      const response = await apiCall('/api/ai/chat-with-knowledge', {
        method: 'POST',
        body: JSON.stringify(params)
      });
      return response.data || response; // Handle ApiResponse wrapper
    } catch (error) {
      console.error('Error in chat with knowledge:', error);
      throw error;
    }
  },

  // Search knowledge base
  searchKnowledge: async (params: KnowledgeSearchParams): Promise<{
    success: boolean;
    results?: any[];
    formatted_results?: string;
    total_results?: number;
    search_options?: any;
    error?: string;
  }> => {
    try {
      const response = await apiCall('/api/ai/search-knowledge', {
        method: 'POST',
        body: JSON.stringify(params)
      });
      return response.data || response;
    } catch (error) {
      console.error('Error searching knowledge:', error);
      throw error;
    }
  },

  // Generate knowledge context
  generateKnowledgeContext: async (params: KnowledgeContextParams): Promise<{
    success: boolean;
    context?: string;
    sources?: any[];
    total_sources?: number;
    query?: string;
    error?: string;
  }> => {
    try {
      const response = await apiCall('/api/ai/generate-knowledge-context', {
        method: 'POST',
        body: JSON.stringify(params)
      });
      return response.data || response;
    } catch (error) {
      console.error('Error generating knowledge context:', error);
      throw error;
    }
  },

  // Test unified context
  testUnifiedContext: async (params: {
    query: string;
    includeProducts?: boolean;
    includeKnowledge?: boolean;
    customConfig?: any;
  }): Promise<{
    success: boolean;
    testResult?: any;
    directFormatterTest?: any;
    input?: any;
    config?: any;
    error?: string;
  }> => {
    try {
      const response = await apiCall('/api/debug/test-unified-context', {
        method: 'POST',
        body: JSON.stringify(params)
      });
      return response.data || response;
    } catch (error) {
      console.error('Error testing unified context:', error);
      throw error;
    }
  },

  // Test AI chat with knowledge integration
  testAIChatWithKnowledge: async (params: {
    query: string;
    useKnowledge?: boolean;
    knowledgeOptions?: any;
    testMode?: boolean;
  }): Promise<{
    success: boolean;
    knowledgeSearchResult?: any;
    chatResult?: any;
    metadata?: any;
    error?: string;
  }> => {
    try {
      const response = await apiCall('/api/debug/test-ai-chat-with-knowledge', {
        method: 'POST',
        body: JSON.stringify(params)
      });
      return response.data || response;
    } catch (error) {
      console.error('Error testing AI chat with knowledge:', error);
      throw error;
    }
  },

  // Test language configuration
  testLanguageConfig: async (language?: string): Promise<{
    success: boolean;
    config?: any;
    requestedLanguage?: string;
    error?: string;
  }> => {
    try {
      const params = language ? `?language=${language}` : '';
      const response = await apiCall(`/api/debug/test-language-config${params}`);
      return response.data || response;
    } catch (error) {
      console.error('Error testing language config:', error);
      throw error;
    }
  },

  // Clear chat history for a session
  clearChatHistory: async (sessionId: string): Promise<{
    success: boolean;
    message?: string;
    error?: string;
  }> => {
    try {
      const response = await apiCall(`/api/chat/clear/${sessionId}`, {
        method: 'DELETE'
      });
      return response.data || response;
    } catch (error) {
      console.error('Error clearing chat history:', error);
      throw error;
    }
  },

  // Get chat history for a session
  getChatHistory: async (sessionId: string): Promise<{
    success: boolean;
    messages?: ChatMessage[];
    error?: string;
  }> => {
    try {
      const response = await apiCall(`/api/chat/history/${sessionId}`);
      return response.data || response;
    } catch (error) {
      console.error('Error getting chat history:', error);
      throw error;
    }
  },

  // Export chat session
  exportChatSession: async (sessionId: string): Promise<{
    sessionId: string;
    exportDate: string;
    messages: ChatMessage[];
    options?: ChatOptions;
  }> => {
    try {
      const response = await apiCall(`/api/chat/export/${sessionId}`);
      return response.data || response;
    } catch (error) {
      console.error('Error exporting chat session:', error);
      throw error;
    }
  }
};