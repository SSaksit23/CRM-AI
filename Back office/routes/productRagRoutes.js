const express = require('express');
const router = express.Router();
const { 
    upsertProducts, 
    answerQuestion, 
    answerStockQuestion, 
    checkPineconeStatus,
    clearNamespace,
    searchRelevantProducts 
} = require('../ragSystem');

// ===============================
// RAG SYSTEM ENDPOINTS
// ===============================

// 🤖 POST /api/rag/upsert - อัปโหลดข้อมูลสินค้าไปยัง Pinecone
router.post('/rag/upsert', async (req, res) => {
    try {
        console.log('🔄 Starting RAG upsert process...');
        
        const result = await upsertProducts();
        
        const message = result.errorCount > 0 ? 
            `อัปโหลดเสร็จสิ้น: สำเร็จ ${result.processedCount}/${result.totalProducts} รายการ (มีข้อผิดพลาด ${result.errorCount} รายการ)` :
            `อัปโหลดข้อมูลสินค้าไปยัง Pinecone สำเร็จทั้งหมด ${result.processedCount} รายการ`;
        
        res.json({
            success: true,
            message: message,
            data: result,
            recommendations: [
                'ข้อมูลสินค้าถูกอัปโหลดแล้ว สามารถใช้งานระบบถามตอบได้',
                'ใช้ POST /api/rag/ask สำหรับถามคำถามทั่วไป',
                'ใช้ POST /api/rag/ask-stock สำหรับถามเกี่ยวกับสต็อก',
                ...(result.errorCount > 0 ? ['ตรวจสอบ logs สำหรับรายการที่มีข้อผิดพลาด'] : [])
            ],
            timestamp: new Date().toISOString()
        });
    } catch (error) {
        console.error('❌ RAG upsert error:', error);
        res.status(500).json({
            success: false,
            message: 'เกิดข้อผิดพลาดในการอัปโหลดข้อมูล',
            error: error.message,
            troubleshooting: [  
                'ตรวจสอบการตั้งค่า PINECONE_API_KEY_RAG',
                'ตรวจสอบการตั้งค่า OPENAI_API_KEY_RAG',
                'ตรวจสอบการเชื่อมต่ออินเตอร์เน็ต',
                'ลองใช้ GET /api/rag/status เพื่อตรวจสอบสถานะ'
            ]
        });
    }
});

// 💭 POST /api/rag/ask - ถามคำถามเกี่ยวกับสินค้า
router.post('/rag/ask', async (req, res) => {
    try {
        const { 
            question, 
            maxProducts = 5, 
            includeContext = true, 
            filters = {},
            language = 'th'
        } = req.body;
        
        // Validation
        if (!question || question.trim().length === 0) {
            return res.status(400).json({
                success: false,
                message: 'กรุณาระบุคำถาม',
                examples: [
                    'มีกล่องเบอร์ G อยู่กี่ชิ้น?',
                    'แนะนำกล่องสำหรับส่งของเปราะบาง',
                    'กล่องใดบ้างที่มีราคาไม่เกิน 15 บาท?',
                    'สินค้าใหม่ที่น่าสนใจมีอะไรบ้าง?'
                ]
            });
        }
        
        if (question.length > 500) {
            return res.status(400).json({
                success: false,
                message: 'คำถามยาวเกินไป (สูงสุด 500 ตัวอักษร)'
            });
        }
        
        console.log(`💭 Processing question: "${question}"`);
        
        const result = await answerQuestion(question, {
            maxProducts: Math.min(maxProducts, 10), // จำกัดไม่เกิน 10
            includeContext,
            filters
        });
        
        res.json({
            success: result.success,
            question: question,
            data: result,
            usage: {
                productsAnalyzed: result.relevantProducts?.length || 0,
                maxProducts: maxProducts,
                hasContext: includeContext,
                appliedFilters: Object.keys(filters).length > 0
            },
            suggestions: result.success ? [
                'ลองถามคำถามที่เฉพาะเจาะจงมากขึ้น',
                'ใช้ POST /api/rag/ask-stock สำหรับคำถามเกี่ยวกับสต็อก',
                'ระบุ SKU หรือชื่อสินค้าที่ชัดเจน'
            ] : [
                'ลองปรับคำถามให้ชัดเจนขึ้น',
                'ตรวจสอบการสะกดคำ',
                'ใช้คำที่เกี่ยวข้องกับสินค้าหรือบรรจุภัณฑ์'
            ],
            timestamp: new Date().toISOString()
        });
        
    } catch (error) {
        console.error('❌ RAG ask error:', error);
        res.status(500).json({
            success: false,
            message: 'เกิดข้อผิดพลาดในการตอบคำถาม',
            error: error.message,
            troubleshooting: [
                'ตรวจสอบว่าได้อัปโหลดข้อมูลแล้ว (POST /api/rag/upsert)',
                'ตรวจสอบการตั้งค่า API keys',
                'ลองใช้คำถามที่ง่ายขึ้น'
            ]
        });
    }
});

// 📦 POST /api/rag/ask-stock - ถามคำถามเกี่ยวกับสต็อกโดยเฉพาะ
router.post('/rag/ask-stock', async (req, res) => {
    try {
        const { 
            question, 
            maxProducts = 8, 
            includeContext = true, 
            filters = {},
            alertLevel = 'all' // critical, warning, info, all
        } = req.body;
        
        // Validation
        if (!question || question.trim().length === 0) {
            return res.status(400).json({
                success: false,
                message: 'กรุณาระบุคำถามเกี่ยวกับสต็อก',
                examples: [
                    'สินค้าไหนที่สต็อกต่ำแต่ขายดี?',
                    'มีสินค้า dead stock อะไรบ้าง?',
                    'สินค้าไหนควรเติมสต็อกด่วน?',
                    'สินค้าฮิตในเดือนนี้คืออะไร?',
                    'หมวดหมู่ไหนขายดีที่สุด?'
                ]
            });
        }
        
        console.log(`📦 Processing stock question: "${question}"`);
        
        // เพิ่ม stock-specific filters
        const stockFilters = { ...filters };
        
        if (alertLevel === 'critical') {
            stockFilters.$or = [
                { isLowStock: { $eq: true }, isHotProduct: { $eq: true } },
                { stockQuantity: { $eq: 0 }, hasQualityInteractions: { $eq: true } }
            ];
        } else if (alertLevel === 'warning') {
            stockFilters.$or = [
                { isLowStock: { $eq: true } },
                { slowMoveLevel: { $in: ['slow-move', 'very-slow-move-1'] } }
            ];
        }
        
        const result = await answerStockQuestion(question, {
            maxProducts: Math.min(maxProducts, 15), // สำหรับสต็อกอนุญาตให้มากขึ้น
            includeContext,
            filters: stockFilters
        });
        
        res.json({
            success: result.success,
            question: question,
            data: result,
            stockAnalysis: {
                alertLevel: alertLevel,
                productsAnalyzed: result.relevantProducts?.length || 0,
                criticalIssues: result.relevantProducts?.filter(p => p.status?.isLowStock && p.status?.isHotProduct).length || 0,
                deadStockFound: result.relevantProducts?.filter(p => p.status?.isDeadStock).length || 0
            },
            recommendations: result.success ? [
                'สินค้าที่แสดงจัดลำดับตามความสำคัญ',
                'ตรวจสอบรายงานการแจ้งเตือนใน GET /api/stock-alert-report',
                'ใช้ POST /api/sync-stock เพื่ออัปเดตข้อมูลสต็อก'
            ] : [
                'ลองใช้คำถามที่เกี่ยวข้องกับสต็อกมากขึ้น',
                'ระบุชื่อสินค้าหรือหมวดหมู่ที่ชัดเจน'
            ],
            timestamp: new Date().toISOString()
        });
        
    } catch (error) {
        console.error('❌ RAG stock ask error:', error);
        res.status(500).json({
            success: false,
            message: 'เกิดข้อผิดพลาดในการตอบคำถามสต็อก',
            error: error.message
        });
    }
});

// 🔍 POST /api/rag/search - ค้นหาสินค้าด้วย vector similarity
router.post('/rag/search', async (req, res) => {
    try {
        const { 
            query,
            topK = 10,
            filters = {},
            includeMetadata = true 
        } = req.body;
        
        if (!query || query.trim().length === 0) {
            return res.status(400).json({
                success: false,
                message: 'กรุณาระบุคำค้นหา'
            });
        }
        
        console.log(`🔍 Vector search for: "${query}"`);
        
        const results = await searchRelevantProducts(query, {
            topK: Math.min(topK, 20),
            filter: filters,
            includeMetadata
        });
        
        res.json({
            success: true,
            query: query,
            data: {
                results: results,
                summary: {
                    totalFound: results.length,
                    topScore: results.length > 0 ? results[0].score : 0,
                    averageScore: results.length > 0 ? 
                        results.reduce((sum, r) => sum + r.score, 0) / results.length : 0
                }
            },
            searchOptions: {
                topK,
                filtersApplied: Object.keys(filters).length > 0,
                includeMetadata
            },
            timestamp: new Date().toISOString()
        });
        
    } catch (error) {
        console.error('❌ RAG search error:', error);
        res.status(500).json({
            success: false,
            message: 'เกิดข้อผิดพลาดในการค้นหา',
            error: error.message
        });
    }
});

// 🔍 GET /api/rag/status - ตรวจสอบสถานะระบบ RAG
router.get('/rag/status', async (req, res) => {
    try {
        console.log('🔍 Checking RAG system status...');
        
        const pineconeStatus = await checkPineconeStatus();
        
        // ตรวจสอบ API keys
        const apiKeysStatus = {
            openai: !!process.env.OPENAI_API_KEY_RAG,
            gemini: !!process.env.GEMINI_API_KEY_RAG,
            pinecone: !!process.env.PINECONE_API_KEY_RAG
        };
        
        const allKeysConfigured = Object.values(apiKeysStatus).every(status => status);
        
        res.json({
            success: pineconeStatus.success && allKeysConfigured,
            data: {
                pinecone: pineconeStatus,
                apiKeys: apiKeysStatus,
                system: {
                    nodeVersion: process.version,
                    environment: process.env.NODE_ENV || 'development',
                    uptime: process.uptime(),
                    memory: process.memoryUsage()
                },
                features: {
                    vectorSearch: pineconeStatus.success,
                    textEmbedding: apiKeysStatus.openai,
                    aiGeneration: apiKeysStatus.gemini,
                    ragSystem: pineconeStatus.success && allKeysConfigured
                }
            },
            healthCheck: {
                overall: pineconeStatus.success && allKeysConfigured ? 'healthy' : 'unhealthy',
                issues: [
                    ...(!apiKeysStatus.openai ? ['OpenAI API key not configured'] : []),
                    ...(!apiKeysStatus.gemini ? ['Gemini API key not configured'] : []),
                    ...(!apiKeysStatus.pinecone ? ['Pinecone API key not configured'] : []),
                    ...(!pineconeStatus.success ? ['Pinecone connection failed'] : [])
                ]
            },
            recommendations: [
                ...(allKeysConfigured ? [] : ['Configure missing API keys in .env file']),
                ...(pineconeStatus.success ? [] : ['Check Pinecone connection and API key']),
                ...(pineconeStatus.success && allKeysConfigured ? ['System ready - use POST /api/rag/upsert to upload data'] : [])
            ],
            timestamp: new Date().toISOString()
        });
        
    } catch (error) {
        console.error('❌ RAG status check error:', error);
        res.status(500).json({
            success: false,
            message: 'เกิดข้อผิดพลาดในการตรวจสอบสถานะ',
            error: error.message,
            healthCheck: {
                overall: 'error',
                issues: ['Unable to perform health check']
            }
        });
    }
});

// 🗑️ DELETE /api/rag/clear - ลบข้อมูลทั้งหมดใน Pinecone
router.delete('/rag/clear', async (req, res) => {
   try {
       const { confirm } = req.body;
       
       if (!confirm || confirm !== 'DELETE_ALL_DATA') {
           return res.status(400).json({
               success: false,
               message: 'กรุณายืนยันการลบข้อมูล',
               required: {
                   confirm: 'DELETE_ALL_DATA'
               },
               warning: 'การดำเนินการนี้จะลบข้อมูลทั้งหมดใน vector database และไม่สามารถกู้คืนได้'
           });
       }
       
       console.log('🗑️ Clearing all data from Pinecone...');
       
       const result = await clearNamespace();
       
       res.json({
           success: true,
           message: 'ลบข้อมูลใน Pinecone สำเร็จ',
           data: result,
           warning: 'ข้อมูลทั้งหมดถูกลบแล้ว ต้องใช้ POST /api/rag/upsert เพื่ออัปโหลดข้อมูลใหม่',
           nextSteps: [
               'ใช้ POST /api/rag/upsert เพื่ออัปโหลดข้อมูลใหม่',
               'ตรวจสอบสถานะด้วย GET /api/rag/status'
           ],
           timestamp: new Date().toISOString()
       });
       
   } catch (error) {
       console.error('❌ RAG clear error:', error);
       res.status(500).json({
           success: false,
           message: 'เกิดข้อผิดพลาดในการลบข้อมูล',
           error: error.message
       });
   }
});

// 📊 GET /api/rag/stats - สถิติการใช้งานระบบ RAG
router.get('/rag/stats', async (req, res) => {
   try {
       const pineconeStatus = await checkPineconeStatus();
       
       if (!pineconeStatus.success) {
           return res.status(503).json({
               success: false,
               message: 'ไม่สามารถเชื่อมต่อ Pinecone ได้'
           });
       }
       
       const stats = pineconeStatus.stats;
       
       res.json({
           success: true,
           data: {
               vectorDatabase: {
                   totalVectors: stats.totalVectorCount || 0,
                   dimensions: stats.dimension || 0,
                   indexFullness: stats.indexFullness || 0,
                   namespaces: stats.namespaces || {}
               },
               systemMetrics: {
                   memoryUsage: process.memoryUsage(),
                   uptime: process.uptime(),
                   nodeVersion: process.version
               },
               capabilities: {
                   maxVectorsPerQuery: 10000,
                   embeddingModel: 'text-embedding-3-large',
                   generationModel: 'gemini-2.5-pro',
                   maxQuestionLength: 500,
                   maxProductsPerResponse: 15
               }
           },
           recommendations: [
               stats.indexFullness > 0.8 ? 'Index กำลังเต็ม พิจารณาเพิ่มขนาดหรือลบข้อมูลเก่า' : null,
               stats.totalVectorCount === 0 ? 'ยังไม่มีข้อมูลใน vector database ใช้ POST /api/rag/upsert' : null,
               'ตรวจสอบประสิทธิภาพระบบเป็นประจำ'
           ].filter(Boolean),
           timestamp: new Date().toISOString()
       });
       
   } catch (error) {
       console.error('❌ RAG stats error:', error);
       res.status(500).json({
           success: false,
           message: 'เกิดข้อผิดพลาดในการดึงสถิติ',
           error: error.message
       });
   }
});

// 🧪 POST /api/rag/test - ทดสอบระบบ RAG
router.post('/rag/test', async (req, res) => {
   try {
       const testQuestions = [
           'มีกล่องเบอร์ G อยู่กี่ชิ้น?',
           'สินค้าไหนที่สต็อกต่ำ?',
           'แนะนำกล่องสำหรับส่งของเปราะบาง'
       ];
       
       const { question } = req.body;
       const questionToTest = question || testQuestions[Math.floor(Math.random() * testQuestions.length)];
       
       console.log(`🧪 Testing RAG with question: "${questionToTest}"`);
       
       const startTime = Date.now();
       
       try {
           const result = await answerQuestion(questionToTest, {
               maxProducts: 3,
               includeContext: true
           });
           
           const endTime = Date.now();
           const responseTime = endTime - startTime;
           
           res.json({
               success: true,
               test: {
                   question: questionToTest,
                   responseTime: `${responseTime}ms`,
                   result: result,
                   performance: {
                       fast: responseTime < 3000,
                       acceptable: responseTime < 10000,
                       slow: responseTime >= 10000
                   }
               },
               systemHealth: {
                   ragWorking: result.success,
                   responseTime: responseTime,
                   productsFound: result.relevantProducts?.length || 0
               },
               availableTestQuestions: testQuestions,
               timestamp: new Date().toISOString()
           });
           
       } catch (testError) {
           res.json({
               success: false,
               test: {
                   question: questionToTest,
                   error: testError.message,
                   responseTime: `${Date.now() - startTime}ms`
               },
               systemHealth: {
                   ragWorking: false,
                   issue: testError.message
               },
               troubleshooting: [
                   'ตรวจสอบ GET /api/rag/status',
                   'ตรวจสอบการตั้งค่า API keys',
                   'ลองใช้ POST /api/rag/upsert อีกครั้ง'
               ]
           });
       }
       
   } catch (error) {
       console.error('❌ RAG test error:', error);
       res.status(500).json({
           success: false,
           message: 'เกิดข้อผิดพลาดในการทดสอบระบบ',
           error: error.message
       });
   }
});

// 📚 GET /api/rag/help - คู่มือการใช้งาน
router.get('/rag/help', async (req, res) => {
   try {
       res.json({
           success: true,
           data: {
               overview: {
                   title: 'Hong Thai Packaging RAG System',
                   description: 'ระบบถามตอบอัจฉริยะเกี่ยวกับสินค้าและการจัดการสต็อก',
                   technology: {
                       vectorDatabase: 'Pinecone',
                       embedding: 'OpenAI text-embedding-3-large',
                       generation: 'Google Gemini 2.0 Flash'
                   }
               },
               quickStart: {
                   step1: 'ตั้งค่า API keys ใน .env file',
                   step2: 'ตรวจสอบสถานะ: GET /api/rag/status',
                   step3: 'อัปโหลดข้อมูล: POST /api/rag/upsert',
                   step4: 'ทดสอบระบบ: POST /api/rag/test',
                   step5: 'เริ่มถามคำถาม: POST /api/rag/ask'
               },
               endpoints: {
                   'POST /api/rag/upsert': {
                       description: 'อัปโหลดข้อมูลสินค้าไปยัง vector database',
                       usage: 'ใช้เมื่อมีข้อมูลสินค้าใหม่หรือต้องการอัปเดตข้อมูล'
                   },
                   'POST /api/rag/ask': {
                       description: 'ถามคำถามเกี่ยวกับสินค้าทั่วไป',
                       parameters: {
                           question: 'คำถามที่ต้องการถาม',
                           maxProducts: 'จำนวนสินค้าสูงสุดที่จะแสดงผล (default: 5)',
                           includeContext: 'รวมข้อมูลบริบทเพิ่มเติม (default: true)'
                       }
                   },
                   'POST /api/rag/ask-stock': {
                       description: 'ถามคำถามเกี่ยวกับสต็อกโดยเฉพาะ',
                       parameters: {
                           question: 'คำถามเกี่ยวกับสต็อก',
                           maxProducts: 'จำนวนสินค้าสูงสุด (default: 8)',
                           alertLevel: 'ระดับการแจ้งเตือน (critical/warning/info/all)'
                       }
                   },
                   'GET /api/rag/status': {
                       description: 'ตรวจสอบสถานะระบบ RAG',
                       usage: 'ใช้เพื่อตรวจสอบว่าระบบพร้อมใช้งานหรือไม่'
                   }
               },
               examples: {
                   productQuestions: [
                       'มีกล่องเบอร์ G สีน้ำตาลธรรมชาติอยู่กี่ชิ้น?',
                       'แนะนำกล่องสำหรับส่งของเปราะบาง',
                       'กล่องใดบ้างที่มีราคาไม่เกิน 15 บาท?',
                       'สินค้าในหมวดหมู่กล่องไปรษณีย์มีอะไรบ้าง?'
                   ],
                   stockQuestions: [
                       'สินค้าไหนที่สต็อกต่ำแต่ขายดี?',
                       'มีสินค้า dead stock อะไรบ้าง?',
                       'สินค้าไหนควรเติมสต็อกด่วน?',
                       'หมวดหมู่ไหนขายดีที่สุด?',
                       'สินค้าฮิตในเดือนนี้คืออะไร?'
                   ]
               },
               bestPractices: [
                   'ใช้คำถามที่ชัดเจนและเฉพาะเจาะจง',
                   'ระบุ SKU หรือชื่อสินค้าหากทราบ',
                   'ใช้ ask-stock endpoint สำหรับคำถามเกี่ยวกับการจัดการสต็อก',
                   'ตรวจสอบ relevanceScore ในผลลัพธ์เพื่อประเมินความถูกต้อง'
               ],
               troubleshooting: {
                   'ระบบตอบไม่ตรง': [
                       'ลองปรับคำถามให้ชัดเจนขึ้น',
                       'ตรวจสอบการสะกดคำ',
                       'ใช้คำที่เกี่ยวข้องกับบรรจุภัณฑ์'
                   ],
                   'ไม่พบข้อมูล': [
                       'ตรวจสอบว่าได้อัปโหลดข้อมูลแล้ว',
                       'ลองใช้คำค้นหาที่กว้างขึ้น',
                       'ตรวจสอบสถานะด้วย GET /api/rag/status'
                   ],
                   'ตอบช้า': [
                       'ลดจำนวน maxProducts',
                       'ตั้ง includeContext เป็น false',
                       'ตรวจสอบการเชื่อมต่ออินเตอร์เน็ต'
                   ]
               }
           },
           timestamp: new Date().toISOString()
       });
   } catch (error) {
       res.status(500).json({
           success: false,
           message: 'เกิดข้อผิดพลาดในการโหลดคู่มือ',
           error: error.message
       });
   }
});

module.exports = router;