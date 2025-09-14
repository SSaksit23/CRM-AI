'use strict';

const { GoogleGenerativeAI, HarmCategory, HarmBlockThreshold } = require('@google/generative-ai');
const NodeCache = require('node-cache');
const path = require('path');
const fs = require('fs').promises;
require('dotenv').config();

// Import new service modules
const ConfigManager = require('./aiservices/ConfigManager');
const ProductProcessor = require('./aiservices/ProductProcessor');
const ChatHistoryHandler = require('./aiservices/ChatHistoryHandler');
const GeminiAPIService = require('./aiservices/GeminiAPIService');
const ContextAnalyzer = require('./aiservices/ContextAnalyzer');
const UsageStatsManager = require('./aiservices/UsageStatsManager');
const UtilityService = require('./aiservices/UtilityService');
const GoogleAIModelsService = require('./aiservices/GoogleAIModelsService');
const UnifiedContextFormatter = require('./aiservices/UnifiedContextFormatter');

class EnhancedAIAssistant {
    constructor(logger, chatHistoryInstance, productManagerInstance = null, productionHandlerInstance = null, knowledgeRAGInstance = null) {
        this.logger = logger;
        this.initialized = false;

        // Initialize Caches
        this.cache = new NodeCache({ stdTTL: 300 });
        this.conversationCache = new NodeCache({ stdTTL: 1800 });
        this.productContextCache = new NodeCache({ stdTTL: 3600 });

        // Instantiate Services
        this.configManager = new ConfigManager(logger);
        this.googleAIModelsService = new GoogleAIModelsService(logger);
        this.productProcessor = new ProductProcessor(logger, productionHandlerInstance);
        this.chatHistoryHandler = new ChatHistoryHandler(logger, chatHistoryInstance, this.cache);
        this.geminiApiService = new GeminiAPIService(logger);
        this.contextAnalyzer = new ContextAnalyzer(logger);
        this.usageStatsManager = new UsageStatsManager(logger, this.configManager.costConfig);
        this.utilityService = new UtilityService(logger, {
            main: this.cache,
            conversation: this.conversationCache,
            productContext: this.productContextCache
        });
        
        this.productManager = productManagerInstance;
        this.productionHandler = productionHandlerInstance;

        // เพิ่ม Knowledge RAG instance
        this.knowledgeRAG = knowledgeRAGInstance;
        
        // สร้าง UnifiedContextFormatter
        this.unifiedContextFormatter = new UnifiedContextFormatter(
            logger,
            this.configManager,
            this.productProcessor.productFormatter,
            null // จะส่ง knowledgeFormatter จาก index.js
        );

        // Gemini AI Client (initialized in initialize())
        this.genAI = null;
        this.model = null;

        // Model validation and fallback
        this.modelValidationCache = new NodeCache({ stdTTL: 600 });

        // Initial load of settings
        this.configManager.reloadSettings().catch(err => {
            logger.error("Failed to perform initial settings load in constructor:", err);
        });
    }

    // เพิ่ม method สำหรับ set knowledgeFormatter
    setKnowledgeFormatter(knowledgeFormatter) {
        if (this.unifiedContextFormatter) {
            this.unifiedContextFormatter.knowledgeFormatter = knowledgeFormatter;
        }
    }

    /**
     * [NEW] Creates a default language state object for a new user session.
     * @returns {object} The default language state.
     */
    _createDefaultLangState() {
        return {
            isLocked: this.configManager.isLanguageLocked,
            firstDetectedLanguage: this.configManager.firstDetectedLanguage,
            conversationStarted: this.configManager.conversationStarted,
            currentLanguage: this.configManager.currentLanguage // Defaults to 'TH' from ConfigManager constructor
        };
    }

    /**
     * [NEW] Synchronizes a user's language state to the singleton ConfigManager instance.
     * @param {object} langState - The user's language state object.
     */
    _syncStateToConfigManager(langState) {
        this.configManager.isLanguageLocked = langState.isLocked;
        this.configManager.firstDetectedLanguage = langState.firstDetectedLanguage;
        this.configManager.conversationStarted = langState.conversationStarted;
        this.configManager.currentLanguage = langState.currentLanguage;
    }

    /**
     * [NEW] Retrieves the current language state from the ConfigManager instance.
     * @returns {object} The current language state.
     */
    _getStateFromConfigManager() {
        return {
            isLocked: this.configManager.isLanguageLocked,
            firstDetectedLanguage: this.configManager.firstDetectedLanguage,
            conversationStarted: this.configManager.conversationStarted,
            currentLanguage: this.configManager.currentLanguage
        };
    }

    async initialize() {
        try {
            await this.configManager.validateConfiguration();

            const apiKey = process.env.GEMINI_API_KEY;
            if (!apiKey) {
                throw new Error('GEMINI_API_KEY is not configured in environment variables.');
            }

            const modelValidation = await this.validateAndSetupModel(apiKey);
            if (!modelValidation.success) {
                throw new Error(`Model validation failed: ${modelValidation.error}`);
            }

            this.genAI = new GoogleGenerativeAI(apiKey);

            const safetySettings = [
                {
                    category: HarmCategory.HARM_CATEGORY_HARASSMENT,
                    threshold: HarmBlockThreshold.BLOCK_NONE,
                },
                {
                    category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
                    threshold: HarmBlockThreshold.BLOCK_NONE,
                },
                {
                    category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
                    threshold: HarmBlockThreshold.BLOCK_NONE,
                },
                {
                    category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
                    threshold: HarmBlockThreshold.BLOCK_NONE,
                },
            ];

            const modelConfig = {
                model: this.configManager.MODEL_NAME,
                generationConfig: this.configManager.generationConfig,
                safetySettings: safetySettings
                // ลบการเช็ค systemInstruction ออกทั้งหมด เพราะ v1 API ไม่รองรับ
            };

            this.model = this.genAI.getGenerativeModel(modelConfig);

            this.logger.info('EnhancedAIAssistant initialized successfully (v1 API - no systemInstruction)', {
                modelName: this.configManager.MODEL_NAME,
                apiVersion: this.configManager.API_VERSION,
                useDirectUrl: this.configManager.USE_DIRECT_URL,
                currentLanguage: this.configManager.currentLanguage,
                hasSystemInstruction: false, // เปลี่ยนเป็น false
                safetySettingsApplied: safetySettings.map(s => ({ category: s.category, threshold: s.threshold })),
                hasKnowledgeRAG: !!this.knowledgeRAG,
                hasUnifiedFormatter: !!this.unifiedContextFormatter
            });

            this.initialized = true;
            return true;
        } catch (error) {
            this.logger.error('Critical error in EnhancedAIAssistant initialization:', {
                error: error.message,
                stack: error.stack
            });
            this.initialized = false;
            throw new Error('Initialization failed');
        }
    }
    
    shouldUseSystemInstruction() {
        // ปิดการใช้ systemInstruction เพราะ v1 API ไม่รองรับ
        return false;
        
        // เดิม:
        // const modelsThatSupportSystemInstruction = [
        //     'gemini-2.5-pro',
        //     'gemini-2.0-flash',
        //     'gemini-2.5-pro',
        //     'gemini-1.5-flash'
        // ];
        // return modelsThatSupportSystemInstruction.some(model =>
        //     this.configManager.MODEL_NAME.includes(model.replace('gemini-', ''))
        // );
    }

    getSystemInstruction() {
        try {
            const currentLang = this.configManager.currentLanguage;
            const template = this.configManager.languageTemplates[currentLang]?.conversation || 
                            this.configManager.templateConfig.conversation;
            if (!template) {
                this.logger.warn(`No conversation template found for language: ${currentLang} in getSystemInstruction. Falling back to default personality if any.`);
                const defaultPersonality = this.configManager.templateConfig.conversation?.personality || "You are a helpful assistant.";
                const defaultClosing = this.configManager.templateConfig.conversation?.closing || "Feel free to ask more questions.";
                return `${defaultPersonality}\n\nGuidelines:\n- Be helpful and polite.\n\nAlways end responses with: ${defaultClosing}`;
            }
            const instruction = [
                template.personality, '', 'Guidelines:',
                ...(template.guidelines || ['Provide helpful responses.']).map(g => `- ${g}`), '',
                `Always end responses with: ${template.closing}`
            ].join('\n');
            return instruction;
        } catch (error) {
            this.logger.error('Error creating system instruction:', error);
            return "You are a helpful assistant. Provide concise and accurate information. Always end responses with: Feel free to ask more questions.";
        }
    }

    async validateAndSetupModel(apiKey) {
        try {
            const cacheKey = `model_validation_${this.configManager.MODEL_NAME}`;
            const cachedValidation = this.modelValidationCache.get(cacheKey);
            if (cachedValidation) {
                this.logger.info(`Using cached model validation result for ${this.configManager.MODEL_NAME}`);
                return cachedValidation;
            }
            this.logger.info(`Validating model: ${this.configManager.MODEL_NAME}`);
            const availableModels = await this.getAvailableModels(apiKey);
            const currentModel = availableModels.find(m => m.name === this.configManager.MODEL_NAME);
            let result;
            if (currentModel) {
                if (currentModel.apiVersion !== this.configManager.API_VERSION || 
                    currentModel.useDirectUrl !== this.configManager.USE_DIRECT_URL) {
                    this.logger.info(`Updating configuration for model ${this.configManager.MODEL_NAME} based on fetched details.`, { 
                        oldApiVersion: this.configManager.API_VERSION, newApiVersion: currentModel.apiVersion,
                        oldUseDirectUrl: this.configManager.USE_DIRECT_URL, newUseDirectUrl: currentModel.useDirectUrl
                     });
                    await this.configManager.updateModelDetails(this.configManager.MODEL_NAME);
                }
                result = { success: true, modelName: this.configManager.MODEL_NAME, modelInfo: currentModel, changed: false };
                this.logger.info(`Current model ${this.configManager.MODEL_NAME} is available and valid.`);
            } else {
                this.logger.warn(`Current model ${this.configManager.MODEL_NAME} is not available or not found in fetched list, finding fallback.`);
                const fallbackModel = this.findBestFallbackModel(availableModels);
                if (!fallbackModel) {
                    result = { success: false, error: 'No available/fallback models found.' };
                    this.logger.error(result.error);
                } else {
                    this.logger.info(`Attempting to switch to fallback model: ${fallbackModel.name}`);
                    const updateResult = await this.configManager.updateModelDetails(fallbackModel.name);
                    if (updateResult.success) {
                        result = { success: true, modelName: fallbackModel.name, modelInfo: fallbackModel, changed: true, fallbackReason: `Original model ${this.configManager.MODEL_NAME} not available` };
                        this.logger.info(`Successfully switched to fallback model: ${fallbackModel.name}`);
                    } else {
                        result = { success: false, error: `Failed to update details for fallback model ${fallbackModel.name}` };
                        this.logger.error(result.error);
                    }
                }
            }
            if (result.success) {
                this.modelValidationCache.set(cacheKey, result);
            }
            return result;
        } catch (error) {
            this.logger.error(`Error in model validation and setup for ${this.configManager.MODEL_NAME}:`, { message: error.message, stack: error.stack });
            return { success: false, error: 'Model validation failed' };
        }
    }

    findBestFallbackModel(availableModels) {
        if (!availableModels || availableModels.length === 0) {
            this.logger.warn("No available models provided to findBestFallbackModel.");
            return null;
        }
        const fallbackPriority = ['gemini-2.5-pro', 'gemini-pro', 'gemini-1.5-flash', 'gemini-1.0-pro'];
        
        const recommended = availableModels.filter(m => m.recommended);
        if (recommended.length > 0) {
            this.logger.info("Recommended models available:", recommended.map(m => m.name));
        }

        let fallback = recommended.find(m => fallbackPriority.includes(m.name)) || recommended[0];
        if (fallback) {
            this.logger.info(`Selected fallback from recommended: ${fallback.name}`);
            return fallback;
        }

        for (const modelName of fallbackPriority) {
            fallback = availableModels.find(m => m.name === modelName);
            if (fallback) {
                this.logger.info(`Selected fallback from priority list: ${fallback.name}`);
                return fallback;
            }
        }
        
        fallback = availableModels[0];
        if(fallback) {
            this.logger.info(`Selected absolute fallback (first available): ${fallback.name}`);
        } else {
            this.logger.warn("No models available to select as fallback.");
        }
        return fallback;
    }

    async getAvailableModels(apiKey = null) {
        try {
            const key = apiKey || process.env.GEMINI_API_KEY;
            if (!key) {
                this.logger.error("GEMINI_API_KEY is missing for getAvailableModels.");
                return this.googleAIModelsService._getFallbackModels();
            }
            return await this.googleAIModelsService.getAvailableModels(key);
        } catch (error) {
            this.logger.error('Error getting available models in EnhancedAIAssistant:', { message: error.message, stack: error.stack });
            return this.googleAIModelsService._getFallbackModels();
        }
    }

    async switchModel(newModelName, apiKey = null) {
        const originalModelName = this.configManager.MODEL_NAME;
        try {
            this.logger.info(`Attempting to switch model from ${originalModelName} to ${newModelName}`);
            const key = apiKey || process.env.GEMINI_API_KEY;
            
            const availableModels = await this.getAvailableModels(key);
            const targetModel = availableModels.find(m => m.name === newModelName);
            
            if (!targetModel) {
                throw new Error(`Model ${newModelName} is not available or not found in the list of available models.`);
            }

            const updateResult = await this.configManager.updateModelDetails(newModelName);
            if (!updateResult.success) {
                throw new Error(`Failed to update config manager details for model ${newModelName}.`);
            }

            const oldInitialized = this.initialized;
            this.initialized = false;
            
            try {
                await this.initialize();
                this.modelValidationCache.flushAll();
                
                this.logger.info(`Successfully switched model from ${originalModelName} to ${newModelName}.`, {
                    modelInfo: targetModel
                });

                return {
                    success: true,
                    previousModel: originalModelName,
                    newModel: this.configManager.MODEL_NAME,
                    modelInfo: targetModel
                };

            } catch (initError) {
                this.initialized = oldInitialized;
                this.logger.error(`Failed to initialize with new model ${newModelName}. Reverting to ${originalModelName}.`, { message: initError.message });
                await this.configManager.updateModelDetails(originalModelName);
                if (oldInitialized) await this.initialize();
                throw new Error(`Failed to initialize with new model.`);
            }

        } catch (error) {
            this.logger.error(`Error switching to model ${newModelName}:`, { message: error.message, stack: error.stack });
            return {
                success: false,
                // ลบ error field ออกทั้งหมด
                modelTried: newModelName,
                currentModel: originalModelName
            };
        }
    }

    async testModel(modelName, testQuery = "Hello, how are you?", apiKey = null) {
        try {
            const key = apiKey || process.env.GEMINI_API_KEY;
            const availableModels = await this.getAvailableModels(key);
            const targetModel = availableModels.find(m => m.name === modelName);
            if (!targetModel) {
                throw new Error(`Model ${modelName} is not available for testing.`);
            }
            this.logger.info(`Testing model: ${modelName} with query: "${testQuery}"`);
            try {
                const testGenAI = new GoogleGenerativeAI(key);
                const safetySettings = [
                    { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
                    { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
                    { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
                    { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
                ];
                const modelConfig = {
                    model: modelName,
                    generationConfig: { ...this.configManager.generationConfig, maxOutputTokens: 150, temperature: 0.5 },
                    safetySettings: safetySettings
                };

                const modelsThatSupportSystemInstruction = ['gemini-2.5-pro', 'gemini-2.0-flash', 'gemini-2.5-pro', 'gemini-1.5-flash'];
                const supportsSystemInstruction = modelsThatSupportSystemInstruction.some(m => modelName.includes(m.replace('gemini-', '')));
                
                if (supportsSystemInstruction) {
                    const systemInstruction = this.getSystemInstruction();
                    if (systemInstruction) {
                        modelConfig.systemInstruction = systemInstruction;
                        this.logger.info(`Applying system instruction for test on ${modelName} (lang: ${this.configManager.currentLanguage})`);
                    }
                }

                const testModelInstance = testGenAI.getGenerativeModel(modelConfig);
                const testResult = await testModelInstance.generateContent(testQuery);

                if (!testResult || !testResult.response) {
                    throw new Error("Invalid or empty response structure from testModelInstance.generateContent");
                }
                const responseCandidate = testResult.response.candidates && testResult.response.candidates[0];
                const responseText = testResult.response.text();
                
                this.logger.info(`Test successful for model ${modelName}.`, {
                    responseLength: responseText.length,
                    finishReason: responseCandidate?.finishReason || "N/A",
                    rawResponsePreview: JSON.stringify(testResult.response).substring(0, 300)
                });
                return {
                    success: true, modelName, testQuery, response: responseText,
                    modelInfo: targetModel, responseLength: responseText.length,
                    apiVersion: targetModel.apiVersion, timestamp: Date.now(),
                    finishReason: responseCandidate?.finishReason
                };
            } catch (testError) {
                this.logger.error(`Test failed for model ${modelName}:`, { message: testError.message, stack: testError.stack });
                throw new Error(`Test execution failed for ${modelName}`);
            }
        } catch (error) {
            this.logger.error(`Error setting up test for model ${modelName}:`, { message: error.message, stack: error.stack });
            return { success: false, modelName }; // ลบ error field ออก
        }
    }
    
    async reloadSettingsAndReinitialize() {
        this.logger.info('Attempting to reload settings and reinitialize AI model...');
        const reloaded = await this.configManager.reloadSettings();
        if (reloaded) {
            this.usageStatsManager.costConfig = this.configManager.costConfig;
            this.modelValidationCache.flushAll();
            try {
                await this.initialize();
                this.logger.info('AI model reinitialized successfully after settings reload.');
                return true;
            } catch (initError) {
                this.logger.error('Failed to reinitialize AI model after settings reload:', { message: initError.message, stack: initError.stack });
                return false;
            }
        } else {
            this.logger.warn('Settings reload failed, AI model not reinitialized.');
            return false;
        }
    }

    // แก้ไข constructCompletePrompt method
    constructCompletePrompt({
        personality, unifiedContext, productionLinksContext, imageContext,
        guidelines, customInstructions, query, productInterestSummary, language,
        knowledgeMetadata = {}
    }) {
        try {
            const sections = [];
            const currentLang = language || this.configManager.currentLanguage;
            
            this.logger.debug(`Constructing prompt with unified context for language: ${currentLang}`);

            if (!this.shouldUseSystemInstruction()) {
                const langPersonality = personality || 
                                       this.configManager.languageTemplates[currentLang]?.conversation?.personality ||
                                       this.configManager.templateConfig.conversation.personality ||
                                       "You are a helpful assistant.";
                sections.push(langPersonality);
            }

            if (productInterestSummary && productInterestSummary.length > 0) {
                const headers = {
                    'TH': 'ข้อมูลสินค้าที่ผู้ใช้เคยสนใจ:',
                    'EN': 'Products previously shown interest in:',
                    'JP': 'ユーザーが以前興味を示した製品:',
                    'CN': '用户之前感兴趣的产品:',
                    'KR': '사용자가 이전에 관심을 보인 제품:'
                };
                sections.push(headers[currentLang] || headers['EN']);
                sections.push(productInterestSummary);
            }

            // ใช้ unified context แทนการแยก product และ knowledge
            if (unifiedContext && unifiedContext.length > 0) {
                const contextHeaders = {
                    'TH': 'ข้อมูลที่เกี่ยวข้อง:',
                    'EN': 'Relevant information:',
                    'JP': '関連情報:',
                    'CN': '相关信息:',
                    'KR': '관련 정보:'
                };
                sections.push(contextHeaders[currentLang] || contextHeaders['EN']);
                sections.push(unifiedContext);

                // เพิ่มข้อมูล metadata ของ knowledge ถ้ามี
                if (knowledgeMetadata.hasKnowledge) {
                    const knowledgeInfo = {
                        'TH': `[ใช้ความรู้จากระบบ: ${knowledgeMetadata.knowledgeCount} รายการ จากหมวด: ${knowledgeMetadata.knowledgeCategories.join(', ')}]`,
                        'EN': `[Using knowledge from system: ${knowledgeMetadata.knowledgeCount} items from categories: ${knowledgeMetadata.knowledgeCategories.join(', ')}]`,
                        'JP': `[システムからの知識を使用: ${knowledgeMetadata.knowledgeCount}項目、カテゴリ: ${knowledgeMetadata.knowledgeCategories.join(', ')}]`,
                        'CN': `[使用系统知识: ${knowledgeMetadata.knowledgeCount}项，类别: ${knowledgeMetadata.knowledgeCategories.join(', ')}]`,
                        'KR': `[시스템 지식 사용: ${knowledgeMetadata.knowledgeCount}항목, 카테고리: ${knowledgeMetadata.knowledgeCategories.join(', ')}]`
                    };
                    sections.push(knowledgeInfo[currentLang] || knowledgeInfo['EN']);
                }
            } else {
                const noContextMessages = {
                    'TH': 'ไม่พบข้อมูลที่เกี่ยวข้อง',
                    'EN': 'No relevant information found',
                    'JP': '関連情報なし',
                    'CN': '未找到相关信息',
                    'KR': '관련 정보 없음'
                };
                sections.push(noContextMessages[currentLang] || noContextMessages['EN']);
            }

            if (productionLinksContext) {
                const productionHeaders = {
                    'TH': 'ข้อมูลการผลิตที่เกี่ยวข้อง:',
                    'EN': 'Relevant production information:',
                    'JP': '関連する生産情報:',
                    'CN': '相关生产信息:',
                    'KR': '관련 생산 정보:'
                };
                sections.push(productionHeaders[currentLang] || productionHeaders['EN']);
                sections.push(productionLinksContext);
            }

            if (imageContext) {
                const imageHeaders = {
                    'TH': 'การวิเคราะห์รูปภาพ:',
                    'EN': 'Image analysis:',
                    'JP': '画像解析:',
                    'CN': '图像分析:',
                    'KR': '이미지 분석:'
                };
                sections.push(imageHeaders[currentLang] || imageHeaders['EN']);
                sections.push(imageContext);
            }

            if (customInstructions) {
                const customHeaders = {
                    'TH': 'คำแนะนำเพิ่มเติม:',
                    'EN': 'Additional instructions:',
                    'JP': '追加の指示:',
                    'CN': '附加说明:',
                    'KR': '추가 지침:'
                };
                sections.push(customHeaders[currentLang] || customHeaders['EN']);
                sections.push(customInstructions);
            }

            if (!this.shouldUseSystemInstruction()) {
                const guidelineHeaders = {
                    'TH': 'แนวทางการตอบ:',
                    'EN': 'Response guidelines:',
                    'JP': '回答ガイドライン:',
                    'CN': '回答指导:',
                    'KR': '응답 가이드라인:'
                };
                sections.push(guidelineHeaders[currentLang] || guidelineHeaders['EN']);
                const currentGuidelines = guidelines || 
                                         this.configManager.languageTemplates[currentLang]?.conversation?.guidelines ||
                                         this.configManager.templateConfig.conversation.guidelines || 
                                         ["Be helpful."];
                sections.push(Array.isArray(currentGuidelines) ? currentGuidelines.map(g => `• ${g}`).join('\n') : currentGuidelines);
                const currentClosing = this.configManager.languageTemplates[currentLang]?.conversation?.closing ||
                                      this.configManager.templateConfig.conversation.closing || 
                                      "Let me know if you have more questions.";
                if (currentClosing) sections.push(currentClosing);
            }

            if (this.contextAnalyzer.isFollowupQuery(query) && productInterestSummary) {
                const followupHints = {
                    'TH': '[นี่เป็นคำถามเพิ่มเติม โปรดอ้างอิงจากประวัติการสนทนาด้วย]',
                    'EN': '[This is a follow-up question, please reference the conversation history]',
                    'JP': '[これはフォローアップの質問です。会話履歴を参照してください]',
                    'CN': '[这是后续问题，请参考对话历史]',
                    'KR': '[이것은 후속 질문입니다. 대화 기록을 참조하십시오]'
                };
                sections.push(followupHints[currentLang] || followupHints['EN']);
            }

            const questionHeaders = {
                'TH': 'คำถามลูกค้า:',
                'EN': 'Customer question:',
                'JP': 'お客様の質問:',
                'CN': '客户问题:',
                'KR': '고객 질문:'
            };
            sections.push(`${questionHeaders[currentLang] || questionHeaders['EN']} ${query}`);
            
            const fullPrompt = sections.join('\n\n');
            
            this.logger.info('Full prompt constructed with unified context', { 
                language: currentLang, 
                length: fullPrompt.length, 
                hasKnowledge: knowledgeMetadata.hasKnowledge,
                knowledgeCount: knowledgeMetadata.knowledgeCount || 0,
                sample: fullPrompt.substring(0, 2500000) + (fullPrompt.length > 2500000 ? '...' : ''),
                modelName: this.configManager.MODEL_NAME,
                systemInstructionEnabled: this.shouldUseSystemInstruction()
            });
            
            return fullPrompt;
        } catch (error) {
            this.logger.error('Error constructing unified prompt:', { message: error.message, stack: error.stack });
            const lang = language || this.configManager.currentLanguage;
            let fallback = '';
            if (!this.shouldUseSystemInstruction()) fallback += `${this.configManager.languageTemplates[lang]?.conversation?.personality || "You are an assistant."}\n\n`;
            fallback += `Product Info:\n${unifiedContext || "No product info."}\n\nQuestion: ${query}`;
            this.logger.warn("Using fallback prompt due to error.");
            return fallback;
        }
    }

    // แก้ไข generateResponse method
    async generateResponse(query, products, userId, options = {}) {
        const startTime = Date.now();
        let detectedLanguage;
        let languageChanged = false;
        let fullPromptForLog = "";
        let knowledgeResults = [];
        let knowledgeContext = '';

        // MODIFICATION START: Per-user language state management
        const langStateKey = `langState_${userId}`;
        // Load user's state, or create a default one if it's a new session
        let userLangState = this.conversationCache.get(langStateKey) || this._createDefaultLangState();
        this.logger.info(`Loaded language state for user ${userId}`, { state: userLangState });
        
        // Sync the user's state to the singleton ConfigManager for this specific request
        this._syncStateToConfigManager(userLangState);
        // MODIFICATION END

        try {
            if (!this.initialized) {
                this.logger.info('Assistant not initialized. Attempting initialization...');
                await this.initialize();
                if (!this.initialized) {
                     throw new Error('AI Assistant could not be initialized.');
                }
            }
            
            // Language detection and settings reload now operates on the user-specific state
            try {
                const queryForDetection = query || (products && products.length > 0 ? products[0].product_name : "hello");
                const previousLanguage = this.configManager.currentLanguage;
                
                // This call now correctly respects the user's individual lock status
                detectedLanguage = this.configManager.detectLanguage(queryForDetection);
                
                if (detectedLanguage !== previousLanguage) {
                    this.logger.info(`Language change detected for user. From: ${previousLanguage}, To: ${detectedLanguage}. Reloading settings.`, { userId });
                    // reloadSettings will update the state within configManager, including the lock
                    const reloadSuccess = await this.configManager.reloadSettings(queryForDetection);
                    if (reloadSuccess) {
                        languageChanged = true;
                        await this.initialize(); // Re-initialize model if settings changed
                        this.logger.info(`Settings reloaded and assistant reinitialized for new language: ${this.configManager.currentLanguage}.`, { userId });
                    } else {
                        this.logger.warn(`Failed to reload settings for detected language ${detectedLanguage}. Using previous: ${previousLanguage}.`, { userId });
                    }
                }
            } catch (langError) {
                this.logger.warn(`Error in language detection/reload: ${langError.message}. Using current language: ${this.configManager.currentLanguage}.`, { userId });
            }
            
            // This block ensures settings are fresh, now respecting the per-user state.
            if (!languageChanged) {
                this.logger.debug("Language not changed, ensuring latest settings are loaded and reinitializing if necessary.", { userId, currentLang: this.configManager.currentLanguage });
                await this.reloadSettingsAndReinitialize();
            }

            // Get the final confirmed language for this response
            detectedLanguage = this.configManager.currentLanguage;

            const { } = options;
            const safeQuery = query || "สอบถามข้อมูลทั่วไป";
            let validProducts = Array.isArray(products) ? products.map(p => {
                const proc = {...p};
                try {
                    if (typeof proc.voodoo_pricing === 'string') proc.voodoo_pricing = JSON.parse(proc.voodoo_pricing);
                    if (typeof proc.production_color_printing === 'string') proc.production_color_printing = JSON.parse(proc.production_color_printing);
                    if (typeof proc.supported_color_ranges === 'string') proc.supported_color_ranges = JSON.parse(proc.supported_color_ranges);
                    if (typeof proc.production_pricing === 'string') proc.production_pricing = JSON.parse(proc.production_pricing);
                } catch (parseError) { this.logger.warn(`Error parsing product JSON string for ${proc.id}: ${parseError.message}`); }
                return proc;
            }) : [];

            // เพิ่มการค้นหา Knowledge ถ้าเปิดใช้งาน
            if (this.knowledgeRAG && this.configManager.knowledgeConfig.enabled) {
                try {
                    const knowledgeOptions = {
                        topK: this.configManager.knowledgeConfig.searchSettings.topK || 3,
                        scoreThreshold: this.configManager.knowledgeConfig.searchSettings.scoreThreshold || 0.1,
                        filter: options.knowledgeFilter || {}
                    };

                    this.logger.info('Searching knowledge for context', {
                        userId,
                        query: safeQuery.substring(0, 50),
                        options: knowledgeOptions
                    });

                    const knowledgeSearchResult = await this.knowledgeRAG.searchKnowledge(safeQuery, knowledgeOptions);
                    
                    if (knowledgeSearchResult.success && knowledgeSearchResult.results.length > 0) {
                        knowledgeResults = knowledgeSearchResult.results;
                        
                        this.logger.info('Knowledge found for context', {
                            userId,
                            resultsCount: knowledgeResults.length,
                            categories: [...new Set(knowledgeResults.map(r => r.category))]
                        });
                    }
                } catch (knowledgeError) {
                    this.logger.warn('Error searching knowledge, continuing without knowledge context:', {
                        error: knowledgeError.message,
                        userId
                    });
                }
            }

            const loadedChatHistory = await this.chatHistoryHandler.loadAIChatHistory(userId);
            const historicalContext = this.contextAnalyzer.analyzeHistoricalContext(loadedChatHistory);
            
            const isFollowup = this.contextAnalyzer.isFollowupQuery(safeQuery);
            if (isFollowup && validProducts.length === 0 && historicalContext.relevantProducts?.length > 0) {
                this.logger.info(`Follow-up query. Using ${historicalContext.relevantProducts.length} products from history.`, { userId, query: safeQuery.substring(0,50) });
                validProducts = [...historicalContext.relevantProducts];
            }

            const enrichedProducts = this.contextAnalyzer.enrichProductsWithContext(validProducts, historicalContext);
            const currentPersonality = this.configManager.getTemplateConfig(detectedLanguage).conversation.personality;
            const formattedHistory = await this.chatHistoryHandler.formatChatHistoryForGemini(loadedChatHistory, currentPersonality);

            for (const product of enrichedProducts) {
                if (!product.production_color_printing) {
                     product.production_color_printing = await this.productProcessor.getColorPricingData(product);
                }
            }
            const productInterestSummaryText = this.contextAnalyzer.formatHistoricalContext(historicalContext);

            // ใช้ UnifiedContextFormatter แทนการ format แยก
            let unifiedContext = '';
            try {
                if (this.configManager.unifiedFormatterConfig.enabled) {
                    unifiedContext = await this.unifiedContextFormatter.formatUnifiedContext({
                        query: safeQuery,
                        products: enrichedProducts,
                        knowledgeResults: knowledgeResults,
                        language: detectedLanguage,
                        customConfig: options.formatterConfig
                    });

                    this.logger.info('Unified context formatted', {
                        userId,
                        contextLength: unifiedContext.length,
                        hasKnowledge: knowledgeResults.length > 0,
                        hasProducts: enrichedProducts.length > 0
                    });
                } else {
                    // Fallback to separate formatting
                    const productContextText = this.productProcessor.formatProductContext(enrichedProducts);
                    if (knowledgeResults.length > 0 && this.unifiedContextFormatter.knowledgeFormatter) {
                        knowledgeContext = this.unifiedContextFormatter.knowledgeFormatter.formatKnowledgeList(knowledgeResults);
                        unifiedContext = `${knowledgeContext}\n\n---\n\n${productContextText}`;
                    } else {
                        unifiedContext = productContextText;
                    }
                }
            } catch (formatterError) {
                this.logger.error('Error in unified formatting, using fallback:', formatterError);
                unifiedContext = this.productProcessor.formatProductContext(enrichedProducts);
                if (knowledgeResults.length > 0) {
                    const simpleKnowledgeFormat = knowledgeResults.map((k, i) => 
                        `${i + 1}. ${k.file_name}: ${k.text.substring(0, 200)}...`
                    ).join('\n');
                    unifiedContext = `ความรู้ที่เกี่ยวข้อง:\n${simpleKnowledgeFormat}\n\n---\n\n${unifiedContext}`;
                }
            }

            let imageAnalysisText = "";
            if (options.imageContent) imageAnalysisText = options.imageDescription || "Image provided";
            else if (options.imageContents?.length) imageAnalysisText = options.imageDescriptions?.join('\n') || "Multiple images provided";
            
            const currentTemplateConfig = options.templateConfig || options.settings?.templateConfig?.conversation || this.configManager.getTemplateConfig(detectedLanguage).conversation;

            // แก้ไข constructCompletePrompt call
            fullPromptForLog = this.constructCompletePrompt({
                personality: currentTemplateConfig.personality,
                unifiedContext: unifiedContext, // ใช้ unified context แทน
                productionLinksContext: options.productionLinksContext,
                imageContext: imageAnalysisText,
                guidelines: currentTemplateConfig.guidelines,
                customInstructions: options.customInstructions,
                query: safeQuery,
                productInterestSummary: productInterestSummaryText,
                language: detectedLanguage,
                knowledgeMetadata: {
                    hasKnowledge: knowledgeResults.length > 0,
                    knowledgeCount: knowledgeResults.length,
                    knowledgeCategories: [...new Set(knowledgeResults.map(r => r.category))]
                }
            });

            // Check and limit request size
            const MAX_PROMPT_LENGTH = 100000; // 100KB limit
            const requestSizeEstimate = JSON.stringify({
                prompt: fullPromptForLog,
                history: formattedHistory
            }).length;

            this.logger.info('Request size analysis with knowledge integration', {
                promptLength: fullPromptForLog.length,
                historyLength: formattedHistory.length,
                productCount: enrichedProducts.length,
                knowledgeCount: knowledgeResults.length,
                requestSizeEstimate: requestSizeEstimate,
                maxPromptLength: MAX_PROMPT_LENGTH,
                userId,
                exceedsLimit: fullPromptForLog.length > MAX_PROMPT_LENGTH
            });

            // Truncate if too large
            if (fullPromptForLog.length > MAX_PROMPT_LENGTH) {
                this.logger.warn(`Prompt too long (${fullPromptForLog.length}), truncating to ${MAX_PROMPT_LENGTH}`, { userId });
                fullPromptForLog = fullPromptForLog.substring(0, MAX_PROMPT_LENGTH) + '\n\n[Content truncated due to length]';
            }

            let result, aiResponseText;
            let inputTokens = 0, outputTokens = 0;
            let modelErrorOccurred = false;
            const maxRetries = 2; 
            let attempt = 0;

            // Get API key
            const apiKey = process.env.GEMINI_API_KEY;
            if (!apiKey) {
                throw new Error('GEMINI_API_KEY is not configured');
            }

            this.logger.info(`Attempting AI response generation via Direct API for user ${userId}. Language: ${detectedLanguage}. Model: ${this.configManager.MODEL_NAME}.`, {
               generationConfigInUse: JSON.stringify(this.configManager.generationConfig),
               historyLength: formattedHistory.length,
               fullPromptLength: fullPromptForLog.length,
               finalRequestSize: requestSizeEstimate,
               usingDirectAPI: true,
               hasKnowledge: knowledgeResults.length > 0,
               knowledgeCategories: [...new Set(knowledgeResults.map(r => r.category))]
           });

           while(attempt <= maxRetries) {
               try {
                   modelErrorOccurred = false;
                   this.logger.info(`Using Direct API Call: Attempt ${attempt + 1}/${maxRetries + 1}`, { 
                       userId, 
                       lang: detectedLanguage, 
                       model: this.configManager.MODEL_NAME,
                       promptLength: fullPromptForLog.length,
                       historySize: formattedHistory.length,
                       method: 'GeminiAPIService',
                       hasKnowledge: knowledgeResults.length > 0
                   });
                   
                   // Use GeminiAPIService for direct API call
                   result = await this.geminiApiService.callGeminiAPI(
                       fullPromptForLog,
                       formattedHistory,
                       this.configManager.generationConfig,
                       apiKey
                   );

                   this.logger.debug("Raw Direct API Response Object:", { 
                       userId, 
                       attempt: attempt+1, 
                       hasResponse: !!result?.response,
                       responseSize: result ? JSON.stringify(result).length : 0
                   });

                   if (!result || !result.response) {
                       this.logger.error('Invalid raw response structure from Direct API (result.response missing).', { 
                           userId, 
                           rawResultPreview: result ? JSON.stringify(result).substring(0,500) : "null",
                           attempt: attempt+1
                       });
                       throw new Error('Invalid response structure from Direct API (result.response missing).');
                   }

                   // Extract response text using the text() method
                   try {
                       aiResponseText = result.response.text();
                   } catch (textError) {
                       this.logger.error('Error extracting text from Direct API response:', {
                           userId,
                           textError: textError.message,
                           responseStructure: JSON.stringify(result.response).substring(0, 500),
                           attempt: attempt+1
                       });
                       throw new Error('Failed to extract text from Direct API response');
                   }

                   if (!aiResponseText || aiResponseText.trim() === "") {
                       const specificErrorMsg = `Empty response text from Direct API. Prompt length: ${fullPromptForLog.length}. MaxOutputTokens: ${this.configManager.generationConfig.maxOutputTokens}.`;
                       this.logger.error(specificErrorMsg, {
                           userId, 
                           language: detectedLanguage,
                           attempt: attempt+1,
                           responseObject: JSON.stringify(result.response).substring(0, 500)
                       });
                       throw new Error('Empty response from Direct API');
                   }

                   // Extract token usage if available
                   inputTokens = result.response.usageMetadata?.promptTokenCount || this.utilityService.estimateTokenCount(fullPromptForLog);
                   outputTokens = result.response.usageMetadata?.candidatesTokenCount || this.utilityService.estimateTokenCount(aiResponseText);
                   
                   this.logger.info('AI response generated successfully via Direct API with knowledge integration.', { 
                       userId, 
                       lang: detectedLanguage, 
                       responseLen: aiResponseText.length, 
                       tokensIn: inputTokens, 
                       tokensOut: outputTokens, 
                       attempt: attempt + 1,
                       modelUsed: this.configManager.MODEL_NAME,
                       hasUsageMetadata: !!result.response.usageMetadata,
                       knowledgeUsed: knowledgeResults.length > 0,
                       knowledgeCount: knowledgeResults.length
                   });
                   break; 
                   
               } catch (error) {
                   this.logger.error(`Error during Direct API response generation (Attempt ${attempt + 1}/${maxRetries + 1}):`, {
                       message: error.message, 
                       stack: error.stack, 
                       userId, 
                       lang: detectedLanguage, 
                       model: this.configManager.MODEL_NAME,
                       promptLength: fullPromptForLog?.length || 0,
                       historySize: formattedHistory?.length || 0,
                       requestSizeEstimate: requestSizeEstimate,
                       isServerError: error.message.includes('500'),
                       isTimeoutError: error.message.includes('timeout'),
                       isNetworkError: error.message.includes('network') || error.message.includes('ECONNRESET'),
                       errorType: error.constructor.name,
                       isAxiosError: error.isAxiosError,
                       responseStatus: error.response?.status,
                       responseData: error.response?.data ? JSON.stringify(error.response.data).substring(0, 500) : null,
                       hasKnowledge: knowledgeResults.length > 0
                   });
                   
                   modelErrorOccurred = true;
                   attempt++;
                   
                   if (attempt > maxRetries) {
                       this.logger.error(`Max retries reached for Direct API response. No more attempts.`, { 
                           userId, 
                           lang: detectedLanguage,
                           finalAttempt: attempt,
                           maxRetries,
                           lastError: error.message,
                           apiMethod: 'GeminiAPIService'
                       });
                       throw error; // Re-throw the last error
                   }
                   
                   // Handle specific error types
                   if (error.message && error.message.includes('404') && error.message.includes('not found for API version')) {
                       this.logger.warn(`Model 404 error in Direct API. Attempting auto-correction/fallback.`, { userId });
                       const validation = await this.validateAndSetupModel(apiKey);
                       if (validation.success && validation.changed) {
                           await this.initialize();
                           this.logger.info("Model auto-corrected/fell back for Direct API. Retrying.", { newModel: this.configManager.MODEL_NAME });
                       } else if (!validation.success) {
                           this.logger.error("Model auto-correction failed for Direct API. Continuing retries with current model if possible.");
                       }
                   } else if (error.message.includes('500') || (error.response && error.response.status === 500)) {
                       // For 500 errors, try reducing request size on next attempt
                       if (fullPromptForLog.length > 50000) {
                           const originalLength = fullPromptForLog.length;
                           fullPromptForLog = fullPromptForLog.substring(0, 50000) + '\n\n[Content further reduced for Direct API retry]';
                           this.logger.info('Reduced prompt size for 500 error retry in Direct API', { 
                               userId,
                               originalLength,
                               newLength: fullPromptForLog.length,
                               attempt: attempt
                           });
                       }
                   }
                   
                   // Exponential backoff delay
                   const delayMs = 1500 * Math.pow(2, attempt - 1);
                   this.logger.info(`Waiting ${delayMs}ms before Direct API retry attempt ${attempt + 1}`, { userId });
                   await new Promise(resolve => setTimeout(resolve, delayMs));
               }
          }
          
           const processingDuration = Date.now() - startTime;
           this.logger.info(`AI response processing complete via Direct API for user ${userId}. Duration: ${processingDuration}ms`);

           await this.usageStatsManager.updateUsageStats({ input: inputTokens, output: outputTokens });
           await this.chatHistoryHandler.saveToAIChatHistory(userId, {
               messages: [
                   { role: 'user', content: safeQuery, timestamp: startTime, products: [], language: detectedLanguage },
                   { role: 'model', content: aiResponseText, timestamp: Date.now(), products: enrichedProducts, language: detectedLanguage, modelUsed: this.configManager.MODEL_NAME, apiVersion: this.configManager.API_VERSION, apiMethod: 'DirectAPI' }
               ],
               totalTokens: { input: inputTokens, output: outputTokens }, language: detectedLanguage, languageChanged
           });

           const confidence = this.contextAnalyzer.calculateResponseConfidence(aiResponseText, enrichedProducts);
           return {
               response: aiResponseText,
               tokens: { input: inputTokens, output: outputTokens },
               metadata: {
                   productsCount: enrichedProducts.length, isFollowupQuery: isFollowup, confidence: confidence,
                   language: { detected: detectedLanguage, previous: this.configManager.currentLanguage, changed: languageChanged },
                   imageAnalysis: options.imageContent || options.imageContents ? { processed: true, confidence: this.contextAnalyzer.calculateImageAnalysisConfidence(imageAnalysisText) } : null,
                   modelErrorOccurred: modelErrorOccurred, retryAttempts: attempt > maxRetries ? maxRetries : attempt,
                   modelUsed: this.configManager.MODEL_NAME, apiVersion: this.configManager.API_VERSION,
                   processingTime: processingDuration,
                   templateUsed: { personality: (currentTemplateConfig.personality || "").substring(0, 50) + '...', language: detectedLanguage },
                   systemInstructionUsed: this.shouldUseSystemInstruction(),
                   apiMethod: 'DirectAPI',
                   knowledgeUsed: {
                       enabled: this.configManager.knowledgeConfig.enabled,
                       resultsFound: knowledgeResults.length,
                       categories: [...new Set(knowledgeResults.map(r => r.category))],
                       avgConfidence: knowledgeResults.length > 0 ? 
                           knowledgeResults.reduce((sum, k) => sum + (k.confidence_score || 0), 0) / knowledgeResults.length : 0
                   },
                   contextFormatting: {
                       unifiedFormatterUsed: this.configManager.unifiedFormatterConfig.enabled,
                       contextLength: unifiedContext.length,
                       hasKnowledgeContext: knowledgeResults.length > 0,
                       hasProductContext: enrichedProducts.length > 0
                   },
                   requestSizeDetails: {
                       promptLength: fullPromptForLog.length,
                       historyLength: formattedHistory.length,
                       totalEstimate: requestSizeEstimate,
                       truncated: fullPromptForLog.includes('[Content truncated due to length]') || fullPromptForLog.includes('[Content further reduced for Direct API retry]')
                   }
               }
           };

       } catch (error) { 
           this.logger.error('Critical error in generateResponse outer try-catch (Direct API):', { 
               message: error.message, 
               stack: error.stack, 
               userId, 
               lang: detectedLanguage,
               promptLength: fullPromptForLog?.length || 0,
               errorType: error.constructor.name,
               isInitializationError: error.message.includes('initialize'),
               isConfigError: error.message.includes('config'),
               isModelError: error.message.includes('model'),
               isAPIKeyError: error.message.includes('GEMINI_API_KEY'),
               apiMethod: 'DirectAPI',
               hasKnowledge: knowledgeResults.length > 0
           });
           
           const processingDuration = Date.now() - startTime;
           const inputTokens = this.utilityService.estimateTokenCount(fullPromptForLog || query || "");
           
           try { 
               await this.usageStatsManager.updateUsageStats({ input: inputTokens, output: 0 }); 
           } catch (statsError) { 
               this.logger.error("Failed to update usage stats after critical error in Direct API:", statsError); 
           }
           
           // Re-throw the error instead of returning fallback response
           throw error;
       } finally {
            // MODIFICATION START: Save updated state back to cache
            // This block executes regardless of whether the try block succeeded or failed,
            // ensuring the user's session state is always saved.
            const finalLangState = this._getStateFromConfigManager();
            this.conversationCache.set(langStateKey, finalLangState);
            this.logger.info(`Saved updated language state for user ${userId}`, { state: finalLangState });
            // MODIFICATION END
       }
    }

    async getModelStatus() {
        try {
            const availableModels = await this.getAvailableModels();
            const currentModelInfo = availableModels.find(m => m.name === this.configManager.MODEL_NAME);
            return {
                currentModel: {
                    name: this.configManager.MODEL_NAME, 
                    apiVersion: this.configManager.API_VERSION,
                    useDirectUrl: this.configManager.USE_DIRECT_URL, 
                    available: !!currentModelInfo,
                    info: currentModelInfo || { 
                        name: this.configManager.MODEL_NAME, 
                        description: "Info not found in available list, might be misconfigured or custom."
                    }
                },
                availableModels: availableModels.map(m => ({ 
                    name: m.name, 
                    displayName: m.displayName, 
                    recommended: m.recommended, 
                    version: m.version, 
                    category: m.category 
                })),
                totalAvailable: availableModels.length,
                lastChecked: new Date().toISOString()
            };
        } catch (error) {
            this.logger.error('Error getting model status:', { message: error.message, stack: error.stack });
            return { 
                currentModel: { 
                    name: this.configManager.MODEL_NAME, 
                    available: false
                    // ลบ error field ออก
                }, 
                availableModels: []
                // ลบ error field ออก
            };
        }
    }

    async getProducts(query, userId) {
        if (!this.productManager || typeof this.productManager.searchProducts !== 'function') {
            this.logger.error('Product manager or searchProducts method is not available.');
            return [];
        }
        try {
            this.logger.info(`Searching products for query: "${query}" by user: ${userId} via EnhancedAIAssistant`);
            const results = await this.productManager.searchProducts(query, userId);
            return results?.results || [];
        } catch (error) {
            this.logger.error(`Error searching products in EnhancedAIAssistant: ${error.message}`, { stack: error.stack });
            return [];
        }
    }

    // เพิ่ม methods สำหรับจัดการ formatter configuration
    getUnifiedFormatterConfig() {
        return this.configManager.getUnifiedFormatterConfig();
    }

    async updateUnifiedFormatterConfig(newConfig) {
        return await this.configManager.updateUnifiedFormatterConfig(newConfig);
    }

    getKnowledgeConfig() {
        return this.configManager.getKnowledgeConfig();
    }

    async updateKnowledgeConfig(newConfig) {
        return await this.configManager.updateKnowledgeConfig(newConfig);
    }

    // เพิ่ม method สำหรับทดสอบ unified context
    async testUnifiedContext(query, products = [], knowledgeResults = []) {
        try {
            const unifiedContext = await this.unifiedContextFormatter.formatUnifiedContext({
                query,
                products,
                knowledgeResults,
                language: this.configManager.currentLanguage
            });

            return {
                success: true,
                unifiedContext,
                stats: {
                    contextLength: unifiedContext.length,
                    productsCount: products.length,
                    knowledgeCount: knowledgeResults.length,
                    language: this.configManager.currentLanguage
                }
            };
        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }
  
    clearCache() { 
        this.logger.info("Clearing all caches: main, conversation, productContext, modelValidation.");
        this.modelValidationCache.flushAll();
        return this.utilityService.clearAllCaches(); 
    }
    
    estimateTokenCount(text) { 
        return this.utilityService.estimateTokenCount(text); 
    }

    getTemplateConfig(language = null) { 
        return this.configManager.getTemplateConfig(language); 
    }
    
    async updateTemplateConfig(newConfig, language = null) { 
        const success = await this.configManager.updateTemplateConfig(newConfig, language);
        if (success && this.shouldUseSystemInstruction()) {
            this.logger.info("Template config updated. Reinitializing due to system instruction usage.");
            await this.initialize();
        }
        return success;
    }
    
    async resetConfiguration(language = null) {
        this.logger.info(`Resetting configuration for language: ${language || this.configManager.currentLanguage}`);
        await this.configManager.resetConfiguration(language);
        this.usageStatsManager.costConfig = this.configManager.costConfig;
        this.utilityService.clearAllCaches();
        this.modelValidationCache.flushAll();
        this.logger.info("Configuration reset. Reinitializing assistant.");
        return this.initialize();
    }

    getUsageStats() { 
        return this.usageStatsManager.getUsageStats(this.utilityService.getCacheStats()); 
    }
    
    updateProductFormatConfig(newConfig) { 
        return this.productProcessor.updateProductFormatConfig(newConfig); 
    }
    
    getProductFormatConfig() { 
        return this.productProcessor.getProductFormatConfig(); 
    }
    
    resetProductFormatConfig() { 
        return this.productProcessor.resetProductFormatConfig(); 
    }

    async healthCheck() {
        const startTime = Date.now();
        const status = {
            initialized: this.initialized,
            timestamp: new Date().toISOString(),
            cacheStatus: this.utilityService.getCacheStats(),
            config: {
                modelInUse: this.configManager.MODEL_NAME,
                apiVersion: this.configManager.API_VERSION,
                currentLanguage: this.configManager.currentLanguage,
                systemInstructionEnabled: this.shouldUseSystemInstruction(),
                knowledgeEnabled: this.configManager.knowledgeConfig.enabled,
                unifiedFormatterEnabled: this.configManager.unifiedFormatterConfig.enabled
            },
            lastStatsUpdate: await this.usageStatsManager._getLastStatsUpdate(),
            systemStatus: 'healthy',
            modelConnection: 'unknown',
            knowledgeRAG: {
                available: !!this.knowledgeRAG,
                initialized: this.knowledgeRAG?.initialized || false
            },
            unifiedFormatter: {
                available: !!this.unifiedContextFormatter,
                enabled: this.configManager.unifiedFormatterConfig.enabled
            }
        };

        if (!this.initialized) {
            status.systemStatus = 'degraded';
            status.modelConnection = 'not_initialized';
            status.issues = ['Assistant not initialized'];
        } else {
            try {
                const testResult = await this.testModel(this.configManager.MODEL_NAME, "health query");
                if (testResult.success && testResult.response) {
                    status.modelConnection = `connected_ok (${this.configManager.MODEL_NAME})`;
                    status.testResponsePreview = testResult.response.substring(0, 50) + "...";
                } else {
                    status.modelConnection = `connected_fail (${this.configManager.MODEL_NAME})`;
                    status.systemStatus = 'degraded';
                    status.issues = status.issues || [];
                    status.issues.push('Health check query failed or returned empty response');
                }
            } catch (error) {
                status.modelConnection = `error_during_health_check (${this.configManager.MODEL_NAME})`;
                status.systemStatus = 'unhealthy';
                status.issues = status.issues || [];
                status.issues.push('Error during model health check');
            }

            // Test knowledge RAG if available
            if (this.knowledgeRAG && this.knowledgeRAG.initialized) {
                try {
                    const knowledgeHealth = await this.knowledgeRAG.healthCheck();
                    status.knowledgeRAG.health = knowledgeHealth.status;
                    status.knowledgeRAG.details = knowledgeHealth;
                } catch (knowledgeError) {
                    status.knowledgeRAG.health = 'error';
                    status.knowledgeRAG.error = knowledgeError.message;
                    this.logger.warn('Knowledge RAG health check failed:', knowledgeError);
                }
            }

            // Test unified formatter
            if (this.unifiedContextFormatter) {
                try {
                    const testContext = await this.testUnifiedContext("test query", [], []);
                    status.unifiedFormatter.test = testContext.success;
                    if (!testContext.success) {
                        status.unifiedFormatter.error = testContext.error;
                    }
                } catch (formatterError) {
                    status.unifiedFormatter.test = false;
                    status.unifiedFormatter.error = formatterError.message;
                    this.logger.warn('Unified formatter test failed:', formatterError);
                }
            }
        }

        status.checkDurationMs = Date.now() - startTime;
        return status;
    }

    // Additional utility methods
    getSupportedLanguages() {
        return this.configManager.getSupportedLanguages();
    }

    getLanguageLockStatus() {
        return this.configManager.getLanguageLockStatus();
    }

    unlockLanguage() {
        return this.configManager.unlockLanguage();
    }

    resetConversation() {
        return this.configManager.resetConversation();
    }

    getLanguageDetectionConfig() {
        return this.configManager.getLanguageDetectionConfig();
    }

    updateLanguageDetectionConfig(newConfig) {
        return this.configManager.updateLanguageDetectionConfig(newConfig);
    }

    clearLanguageDetectionCache() {
        return this.configManager.clearLanguageDetectionCache();
    }

    getLanguageStatistics() {
        return this.configManager.getLanguageStatistics();
    }

    // Knowledge RAG integration methods
    async searchKnowledge(query, options = {}) {
        if (!this.knowledgeRAG) {
            return {
                success: false,
                error: 'Knowledge RAG not available'
            };
        }

        try {
            return await this.knowledgeRAG.searchKnowledge(query, options);
        } catch (error) {
            this.logger.error('Error searching knowledge:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async addKnowledge(knowledge) {
        if (!this.knowledgeRAG) {
            return {
                success: false,
                error: 'Knowledge RAG not available'
            };
        }

        try {
            return await this.knowledgeRAG.addKnowledge(knowledge);
        } catch (error) {
            this.logger.error('Error adding knowledge:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async addKnowledgeFromFile(filePath, options = {}) {
        if (!this.knowledgeRAG) {
            return {
                success: false,
                error: 'Knowledge RAG not available'
            };
        }

        try {
            return await this.knowledgeRAG.addKnowledgeFromFile(filePath, options);
        } catch (error) {
            this.logger.error('Error adding knowledge from file:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async getKnowledgeStatistics() {
        if (!this.knowledgeRAG) {
            return {
                success: false,
                error: 'Knowledge RAG not available'
            };
        }

        try {
            return await this.knowledgeRAG.getStatistics();
        } catch (error) {
            this.logger.error('Error getting knowledge statistics:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async getKnowledgeCategories() {
        if (!this.knowledgeRAG) {
            return {
                success: false,
                error: 'Knowledge RAG not available'
            };
        }

        try {
            return await this.knowledgeRAG.getCategories();
        } catch (error) {
            this.logger.error('Error getting knowledge categories:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async deleteKnowledge(knowledgeId) {
        if (!this.knowledgeRAG) {
            return {
                success: false,
                error: 'Knowledge RAG not available'
            };
        }

        try {
            return await this.knowledgeRAG.deleteKnowledge(knowledgeId);
        } catch (error) {
            this.logger.error('Error deleting knowledge:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async updateKnowledge(knowledgeId, updates) {
        if (!this.knowledgeRAG) {
            return {
                success: false,
                error: 'Knowledge RAG not available'
            };
        }

        try {
            return await this.knowledgeRAG.updateKnowledge(knowledgeId, updates);
        } catch (error) {
            this.logger.error('Error updating knowledge:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async listKnowledgeByCategory(category = null) {
        if (!this.knowledgeRAG) {
            return {
                success: false,
                error: 'Knowledge RAG not available'
            };
        }

        try {
            return await this.knowledgeRAG.listKnowledgeByCategory(category);
        } catch (error) {
            this.logger.error('Error listing knowledge by category:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    async generateKnowledgeContext(query, options = {}) {
        if (!this.knowledgeRAG) {
            return {
                success: false,
                error: 'Knowledge RAG not available'
            };
        }

        try {
            return await this.knowledgeRAG.generateContext(query, options);
        } catch (error) {
            this.logger.error('Error generating knowledge context:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // Integration methods for chat with knowledge
    async chatWithKnowledge(query, userId, options = {}) {
        try {
            const { useKnowledge = true, knowledgeOptions = {}, productOptions = {} } = options;

            let knowledgeContext = '';
            let knowledgeSources = [];

            // Get knowledge context if enabled
            if (useKnowledge && this.knowledgeRAG) {
                const contextResult = await this.generateKnowledgeContext(query, {
                    topK: knowledgeOptions.topK || 3,
                    scoreThreshold: knowledgeOptions.scoreThreshold || 0.05,
                    filter: knowledgeOptions.filter || {}
                });

                if (contextResult.success && contextResult.context) {
                    knowledgeContext = contextResult.context;
                    knowledgeSources = contextResult.sources;
                    
                    this.logger.info('Knowledge context generated for chat', {
                        userId,
                        sourcesCount: knowledgeSources.length,
                        contextLength: knowledgeContext.length
                    });
                }
            }

            // Get product context
            const products = productOptions.products || await this.getProducts(query, userId);

            // Generate AI response with knowledge context
            const aiResponse = await this.generateResponse(query, products, userId, {
                ...options,
                customInstructions: knowledgeContext ? 
                    `\n\nข้อมูลจากคลังความรู้:\n${knowledgeContext}${options.customInstructions ? '\n\n' + options.customInstructions : ''}` : 
                    options.customInstructions,
                knowledgeContext: knowledgeContext,
                knowledgeSources: knowledgeSources
            });

            // Add knowledge metadata to response
            aiResponse.knowledge = {
                used: useKnowledge && knowledgeContext.length > 0,
                sources: knowledgeSources,
                contextLength: knowledgeContext.length
            };

            return {
                success: true,
                ...aiResponse
            };

        } catch (error) {
            this.logger.error('Error in chat with knowledge:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }
}

module.exports = EnhancedAIAssistant;