// src/services/imageApi.ts
import { apiCall, apiCallFile, ApiResponse, apiUtils } from './apiCore';

// ======================== INTERFACES ========================

// Interface สำหรับข้อมูลโมเดล
export interface ImageModel {
  name: string;
  displayName: string;
  description: string;
  version: string;
  inputTokenLimit: number;
  outputTokenLimit: number;
  supportedGenerationMethods: string[];
  temperature?: number;
  topP?: number;
  topK?: number;
  baseModelId?: string;
  isVisionCapable?: boolean;
  category?: string;
  recommended?: boolean;
  apiVersion?: string;
  useDirectUrl?: boolean;
}

// Interface สำหรับการตั้งค่า AI Model
export interface ImageAIConfig {
  currentModel: string;
  modelInfo?: ImageModel;
  lastUpdate?: string;
  promptTemplate: string;
  availableModels: ImageModel[];
  batchTimeout?: number;
  maxBatchSize?: number;
  minImageGap?: number;
  commentLookbackWindow?: number;
  maxCommentLength?: number;
  activeBatches?: number;
}

// Interface สำหรับผลการทดสอบ
export interface ModelTestResult {
  success: boolean;
  model?: string;
  response?: string;
  connectionStatus?: string;
  error?: string;
  duration?: number;
  tokens?: {
    input: number;
    output: number;
  };
}

// Interface สำหรับการทดสอบด้วยรูปภาพ
export interface ImageTestResult {
  success: boolean;
  model?: string;
  analysis?: string;
  duration?: number;
  imageSize?: number;
  connectionStatus?: string;
  error?: string;
}

// Interface สำหรับสถิติโมเดล
export interface ModelStats {
  total: number;
  visionCapable: number;
  currentModel: string;
  lastUpdate?: string;
  cacheAge?: number;
  activeBatches: number;
  supportedFormats: string[];
  maxImageSize: number;
}

// Interface สำหรับข้อมูลไฟล์
export interface ImageFileInfo {
  filename: string;
  size: number;
  created: string;
  modified: string;
  extension: string;
}

// Interface สำหรับการ cleanup
export interface CleanupResult {
  uploadsCleaned: number;
  processedCleaned: number;
  totalCleaned: number;
  message: string;
}

// Interface สำหรับสถานะสุขภาพระบบ
export interface SystemHealth {
  status: 'healthy' | 'degraded' | 'error';
  initialized?: boolean;
  currentModel?: string;
  availableModels?: number;
  lastModelUpdate?: string;
  activeBatches?: number;
  supportedFormats?: string[];
  maxImageSize?: string;
  promptTemplate?: string;
  batchingConfig?: {
    batchTimeout: number;
    maxBatchSize: number;
    minImageGap: number;
  };
  commentConfig?: {
    lookbackWindow: string;
    maxCommentLength: number;
  };
}

// ======================== API FUNCTIONS ========================

export const imageApi = {
  // ===== การตั้งค่าพื้นฐาน =====
  
  /**
   * ดึงการตั้งค่าปัจจุบันของระบบ
   */
  getConfig: async (): Promise<ApiResponse<{ config: ImageAIConfig }>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('🔧 Getting Image AI Config...');
    }
    return await apiCall('/api/images/config');
  },
  
  /**
   * อัพเดทการตั้งค่าระบบ
   */
  updateConfig: async (config: Partial<ImageAIConfig & {
    promptTemplate?: string;
    batchSize?: number;
    imageGap?: number;
    batchTimeout?: number;
    commentLookbackWindow?: number;
    maxCommentLength?: number;
    modelName?: string;
  }>): Promise<ApiResponse<{ config: ImageAIConfig }>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('💾 Updating Image AI Config:', config);
    }
    return await apiCall('/api/images/config', {
      method: 'POST',
      body: JSON.stringify(config)
    });
  },
  
  /**
   * ตรวจสอบสถานะสุขภาพของระบบ
   */
  getHealth: async (): Promise<ApiResponse<SystemHealth>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('❤️ Checking Image AI Health...');
    }
    return await apiCall('/api/images/health');
  },
  
  /**
   * ดึงสถิติของระบบ
   */
  getStats: async (): Promise<ApiResponse<{
    stats: any;
  }>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('📊 Getting Image AI Stats...');
    }
    return await apiCall('/api/images/stats');
  },
  
  // ===== การจัดการไฟล์ =====
  
  /**
   * ดึงรายการไฟล์ที่อัพโหลด
   */
  getUploads: async (): Promise<ApiResponse<{ 
    count: number; 
    files: ImageFileInfo[]; 
    directory: string;
  }>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('📁 Getting Uploaded Files...');
    }
    return await apiCall('/api/images/uploads');
  },
  
  /**
   * ดึงรายการไฟล์ที่ประมวลผลแล้ว
   */
  getProcessed: async (): Promise<ApiResponse<{ 
    count: number; 
    files: ImageFileInfo[]; 
    directory: string;
  }>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('📋 Getting Processed Files...');
    }
    return await apiCall('/api/images/processed');
  },
  
  /**
   * ทำความสะอาดไฟล์เก่า
   */
  cleanup: async (days: number, type: 'all' | 'uploads' | 'processed' = 'all'): Promise<ApiResponse<CleanupResult>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('🧹 Cleaning up files:', { days, type });
    }
    return await apiCall('/api/images/cleanup', {
      method: 'POST',
      body: JSON.stringify({ days, type })
    });
  },

  // ===== การจัดการโมเดล AI =====
  
  /**
   * ดึงรายการโมเดลที่ใช้ได้
   */
  getModels: async (): Promise<ApiResponse<{
    models: ImageModel[];
    currentModel: string;
    modelInfo?: ImageModel;
    lastUpdate?: string;
    count: number;
  }>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('🧠 Getting Available Models...');
    }
    return await apiCall('/api/images/models');
  },

  /**
   * รีเฟรชรายการโมเดลจาก API
   */
  refreshModels: async (): Promise<ApiResponse<{
    models: ImageModel[];
    currentModel: string;
    modelInfo?: ImageModel;
    lastUpdate: string;
    count: number;
    message: string;
  }>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('🔄 Refreshing Models from API...');
    }
    return await apiCall('/api/images/models/refresh', {
      method: 'POST'
    });
  },

  /**
   * ตั้งค่าโมเดลปัจจุบัน
   */
  setModel: async (modelName: string): Promise<ApiResponse<{
    currentModel: string;
    modelInfo: ImageModel;
    message: string;
  }>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('⚙️ Setting Current Model:', { modelName });
    }
    return await apiCall('/api/images/models/set', {
      method: 'POST',
      body: JSON.stringify({ modelName })
    });
  },

  /**
   * ดึงข้อมูลโมเดลปัจจุบัน
   */
  getCurrentModel: async (): Promise<ApiResponse<{
    currentModel: string;
    modelInfo?: ImageModel;
    lastUpdate?: string;
  }>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('📋 Getting Current Model Info...');
    }
    return await apiCall('/api/images/models/current');
  },

  /**
   * ทดสอบการเชื่อมต่อโมเดล
   */
  testModel: async (modelName?: string): Promise<ApiResponse<ModelTestResult>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('🧪 Testing Model Connection:', { modelName });
    }
    return await apiCall('/api/images/models/test', {
      method: 'POST',
      body: JSON.stringify({ modelName })
    });
  },

  /**
   * ดึงข้อมูลโมเดลเฉพาะ
   */
  getModelInfo: async (modelName: string): Promise<ApiResponse<{
    modelName: string;
    modelInfo: ImageModel;
    isVisionModel: boolean;
    isCurrent: boolean;
  }>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('📄 Getting Model Info:', { modelName });
    }
    return await apiCall(`/api/images/models/${modelName}`);
  },

  /**
   * ดึงสถิติโมเดล
   */
  getModelStats: async (): Promise<ApiResponse<{
    stats: ModelStats;
    models: {
      all: ImageModel[];
      vision: ImageModel[];
    };
  }>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('📊 Getting Model Statistics...');
    }
    return await apiCall('/api/images/models/stats');
  },

  /**
   * ทดสอบโมเดลด้วยรูปภาพ
   */
  testModelWithImage: async (modelName: string, imageFile: File): Promise<ApiResponse<{
    result: ImageTestResult;
  }>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('🖼️ Testing Model with Image:', { 
        modelName, 
        fileName: imageFile.name,
        fileSize: imageFile.size
      });
    }
    
    const formData = new FormData();
    formData.append('testImage', imageFile);
    
    return await apiCallFile(`/api/images/models/${modelName}/test-image`, formData);
  },

  // ===== การประมวลผลรูปภาพ =====
  
  /**
   * อัพโหลดและประมวลผลรูปภาพ
   */
  uploadImage: async (file: File, userId?: string, comment?: string): Promise<ApiResponse<{
    filename: string;
    description: string;
    response: string;
    model: string;
    userComment?: string;
  }>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('⬆️ Uploading Image:', { 
        fileName: file.name,
        fileSize: file.size,
        userId,
        hasComment: !!comment
      });
    }
    
    const formData = new FormData();
    formData.append('image', file);
    if (userId) formData.append('userId', userId);
    if (comment) formData.append('comment', comment);

    return await apiCallFile('/api/images/upload', formData);
  },

  /**
   * วิเคราะห์รูปภาพโดยไม่บันทึกประวัติ
   */
  analyzeImage: async (file: File): Promise<ApiResponse<{
    description: string;
    model: string;
    filename: string;
  }>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('🔍 Analyzing Image:', { 
        fileName: file.name,
        fileSize: file.size
      });
    }
    
    const formData = new FormData();
    formData.append('image', file);

    return await apiCallFile('/api/images/analyze', formData);
  },

  /**
   * วิเคราะห์รูปภาพจาก base64
   */
  analyzeBase64Image: async (
    imageData: string, 
    userId?: string, 
    comment?: string, 
    modelName?: string
  ): Promise<ApiResponse<{
    description: string;
    response: string;
    model: string;
    userComment?: string;
  }>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('🔍 Analyzing Base64 Image:', { 
        dataLength: imageData.length,
        userId,
        hasComment: !!comment,
        modelName
      });
    }
    
    return await apiCall('/api/images/analyze-base64', {
      method: 'POST',
      body: JSON.stringify({
        imageData,
        userId,
        comment,
        modelName
      })
    });
  },

  /**
   * ตรวจสอบความถูกต้องของไฟล์รูปภาพ
   */
  validateImage: async (file: File): Promise<ApiResponse<{
    filename: string;
    size: number;
    maxSize: number;
    extension: string;
    isSupported: boolean;
    sizeOk: boolean;
    valid: boolean;
    supportedFormats: string[];
  }>> => {
    if (process.env.REACT_APP_DEBUG) {
      console.log('✅ Validating Image:', { 
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type
      });
    }
    
    const formData = new FormData();
    formData.append('image', file);

    return await apiCallFile('/api/images/validate', formData);
  },

  // ===== การจัดการ Batch =====
  /**
  * ดึงข้อมูล batch ที่กำลังทำงาน
  */
 getBatches: async (): Promise<ApiResponse<{
   activeBatches: number;
   configuration: {
     batchTimeout: number;
     maxBatchSize: number;
     minImageGap: number;
   };
 }>> => {
   if (process.env.REACT_APP_DEBUG) {
     console.log('📦 Getting Active Batches...');
   }
   return await apiCall('/api/images/batches');
 },

 /**
  * ล้าง batch ที่ค้างอยู่
  */
 cleanupBatches: async (): Promise<ApiResponse<{
   clearedBatches: number;
   remainingBatches: number;
   message: string;
 }>> => {
   if (process.env.REACT_APP_DEBUG) {
     console.log('🧹 Cleaning up Batches...');
   }
   return await apiCall('/api/images/batches/cleanup', {
     method: 'POST'
   });
 },

 // ===== ฟังก์ชันเสริม =====
 
 /**
  * ดาวน์โหลดรูปภาพ
  */
 downloadImage: async (filename: string, type: 'uploads' | 'processed' = 'uploads'): Promise<Blob> => {
   if (process.env.REACT_APP_DEBUG) {
     console.log('⬇️ Downloading Image:', { filename, type });
   }
   
   try {
     const token = localStorage.getItem('auth_token');
     const url = `${process.env.REACT_APP_API_URL || 'https://ai-tessw.onrender.com'}/api/images/${type}/${filename}`;
     
     const response = await fetch(url, {
       headers: {
         ...(token && { 'Authorization': `Bearer ${token}` })
       }
     });
     
     if (!response.ok) {
       throw new Error(`Failed to download image: ${response.statusText}`);
     }
     
     return await response.blob();
   } catch (error) {
     console.error('Download error:', error);
     throw error;
   }
 },

 /**
  * ดึง URL สำหรับแสดงรูปภาพ
  */
 getImageUrl: (filename: string, type: 'uploads' | 'processed' | 'temp' = 'uploads'): string => {
   const token = localStorage.getItem('auth_token');
   const baseUrl = `${process.env.REACT_APP_API_URL || 'https://ai-tessw.onrender.com'}/api/images/${type}/${filename}`;
   return token ? `${baseUrl}?token=${token}` : baseUrl;
 },

 /**
  * แปลงไฟล์เป็น base64
  */
 fileToBase64: async (file: File): Promise<string> => {
   if (process.env.REACT_APP_DEBUG) {
     console.log('🔄 Converting File to Base64:', { 
       fileName: file.name,
       fileSize: file.size
     });
   }
   return await apiUtils.fileToBase64(file);
 },

 // ===== Gemini Model API =====
 
 /**
  * ดึงรายการโมเดล Gemini ทั้งหมด
  */
 getGeminiModels: async (): Promise<ApiResponse<{
   totalModels: number;
   visionModels: number;
   models: {
     all: ImageModel[];
     vision: ImageModel[];
   };
 }>> => {
   if (process.env.REACT_APP_DEBUG) {
     console.log('🤖 Getting All Gemini Models...');
   }
   return await apiCall('/api/gemini/models');
 },

 /**
  * ทดสอบโมเดล Gemini เฉพาะ
  */
 testGeminiModel: async (modelName: string): Promise<ApiResponse<{
   modelName: string;
   testPrompt: string;
   response: string;
   responseLength: number;
   connectionStatus: string;
 }>> => {
   if (process.env.REACT_APP_DEBUG) {
     console.log('🧪 Testing Specific Gemini Model:', { modelName });
   }
   return await apiCall('/api/gemini/models/test', {
     method: 'POST',
     body: JSON.stringify({ modelName })
   });
 },

 /**
  * ดึงข้อมูลโมเดล Gemini เฉพาะ
  */
 getGeminiModelInfo: async (modelName: string): Promise<ApiResponse<{
   modelInfo: ImageModel;
   isVisionCapable: boolean;
   isCurrentImageModel: boolean;
 }>> => {
   if (process.env.REACT_APP_DEBUG) {
     console.log('📄 Getting Specific Gemini Model Info:', { modelName });
   }
   return await apiCall(`/api/gemini/models/${modelName}`);
 },

 // ===== การจัดการระบบ =====
 
 /**
  * รีเซ็ตระบบกลับสู่ค่าเริ่มต้น
  */
 resetSystem: async (confirm: string = 'RESET_CONFIRM'): Promise<ApiResponse<{
   message: string;
   config: ImageAIConfig;
 }>> => {
   if (process.env.REACT_APP_DEBUG) {
     console.log('🔄 Resetting System to Defaults...');
   }
   return await apiCall('/api/images/reset', {
     method: 'POST',
     body: JSON.stringify({ confirm })
   });
 },

 /**
  * ดึงข้อมูลระบบ
  */
 getSystemInfo: async (): Promise<ApiResponse<{
   system: {
     nodeVersion: string;
     platform: string;
     arch: string;
     uptime: number;
     memoryUsage: any;
     imageHandler: {
       available: boolean;
       initialized: boolean;
       currentModel: string;
       supportedFormats: string[];
       maxImageSize: number;
     };
     directories: {
       uploads: string;
       processed: string;
       config: string;
     };
   };
 }>> => {
   if (process.env.REACT_APP_DEBUG) {
     console.log('💻 Getting System Information...');
   }
   return await apiCall('/api/images/system');
 },

 // ===== Debug และ Testing =====
 
 /**
  * ทดสอบการเชื่อมต่อ API
  */
 testConnection: async (): Promise<ApiResponse<{
   status: string;
   timestamp: number;
   version?: string;
 }>> => {
   if (process.env.REACT_APP_DEBUG) {
     console.log('🔌 Testing API Connection...');
   }
   return await apiCall('/api/images/health');
 },

 /**
  * ดึงข้อมูล debug
  */
 getDebugInfo: async (): Promise<ApiResponse<{
   debug: any;
   connections: any;
   config: any;
 }>> => {
   if (process.env.REACT_APP_DEBUG) {
     console.log('🐛 Getting Debug Information...');
   }
   return await apiCall('/api/debug/connections');
 },

 // ===== Utility Functions =====
 
 /**
  * สร้าง FormData สำหรับการอัพโหลดหลายไฟล์
  */
 createMultiFileFormData: (files: File[], additionalData?: Record<string, string>): FormData => {
   const formData = new FormData();
   
   files.forEach((file, index) => {
     formData.append(`image_${index}`, file);
   });
   
   if (additionalData) {
     Object.entries(additionalData).forEach(([key, value]) => {
       formData.append(key, value);
     });
   }
   
   return formData;
 },

 /**
  * ตรวจสอบประเภทไฟล์ที่รองรับ
  */
 isSupportedImageType: (file: File): boolean => {
   const supportedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
   return supportedTypes.includes(file.type.toLowerCase());
 },

 /**
  * ตรวจสอบขนาดไฟล์
  */
 isValidFileSize: (file: File, maxSizeInMB: number = 10): boolean => {
   const maxSizeInBytes = maxSizeInMB * 1024 * 1024;
   return file.size <= maxSizeInBytes;
 },

 /**
  * สร้างรายการข้อผิดพลาดการตรวจสอบไฟล์
  */
 validateFiles: (files: File[]): {
   valid: File[];
   invalid: Array<{ file: File; errors: string[] }>;
 } => {
   const valid: File[] = [];
   const invalid: Array<{ file: File; errors: string[] }> = [];

   files.forEach(file => {
     const errors: string[] = [];

     if (!imageApi.isSupportedImageType(file)) {
       errors.push('ประเภทไฟล์ไม่รองรับ');
     }

     if (!imageApi.isValidFileSize(file)) {
       errors.push('ขนาดไฟล์เกิน 10MB');
     }

     if (errors.length === 0) {
       valid.push(file);
     } else {
       invalid.push({ file, errors });
     }
   });

   return { valid, invalid };
 },

 /**
  * แปลงข้อมูลการตั้งค่าเป็นรูปแบบที่ API ต้องการ
  */
 formatConfigForAPI: (config: Partial<ImageAIConfig>): any => {
   const apiConfig: any = {};

   if (config.promptTemplate !== undefined) {
     apiConfig.promptTemplate = config.promptTemplate;
   }

   if (config.maxBatchSize !== undefined) {
     apiConfig.batchSize = config.maxBatchSize;
   }

   if (config.batchTimeout !== undefined) {
     apiConfig.batchTimeout = config.batchTimeout;
   }

   if (config.minImageGap !== undefined) {
     apiConfig.imageGap = config.minImageGap;
   }

   if (config.commentLookbackWindow !== undefined) {
     apiConfig.commentLookbackWindow = config.commentLookbackWindow;
   }

   if (config.maxCommentLength !== undefined) {
     apiConfig.maxCommentLength = config.maxCommentLength;
   }

   if (config.currentModel !== undefined) {
     apiConfig.modelName = config.currentModel;
   }

   return apiConfig;
 },

 /**
  * สร้างข้อความสรุปการตั้งค่า
  */
 getConfigSummary: (config: ImageAIConfig): string => {
   const parts: string[] = [];

   if (config.currentModel) {
     parts.push(`โมเดล: ${config.currentModel}`);
   }

   if (config.maxBatchSize) {
     parts.push(`ขนาดชุด: ${config.maxBatchSize}`);
   }

   if (config.batchTimeout) {
     parts.push(`หมดเขต: ${Math.round(config.batchTimeout / 1000)}วิ`);
   }

   if (config.promptTemplate) {
     const length = config.promptTemplate.length;
     parts.push(`คำสั่ง: ${length} ตัวอักษร`);
   }

   return parts.join(' | ');
 },

 /**
  * ตรวจสอบว่าโมเดลรองรับการวิเคราะห์ภาพหรือไม่
  */
 isVisionModel: (model: ImageModel): boolean => {
   const name = model.name.toLowerCase();
   return (
     model.supportedGenerationMethods.includes('generateContent') &&
     (name.includes('vision') || 
      name.includes('pro') || 
      name.includes('flash') ||
      name.includes('1.5'))
   );
 },

 /**
  * จัดเรียงโมเดลตามความเหมาะสม
  */
 sortModelsByRecommendation: (models: ImageModel[]): ImageModel[] => {
   return models.sort((a, b) => {
     // แนะนำก่อน
     if (a.recommended && !b.recommended) return -1;
     if (!a.recommended && b.recommended) return 1;
     
     // Vision models ก่อน
     const aVision = imageApi.isVisionModel(a);
     const bVision = imageApi.isVisionModel(b);
     if (aVision && !bVision) return -1;
     if (!aVision && bVision) return 1;
     
     // เรียงตามชื่อ
     return a.displayName.localeCompare(b.displayName);
   });
 },

 /**
  * กรองโมเดลตามเงื่อนไข
  */
 filterModels: (
   models: ImageModel[], 
   criteria: {
     visionOnly?: boolean;
     minInputTokens?: number;
     maxInputTokens?: number;
     recommendedOnly?: boolean;
     category?: string;
   }
 ): ImageModel[] => {
   return models.filter(model => {
     if (criteria.visionOnly && !imageApi.isVisionModel(model)) {
       return false;
     }
     
     if (criteria.minInputTokens && model.inputTokenLimit < criteria.minInputTokens) {
       return false;
     }
     
     if (criteria.maxInputTokens && model.inputTokenLimit > criteria.maxInputTokens) {
       return false;
     }
     
     if (criteria.recommendedOnly && !model.recommended) {
       return false;
     }
     
     if (criteria.category && model.category !== criteria.category) {
       return false;
     }
     
     return true;
   });
 },

 /**
  * สร้างข้อเสนอแนะการเลือกโมเดล
  */
 suggestBestModel: (
   models: ImageModel[], 
   task: 'image_analysis' | 'batch_processing' | 'real_time' | 'high_accuracy'
 ): ImageModel | null => {
   const visionModels = imageApi.filterModels(models, { visionOnly: true });
   
   if (visionModels.length === 0) return null;

   switch (task) {
     case 'image_analysis':
       return visionModels.find(m => m.recommended) || visionModels[0];
     
     case 'batch_processing':
       return visionModels.find(m => m.name.includes('flash')) || visionModels[0];
     
     case 'real_time':
       return visionModels.find(m => m.name.includes('flash')) || visionModels[0];
     
     case 'high_accuracy':
       return visionModels.find(m => m.name.includes('pro')) || visionModels[0];
     
     default:
       return visionModels[0];
   }
 }
};


// ===== DEFAULT EXPORT =====
export default imageApi;