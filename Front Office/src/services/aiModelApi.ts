// src/services/aiModelApi.ts
import { apiCall, ApiResponse } from './apiCore';
import { ImageModel, ModelTestResult, ImageTestResult } from './imageApi';

export interface AIModelConfig {
  modelName: string;
  apiVersion: string;
  modelUrl: string;
  useDirectUrl: boolean;
  generationConfig: {
    temperature: number;
    topP: number;
    topK: number;
    maxOutputTokens: number;
  };
}

export interface ModelPerformanceMetrics {
  averageResponseTime: number;
  successRate: number;
  totalRequests: number;
  failedRequests: number;
  lastUsed: string;
  tokenUsage: {
    input: number;
    output: number;
    total: number;
  };
}

export const aiModelApi = {
  // ===== การจัดการโมเดล AI ทั่วไป =====
  
  // ดึงรายการโมเดล AI ทั้งหมดจากระบบ
  getAllModels: async (): Promise<ApiResponse<{
    imageModels: ImageModel[];
    textModels: any[];
    multimodalModels: any[];
    total: number;
  }>> => {
    return await apiCall('/api/ai/models/all');
  },

  // เปรียบเทียบประสิทธิภาพโมเดล
  compareModels: async (modelNames: string[]): Promise<ApiResponse<{
    comparison: {
      modelName: string;
      metrics: ModelPerformanceMetrics;
      capabilities: string[];
      cost: number;
      speed: number;
      accuracy: number;
    }[];
  }>> => {
    return await apiCall('/api/ai/models/compare', {
      method: 'POST',
      body: JSON.stringify({ models: modelNames })
    });
  },

  // ดึงข้อมูลประสิทธิภาพโมเดล
  getModelMetrics: async (modelName: string): Promise<ApiResponse<ModelPerformanceMetrics>> => {
    return await apiCall(`/api/ai/models/${modelName}/metrics`);
  },

  // ===== การทดสอบโมเดลขั้นสูง =====
  
  // ทดสอบโมเดลหลายๆ แบบพร้อมกัน
  batchTestModels: async (
    modelNames: string[], 
    testData: { type: 'text' | 'image'; data: string | File }[]
  ): Promise<ApiResponse<{
    results: {
      modelName: string;
      tests: (ModelTestResult | ImageTestResult)[];
      overallScore: number;
    }[];
  }>> => {
    const formData = new FormData();
    formData.append('modelNames', JSON.stringify(modelNames));
    
    testData.forEach((test, index) => {
      if (test.type === 'image' && test.data instanceof File) {
        formData.append(`testImage_${index}`, test.data);
      } else {
        formData.append(`testText_${index}`, test.data as string);
      }
      formData.append(`testType_${index}`, test.type);
    });

    return await apiCall('/api/ai/models/batch-test', {
      method: 'POST',
      body: formData,
      headers: {}
    });
  },

  // ทดสอบความเร็วในการตอบสนอง
  benchmarkModel: async (
    modelName: string, 
    iterations: number = 10
  ): Promise<ApiResponse<{
    modelName: string;
    iterations: number;
    averageResponseTime: number;
    minResponseTime: number;
    maxResponseTime: number;
    successRate: number;
    results: {
      iteration: number;
      responseTime: number;
      success: boolean;
      tokens?: number;
    }[];
  }>> => {
    return await apiCall('/api/ai/models/benchmark', {
      method: 'POST',
      body: JSON.stringify({ modelName, iterations })
    });
  },

  // ===== การจัดการการตั้งค่าโมเดล =====
  
  // บันทึกการตั้งค่าโมเดลสำหรับภาษาเฉพาะ
  saveLanguageModelConfig: async (
    language: string, 
    config: AIModelConfig
  ): Promise<ApiResponse<{ config: AIModelConfig }>> => {
    return await apiCall(`https://ai-tessw.onrender.com/api/config/language/${language}/model`, {
      method: 'POST',
      body: JSON.stringify(config)
    });
  },

  // ดึงการตั้งค่าโมเดลสำหรับภาษาเฉพาะ
  getLanguageModelConfig: async (language: string): Promise<ApiResponse<{
    language: string;
    config: AIModelConfig;
  }>> => {
    return await apiCall(`https://ai-tessw.onrender.com/api/config/language/${language}/model`);
  },

  // ===== การวิเคราะห์และรายงาน =====
  
  // ดึงรายงานการใช้งานโมเดล
  getUsageReport: async (
    startDate: string, 
    endDate: string, 
    modelName?: string
  ): Promise<ApiResponse<{
    period: { start: string; end: string };
    models: {
      modelName: string;
      totalRequests: number;
      successfulRequests: number;
      failedRequests: number;
      averageResponseTime: number;
      tokenUsage: number;
      cost: number;
    }[];
    summary: {
      totalRequests: number;
      totalTokens: number;
      totalCost: number;
      mostUsedModel: string;
      averageSuccessRate: number;
    };
  }>> => {
    const params = new URLSearchParams({
      startDate,
      endDate,
      ...(modelName && { modelName })
    });
    
    return await apiCall(`/api/ai/models/usage-report?${params}`);
  },

  // ดึงสถิติการใช้งานโมเดลแบบ Real-time
  getRealTimeStats: async (): Promise<ApiResponse<{
    activeModels: string[];
    currentRequests: number;
    queuedRequests: number;
    averageResponseTime: number;
    systemLoad: number;
    modelStatus: {
      modelName: string;
      status: 'active' | 'idle' | 'error' | 'maintenance';
      lastUsed: string;
      currentRequests: number;
    }[];
  }>> => {
    return await apiCall('/api/ai/models/realtime-stats');
  },

  // ===== การจัดการ Cache และ Optimization =====
  
  // ล้าง cache ของโมเดลเฉพาะ
  clearModelCache: async (modelName: string): Promise<ApiResponse<{
    modelName: string;
    cacheCleared: boolean;
    freedMemory: number;
  }>> => {
    return await apiCall(`/api/ai/models/${modelName}/clear-cache`, {
      method: 'POST'
    });
  },

  // ดึงข้อมูลการใช้งาน cache
  getCacheStats: async (): Promise<ApiResponse<{
    models: {
      modelName: string;
      cacheSize: number;
      hitRate: number;
      lastAccessed: string;
    }[];
    totalCacheSize: number;
    totalHitRate: number;
  }>> => {
    return await apiCall('/api/ai/models/cache-stats');
  },

  // Preload โมเดลเพื่อเตรียมความพร้อม
  preloadModel: async (modelName: string): Promise<ApiResponse<{
    modelName: string;
    preloaded: boolean;
    loadTime: number;
    memoryUsage: number;
  }>> => {
    return await apiCall(`/api/ai/models/${modelName}/preload`, {
      method: 'POST'
    });
  },

  // ===== การจัดการ Model Deployment =====
  
  // ดึงข้อมูลสถานะการ deploy ของโมเดล
  getDeploymentStatus: async (): Promise<ApiResponse<{
    deployments: {
      modelName: string;
      version: string;
      status: 'deployed' | 'deploying' | 'failed' | 'stopped';
      endpoint: string;
      resources: {
        cpu: number;
        memory: number;
        gpu?: number;
      };
      lastDeployed: string;
      health: 'healthy' | 'degraded' | 'unhealthy';
    }[];
  }>> => {
    return await apiCall('/api/ai/models/deployment-status');
  },

  // Deploy โมเดลใหม่
  deployModel: async (
    modelName: string, 
    config: {
      version?: string;
      resources?: {
        cpu: number;
        memory: number;
        gpu?: number;
      };
      replicas?: number;
    }
  ): Promise<ApiResponse<{
    deploymentId: string;
    modelName: string;
    status: string;
    endpoint: string;
  }>> => {
    return await apiCall(`/api/ai/models/${modelName}/deploy`, {
      method: 'POST',
      body: JSON.stringify(config)
    });
  },

  // หยุดการ deploy ของโมเดล
  undeployModel: async (modelName: string): Promise<ApiResponse<{
    modelName: string;
    undeployed: boolean;
    resourcesFreed: boolean;
  }>> => {
    return await apiCall(`/api/ai/models/${modelName}/undeploy`, {
      method: 'POST'
    });
  }
};