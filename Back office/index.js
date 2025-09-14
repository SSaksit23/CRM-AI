'use strict';
const express = require('express');
const path = require('path');
const morgan = require('morgan');
const cors = require('cors');
const winston = require('winston');
const http = require('http');
const socketIo = require('socket.io');
const fs = require('fs').promises;
const axios = require('axios');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const schedule = require('node-schedule');
require('dotenv').config();

// Import route modules
const productRoutes = require('./routes/productRoutes');
const productionRoutes = require('./routes/productionRoutes');
const linkageRoutes = require('./routes/linkageRoutes');
const aiRoutes = require('./routes/aiRoutes');
const messageRoutes = require('./routes/messageRoutes');
const userRoutes = require('./routes/userRoutes');
const chatRoutes = require('./routes/chatRoutes');
const configRoutes = require('./routes/configRoutes');
const emailRoutes = require('./routes/emailRoutes');
const messageConfigRoutes = require('./routes/messageConfigRoutes');
const backupRoutes = require('./routes/backupRoutes');
const imageRoutes = require('./routes/imageRoutes');
const schedulerRoutes = require('./routes/schedulerRoutes');
const websocketRoutes = require('./routes/websocketRoutes');
const systemRoutes = require('./routes/systemRoutes');
const productImageRoutes = require('./routes/productImageRoutes');
const productImageManagerRoutes = require('./routes/productImageManagerRoutes');
const createKeywordRoutes = require('./routes/keyRoutes');
const productBlackRoutes = require('./routes/productBlackRoutes');
const productRagRoutes = require('./routes/productRagRoutes');
const createKnowledgeRoutes = require('./routes/knowledgeRoutes');
const configurationRoutes = require('./routes/configurationRoutes'); // เพิ่ม configuration routes
const manualProductRoutes = require('./routes/manualProductRoutes');

// Import service modules
const ChatHistoryManager = require('./chatHistoryManager');
const AIAssistant = require('./aiAssistant');
const LineMessageHandler = require('./lineMessageHandler');
const MessageHandler = require('./messageHandler');
const ProductManager = require('./productManager');
const SettingsManager = require('./settingsManager');
const ProductScraper = require('./productScraper');
const ProductionProductHandler = require('./productionProductHandler');
const MessageTracker = require('./message-tracking');
const EmailService = require('./email-service');
const ImageHandler = require('./image');
const KeywordDetector = require('./keyword');
const SchedulerService = require('./scheduler');
const WebSocketManager = require('./webSocket');
const ProductImageSender = require('./productImageSender');

// Import Knowledge Management modules
const KnowledgeFormatter = require('./aiservices/knowledgeFormatter.js');
const KnowledgeRAG = require('./aiservices/knowledgerag.js');
const UnifiedContextFormatter = require('./aiservices/UnifiedContextFormatter');

// Import RAG System and Product Service
const ragSystem = require('./ragSystem');
const productService = require('./product');

// Import auth modules
const createAuthRoutes = require('./login');
const authMiddleware = require('./authMiddleware');

// Setup logger
const logger = winston.createLogger({   
  level: 'info',
  format: winston.format.combine(
      winston.format.timestamp(),
      winston.format.printf(({ timestamp, level, message, ...rest }) => {
          const extras = Object.keys(rest).length ? JSON.stringify(rest) : '';
          return `${timestamp} ${level}: ${message} ${extras}`;
      })
  ),
  transports: [
      new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
      new winston.transports.File({ filename: 'logs/info.log' }),
      new winston.transports.File({ filename: 'logs/chat.log' }),
      new winston.transports.File({ filename: 'logs/auth.log', level: 'info' }),
      new winston.transports.File({ filename: 'logs/product_images.log', level: 'info' }),
      new winston.transports.File({ filename: 'logs/system.log', level: 'info' }),
      new winston.transports.File({ filename: 'logs/keyword.log', level: 'info' }),
      new winston.transports.File({ filename: 'logs/image_handler.log', level: 'info' }),
      new winston.transports.File({ filename: 'logs/rag.log', level: 'info' }),
      new winston.transports.File({ filename: 'logs/product.log', level: 'info' }),
      new winston.transports.File({ filename: 'logs/knowledge.log', level: 'info' }),
      new winston.transports.File({ filename: 'logs/unified_formatter.log', level: 'info' }),
      new winston.transports.File({ filename: 'logs/configuration.log', level: 'info' }) // เพิ่ม log สำหรับ configuration
  ]
});

if (process.env.NODE_ENV !== 'production') {
  logger.add(new winston.transports.Console({
      format: winston.format.combine(
          winston.format.colorize(),
          winston.format.simple()
      )
  }));     
}

// Initialize Express app
const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
      origin: "*",
      methods: ["GET", "POST"]
  },
  transports: ['websocket', 'polling']
});

global.io = io;

// Initialize service instances
const messageHandler = new MessageHandler(logger);
const chatHistory = new ChatHistoryManager(logger);
const productManager = new ProductManager(logger, chatHistory);
const productionHandler = new ProductionProductHandler(logger);
const productScraper = new ProductScraper(logger);
const settingsManager = new SettingsManager(logger);
const messageTracker = new MessageTracker();
const keywordDetector = new KeywordDetector(logger);
const schedulerService = new SchedulerService(logger, productScraper, productManager);

// Initialize Knowledge Management services
const knowledgeFormatter = new KnowledgeFormatter(logger);
const knowledgeRAG = new KnowledgeRAG(logger);

// Initialize AI Assistant with Knowledge RAG
const aiAssistant = new AIAssistant(logger, chatHistory, productManager, productionHandler, knowledgeRAG);

// เพิ่มการเชื่อมต่อ knowledgeFormatter กับ aiAssistant
aiAssistant.setKnowledgeFormatter(knowledgeFormatter);

// Initialize authentication system
const { router: authRouter, authManager } = createAuthRoutes(logger);

// Initialize LINE Message Handler
const lineHandler = new LineMessageHandler(
  logger,
  aiAssistant,
  productManager,
  chatHistory,
  messageHandler
);

// Initialize ProductImageSender
const productImageSender = new ProductImageSender(logger, lineHandler);

// Initialize ImageHandler
const imageHandler = new ImageHandler(logger, aiAssistant, lineHandler, chatHistory);

// Initialize WebSocket Manager
let webSocketManager = new WebSocketManager(
  io,
  logger,
  lineHandler,
  aiAssistant,
  chatHistory
);

// Initialize email service
const geminiAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const emailService = new EmailService({
  logger,
  messageTracker,
  aiAssistant,
  genAI: geminiAI
});

// Connect services
logger.info('🔧 Starting service connections...');

lineHandler.setProductImageSender(productImageSender);
lineHandler.setImageHandler(imageHandler);
lineHandler.setWebSocketManager(webSocketManager);
lineHandler.setKeywordDetector(keywordDetector);

keywordDetector.setLineHandler(lineHandler);
webSocketManager.lineHandler = lineHandler;

logger.info('✅ Service connections established');

// Apply middleware
app.use(cors());
app.use(express.json({ limit: '64mb' }));
app.use(express.urlencoded({ limit: '64mb', extended: true }));
app.use(morgan('dev'));
app.use(express.static(path.join(__dirname, 'public')));

// Attach services to request object
app.use((req, res, next) => {
  req.io = io;
  req.webSocketManager = webSocketManager;
  req.imageHandler = imageHandler;
  req.ragSystem = ragSystem;
  req.productService = productService;
  req.knowledgeFormatter = knowledgeFormatter;
  req.knowledgeRAG = knowledgeRAG;
  req.aiAssistant = aiAssistant;
  next();
});

// Apply authentication middleware
app.use((req, res, next) => {
  if (req.path === '/webhook' || req.path === '/health' || req.path === '/api' || 
      req.path.startsWith('/api/debug/') || req.path.startsWith('/api/test-') ||
      req.path.startsWith('/api/gemini/') || req.path.startsWith('/api/images/models') ||
      req.path.startsWith('/api/rag/') || req.path.startsWith('/api/products/') ||
      req.path.startsWith('/api/knowledge/') || req.path.startsWith('/api/config/') ||
      req.path.startsWith('/api/configuration/')) { // เพิ่ม exception สำหรับ configuration
      return next();
  }
  return authMiddleware(authManager)(req, res, next);
});

// Initialize routes
const routes = {
  auth: authRouter,
  product: productRoutes(productManager, productScraper, logger),
  production: productionRoutes(productionHandler, logger),
  linkage: linkageRoutes(productionHandler, logger, productManager),
  manualProducts: manualProductRoutes(productManager, logger), // เพิ่มบรรทัดนี้ 
  ai: aiRoutes(aiAssistant, lineHandler, logger),
  message: messageRoutes({ chatHistory, lineHandler, messageHandler, logger, webSocketManager }),
  user: userRoutes({ chatHistory, lineHandler, aiAssistant, logger }),
  chat: chatRoutes({ chatHistory, logger }),
  config: configRoutes({ aiAssistant, messageHandler, productManager, logger }),
  email: emailRoutes({ logger, messageTracker, emailService, aiAssistant }),
  messageConfig: messageConfigRoutes({ messageHandler, chatHistory, logger, lineHandler, webSocketManager }),
  backup: backupRoutes(logger),
  image: imageRoutes(imageHandler, logger),
  scheduler: schedulerRoutes(schedulerService, logger),
  websocket: websocketRoutes({ webSocketManager, lineHandler, logger }),
  system: systemRoutes({ logger, webSocketManager, lineHandler, aiAssistant, chatHistory }),
  productImages: productImageRoutes(productImageSender, logger),
  productImageManager: productImageManagerRoutes(productImageSender, logger),
  keyword: createKeywordRoutes(keywordDetector, logger),
  productBlack: productBlackRoutes,
  rag: productRagRoutes,
  knowledge: createKnowledgeRoutes(knowledgeRAG, knowledgeFormatter, logger),
  configuration: configurationRoutes(aiAssistant, knowledgeRAG, logger) // เพิ่ม configuration routes
};

// Register routes
app.use('/api/auth', routes.auth);
app.use('/api/products/production', routes.production);
app.use('/api/products/status', routes.product);
app.use('/api/products', routes.linkage);
app.use('/api/products', routes.product);  
app.use('/api/ai', routes.ai);
app.use('/api/messages', routes.message);
app.use('/api/users', routes.user);
app.use('/api/chat', routes.chat);
app.use('/api/config', routes.config);
app.use('/api/email', routes.email);
app.use('/api/message-config', routes.messageConfig);
app.use('/api/backup', routes.backup);
app.use('/api/images', routes.image);
app.use('/api/schedules', routes.scheduler);
app.use('/api/websocket', routes.websocket);
app.use('/api/system', routes.system);
app.use('/api/product-images', routes.productImages);
app.use('/api/product-image-manager', routes.productImageManager);
app.use('/api', routes.keyword);
app.use('/api', routes.productBlack);
app.use('/api', routes.rag);
app.use('/api/knowledge', routes.knowledge);
app.use('/api/configuration', routes.configuration); // เพิ่ม route สำหรับ configuration
app.use('/api/manual-products', routes.manualProducts); // เพิ่มก่อน existing routes

// ========== GEMINI MODEL API ENDPOINTS ==========

app.get('/api/gemini/models', async (req, res) => {
   try {
       if (!process.env.GEMINI_API_KEY) {
           return res.status(500).json({
               success: false,
               error: 'GEMINI_API_KEY not configured'
           });
       }

       const response = await axios.get(
           'https://generativelanguage.googleapis.com/v1/models',
           {
               params: {
                   key: process.env.GEMINI_API_KEY
               },
               timeout: 15000
           }
       );

       if (response.data && response.data.models) {
           const models = response.data.models.map(model => {
               const name = model.name.replace('models/', '');
               return {
                   name: name,
                   displayName: model.displayName || name,
                   description: model.description || '',
                   version: model.version || 'latest',
                   inputTokenLimit: model.inputTokenLimit || 0,
                   outputTokenLimit: model.outputTokenLimit || 0,
                   supportedGenerationMethods: model.supportedGenerationMethods || []
               };
           });

           const visionModels = models.filter(model => {
               const name = model.name.toLowerCase();
               return (
                   model.supportedGenerationMethods.includes('generateContent') &&
                   (name.includes('vision') || name.includes('pro') || name.includes('flash') || name.includes('1.5'))
               );
           });

           res.json({
               success: true,
               totalModels: models.length,
               visionModels: visionModels.length,
               models: {
                   all: models,
                   vision: visionModels
               },
               timestamp: Date.now()
           });
       } else {
           throw new Error('Invalid response format from Gemini API');
       }
   } catch (error) {
       logger.error('Error fetching Gemini models:', error);
       res.status(500).json({
           success: false,
           error: 'Failed to fetch Gemini models',
           details: error.message
       });
   }
});

app.post('/api/gemini/models/test', express.json(), async (req, res) => {
   try {
       const { modelName } = req.body;
       
       if (!modelName) {
           return res.status(400).json({
               success: false,
               error: 'Model name is required'
           });
       }

       const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
       const model = genAI.getGenerativeModel({ model: modelName });

       const testPrompt = "Hello, this is a connection test. Please respond with 'Connection successful'.";
       const result = await model.generateContent(testPrompt);
       const response = result.response.text();

       res.json({
           success: true,
           modelName: modelName,
           testPrompt: testPrompt,
           response: response,
           responseLength: response.length,
           connectionStatus: 'healthy',
           timestamp: Date.now()
       });
   } catch (error) {
       logger.error('Error testing Gemini model:', error);
       res.status(500).json({
           success: false,
           modelName: req.body.modelName || 'unknown',
           error: error.message,
           connectionStatus: 'failed',
           timestamp: Date.now()
       });
   }
});

// ========== UNIFIED FORMATTER CONFIG ENDPOINTS ==========

app.get('/api/config/unified-formatter', async (req, res) => {
    try {
        const config = aiAssistant.getUnifiedFormatterConfig();
        res.json({
            success: true,
            config,
            timestamp: Date.now()
        });
    } catch (error) {
        logger.error('Error getting unified formatter config:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

app.post('/api/config/unified-formatter', async (req, res) => {
    try {
        const { config, language } = req.body;
        
        if (!config) {
            return res.status(400).json({
                success: false,
                error: 'Configuration is required'
            });
        }

        const success = await aiAssistant.updateUnifiedFormatterConfig(config, language);
        
        res.json({
            success,
            message: success ? 'Unified formatter configuration updated successfully' : 'Failed to update configuration',
            timestamp: Date.now()
        });
    } catch (error) {
        logger.error('Error updating unified formatter config:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});


// ========== AI MODE CONFIGURATION ENDPOINTS ==========

// GET current AI mode
app.get('/api/rag/ai-mode', (req, res) => {
    try {
        const currentMode = req.app.locals.aiMode || 'QUICK';
        const modes = ragSystem.AI_MODES;
        
        res.json({
            success: true,
            currentMode,
            availableModes: modes,
            timestamp: Date.now()
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// SET AI mode
app.post('/api/rag/ai-mode', (req, res) => {
    try {
        const { mode } = req.body;
        const validModes = Object.keys(ragSystem.AI_MODES);
        
        if (!mode || !validModes.includes(mode)) {
            return res.status(400).json({
                success: false,
                error: `Invalid mode. Must be one of: ${validModes.join(', ')}`
            });
        }
        
        req.app.locals.aiMode = mode;
        
        res.json({
            success: true,
            mode,
            modeDetails: ragSystem.AI_MODES[mode],
            message: `AI mode switched to ${mode}`,
            timestamp: Date.now()
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Enhanced question endpoint with mode support
app.post('/api/rag/question', async (req, res) => {
    try {
        const { 
            question, 
            aiMode = req.app.locals.aiMode || 'QUICK',
            maxProducts = 50,
            filters = {},
            useEnhancedRanking = true
        } = req.body;
        
        if (!question) {
            return res.status(400).json({
                success: false,
                error: 'Question is required'
            });
        }
        
        console.log(`📝 Processing question in ${aiMode} mode: "${question}"`);
        
        const result = await ragSystem.answerQuestion(question, {
            aiMode,
            maxProducts,
            filters,
            useEnhancedRanking
        });
        
        res.json(result);
        
    } catch (error) {
        console.error('Error answering question:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Quick mode endpoint - ตอบเร็ว
app.post('/api/rag/quick-answer', async (req, res) => {
    try {
        const { question } = req.body;
        
        if (!question) {
            return res.status(400).json({
                success: false,
                error: 'Question is required'
            });
        }
        
        const result = await ragSystem.answerQuestion(question, {
            aiMode: 'QUICK',
            maxProducts: 20,
            useEnhancedRanking: true
        });
        
        res.json({
            ...result,
            responseMode: 'QUICK'
        });
        
    } catch (error) {
        console.error('Error in quick answer:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Deep thinking mode endpoint - คิดลึก
app.post('/api/rag/deep-answer', async (req, res) => {
    try {
        const { question } = req.body;
        
        if (!question) {
            return res.status(400).json({
                success: false,
                error: 'Question is required'
            });
        }
        
        const result = await ragSystem.answerQuestion(question, {
            aiMode: 'DEEP',
            maxProducts: 50,
            useEnhancedRanking: true
        });
        
        res.json({
            ...result,
            responseMode: 'DEEP'
        });
        
    } catch (error) {
        console.error('Error in deep answer:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

    

app.post('/api/config/unified-formatter/reset', async (req, res) => {
    try {
        const { language } = req.body;
        
        const defaultConfig = {
            enabled: true,
            sections: {
                knowledgeContext: { enabled: true, order: 1 },
                productContext: { enabled: true, order: 2 },
                contextIntegration: { enabled: true }
            }
        };

        const success = await aiAssistant.updateUnifiedFormatterConfig(defaultConfig, language);
        
        res.json({
            success,
            message: success ? 'Unified formatter configuration reset to defaults' : 'Failed to reset configuration',
            config: defaultConfig,
            timestamp: Date.now()
        });
    } catch (error) {
        logger.error('Error resetting unified formatter config:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ========== KNOWLEDGE CONFIG ENDPOINTS ==========

app.get('/api/config/knowledge', async (req, res) => {
    try {
        const config = aiAssistant.getKnowledgeConfig();
        res.json({
            success: true,
            config,
            timestamp: Date.now()
        });
    } catch (error) {
        logger.error('Error getting knowledge config:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});



app.post('/api/config/knowledge', async (req, res) => {
    try {
        const { config, language } = req.body;
        
        if (!config) {
            return res.status(400).json({
                success: false,
                error: 'Configuration is required'
            });
        }

        const success = await aiAssistant.updateKnowledgeConfig(config, language);
        
        res.json({
            success,
            message: success ? 'Knowledge configuration updated successfully' : 'Failed to update configuration',
            timestamp: Date.now()
        });
    } catch (error) {
        logger.error('Error updating knowledge config:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

app.post('/api/config/knowledge/reset', async (req, res) => {
    try {
        const { language } = req.body;
        
        const defaultConfig = {
            enabled: true,
            searchSettings: {
                topK: 3,
                scoreThreshold: 0.75,
                maxContentLength: 200000
            },
            formatting: {
                maxPreviewLength: 300,
                includeSource: true,
                includeConfidence: true,
                groupByCategory: true
            },
            integration: {
                withProducts: true,
                enhanceProductData: true,
                crossReference: true
            }
        };

        const success = await aiAssistant.updateKnowledgeConfig(defaultConfig, language);
        
        res.json({
            success,
            message: success ? 'Knowledge configuration reset to defaults' : 'Failed to reset configuration',
            config: defaultConfig,
            timestamp: Date.now()
        });
    } catch (error) {
        logger.error('Error resetting knowledge config:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ========== KNOWLEDGE MANAGEMENT INTEGRATION ==========

// Add knowledge context to AI responses
app.post('/api/ai/chat-with-knowledge', async (req, res) => {
    try {
        const { query, userId, useKnowledge = true, knowledgeOptions = {}, productOptions = {} } = req.body;

        if (!query || !userId) {
            return res.status(400).json({
                success: false,
                error: 'Query and userId are required'
            });
        }

        // ใช้ chatWithKnowledge method จาก aiAssistant
        const result = await aiAssistant.chatWithKnowledge(query, userId, {
            useKnowledge,
            knowledgeOptions,
            productOptions
        });

        res.json(result);

    } catch (error) {
        logger.error('Error in AI chat with knowledge:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Search knowledge endpoint
app.post('/api/ai/search-knowledge', async (req, res) => {
    try {
        const { query, options = {} } = req.body;

        if (!query) {
            return res.status(400).json({
                success: false,
                error: 'Query is required'
            });
        }

        const searchResult = await aiAssistant.searchKnowledge(query, options);
        
        // Add formatted results if successful
        if (searchResult.success && searchResult.results && searchResult.results.length > 0) {
            const formattedResults = knowledgeFormatter.formatKnowledgeList(searchResult.results);
            searchResult.formatted_results = formattedResults;
        }

        res.json({
            ...searchResult,
            timestamp: Date.now()
        });

    } catch (error) {
        logger.error('Error searching knowledge:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Generate knowledge context endpoint
app.post('/api/ai/generate-knowledge-context', async (req, res) => {
    try {
        const { query, options = {} } = req.body;

        if (!query) {
            return res.status(400).json({
                success: false,
                error: 'Query is required'
            });
        }

        const contextResult = await aiAssistant.generateKnowledgeContext(query, options);

        res.json({
            ...contextResult,
            timestamp: Date.now()
        });

    } catch (error) {
        logger.error('Error generating knowledge context:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// ========== DEBUG AND TEST ENDPOINTS ==========

app.get('/api/debug/connections', (req, res) => {
  try {
      const debug = {
          lineHandler: {
              exists: !!lineHandler,
              productImageSender: !!lineHandler?.productImageSender,
              imageHandler: !!lineHandler?.imageHandler,
              webSocketManager: !!lineHandler?.webSocketManager,
              keywordDetector: !!lineHandler?.keywordDetector
          },
          productImageSender: {
              exists: !!productImageSender,
              config: productImageSender ? productImageSender.getConfig() : null,
              lineHandlerConnected: !!productImageSender?.lineHandler
          },
          imageHandler: {
              exists: !!imageHandler,
              initialized: imageHandler?.initialized || false,
              currentModel: imageHandler?.currentModel || null,
              availableModels: imageHandler?.availableModels?.length || 0
          },
          knowledgeRAG: {
              exists: !!knowledgeRAG,
              initialized: knowledgeRAG?.initialized || false
          },
          knowledgeFormatter: {
              exists: !!knowledgeFormatter,
              config: knowledgeFormatter ? Object.keys(knowledgeFormatter.getConfig()) : null
          },
          aiAssistant: {
              exists: !!aiAssistant,
              initialized: aiAssistant?.initialized || false,
              hasKnowledgeRAG: !!aiAssistant?.knowledgeRAG,
              hasUnifiedFormatter: !!aiAssistant?.unifiedContextFormatter,
              knowledgeConfig: aiAssistant ? aiAssistant.getKnowledgeConfig() : null,
              unifiedFormatterConfig: aiAssistant ? aiAssistant.getUnifiedFormatterConfig() : null
          },
          services: {
              ragSystem: !!ragSystem,
              productService: !!productService,
              chatHistory: !!chatHistory,
              productManager: !!productManager
          }
      };

      res.json({
          success: true,
          debug,
          timestamp: Date.now()
      });
  } catch (error) {
      logger.error('Error in debug connections:', error);
      res.status(500).json({
          success: false,
          error: error.message
      });
  }
});

app.post('/api/debug/test-url-detection', async (req, res) => {
  try {
      const { message } = req.body;
      
      if (!message) {
          return res.status(400).json({
              success: false,
              error: 'message is required'
          });
      }

      let result = null;
      
      if (productImageSender && typeof productImageSender.testUrlDetection === 'function') {
          result = await productImageSender.testUrlDetection(message);
      } else {
          result = {
              error: 'ProductImageSender or testUrlDetection method not available'
          };
      }

      res.json({
          success: true,
          result: result
      });

  } catch (error) {
      logger.error('Error in URL detection test:', error);
      res.status(500).json({
          success: false,
          error: error.message
      });
  }
});

// Test knowledge system
app.post('/api/debug/test-knowledge', async (req, res) => {
    try {
        const { query } = req.body;
        
        if (!query) {
            return res.status(400).json({
                success: false,
                error: 'query is required'
            });
        }

        const healthCheck = await knowledgeRAG.healthCheck();
        const searchResult = await knowledgeRAG.searchKnowledge(query, { topK: 3 });
        
        let formattedResults = '';
        if (searchResult.success && searchResult.results.length > 0) {
            formattedResults = knowledgeFormatter.formatKnowledgeList(searchResult.results);
        }

        res.json({
            success: true,
            healthCheck,
            searchResult,
            formattedResults,
            timestamp: Date.now()
        });

    } catch (error) {
        logger.error('Error in knowledge test:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Test unified context
app.post('/api/debug/test-unified-context', async (req, res) => {
    try {
        const { query, includeProducts = true, includeKnowledge = true, customConfig } = req.body;
        
        if (!query) {
            return res.status(400).json({
                success: false,
                error: 'query is required'
            });
        }

        let products = [];
        let knowledgeResults = [];

        // ค้นหา products ถ้าต้องการ
        if (includeProducts) {
            products = await aiAssistant.getProducts(query, 'test-user');
        }

        // ค้นหา knowledge ถ้าต้องการ
        if (includeKnowledge && knowledgeRAG) {
            const searchResult = await knowledgeRAG.searchKnowledge(query, { topK: 3 });
            if (searchResult.success) {
                knowledgeResults = searchResult.results;
            }
        }

        // ทดสอบ unified context
        const testResult = await aiAssistant.testUnifiedContext(query, products, knowledgeResults);

        // ทดสอบ unified formatter โดยตรง
        let directFormatterTest = null;
        if (aiAssistant.unifiedContextFormatter) {
            try {
                directFormatterTest = await aiAssistant.unifiedContextFormatter.formatUnifiedContext({
                    query,
                    products,
                    knowledgeResults,
                    language: aiAssistant.configManager.currentLanguage,
                    customConfig
                });
            } catch (formatterError) {
                directFormatterTest = { error: formatterError.message };
            }
        }

        res.json({
            success: true,
            testResult,
            directFormatterTest: directFormatterTest ? {
                success: !directFormatterTest.error,
                result: directFormatterTest.error || directFormatterTest,
                length: directFormatterTest.error ? 0 : directFormatterTest.length
            } : null,
            input: {
                query,
                productsFound: products.length,
                knowledgeFound: knowledgeResults.length,
                customConfigProvided: !!customConfig
            },
            config: {
                unifiedFormatterEnabled: aiAssistant.configManager.unifiedFormatterConfig.enabled,
                knowledgeEnabled: aiAssistant.configManager.knowledgeConfig.enabled,
                currentLanguage: aiAssistant.configManager.currentLanguage
            },
            timestamp: Date.now()
        });

    } catch (error) {
        logger.error('Error testing unified context:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Test AI chat with knowledge integration
app.post('/api/debug/test-ai-chat-with-knowledge', async (req, res) => {
    try {
        const { query, useKnowledge = true, knowledgeOptions = {}, testMode = true } = req.body;
        
        if (!query) {
            return res.status(400).json({
                success: false,
                error: 'query is required'
            });
        }

        const userId = 'test-user-' + Date.now();
        
        // Test knowledge search first
        let knowledgeSearchResult = null;
        if (useKnowledge && knowledgeRAG) {
            knowledgeSearchResult = await knowledgeRAG.searchKnowledge(query, {
                topK: knowledgeOptions.topK || 3,
                scoreThreshold: knowledgeOptions.scoreThreshold || 0.75
            });
        }

        // Test AI chat with knowledge
        const chatResult = await aiAssistant.chatWithKnowledge(query, userId, {
            useKnowledge,
            knowledgeOptions,
            productOptions: { products: [] } // ไม่ใช้ products ในการทดสอบ
        });

        res.json({
            success: true,
            knowledgeSearchResult,
            chatResult,
            metadata: {
                userId,
                testMode,
                knowledgeEnabled: useKnowledge,
                knowledgeOptions,
                systemConfig: {
                    knowledgeRAGAvailable: !!knowledgeRAG,
                    knowledgeRAGInitialized: knowledgeRAG?.initialized || false,
                    unifiedFormatterEnabled: aiAssistant.configManager.unifiedFormatterConfig.enabled
                }
            },
            timestamp: Date.now()
        });

    } catch (error) {
        logger.error('Error testing AI chat with knowledge:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Language and formatter configuration test
app.get('/api/debug/test-language-config', async (req, res) => {
    try {
        const language = req.query.language || 'TH';
        
        const config = {
            supportedLanguages: aiAssistant.getSupportedLanguages(),
            currentLanguage: aiAssistant.configManager.currentLanguage,
            languageLockStatus: aiAssistant.getLanguageLockStatus(),
            templateConfig: aiAssistant.getTemplateConfig(language),
            unifiedFormatterConfig: aiAssistant.getUnifiedFormatterConfig(),
            knowledgeConfig: aiAssistant.getKnowledgeConfig(),
            languageDetectionConfig: aiAssistant.getLanguageDetectionConfig()
        };

        res.json({
            success: true,
            config,
            requestedLanguage: language,
            timestamp: Date.now()
        });

    } catch (error) {
        logger.error('Error testing language config:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

// Serve temporary images
app.get('/api/product-images/images/:filename', async (req, res) => {
 try {
    const { filename } = req.params;
     const tempDir = path.join(__dirname, 'temp_images');
     const filePath = path.join(tempDir, filename);
     
     const fileExists = await fs.access(filePath).then(() => true).catch(() => false);
     
     if (!fileExists) {
         return res.status(404).json({
             success: false,
             error: 'Image not found'
         });
     }
     
     const imageBuffer = await fs.readFile(filePath);
     const ext = path.extname(filename).toLowerCase();
     let contentType = 'application/octet-stream';
     
     switch (ext) {
         case '.png': contentType = 'image/png'; break;
         case '.jpg':
         case '.jpeg': contentType = 'image/jpeg'; break;
         case '.gif': contentType = 'image/gif'; break;
         case '.webp': contentType = 'image/webp'; break;
     }
     
     res.setHeader('Content-Type', contentType);
     res.setHeader('Content-Length', imageBuffer.length);
     res.setHeader('Cache-Control', 'public, max-age=86400');
     res.send(imageBuffer);
     
 } catch (error) {
     logger.error('Error serving image:', error);
     res.status(500).json({
         success: false,
         error: 'Internal server error'
     });
 }
});

// Webhook endpoint
app.post('/webhook', async (req, res) => {
 try {
     const events = req.body.events || [];
     
     await Promise.all(events.map(async (event) => {
         if (event.type === 'message') {
             await lineHandler.handleMessage(event);
         } else if (event.type === 'postback') {
             await keywordDetector.handlePostback({
                 data: event.postback.data,
                 userId: event.source.userId
             });
         }
     }));
     
     res.status(200).end();
 } catch (error) {
     logger.error('Webhook processing error:', error);
     res.status(500).json({ error: 'Internal server error' });
 }
});

// Socket.IO WebSocket configuration
io.on('connection', (socket) => {
 logger.info('WebSocket client connected', { socketId: socket.id });
 
 try {
     webSocketManager.handleSocketConnection(socket);
 } catch (error) {
     logger.error('Error in WebSocket Manager:', error);
 }
 
 // Authentication
 socket.on('authenticate', (data) => {
     try {
         const { token } = data;
         if (!token) {
             socket.emit('auth_error', { message: 'Token required' });
             return;
         }
         
         const decoded = authManager.verifyToken(token);
         if (!decoded) {
             socket.emit('auth_error', { message: 'Invalid token' });
             return;
         }
         
         socket.authenticated = true;
         socket.user = decoded;
         
         socket.emit('authenticated', {
             status: true,
             user: {
                 id: decoded.id,
                 username: decoded.username,
                 role: decoded.role
             }
         });
         
     } catch (error) {
         logger.error('Socket authentication error:', error);
         socket.emit('auth_error', { message: 'Authentication failed' });
     }
 });

 // Image Handler events
 socket.on('get_image_models', async () => {
     try {
         const models = await imageHandler.getAvailableModels();
         const currentModel = imageHandler.getCurrentModel();
         
         socket.emit('image_models_response', {
             models,
             currentModel: currentModel.currentModel,
             modelInfo: currentModel.modelInfo,
             timestamp: Date.now()
         });
     } catch (error) {
         socket.emit('error', { message: 'Error getting image models' });
     }
 });

 socket.on('set_image_model', async ({ modelName }) => {
     try {
         const result = await imageHandler.setModel(modelName);
         
         if (result.success) {
             socket.emit('image_model_changed', {
                 currentModel: result.currentModel,
                 modelInfo: result.modelInfo,
                 timestamp: Date.now()
             });
         } else {
             socket.emit('error', { 
                 message: `Failed to set model: ${result.error}`
             });
         }
     } catch (error) {
         socket.emit('error', { message: 'Error setting image model' });
     }
 });

 // Knowledge Management events
 socket.on('search_knowledge', async (data) => {
     try {
         const { query, options = {} } = data;
         const result = await knowledgeRAG.searchKnowledge(query, options);
         
         if (result.success && result.results.length > 0) {
             const formattedResults = knowledgeFormatter.formatKnowledgeList(result.results);
             result.formatted_results = formattedResults;
         }
         
         socket.emit('knowledge_search_response', {
             ...result,
             timestamp: Date.now()
         });
     } catch (error) {
         socket.emit('error', { message: 'Error searching knowledge' });
     }
 });

 socket.on('get_knowledge_stats', async () => {
     try {
         const stats = await knowledgeRAG.getStatistics();
         const categories = await knowledgeRAG.getCategories();
         
         socket.emit('knowledge_stats_response', {
             stats,
             categories,
             timestamp: Date.now()
         });
     } catch (error) {
         socket.emit('error', { message: 'Error getting knowledge statistics' });
     }
 });

 // Unified Formatter events
 socket.on('test_unified_formatter', async (data) => {
     try {
         const { query, products = [], knowledgeResults = [], customConfig } = data;
         
         const testResult = await aiAssistant.testUnifiedContext(query, products, knowledgeResults);
         
         socket.emit('unified_formatter_test_response', {
             ...testResult,
             customConfig,
             timestamp: Date.now()
         });
     } catch (error) {
         socket.emit('error', { message: 'Error testing unified formatter' });
     }
 });

 socket.on('get_unified_formatter_config', async () => {
     try {
         const config = aiAssistant.getUnifiedFormatterConfig();
         
         socket.emit('unified_formatter_config_response', {
             success: true,
             config,
             timestamp: Date.now()
         });
     } catch (error) {
         socket.emit('error', { message: 'Error getting unified formatter config' });
     }
 });

 socket.on('update_unified_formatter_config', async (data) => {
     try {
         const { config, language } = data;
         const success = await aiAssistant.updateUnifiedFormatterConfig(config, language);
         
         socket.emit('unified_formatter_config_updated', {
             success,
             message: success ? 'Configuration updated' : 'Failed to update configuration',
             timestamp: Date.now()
         });
     } catch (error) {
         socket.emit('error', { message: 'Error updating unified formatter config' });
     }
 });

 // Knowledge Config events
 socket.on('get_knowledge_config', async () => {
     try {
         const config = aiAssistant.getKnowledgeConfig();
         
         socket.emit('knowledge_config_response', {
             success: true,
             config,
             timestamp: Date.now()
         });
     } catch (error) {
         socket.emit('error', { message: 'Error getting knowledge config' });
     }
 });

 socket.on('update_knowledge_config', async (data) => {
     try {
         const { config, language } = data;
         const success = await aiAssistant.updateKnowledgeConfig(config, language);
         
         socket.emit('knowledge_config_updated', {
             success,
             message: success ? 'Configuration updated' : 'Failed to update configuration',
             timestamp: Date.now()
         });
     } catch (error) {
         socket.emit('error', { message: 'Error updating knowledge config' });
     }
 });

 // AI Chat with Knowledge events
 socket.on('chat_with_knowledge', async (data) => {
     try {
         const { query, userId, useKnowledge = true, knowledgeOptions = {}, productOptions = {} } = data;
         
         if (!query || !userId) {
             socket.emit('error', { message: 'Query and userId are required' });
             return;
         }

         const result = await aiAssistant.chatWithKnowledge(query, userId, {
             useKnowledge,
             knowledgeOptions,
             productOptions
         });
         
         socket.emit('chat_with_knowledge_response', {
             ...result,
             timestamp: Date.now()
         });
     } catch (error) {
         socket.emit('error', { message: 'Error in chat with knowledge' });
     }
 });

 // Configuration Management events
 socket.on('get_system_config', async (data) => {
     try {
         const { section = 'all' } = data || {};
         const response = await axios.get(`http://localhost:${process.env.PORT || 3000}/api/configuration/${section}`);
         
         socket.emit('system_config_response', {
             ...response.data,
             timestamp: Date.now()
         });
     } catch (error) {
         socket.emit('error', { message: 'Error getting system configuration' });
     }
 });

 socket.on('update_system_config', async (data) => {
     try {
         const { section, config } = data;
         const response = await axios.post(
             `http://localhost:${process.env.PORT || 3000}/api/configuration/${section}`,
             config,
             { headers: { 'Content-Type': 'application/json' } }
         );
         
         socket.emit('system_config_updated', {
             ...response.data,
             timestamp: Date.now()
         });
     } catch (error) {
         socket.emit('error', { message: 'Error updating system configuration' });
     }
 });
});

// Error handling
process.on('unhandledRejection', (reason, promise) => {
    logger.error('Unhandled Rejection', { reason, promise });
});

process.on('uncaughtException', (error) => {
    logger.error('Uncaught Exception', error);
    setTimeout(() => process.exit(1), 1000);
});

// 404 handler
app.use((req, res, next) => {
    if (req.path.startsWith('/api/') || req.path === '/webhook') {
        return res.status(404).json({
            success: false,
            error: 'API endpoint not found',
            path: req.path,
            method: req.method
        });
    }
    res.redirect('/');
});

// Static routes
const staticRoutes = {
    main: '/',
    login: '/login',
    userManagement: '/user-management',
    productImageManager: '/product-image-manager',
    keywordManager: '/keyword-manager',
    imageManager: '/image-manager',
    productManager: '/product-manager',
    knowledgeManager: '/knowledge-manager',
    unifiedFormatterManager: '/unified-formatter-manager',
    configurationManager: '/configuration-manager'
};

Object.entries(staticRoutes).forEach(([key, route]) => {
    let filename = 'index.html';

    if (key === 'productImageManager') {
        filename = 'product-image-manager.html';
    } else if (key === 'keywordManager') {
        filename = 'keyword-manager.html';
    } else if (key === 'imageManager') {
        filename = 'image-manager.html';
    } else if (key === 'knowledgeManager') {
        filename = 'knowledge-manager.html';
    } else if (key === 'unifiedFormatterManager') {
        filename = 'unified-formatter-manager.html';
    } else if (key === 'configurationManager') {
        filename = 'configuration-manager.html'; 
    }

    app.get(route, (req, res) => {
        res.sendFile(path.join(__dirname, 'public', filename));
    });
});

// Health check with comprehensive system status
app.get('/health', async (req, res) => {
    try {
        const healthChecks = {
            webSocket: webSocketManager ? 'running' : 'stopped',
            lineHandler: lineHandler ? 'running' : 'stopped',
            productImageSender: productImageSender ? 'running' : 'stopped',
            keywordDetector: keywordDetector ? 'running' : 'stopped',
            imageHandler: imageHandler ? 'running' : 'stopped',
            ragSystem: ragSystem ? 'available' : 'unavailable',
            productService: productService ? 'available' : 'unavailable',
            knowledgeRAG: knowledgeRAG ? (knowledgeRAG.initialized ? 'initialized' : 'not_initialized') : 'unavailable',
            knowledgeFormatter: knowledgeFormatter ? 'available' : 'unavailable',
            aiAssistant: aiAssistant ? (aiAssistant.initialized ? 'initialized' : 'not_initialized') : 'unavailable'
        };

        // Get comprehensive health status
        let aiAssistantHealth = null;
        if (aiAssistant && aiAssistant.initialized) {
            try {
                aiAssistantHealth = await aiAssistant.healthCheck();
            } catch (error) {
                logger.warn('AI Assistant health check failed:', error);
            }
        }

        // Get knowledge system health
        let knowledgeHealth = null;
        if (knowledgeRAG && knowledgeRAG.initialized) {
            try {
                knowledgeHealth = await knowledgeRAG.healthCheck();
            } catch (error) {
                logger.warn('Knowledge health check failed:', error);
            }
        }

        // Get language and formatter status
        let languageStatus = null;
        if (aiAssistant) {
            try {
                languageStatus = {
                    supportedLanguages: aiAssistant.getSupportedLanguages(),
                    lockStatus: aiAssistant.getLanguageLockStatus(),
                    detectionConfig: aiAssistant.getLanguageDetectionConfig(),
                    unifiedFormatterEnabled: aiAssistant.configManager?.unifiedFormatterConfig?.enabled || false,
                    knowledgeEnabled: aiAssistant.configManager?.knowledgeConfig?.enabled || false
                };
            } catch (error) {
                logger.warn('Language status check failed:', error);
            }
        }

        res.json({
            status: 'healthy',
            timestamp: Date.now(),
            services: healthChecks,
            aiAssistantHealth,
            knowledgeHealth,
            languageStatus,
            systemInfo: {
                uptime: process.uptime(),
                memory: process.memoryUsage(),
                nodeVersion: process.version,
                platform: process.platform
            }
        });
    } catch (error) {
        res.status(500).json({
            status: 'unhealthy',
            error: error.message,
            timestamp: Date.now()
        });
    }
});

// Enhanced WebSocket Manager
class EnhancedWebSocketManager extends WebSocketManager {
    constructor(io, logger, lineHandler, aiAssistant, chatHistory) {
        super(io, logger, lineHandler, aiAssistant, chatHistory);
        this.mainMessageSentTimestamps = new Map();
        this.keywordProcessingStatus = new Map();
    }

    async handleAIResponseReceived(userId, messageId, response) {
        try {
            const responseText = response?.response || '';
            
            if (!responseText) {
                this.logger.warn('Empty response text - cannot send');
                return;
            }

            // ส่งข้อความหลักทันที
            if (this.lineHandler) {
                await this.lineHandler.sendAIResponseDirectly(userId, responseText, response, null);
                this.mainMessageSentTimestamps.set(userId, Date.now());
                
                this.io.emit('ai_response_sent', {
                    userId: userId,
                    messageId: messageId,
                    responseLength: responseText.length,
                    timestamp: Date.now()
                });
            }

            // ส่งรูปหลังจาก 10 วินาที
            if (this.lineHandler?.productImageSender && responseText) {
                setTimeout(async () => {
                    try {
                        const imageResult = await this.lineHandler.productImageSender.processOutgoingMessage(userId, responseText);
                        
                        if (imageResult.processed && imageResult.imagesSent > 0) {
                            this.io.emit('product_images_sent_after_message', {
                                userId: userId,
                                imagesSent: imageResult.imagesSent,
                                timestamp: Date.now()
                            });
                        }
                    } catch (imageError) {
                        this.logger.error('Error processing images (delayed):', imageError);
                    }
                }, 10000);
            }

            // ประมวลผล keyword หลังจาก 15 วินาที
            if (this.lineHandler?.keywordDetector && responseText) {
                const keywordKey = `${userId}_${Date.now()}`;
                if (!this.keywordProcessingStatus.has(userId)) {
                    this.keywordProcessingStatus.set(userId, keywordKey);
                    
                    setTimeout(async () => {
                        try {
                            if (this.keywordProcessingStatus.get(userId) === keywordKey) {
                                await this.lineHandler.keywordDetector.processOutgoingMessage(userId, responseText);
                                this.keywordProcessingStatus.delete(userId);
                            }
                        } catch (keywordError) {
                            this.logger.error('Error processing keywords (delayed):', keywordError);
                            this.keywordProcessingStatus.delete(userId);
                        }
                    }, 15000);
                }
            }

        } catch (error) {
            this.logger.error('Error in Enhanced WebSocket handleAIResponseReceived:', error);
            throw error;
        }
    }

    cleanupMessageTimestamps() {
        const oneHourAgo = Date.now() - (60 * 60 * 1000);
        for (const [userId, timestamp] of this.mainMessageSentTimestamps.entries()) {
            if (timestamp < oneHourAgo) {
                this.mainMessageSentTimestamps.delete(userId);
            }
        }
        
        const fiveMinutesAgo = Date.now() - (5 * 60 * 1000);
        for (const [userId, keywordKey] of this.keywordProcessingStatus.entries()) {
            const keywordTimestamp = parseInt(keywordKey.split('_')[1]);
            if (keywordTimestamp < fiveMinutesAgo) {
                this.keywordProcessingStatus.delete(userId);
            }
        }
    }

    startAIProcessing(userId, messageId, userMessage) {
        try {
            this.io.emit('ai_processing_started', {
                userId: userId,
                messageId: messageId,
                status: 'AI processing started',
                timestamp: Date.now()
            });

            return true;
        } catch (error) {
            this.logger.error('Error starting AI processing:', error);
            return false;
        }
    }
}

// Replace WebSocketManager
const enhancedWebSocketManager = new EnhancedWebSocketManager(
    io,
    logger,
    lineHandler,
    aiAssistant,
    chatHistory
);

webSocketManager = enhancedWebSocketManager;
lineHandler.setWebSocketManager(webSocketManager);

// Application initialization
async function initializeServices() {
    try {
        const requiredDirs = [
            'logs', 'data', 'products', 'temp_images',
            'data/product_image_sender',
            'data/product_image_sender/user_send_history',
            'data/Stock',
            'data/Product',
            'data/product_histories',
            'data/knowledge',
            'uploads/images',
            'uploads/knowledge',
            'processed_files/images',
            'routes/data' // เพิ่มสำหรับ configuration
        ];

        for (const dir of requiredDirs) {
            await fs.mkdir(path.join(__dirname, dir), { recursive: true });
        }

        logger.info('📁 Required directories created/verified');

        await Promise.all([
            chatHistory.ensureDirectoryExists(),
            productManager.initialize?.() || Promise.resolve(),
            aiAssistant.initialize?.() || Promise.resolve()
        ]);

        await productImageSender.initialize();
        await imageHandler.initialize();
        await keywordDetector.loadConfiguration();
        await keywordDetector.loadCustomFlexMessage();

        // Initialize Knowledge Management System
        try {
            await knowledgeRAG.initialize();
            logger.info('✅ Knowledge RAG system initialized successfully');
        } catch (knowledgeError) {
            logger.error('❌ Knowledge RAG initialization failed:', knowledgeError);
            logger.warn('🔄 Continuing without Knowledge RAG system');
        }

        logger.info('✅ All services initialized successfully');

    } catch (error) {
        logger.error('❌ Initialization error:', error);
        process.exit(1);
    }
}

// Schedule daily cleanup
const scheduleDailyCleanup = () => {
    schedule.scheduleJob('0 2 * * *', async () => {
        try {
            const cleanupResult = await productImageSender.cleanup();
            logger.info('ProductImageSender cleanup completed', cleanupResult);
            
            await keywordDetector.saveStats();
            logger.info('KeywordDetector stats saved');

            const imageCleanup = imageHandler.cleanup();
            logger.info('ImageHandler cleanup completed', imageCleanup);

            // Knowledge system cleanup if available
            if (knowledgeRAG && knowledgeRAG.initialized) {
                try {
                    const knowledgeStats = await knowledgeRAG.getStatistics();
                    logger.info('Knowledge system daily statistics:', knowledgeStats);
                } catch (error) {
                    logger.warn('Knowledge system statistics collection failed:', error);
                }
            }

            // AI Assistant cleanup
            if (aiAssistant) {
                try {
                    aiAssistant.clearCache();
                    aiAssistant.clearLanguageDetectionCache();
                    logger.info('AI Assistant cache cleanup completed');
                } catch (error) {
                    logger.warn('AI Assistant cleanup failed:', error);
                }
            }
        } catch (error) {
            logger.error('Error during daily cleanup:', error);
        }
    });
};

// Graceful shutdown
process.on('SIGTERM', async () => {
    logger.info('SIGTERM received, starting graceful shutdown...');
    try {
        if (productImageSender?.cleanup) {
            await productImageSender.cleanup();
        }
        
        if (keywordDetector?.saveStats) {
            await keywordDetector.saveStats();
        }

        if (imageHandler?.cleanup) {
            imageHandler.cleanup();
        }

        if (aiAssistant?.clearCache) {
            aiAssistant.clearCache();
        }
        
        if (webSocketManager?.cleanupMessageTimestamps) {
            webSocketManager.cleanupMessageTimestamps();
        }
        
        server.close(() => {
            logger.info('Server closed gracefully');
            process.exit(0);
        });
    } catch (error) {
        logger.error('Error during shutdown:', error);
        process.exit(1);
    }
});

// Start the application
(async () => {
    try {
        await initializeServices();
        scheduleDailyCleanup();
        
        setInterval(() => {
            if (webSocketManager?.cleanupMessageTimestamps) {
                webSocketManager.cleanupMessageTimestamps();
            }
        }, 60 * 60 * 1000);

        setInterval(() => {
            if (imageHandler?.cleanup) {
                imageHandler.cleanup();
            }
        }, 30 * 60 * 1000);
        
        const PORT = process.env.PORT || 3000;
        server.listen(PORT, () => {
            logger.info(`🚀 Server running on http://localhost:${PORT}`);
            logger.info(`📷 Product Image Manager: http://localhost:${PORT}/product-image-manager`);
            logger.info(`🖼️ Image Manager: http://localhost:${PORT}/image-manager`);
            logger.info(`🔑 Keyword Manager: http://localhost:${PORT}/keyword-manager`);
            logger.info(`📚 Knowledge Manager: http://localhost:${PORT}/knowledge-manager`);
            logger.info(`🎛️ Unified Formatter Manager: http://localhost:${PORT}/unified-formatter-manager`);
            logger.info(`⚙️ Configuration Manager: http://localhost:${PORT}/configuration-manager`); // เพิ่ม log สำหรับ configuration manager
            logger.info('🔗 Service connections established');
            
            // Test connection on startup
            setTimeout(async () => {
                try {
                    const testMessage = "ทดสอบการเชื่อมต่อ https://hongthaipackaging.com/product/paper-glasses-4-oz/ ระบบ";
                    
                    if (productImageSender && typeof productImageSender.testUrlDetection === 'function') {
                        const imageTestResult = await productImageSender.testUrlDetection(testMessage);
                        logger.info('✅ Product image startup test completed', imageTestResult);
                    }

                    if (keywordDetector && typeof keywordDetector.processOutgoingMessage === 'function') {
                        const keywords = keywordDetector.getKeywords();
                        const containsKeyword = keywords.some(keyword => 
                            testMessage.toLowerCase().includes(keyword.toLowerCase())
                        );
                        logger.info('✅ Keyword detection startup test completed', {
                            containsKeyword,
                            keywordCount: keywords.length
                        });
                    }

                    if (imageHandler && imageHandler.initialized) {
                        const imageHealthCheck = await imageHandler.healthCheck();
                        logger.info('✅ Image handler startup test completed', {
                            status: imageHealthCheck.status,
                            currentModel: imageHandler.currentModel
                        });
                    }

                    // Test knowledge system
                    if (knowledgeRAG && knowledgeRAG.initialized) {
                        try {
                            const knowledgeHealth = await knowledgeRAG.healthCheck();
                            const knowledgeStats = await knowledgeRAG.getStatistics();
                            logger.info('✅ Knowledge system startup test completed', {
                                health: knowledgeHealth.status,
                                totalKnowledge: knowledgeStats.statistics?.total_knowledge || 0
                            });
                        } catch (error) {
                            logger.warn('⚠️ Knowledge system startup test failed:', error);
                        }
                    }

                    // Test AI Assistant with Knowledge RAG
                    if (aiAssistant && aiAssistant.initialized) {
                        try {
                            const aiHealth = await aiAssistant.healthCheck();
                            logger.info('✅ AI Assistant startup test completed', {
                                status: aiHealth.systemStatus,
                                modelConnection: aiHealth.modelConnection,
                                knowledgeRAGAvailable: aiHealth.knowledgeRAG?.available || false,
                                unifiedFormatterAvailable: aiHealth.unifiedFormatter?.available || false
                            });

                            // Test unified context formatting
                            if (aiAssistant.unifiedContextFormatter) {
                                const unifiedTest = await aiAssistant.testUnifiedContext("test query", [], []);
                                logger.info('✅ Unified context formatter test completed', {
                                    success: unifiedTest.success,
                                    contextLength: unifiedTest.stats?.contextLength || 0
                                });
                            }
                        } catch (error) {
                            logger.warn('⚠️ AI Assistant startup test failed:', error);
                        }
                    }

                } catch (error) {
                    logger.error('❌ Startup test failed:', error);
                }
            }, 5000);
        });
    } catch (error) {
        logger.error('❌ Application start error:', error);
        process.exit(1);
    }
})();

module.exports = { 
    app, 
    server, 
    io, 
    logger, 
    productImageSender, 
    keywordDetector,
    imageHandler,
    lineHandler, 
    webSocketManager,
    enhancedWebSocketManager,
    ragSystem,
    productService,
    knowledgeRAG,
    knowledgeFormatter,
    aiAssistant,
    chatHistory,
    productManager
};