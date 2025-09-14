const { Pinecone } = require('@pinecone-database/pinecone');
const OpenAI = require('openai');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { getAllProducts, getAllUserInteractions, analyzeProductData } = require('./product');

// กำหนดค่า API
const pinecone = new Pinecone({
   apiKey: process.env.PINECONE_API_KEY_RAG
});

const openai = new OpenAI({
   apiKey: process.env.OPENAI_API_KEY_RAG
});

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY_RAG);

const INDEX_NAME = 'tsss';
const NAMESPACE = 'products';

// ===============================
// ENHANCED SEARCH CONFIGURATION
// ===============================

const SEARCH_CONFIG = {
   MAX_RESULTS: 50,
   SIMILARITY_THRESHOLD: 0.1,
   KEYWORD_BOOST: 1.3,
   CATEGORY_BOOST: 1.15,
   SKU_BOOST: 1.5,
   HOT_PRODUCT_BOOST: 1.2,
   QUALITY_INTERACTION_BOOST: 1.1,
   RECENT_ACTIVITY_BOOST: 1.15,
   FAST_MOVING_BOOST: 1.1,
   BUSINESS_SCORE_MULTIPLIER: 0.01,
   // Error handling settings
   MAX_RETRIES: 3,
   RETRY_DELAY: 2000,
   QUERY_TIMEOUT: 30000,
   FALLBACK_ENABLED: true
};

// ===============================
// UTILITY FUNCTIONS
// ===============================

// ฟังก์ชันหน่วงเวลา
function delay(ms) {
   return new Promise(resolve => setTimeout(resolve, ms));
}

// ฟังก์ชันตรวจสอบ vector ว่าเป็น valid หรือไม่
function validateVector(vector) {
   if (!vector || !Array.isArray(vector)) {
       return false;
   }
   
   if (vector.length === 0) {
       return false;
   }
   
   // ตรวจสอบว่าไม่มี NaN, Infinity, null, undefined
   for (const value of vector) {
       if (typeof value !== 'number' || 
           isNaN(value) || 
           !isFinite(value) || 
           value === null || 
           value === undefined) {
           return false;
       }
   }
   
   return true;
}

// ฟังก์ชันทำความสะอาด query parameters
function sanitizeQueryParams(params) {
   const cleaned = { ...params };
   
   // ลบ properties ที่เป็น null, undefined หรือ empty
   Object.keys(cleaned).forEach(key => {
       if (cleaned[key] === null || cleaned[key] === undefined) {
           delete cleaned[key];
       } else if (typeof cleaned[key] === 'object' && Object.keys(cleaned[key]).length === 0) {
           delete cleaned[key];
       }
   });
   
   // จำกัด topK
   if (cleaned.topK) {
       cleaned.topK = Math.min(Math.max(1, cleaned.topK), 100);
   }
   
   return cleaned;
}

// ฟังก์ชันช่วยแปลงค่า null เป็นค่าเริ่มต้น
function sanitizeValue(value, defaultValue = 0, type = 'number') {
   if (value === null || value === undefined) {
       return defaultValue;
   }
   
   if (type === 'string') {
       return typeof value === 'string' ? value : String(value);
   } else if (type === 'number') {
       const num = typeof value === 'number' ? value : Number(value); 
       return isNaN(num) ? defaultValue : num;
   } else if (type === 'boolean') {
       return Boolean(value);
   }
   
   return value;
}

// ฟังก์ชันตรวจสอบและทำความสะอาด metadata
function cleanMetadata(metadata) {
   const cleaned = {};
   
   for (const [key, value] of Object.entries(metadata)) {
       if (value === null || value === undefined) {
           if (key.includes('Name') || key.includes('sku') || key.includes('category') || 
               key.includes('price') || key.includes('url') || key.includes('Text') ||
               key.includes('Level')) {
               cleaned[key] = '';
           } else if (key.startsWith('is') || key.startsWith('has') || key.includes('Activity')) {
               cleaned[key] = false;
           } else {
               cleaned[key] = 0;
           }
       } else if (typeof value === 'object' && !Array.isArray(value)) {
           if (value instanceof Set) {
               cleaned[key] = value.size;
           } else {
               cleaned[key] = JSON.stringify(value);
           }
       } else if (Array.isArray(value)) {
           cleaned[key] = value.length;
       } else if (typeof value === 'number') {
           if (isNaN(value) || !isFinite(value)) {
               cleaned[key] = 0;
           } else {
               cleaned[key] = Number(value);
           }
       } else {
           cleaned[key] = value;
       }
   }
   
   return cleaned;
}

// ===============================
// KEYWORD EXTRACTION
// ===============================

// สกัดคำสำคัญจากข้อความ
function extractKeywords(text) {
   if (!text || typeof text !== 'string') return [];
   
   const stopWords = new Set([
       'และ', 'หรือ', 'ที่', 'ใน', 'จาก', 'เป็น', 'มี', 'ได้', 'จะ', 'เพื่อ',
       'แล้ว', 'ยัง', 'กับ', 'เมื่อ', 'ซึ่ง', 'นี้', 'นั้น', 'อยู่', 'ขอ', 'อื่น',
       'เช่น', 'ทุก', 'ก็', 'ไม่', 'ใช่', 'ให้', 'ของ', 'ไป', 'มา', 'แต่', 'ตัว'
   ]);
   
   const words = text
       .toLowerCase()
       .match(/[ก-๙a-z0-9]+/g) || [];
   
   return words
       .filter(word => word.length > 1 && !stopWords.has(word))
       .slice(0, 20);
}

// สร้างข้อความสำหรับการค้นหาแบบคำสำคัญ
function createKeywordSearchText(product) {
   const keywords = [];
   
   if (product.product_name) keywords.push(product.product_name);
   if (product.sku) keywords.push(product.sku);
   if (product.category) keywords.push(product.category);
   if (product.short_description) keywords.push(product.short_description);
   
   if (product.isHotProduct) keywords.push('สินค้าฮิต', 'ยอดนิยม', 'ขายดี');
   if (product.isLowStock) keywords.push('สต็อกต่ำ', 'เหลือน้อย');
   if (product.isDeadStock) keywords.push('dead stock', 'สินค้าค้าง');
   if (product.hasQualityInteractions) keywords.push('คุณภาพสูง', 'ได้รับความสนใจ');
   if (product.recentActivity) keywords.push('เคลื่อนไหวล่าสุด', 'กิจกรรมล่าสุด');
   
   if (product.salesVelocity > 1) keywords.push('ขายดี', 'เคลื่อนไหวเร็ว');
   if (product.salesVelocity < 0.1) keywords.push('ขายช้า', 'เคลื่อนไหวช้า');
   
   return keywords.join(' ');
}

// ===============================
// EMBEDDING FUNCTIONS WITH ERROR HANDLING
// ===============================

// สร้าง embedding จาก text ด้วย OpenAI (พร้อม error handling)
async function createEmbedding(text, retries = SEARCH_CONFIG.MAX_RETRIES) {
   try {
       if (!text || text.trim().length === 0) {
           throw new Error('Text is empty or undefined');
       }

       const maxLength = 8000;
       const truncatedText = text.length > maxLength ? text.substring(0, maxLength) + '...' : text;

       const response = await openai.embeddings.create({
           model: "text-embedding-3-large",
           input: truncatedText,
           encoding_format: "float"
       });
       
       const embedding = response.data[0].embedding;
       
       // ตรวจสอบ embedding ที่ได้
       if (!validateVector(embedding)) {
           throw new Error('Invalid embedding generated');
       }
       
       return embedding;
   } catch (error) {
       console.error(`Error creating embedding (attempt ${SEARCH_CONFIG.MAX_RETRIES - retries + 1}):`, error.message);
       
       if (retries > 0 && (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT' || error.status >= 500)) {
           console.log(`Retrying embedding creation... (${retries} attempts left)`);
           await delay(SEARCH_CONFIG.RETRY_DELAY);
           return createEmbedding(text, retries - 1);
       }
       
       throw error;
   }
}

// สร้าง batch embeddings สำหรับประสิทธิภาพ
async function createBatchEmbeddings(texts) {
   try {
       if (!texts || texts.length === 0) {
           return [];
       }

       const maxLength = 8000;
       const batchSize = 100;
       const processedTexts = texts.map(text => 
           text && text.length > maxLength ? text.substring(0, maxLength) + '...' : text
       );

       const embeddings = [];
       
       for (let i = 0; i < processedTexts.length; i += batchSize) {
           const batch = processedTexts.slice(i, i + batchSize);
           
           try {
               const response = await openai.embeddings.create({
                   model: "text-embedding-3-large",
                   input: batch,
                   encoding_format: "float"
               });
               
               const batchEmbeddings = response.data.map(item => item.embedding);
               
               // ตรวจสอบ embeddings ที่ได้
               for (const embedding of batchEmbeddings) {
                   if (!validateVector(embedding)) {
                       throw new Error('Invalid embedding in batch');
                   }
               }
               
               embeddings.push(...batchEmbeddings);
           } catch (batchError) {
               console.error(`Error in batch ${i / batchSize + 1}:`, batchError.message);
               
               // ลองทำทีละรายการ
               for (const text of batch) {
                   try {
                       const embedding = await createEmbedding(text);
                       embeddings.push(embedding);
                   } catch (individualError) {
                       console.error('Failed to create individual embedding:', individualError.message);
                       // ใส่ null หรือ skip
                       embeddings.push(null);
                   }
               }
           }
           
           if (i + batchSize < processedTexts.length) {
               await delay(1000);
           }
       }

       return embeddings.filter(e => e !== null);
   } catch (error) {
       console.error('Error creating batch embeddings:', error);
       throw error;
   }
}

// ===============================
// PINECONE OPERATIONS WITH RETRY
// ===============================

// เริ่มต้น Pinecone index
async function initializePineconeIndex() {
   try {
       const index = pinecone.index(INDEX_NAME);
       console.log('✅ Connected to Pinecone index:', INDEX_NAME);
       return index;
   } catch (error) {
       console.error('❌ Error initializing Pinecone:', error);
       throw error;
   }
}

// ฟังก์ชัน query Pinecone พร้อม retry mechanism
async function queryPineconeWithRetry(index, queryParams, retries = SEARCH_CONFIG.MAX_RETRIES) {
   try {
       console.log(`🔍 Querying Pinecone with params:`, {
           vectorLength: queryParams.vector?.length,
           topK: queryParams.topK,
           hasFilter: !!queryParams.filter,
           includeMetadata: queryParams.includeMetadata
       });
       
       // สร้าง timeout promise
       const timeoutPromise = new Promise((_, reject) => {
           setTimeout(() => reject(new Error('Query timeout')), SEARCH_CONFIG.QUERY_TIMEOUT);
       });
       
       // ทำ query พร้อม timeout
       const queryPromise = index.namespace(NAMESPACE).query(queryParams);
       
       const result = await Promise.race([queryPromise, timeoutPromise]);
       
       console.log(`✅ Pinecone query successful, found ${result.matches?.length || 0} matches`);
       return result;
       
   } catch (error) {
       const attempt = SEARCH_CONFIG.MAX_RETRIES - retries + 1;
       console.error(`❌ Pinecone query error (attempt ${attempt}):`, error.message);
       
       // ตรวจสอบว่าควร retry หรือไม่
       const shouldRetry = retries > 0 && (
           error.message.includes('internal server error') ||
           error.message.includes('timeout') ||
           error.message.includes('ECONNRESET') ||
           error.message.includes('ETIMEDOUT') ||
           error.message.includes('network') ||
           error.status >= 500
       );
       
       if (shouldRetry) {
           const delay_ms = SEARCH_CONFIG.RETRY_DELAY * attempt; // เพิ่ม delay ตาม attempt
           console.log(`🔄 Retrying Pinecone query in ${delay_ms}ms... (${retries} attempts left)`);
           await delay(delay_ms);
           return queryPineconeWithRetry(index, queryParams, retries - 1);
       }
       
       throw error;
   }
}

// สร้างเอกสารสำหรับ indexing
function createProductDocument(product, interactions, analysis) {
  try {
      // ดึงข้อมูล stock
      const stockInfo = product.stock_data ? {
          currentStock: product.stock_data.current_stock || 0,
          lastMovement: product.stock_data.last_movement_date || '',
          movementHistory: product.stock_data.movement_history?.length || 0
      } : {
          currentStock: 0,
          lastMovement: '',
          movementHistory: 0
      };

      // ดึงข้อมูล interactions
      const interactionInfo = {
          totalInteractions: product.totalInteractions || 0,
          averageRelevance: product.averageRelevance || 0,
          userCount: product.userCount || 0
      };

      // ดึงข้อมูล movement analysis
      const movementInfo = product.movementAnalysis ? {
          salesVelocity: product.movementAnalysis.salesVelocity || 0,
          totalSold: product.movementAnalysis.totalSold || 0,
          recentActivity: product.movementAnalysis.recentActivity || false,
          daysSinceLastMovement: product.movementAnalysis.daysSinceLastMovement || 0,
          slowMoveLevel: product.movementAnalysis.ageAnalysis?.slowMoveLevel || 'unknown',
          movementFrequency: product.movementAnalysis.movementFrequency || 0,
          orderCompletions: product.movementAnalysis.orderCompletions || 0,
          averageOrderSize: product.movementAnalysis.averageOrderSize || 0
      } : {
          salesVelocity: 0,
          totalSold: 0,
          recentActivity: false,
          daysSinceLastMovement: 0,
          slowMoveLevel: 'unknown',
          movementFrequency: 0,
          orderCompletions: 0,
          averageOrderSize: 0
      };

      // สร้างข้อความรวมสำหรับ embedding
      const productKeywords = extractKeywords([
          product.product_name,
          product.sku,
          product.category,
          product.short_description
      ].join(' '));

      const businessKeywords = [];
      if ((product.hotScore || 0) > 50) businessKeywords.push('สินค้าฮิต', 'ยอดนิยม', 'ขายดี');
      if ((product.stock_quantity || 0) <= 10) businessKeywords.push('สต็อกต่ำ', 'เหลือน้อย');
      if (movementInfo.slowMoveLevel === 'dead-stock') businessKeywords.push('dead stock', 'สินค้าค้าง');
      if (interactionInfo.averageRelevance > 0.25) businessKeywords.push('คุณภาพสูง', 'ได้รับความสนใจ');
      if (movementInfo.recentActivity) businessKeywords.push('เคลื่อนไหวล่าสุด', 'กิจกรรมล่าสุด');

      const fullText = `
สินค้า: ${product.product_name || 'ไม่ระบุชื่อ'}
รหัสสินค้า SKU: ${product.sku || 'ไม่ระบุ'}
หมวดหมู่สินค้า: ${product.category || 'ไม่ระบุ'}
คำอธิบายสินค้า: ${product.short_description || 'ไม่มีคำอธิบาย'}
ราคาสินค้า: ${product.price || 'ไม่ระบุ'} บาท
จำนวนสต็อกคงเหลือ: ${product.stock_quantity || 0} ชิ้น

ข้อมูลสต็อกและการเคลื่อนไหว:
สต็อกปัจจุบันในคลัง: ${stockInfo.currentStock} ชิ้น
วันที่เคลื่อนไหวล่าสุด: ${stockInfo.lastMovement || 'ไม่ทราบ'}
ประวัติการเคลื่อนไหวสต็อก: ${stockInfo.movementHistory} รายการ

การวิเคราะห์การขายและประสิทธิภาพ:
ความเร็วในการขาย: ${movementInfo.salesVelocity.toFixed(2)} ชิ้นต่อวัน
ยอดขายรวมทั้งหมด: ${movementInfo.totalSold} ชิ้น
มีการเคลื่อนไหวล่าสุด: ${movementInfo.recentActivity ? 'มีกิจกรรม' : 'ไม่มีกิจกรรม'}
จำนวนวันตั้งแต่เคลื่อนไหวล่าสุด: ${movementInfo.daysSinceLastMovement} วัน
ระดับการเคลื่อนไหวสินค้า: ${movementInfo.slowMoveLevel}
ความถี่ในการเคลื่อนไหว: ${movementInfo.movementFrequency.toFixed(2)} ครั้งต่อวัน
จำนวนออเดอร์ที่เสร็จสิ้น: ${movementInfo.orderCompletions} ออเดอร์
ขนาดออเดอร์เฉลี่ย: ${movementInfo.averageOrderSize.toFixed(1)} ชิ้นต่อออเดอร์

การโต้ตอบและความสนใจของผู้ใช้:
จำนวนการโต้ตอบทั้งหมด: ${interactionInfo.totalInteractions} ครั้ง
ระดับความเกี่ยวข้องเฉลี่ย: ${(interactionInfo.averageRelevance * 100).toFixed(2)} เปอร์เซ็นต์
จำนวนผู้ใช้ที่แสดงความสนใจ: ${interactionInfo.userCount} คน

สถานะและคุณสมบัติพิเศษของสินค้า:
สินค้าฮิตยอดนิยม: ${(product.hotScore || 0) > 50 ? 'ใช่ เป็นสินค้าฮิต' : 'ไม่ใช่สินค้าฮิต'} (คะแนน: ${(product.hotScore || 0).toFixed(1)} จาก 100)
สถานะสต็อกต่ำ: ${(product.stock_quantity || 0) <= 10 ? 'ใช่ สต็อกเหลือน้อย' : 'ไม่ใช่ สต็อกเพียงพอ'}
สถานะ Dead Stock: ${movementInfo.slowMoveLevel === 'dead-stock' ? 'ใช่ เป็น Dead Stock' : 'ไม่ใช่ Dead Stock'}
มีการโต้ตอบคุณภาพสูง: ${interactionInfo.averageRelevance > 0.25 ? 'ใช่ ได้รับความสนใจสูง' : 'ไม่ใช่ ความสนใจต่ำ'}
มีข้อมูลสต็อกเก็บไว้: ${product.stock_data ? 'ใช่ มีข้อมูล' : 'ไม่ใช่ ไม่มีข้อมูล'}
มีประวัติการเคลื่อนไหวสต็อก: ${product.has_stock_history ? 'ใช่ มีประวัติ' : 'ไม่ใช่ ไม่มีประวัติ'}

คำสำคัญเพื่อการค้นหา: ${productKeywords.join(', ')}
คำสำคัญทางธุรกิจ: ${businessKeywords.join(', ')}
หมวดหมู่และประเภท: ${product.category || 'ไม่ระบุหมวดหมู่'} บรรจุภัณฑ์ กล่องกระดาษ ลูกฟูก Hong Thai Packaging
      `.trim();

      // สร้าง metadata ที่ครบถ้วน
      const metadata = {
          // Basic info
          productId: Number(product.id) || 0,
          productName: String(product.product_name || 'ไม่ระบุชื่อ'),
          sku: String(product.sku || ''),
          category: String(product.category || 'ไม่ระบุหมวดหมู่'),
          price: String(product.price || 'ไม่ระบุราคา'),
          stockQuantity: Number(product.stock_quantity) || 0,
          url: String(product.url || ''),
          
          // Stock info
          currentStock: Number(stockInfo.currentStock) || 0,
          lastMovement: String(stockInfo.lastMovement) || '',
          movementHistoryCount: Number(stockInfo.movementHistory) || 0,
          
          // Movement analysis
          salesVelocity: Number(movementInfo.salesVelocity) || 0,
          totalSold: Number(movementInfo.totalSold) || 0,
          recentActivity: Boolean(movementInfo.recentActivity),
          daysSinceLastMovement: Number(movementInfo.daysSinceLastMovement) || 0,
          slowMoveLevel: String(movementInfo.slowMoveLevel) || 'unknown',
          movementFrequency: Number(movementInfo.movementFrequency) || 0,
          orderCompletions: Number(movementInfo.orderCompletions) || 0,
          averageOrderSize: Number(movementInfo.averageOrderSize) || 0,
          
          // Interaction info
          totalInteractions: Number(interactionInfo.totalInteractions) || 0,
          averageRelevance: Number(interactionInfo.averageRelevance) || 0,
          userCount: Number(interactionInfo.userCount) || 0,
          
          // Hot Score and Business Metrics
          hotScore: Number(product.hotScore) || 0,
          businessScore: Number((product.hotScore || 0) + (movementInfo.salesVelocity * 10) + (interactionInfo.totalInteractions * 0.1)) || 0,
          
          // Status flags
          isHotProduct: Boolean((product.hotScore || 0) > 50),
          isLowStock: Boolean((product.stock_quantity || 0) <= 10),
          isDeadStock: Boolean(movementInfo.slowMoveLevel === 'dead-stock'),
          hasQualityInteractions: Boolean(interactionInfo.averageRelevance > 0.25),
          hasStoredStock: Boolean(product.stock_data),
          hasStockHistory: Boolean(product.has_stock_history),
          isFastMoving: Boolean(movementInfo.salesVelocity > 1),
          isSlowMoving: Boolean(movementInfo.salesVelocity < 0.1),
          
          // Search enhancement fields
          keywords: productKeywords.join(' '),
          businessKeywords: businessKeywords.join(' '),
          keywordSearchText: createKeywordSearchText(product),
          
          // Full text
          fullText: String(fullText)
      };

      return {
          id: `product_${product.id}`,
          values: null,
          metadata: metadata
      };

  } catch (error) {
      console.error(`Error creating document for product ${product.product_name}:`, error);
      throw error;
  }
}

// ===============================
// ENHANCED SEARCH FUNCTIONS WITH ERROR HANDLING
// ===============================

// คำนวณคะแนนการจัดอันดับใหม่
function calculateEnhancedScore(match, query) {
   let enhancedScore = match.score;
   const metadata = match.metadata;
   const queryLower = query.toLowerCase();
   
   // Keyword matching boost
   if (metadata.productName && metadata.productName.toLowerCase().includes(queryLower)) {
       enhancedScore *= SEARCH_CONFIG.KEYWORD_BOOST;
   }
   
   if (metadata.sku && metadata.sku.toLowerCase().includes(queryLower)) {
       enhancedScore *= SEARCH_CONFIG.SKU_BOOST;
   }
   
   if (metadata.category && metadata.category.toLowerCase().includes(queryLower)) {
       enhancedScore *= SEARCH_CONFIG.CATEGORY_BOOST;
   }
   
   if (metadata.keywords && extractKeywords(queryLower).some(keyword => 
       metadata.keywords.toLowerCase().includes(keyword))) {
       enhancedScore *= SEARCH_CONFIG.KEYWORD_BOOST;
   }
   
   // Business metrics boost
   if (metadata.isHotProduct) {
       enhancedScore *= SEARCH_CONFIG.HOT_PRODUCT_BOOST;
   }
   
   if (metadata.hasQualityInteractions) {
       enhancedScore *= SEARCH_CONFIG.QUALITY_INTERACTION_BOOST;
   }
   
   if (metadata.recentActivity) {
       enhancedScore *= SEARCH_CONFIG.RECENT_ACTIVITY_BOOST;
   }
   
   if (metadata.isFastMoving) {
       enhancedScore *= SEARCH_CONFIG.FAST_MOVING_BOOST;
   }
   
   // Sales velocity boost
   if (metadata.salesVelocity > 1) {
       enhancedScore *= (1 + (metadata.salesVelocity * 0.01));
   }
   
   // Interaction boost
   if (metadata.totalInteractions > 10) {
       enhancedScore *= (1 + (metadata.totalInteractions * 0.001));
   }
   
   // Business score boost
   if (metadata.businessScore > 0) {
       enhancedScore *= (1 + (metadata.businessScore * SEARCH_CONFIG.BUSINESS_SCORE_MULTIPLIER));
   }
   
   return Math.min(enhancedScore, 1.0);
}

// Fallback search function (ใช้เมื่อ Pinecone ล้มเหลว)
async function fallbackSearch(query, options = {}) {
   console.log('🔄 Using fallback search method...');
   
   try {
       // ดึงข้อมูลสินค้าทั้งหมดจากฐานข้อมูล
       const products = await getAllProducts();
       const interactions = await getAllUserInteractions();
       const analysis = analyzeProductData(products, interactions);
       
       const combinedProducts = analysis.combinedProducts;
       const queryLower = query.toLowerCase();
       const queryKeywords = extractKeywords(query);
       
       // ค้นหาแบบ simple text matching
       const matches = combinedProducts
           .map(product => {
               let score = 0;
               const searchableText = [
                   product.product_name,
                   product.sku,
                   product.category,
                   product.short_description
               ].join(' ').toLowerCase();
               
               // Exact match bonus
               if (searchableText.includes(queryLower)) {
                   score += 0.8;
               }
               
               // Keyword matching
               queryKeywords.forEach(keyword => {
                   if (searchableText.includes(keyword)) {
                       score += 0.2;
                   }
               });
               
               // SKU exact match
               if (product.sku && product.sku.toLowerCase() === queryLower) {
                   score += 1.0;
               }
               
               // Business boosts
               if ((product.hotScore || 0) > 50) score += 0.1;
               if (product.totalInteractions > 10) score += 0.05;
               if (product.movementAnalysis?.salesVelocity > 1) score += 0.05;
               
               return {
                   score: Math.min(score, 1.0),
                   productId: product.id,
                   productName: product.product_name,
                   sku: product.sku,
                   category: product.category,
                   stockQuantity: product.stock_quantity,
                   salesVelocity: product.movementAnalysis?.salesVelocity || 0,
                   totalSold: product.movementAnalysis?.totalSold || 0,
                   totalInteractions: product.totalInteractions || 0,
                   averageRelevance: product.averageRelevance || 0,
                   hotScore: product.hotScore || 0,
                   businessScore: (product.hotScore || 0) + ((product.movementAnalysis?.salesVelocity || 0) * 10),
                   isHotProduct: (product.hotScore || 0) > 50,
                   isLowStock: (product.stock_quantity || 0) <= 10,
                   isDeadStock: product.movementAnalysis?.ageAnalysis?.slowMoveLevel === 'dead-stock',
                   hasQualityInteractions: (product.averageRelevance || 0) > 0.25,
                   recentActivity: product.movementAnalysis?.recentActivity || false,
                   isFastMoving: (product.movementAnalysis?.salesVelocity || 0) > 1,
                   isSlowMoving: (product.movementAnalysis?.salesVelocity || 0) < 0.1,
                   keywords: extractKeywords([product.product_name, product.sku, product.category].join(' ')).join(' '),
                   businessKeywords: '',
                   fullText: `${product.product_name} ${product.sku} ${product.category} ${product.short_description}`,
                   metadata: {
                       productId: product.id,
                       productName: product.product_name,
                       sku: product.sku,
                       category: product.category,
                       price: product.price
                   }
               };
           })
           .filter(match => match.score > 0.1)
           .sort((a, b) => b.score - a.score)
           .slice(0, options.topK || SEARCH_CONFIG.MAX_RESULTS);
       
       console.log(`📋 Fallback search found ${matches.length} results`);
       return matches;
       
   } catch (error) {
       console.error('❌ Error in fallback search:', error);
       return [];
   }
}

// ค้นหาสินค้าที่เกี่ยวข้อง (Enhanced semantic search with error handling)
async function searchRelevantProducts(query, options = {}) {
  try {
      const {
          topK = SEARCH_CONFIG.MAX_RESULTS,
          filter = {},
          includeMetadata = true,
          useEnhancedRanking = true,
          diversityFactor = 0.3
      } = options;
      
      console.log(`🔍 Enhanced semantic search for: "${query}" (max: ${Math.min(topK, SEARCH_CONFIG.MAX_RESULTS)} results)`);
      
      if (!query || query.trim().length === 0) {
          throw new Error('Search query is empty');
      }
      
      let searchResults;
      
      try {
          // สร้าง embedding จาก query
          const queryEmbedding = await createEmbedding(query);
          
          if (!validateVector(queryEmbedding)) {
              throw new Error('Invalid query embedding generated');
          }
          
          const index = await initializePineconeIndex();
          
          // ขอข้อมูลมากกว่าที่ต้องการเพื่อให้มีตัวเลือกในการ re-rank
          const searchTopK = Math.min(topK * 2, 100);
          
          let queryParams = {
              vector: queryEmbedding,
              topK: searchTopK,
              includeMetadata: includeMetadata
          };
          
          // เพิ่ม filter เฉพาะเมื่อมีค่าจริงๆ
          if (filter && typeof filter === 'object' && Object.keys(filter).length > 0) {
              queryParams.filter = filter;
          }
          
          // ทำความสะอาด query parameters
          queryParams = sanitizeQueryParams(queryParams);
          
          // ค้นหาใน Pinecone พร้อม retry
          searchResults = await queryPineconeWithRetry(index, queryParams);
          
      } catch (pineconeError) {
          console.error('❌ Pinecone search failed:', pineconeError.message);
          
          if (SEARCH_CONFIG.FALLBACK_ENABLED) {
              console.log('🔄 Switching to fallback search...');
              return await fallbackSearch(query, options);
          } else {
              throw pineconeError;
          }
      }
      
      console.log(`📊 Found ${searchResults.matches.length} candidates from vector search`);
      
      let processedResults = searchResults.matches;
      
      // กรองตามเกณฑ์ similarity ขั้นต่ำ
      processedResults = processedResults.filter(match => 
          match.score >= SEARCH_CONFIG.SIMILARITY_THRESHOLD
      );
      
      // Enhanced ranking
      if (useEnhancedRanking) {
          console.log('🚀 Applying enhanced ranking...');
          
          processedResults = processedResults.map(match => ({
              ...match,
              originalScore: match.score,
              enhancedScore: calculateEnhancedScore(match, query)
          }));
          
          // จัดเรียงตาม enhanced score
          processedResults.sort((a, b) => b.enhancedScore - a.enhancedScore);
      }
      
      // Diversity injection - เพิ่มความหลากหลายของหมวดหมู่
      if (diversityFactor > 0 && processedResults.length > 5) {
          console.log('🎯 Applying diversity factor...');
          
          const categories = new Map();
          const diverseResults = [];
          const remainingResults = [];
          
          for (const result of processedResults) {
              const category = result.metadata.category || 'other';
              const categoryCount = categories.get(category) || 0;
              
              if (categoryCount < Math.ceil(topK * diversityFactor)) {
                  categories.set(category, categoryCount + 1);
                  diverseResults.push(result);
              } else {
                  remainingResults.push(result);
              }
          }
          
          // รวมผลลัพธ์
          processedResults = [...diverseResults, ...remainingResults];
      }
      
      // จำกัดจำนวนผลลัพธ์ตามที่ร้องขอ
      processedResults = processedResults.slice(0, Math.min(topK, SEARCH_CONFIG.MAX_RESULTS));
      
      console.log(`✅ Returning ${processedResults.length} enhanced results`);
      
      return processedResults.map(match => ({
          score: useEnhancedRanking ? match.enhancedScore : match.score,
          originalScore: match.originalScore || match.score,
          productId: match.metadata.productId,
          productName: match.metadata.productName,
          sku: match.metadata.sku,
          category: match.metadata.category,
          stockQuantity: match.metadata.stockQuantity,
          salesVelocity: match.metadata.salesVelocity,
          totalSold: match.metadata.totalSold,
          totalInteractions: match.metadata.totalInteractions,
          averageRelevance: match.metadata.averageRelevance,
          hotScore: match.metadata.hotScore,
          businessScore: match.metadata.businessScore,
          isHotProduct: match.metadata.isHotProduct,
          isLowStock: match.metadata.isLowStock,
          isDeadStock: match.metadata.isDeadStock,
          hasQualityInteractions: match.metadata.hasQualityInteractions,
          recentActivity: match.metadata.recentActivity,
          isFastMoving: match.metadata.isFastMoving,
          isSlowMoving: match.metadata.isSlowMoving,
          keywords: match.metadata.keywords,
          businessKeywords: match.metadata.businessKeywords,
          fullText: match.metadata.fullText,
          metadata: match.metadata
      }));
      
  } catch (error) {
      console.error('❌ Error in enhanced product search:', error);
      
      // Final fallback
      if (SEARCH_CONFIG.FALLBACK_ENABLED) {
          console.log('🔄 Using final fallback search...');
          try {
              return await fallbackSearch(query, options);
          } catch (fallbackError) {
              console.error('❌ Fallback search also failed:', fallbackError);
              return [];
          }
      }
      
      throw error;
  }
}

const AI_MODES = {
    QUICK: {
        name: 'quick',
        model: 'gemini-2.5-flash',
        description: 'โหมดตอบเร็ว - เหมาะสำหรับคำถามทั่วไป',
        maxTokens: 50000,
        temperature: 0.7
    },
    DEEP: {
        name: 'deep',
        model: 'gemini-2.5-pro',
        description: 'โหมดคิดลึก - เหมาะสำหรับคำถามซับซ้อน',
        maxTokens: 50000,
        temperature: 0.9
    },
    CREATIVE: {
        name: 'creative',
        model: 'gemini-1.5-pro',
        description: 'โหมดสร้างสรรค์ - เหมาะสำหรับงานสร้างสรรค์',
        maxTokens: 8192,
        temperature: 1.0
    }
};

// ===============================
// ENHANCED GEMINI CHAT FUNCTIONS
// ===============================

// สร้างคำตอบด้วย Gemini (รองรับ 50 รายการ)
async function generateResponseWithGemini(question, relevantProducts, context = {}, aiMode = 'QUICK') {
    try {
        console.log(`🤖 Generating response with Gemini in ${aiMode} mode for ${relevantProducts.length} products...`);
        
        // เลือกโมเดลตาม mode
        const modeConfig = AI_MODES[aiMode] || AI_MODES.QUICK;
        console.log(`📝 Using model: ${modeConfig.model} (${modeConfig.description})`);
        
        const model = genAI.getGenerativeModel({ 
            model: modeConfig.model,
            generationConfig: {
                maxOutputTokens: modeConfig.maxTokens,
                temperature: modeConfig.temperature,
            }
        });
        
        // จัดกลุ่มสินค้าตามหมวดหมู่
        const productsByCategory = new Map();
        relevantProducts.forEach(product => {
            const category = product.category || 'อื่นๆ';
            if (!productsByCategory.has(category)) {
                productsByCategory.set(category, []);
            }
            productsByCategory.get(category).push(product);
        });
        
        // สร้าง context แบบจัดกลุ่มตามหมวดหมู่ (จำกัดจำนวนตาม mode)
        let productsContext = '';
        let productCount = 0;
        const maxProducts = aiMode === 'QUICK' ? 20 : 50; // Quick mode แสดงแค่ 20 รายการ
        
        for (const [category, products] of productsByCategory) {
            if (productCount >= maxProducts) break;
            
            productsContext += `\n📦 หมวดหมู่: ${category}\n`;
            
            for (const product of products.slice(0, Math.min(10, maxProducts - productCount))) {
                productCount++;
                productsContext += `${productCount}. 📋 ${product.productName} (SKU: ${product.sku || 'ไม่ระบุ'})
   📊 ข้อมูลพื้นฐาน: สต็อก ${product.stockQuantity} ชิ้น | ราคา ${product.metadata?.price || 'ไม่ระบุ'}
   📈 ประสิทธิภาพการขาย: ความเร็ว ${product.salesVelocity.toFixed(2)} ชิ้น/วัน | ขายรวม ${product.totalSold} ชิ้น
   💥 การโต้ตอบ: ${product.totalInteractions} ครั้ง | ความเกี่ยวข้อง ${(product.averageRelevance * 100).toFixed(1)}%
   🔥 คะแนนความนิยม: ${product.hotScore.toFixed(1)}/100 | คะแนนธุรกิจ: ${(product.businessScore || 0).toFixed(1)}
   ⭐ สถานะ: ${[
       product.isHotProduct ? '🔥 สินค้าฮิต' : '',
       product.isLowStock ? '⚠️ สต็อกต่ำ' : '',
       product.isDeadStock ? '💀 Dead Stock' : '',
       product.hasQualityInteractions ? '⭐ คุณภาพสูง' : '',
       product.isFastMoving ? '🚀 เคลื่อนไหวเร็ว' : '',
       product.isSlowMoving ? '🐌 เคลื่อนไหวช้า' : ''
   ].filter(Boolean).join(' ')}
   🎯 คะแนนความเกี่ยวข้อง: ${(product.score * 100).toFixed(1)}%
`;
                
                // ใน Deep/Creative mode เพิ่มรายละเอียด
                if (aiMode !== 'QUICK') {
                    productsContext += `   📝 รายละเอียดย่อ: ${(product.fullText || '').substring(0, 200)}...\n`;
                }
            }
        }
        
        // สร้างสถิติรวม
        const stats = {
            totalProducts: relevantProducts.length,
            byCategory: Array.from(productsByCategory.entries()).map(([cat, prods]) => 
                `${cat}: ${prods.length} รายการ`
            ).join(', '),
            hotProducts: relevantProducts.filter(p => p.isHotProduct).length,
            lowStock: relevantProducts.filter(p => p.isLowStock).length,
            fastMoving: relevantProducts.filter(p => p.isFastMoving).length,
            qualityInteractions: relevantProducts.filter(p => p.hasQualityInteractions).length,
            averageScore: (relevantProducts.reduce((sum, p) => sum + p.score, 0) / relevantProducts.length * 100).toFixed(1),
            totalStock: relevantProducts.reduce((sum, p) => sum + (p.stockQuantity || 0), 0),
            totalSold: relevantProducts.reduce((sum, p) => sum + (p.totalSold || 0), 0)
        };
        
        // ปรับ prompt ตาม mode
        let promptInstructions = '';
        if (aiMode === 'QUICK') {
            promptInstructions = `
📝 หลักเกณฑ์การตอบคำถาม (โหมดตอบเร็ว):
1. ✅ ตอบคำถามอย่างกระชับ ตรงประเด็น ไม่เยิ่นเย้อ
2. 📊 ใช้ข้อมูลที่สำคัญที่สุดเท่านั้น
3. 🎯 เน้นตอบให้ได้คำตอบที่ชัดเจนและใช้ประโยชน์ได้ทันที
4. ⏱️ ใช้ประโยคสั้นๆ กระชับ
5. 📌 สรุปประเด็นสำคัญเป็นข้อๆ ถ้าจำเป็น`;
        } else if (aiMode === 'DEEP') {
            promptInstructions = `
📝 หลักเกณฑ์การตอบคำถาม (โหมดคิดลึก):
1. ✅ วิเคราะห์คำถามอย่างละเอียดและรอบด้าน
2. 📊 ใช้ข้อมูลทั้งหมดในการวิเคราะห์และให้คำแนะนำ
3. 🎯 อธิบายเหตุผลและที่มาของคำตอบอย่างชัดเจน
4. 💡 ให้คำแนะนำเชิงกลยุทธ์และมุมมองเชิงธุรกิจ
5. 📈 วิเคราะห์แนวโน้มและโอกาสทางธุรกิจ
6. 🔍 เปรียบเทียบข้อมูลและให้ข้อมูลเชิงลึก
7. 📋 จัดลำดับความสำคัญและให้แผนปฏิบัติการ`;
        } else { // CREATIVE
            promptInstructions = `
📝 หลักเกณฑ์การตอบคำถาม (โหมดสร้างสรรค์):
1. 🎨 ใช้ความคิดสร้างสรรค์ในการนำเสนอข้อมูล
2. 💡 เสนอไอเดียใหม่ๆ และมุมมองที่แตกต่าง
3. 🚀 คิดนอกกรอบและเสนอแนวทางที่เป็นนวัตกรรม
4. 🎯 สร้างเรื่องราวและการเชื่อมโยงที่น่าสนใจ
5. 🌟 ใช้การเปรียบเทียบและอุปมาที่เข้าใจง่าย
6. 📱 เสนอแนวทางการตลาดและโปรโมชั่นที่สร้างสรรค์
7. 🎭 ใช้ภาษาที่สนุกและดึงดูดความสนใจ`;
        }
        
        const prompt = `คุณเป็นผู้เชี่ยวชาญด้านการจัดการสต็อกและสินค้าของบริษัท Hong Thai Packaging ซึ่งเป็นผู้ผลิตกล่องกระดาษลูกฟูกและบรรจุภัณฑ์

⚙️ โหมดการทำงาน: ${modeConfig.description}

❓ คำถาม: ${question}

📊 สถิติผลการค้นหา:
- พบสินค้าทั้งหมด: ${stats.totalProducts} รายการ
- แบ่งตามหมวดหมู่: ${stats.byCategory}
- สินค้าฮิต: ${stats.hotProducts} รายการ
- สต็อกต่ำ: ${stats.lowStock} รายการ
- เคลื่อนไหวเร็ว: ${stats.fastMoving} รายการ
- มีการโต้ตอบคุณภาพ: ${stats.qualityInteractions} รายการ
- คะแนนความเกี่ยวข้องเฉลี่ย: ${stats.averageScore}%
- สต็อกรวม: ${stats.totalStock.toLocaleString()} ชิ้น
- ยอดขายรวม: ${stats.totalSold.toLocaleString()} ชิ้น

📦 ข้อมูลสินค้าที่เกี่ยวข้อง (แสดง ${Math.min(productCount, maxProducts)} รายการ):
${productsContext}

${promptInstructions}

กรุณาตอบคำถามตามหลักเกณฑ์ของโหมด ${modeConfig.name} โดยใช้ข้อมูลทั้งหมดที่มี:`;

        const result = await model.generateContent(prompt);
        const response = result.response;
        const answer = response.text();
        
        console.log(`✅ Response generated successfully in ${aiMode} mode`);
        
        return {
            answer: answer,
            mode: modeConfig.name,
            modelUsed: modeConfig.model,
            sources: relevantProducts.slice(0, aiMode === 'QUICK' ? 10 : 20).map(p => ({
                productName: p.productName,
                sku: p.sku,
                category: p.category,
                relevanceScore: (p.score * 100).toFixed(1) + '%',
                businessScore: (p.businessScore || 0).toFixed(1),
                status: [
                    p.isHotProduct ? 'ฮิต' : '',
                    p.isLowStock ? 'สต็อกต่ำ' : '',
                    p.isFastMoving ? 'เคลื่อนไหวเร็ว' : ''
                ].filter(Boolean).join(', ') || 'ปกติ'
            })),
            statistics: stats,
            context: {
                productsFound: relevantProducts.length,
                productsAnalyzed: Math.min(productCount, maxProducts),
                searchQuery: question,
                categoriesFound: productsByCategory.size,
                aiMode: modeConfig.name,
                responseTime: Date.now()
            }
        };
        
    } catch (error) {
        console.error(`❌ Error generating response with Gemini in ${aiMode} mode:`, error);
        throw error;
    }
}

// ===============================
// MAIN RAG FUNCTIONS
// ===============================

// ระบบ RAG หลัก
async function answerQuestion(question, options = {}) {
    try {
        const {
            maxProducts = SEARCH_CONFIG.MAX_RESULTS,
            includeContext = true,
            filters = {},
            useEnhancedRanking = true,
            aiMode = 'QUICK' // เพิ่ม default AI mode
        } = options;
        
        console.log(`💭 Processing question in ${aiMode} mode: "${question}" (max: ${maxProducts} products)`);
        
        if (!question || question.trim().length === 0) {
            return {
                success: false,
                message: 'กรุณาระบุคำถาม',
                answer: 'กรุณาพิมพ์คำถามที่คุณต้องการทราบ'
            };
        }
        
        // ทำความสะอาด filters
        const cleanFilters = {};
        if (filters && typeof filters === 'object') {
            Object.entries(filters).forEach(([key, value]) => {
                if (value !== null && value !== undefined && value !== '') {
                    cleanFilters[key] = value;
                }
            });
        }
        
        // ค้นหาสินค้าที่เกี่ยวข้อง
        const relevantProducts = await searchRelevantProducts(question, {
            topK: maxProducts,
            filter: Object.keys(cleanFilters).length > 0 ? cleanFilters : undefined,
            useEnhancedRanking: useEnhancedRanking,
            diversityFactor: 0.3
        });
        
        if (relevantProducts.length === 0) {
            return {
                success: false,
                message: 'ไม่พบสินค้าที่เกี่ยวข้องกับคำถามของคุณ',
                answer: 'ขออภัย ไม่พบข้อมูลสินค้าที่เกี่ยวข้องกับคำถามของคุณ\n\n💡 คำแนะนำ:\n• ลองใช้คำค้นหาที่ชัดเจนขึ้น\n• ระบุ SKU หรือชื่อสินค้าที่เฉพาะเจาะจง\n• ค้นหาตามหมวดหมู่สินค้า\n• ใช้คำที่เกี่ยวข้องกับบรรจุภัณฑ์',
                sources: [],
                suggestion: 'ลองถามเกี่ยวกับหมวดหมู่สินค้า, SKU, หรือชื่อสินค้าที่ชัดเจนขึ้น'
            };
        }
        
        // ดึงข้อมูลเพิ่มเติมสำหรับ context
        let additionalContext = {};
        if (includeContext) {
            try {
                const products = await getAllProducts();
                const interactions = await getAllUserInteractions();
                const analysis = analyzeProductData(products, interactions);
                
                additionalContext = {
                    totalProducts: products.length,
                    totalStock: products.reduce((sum, p) => sum + (p.stock_quantity || 0), 0),
                    hotProductsCount: analysis.hotProducts.length,
                    lowStockCount: analysis.stockLevels.low.length
                };
            } catch (contextError) {
                console.warn('⚠️ Could not load additional context:', contextError.message);
            }
        }
        
        // สร้างคำตอบด้วย Gemini ตาม mode ที่เลือก
        const response = await generateResponseWithGemini(question, relevantProducts, additionalContext, aiMode);
        
        return {
            success: true,
            answer: response.answer,
            sources: response.sources,
            statistics: response.statistics,
            aiMode: response.mode,
            modelUsed: response.modelUsed,
            relevantProducts: relevantProducts.map(p => ({
                name: p.productName,
                sku: p.sku,
                category: p.category,
                stock: p.stockQuantity,
                salesVelocity: p.salesVelocity,
                totalSold: p.totalSold,
                totalInteractions: p.totalInteractions,
                averageRelevance: p.averageRelevance,
                hotScore: p.hotScore,
                businessScore: p.businessScore,
                relevanceScore: (p.score * 100).toFixed(1) + '%',
                status: {
                    isHotProduct: p.isHotProduct,
                    isLowStock: p.isLowStock,
                    isDeadStock: p.isDeadStock,
                    hasQualityInteractions: p.hasQualityInteractions,
                    recentActivity: p.recentActivity,
                    isFastMoving: p.isFastMoving,
                    isSlowMoving: p.isSlowMoving
                }
            })),
            metadata: {
                searchTime: new Date().toISOString(),
                productsAnalyzed: relevantProducts.length,
                searchMethod: 'enhanced_semantic_with_fallback',
                hasAdditionalContext: Object.keys(additionalContext).length > 0,
                filtersApplied: Object.keys(cleanFilters).length > 0,
                maxProductsRequested: maxProducts,
                categoriesFound: response.context.categoriesFound,
                aiMode: response.mode
            }
        };
        
    } catch (error) {
        console.error(`❌ Error in RAG system with ${options.aiMode || 'QUICK'} mode:`, error);
        return {
            success: false,
            message: 'เกิดข้อผิดพลาดในระบบตอบคำถาม',
            error: error.message,
            answer: 'ขออภัย ขณะนี้ระบบมีปัญหาทางเทคนิค กรุณาลองใหม่อีกครั้งในภายหลัง หรือติดต่อผู้ดูแลระบบ\n\n🔧 รายละเอียดข้อผิดพลาด: ' + error.message
        };
    }
}


// ฟังก์ชันสำหรับคำถามเกี่ยวกับสต็อกโดยเฉพาะ
async function answerStockQuestion(question, options = {}) {
  try {
      console.log(`📦 Processing enhanced stock question: "${question}"`);
      
      // เพิ่ม filters เฉพาะสำหรับคำถามสต็อก
      let stockFilters = { ...options.filters };
      
      // ลบ filters ที่ว่างหรือไม่มีค่า
      Object.keys(stockFilters).forEach(key => {
          if (stockFilters[key] === null || stockFilters[key] === undefined || stockFilters[key] === '') {
              delete stockFilters[key];
          }
      });
      
      // เพิ่ม context สำหรับคำถามสต็อก
      const enhancedQuestion = `เกี่ยวกับการจัดการสต็อก การเคลื่อนไหวสินค้า และการวิเคราะห์คลังสินค้า: ${question}`;
      
      const enhancedOptions = {
          ...options,
          filters: Object.keys(stockFilters).length > 0 ? stockFilters : {},
          maxProducts: options.maxProducts || SEARCH_CONFIG.MAX_RESULTS,
          useEnhancedRanking: true
      };
      
      return await answerQuestion(enhancedQuestion, enhancedOptions);
      
  } catch (error) {
      console.error('❌ Error in enhanced stock question system:', error);
      throw error;
  }
}

// ===============================
// PRODUCT UPSERT FUNCTIONS
// ===============================

// อัปเดตข้อมูลสินค้าไปยัง Pinecone (พร้อม error handling)
async function upsertProducts() {
  try {
      console.log('🔄 Starting enhanced product upsert to Pinecone...');
      
      const products = await getAllProducts();
      const interactions = await getAllUserInteractions();
      const analysis = analyzeProductData(products, interactions);
      
      const combinedProducts = analysis.combinedProducts;
      
      if (combinedProducts.length === 0) {
          throw new Error('No products found to upsert');
      }

      console.log(`📋 Enhanced product data check:`);
      const sampleProduct = combinedProducts[0];
      console.log(`   Product: ${sampleProduct.product_name}`);
      console.log(`   Enhanced features ready: ${!!sampleProduct.hotScore}`);

      const index = await initializePineconeIndex();
      
      console.log(`📦 Processing ${combinedProducts.length} enhanced products...`);
      
      const batchSize = 3; // ลดขนาด batch เพื่อป้องกัน timeout
      let processedCount = 0;
      let errorCount = 0;
      const errors = [];
      
      for (let i = 0; i < combinedProducts.length; i += batchSize) {
          const batch = combinedProducts.slice(i, i + batchSize);
          const documents = [];
          
          console.log(`🔄 Processing enhanced batch ${Math.floor(i/batchSize) + 1}/${Math.ceil(combinedProducts.length/batchSize)}`);
          
          for (const product of batch) {
              try {
                  if (!product.id) {
                      console.warn(`⚠️ Skipping product without ID: ${product.product_name}`);
                      continue;
                  }

                  const doc = createProductDocument(product, interactions, analysis);
                  
                  if (!doc.metadata.fullText || doc.metadata.fullText.trim().length === 0) {
                      console.warn(`⚠️ Empty fullText for product: ${product.product_name}`);
                      doc.metadata.fullText = `สินค้า: ${product.product_name || 'ไม่ระบุ'} หมวดหมู่: ${product.category || 'ไม่ระบุ'}`;
                  }
                  
                  console.log(`🔧 Creating enhanced embedding for: ${product.product_name}`);
                  const embedding = await createEmbedding(doc.metadata.fullText);
                  
                  if (!validateVector(embedding)) {
                      throw new Error('Invalid embedding generated');
                  }

                  documents.push({
                      id: doc.id,
                      values: embedding,
                      metadata: doc.metadata
                  });
                  
                  processedCount++;
                  console.log(`✅ Enhanced processing ${processedCount}/${combinedProducts.length}: ${product.product_name}`);
                  
              } catch (productError) {
                  console.error(`❌ Error processing enhanced product ${product.product_name}:`, productError.message);
                  errorCount++;
                  errors.push({
                      product: product.product_name,
                      error: productError.message
                  });
              }
          }
          
          // Upsert batch พร้อม retry
          if (documents.length > 0) {
              try {
                  console.log(`📤 Upserting ${documents.length} enhanced documents...`);
                  
                  // ใช้ retry mechanism สำหรับ upsert
                  await retryUpsert(index, documents);
                  console.log(`✅ Successfully upserted enhanced batch ${Math.floor(i/batchSize) + 1} (${documents.length} items)`);
                  
              } catch (upsertError) {
                  console.error(`❌ Error upserting enhanced batch ${Math.floor(i/batchSize) + 1}:`, upsertError.message);
                  
                  console.log('🔄 Trying individual enhanced upserts...');
                  for (const doc of documents) {
                      try {
                          await retryUpsert(index, [doc]);
                          console.log(`✅ Individual enhanced upsert success: ${doc.id}`);
                      } catch (individualError) {
                          console.error(`❌ Individual enhanced upsert failed for ${doc.id}:`, individualError.message);
                          errorCount++;
                          errors.push({
                              product: doc.id,
                              error: individualError.message
                          });
                      }
                  }
              }
          }
          
          if (i + batchSize < combinedProducts.length) {
              console.log('⏳ Waiting before next enhanced batch...');
              await delay(3000); // เพิ่มเวลาหน่วง
          }
      }
      
      const successCount = processedCount - errorCount;
      console.log(`📊 Enhanced upsert completed: ${successCount} success, ${errorCount} errors out of ${combinedProducts.length} total`);
      
      if (errorCount > 0) {
          console.warn(`⚠️ ${errorCount} products failed to upload (enhanced):`);
          errors.forEach(err => {
              console.warn(`  - ${err.product}: ${err.error}`);
          });
      }
      
      return { 
          success: true, 
          processedCount: successCount,
          errorCount: errorCount,
          totalProducts: combinedProducts.length,
          errors: errors,
          enhanced: true
      };
      
  } catch (error) {
      console.error('❌ Error upserting enhanced products:', error);
      throw error;
  }
}

// ฟังก์ชัน retry สำหรับ upsert
async function retryUpsert(index, documents, retries = SEARCH_CONFIG.MAX_RETRIES) {
   try {
       await index.namespace(NAMESPACE).upsert(documents);
   } catch (error) {
       if (retries > 0 && (
           error.message.includes('internal server error') ||
           error.message.includes('timeout') ||
           error.status >= 500
       )) {
           const delay_ms = SEARCH_CONFIG.RETRY_DELAY * (SEARCH_CONFIG.MAX_RETRIES - retries + 1);
           console.log(`🔄 Retrying upsert in ${delay_ms}ms... (${retries} attempts left)`);
           await delay(delay_ms);
           return retryUpsert(index, documents, retries - 1);
       }
       throw error;
   }
}

// [Continue with remaining utility functions...]

// ===============================
// UTILITY FUNCTIONS
// ===============================

// ตรวจสอบสถานะ Pinecone
async function checkPineconeStatus() {
  try {
      const index = await initializePineconeIndex();
      const stats = await index.describeIndexStats();
      
      return {
          success: true,
          stats: stats,
          indexName: INDEX_NAME,
          namespace: NAMESPACE,
          enhanced: true
      };
  } catch (error) {
      console.error('❌ Error checking enhanced Pinecone status:', error);
      return {
          success: false,
          error: error.message
      };
  }
}

// ลบข้อมูลทั้งหมดใน namespace
async function clearNamespace() {
  try {
      const index = await initializePineconeIndex();
      await index.namespace(NAMESPACE).deleteAll();
      
      console.log('🗑️ Enhanced namespace cleared successfully');
      return { success: true };
  } catch (error) {
      console.error('❌ Error clearing enhanced namespace:', error);
      throw error;
  }
}

// ทดสอบระบบ RAG
async function testRAGSystem(customQuestion = null) {
  try {
      const testQuestions = [
          'มีกล่องเบอร์ G อยู่กี่ชิ้น?',
          'สินค้าไหนที่สต็อกต่ำ?',
          'แนะนำกล่องสำหรับส่งของเปราะบาง',
          'สินค้าฮิตในเดือนนี้คืออะไร?',
          'สินค้าที่เคลื่อนไหวเร็วที่สุด 10 อันดับแรก',
          'Dead Stock ที่ควรจัดการ'
      ];
      
      const questionToTest = customQuestion || testQuestions[Math.floor(Math.random() * testQuestions.length)];
      
      console.log(`🧪 Testing enhanced RAG system with question: "${questionToTest}"`);
      
      const startTime = Date.now();
      
      // ทดสอบการค้นหาแบบ enhanced
      const searchResults = await searchRelevantProducts(questionToTest, { 
          topK: 10,
          useEnhancedRanking: true
      });
      const searchTime = Date.now() - startTime;
      
      // ทดสอบการตอบคำถาม
      const answerResult = await answerQuestion(questionToTest, { 
          maxProducts: 10,
          useEnhancedRanking: true
      });
      const totalTime = Date.now() - startTime;
      
      return {
          success: true,
          question: questionToTest,
          enhanced: true,
          searchResults: {
              count: searchResults.length,
              time: searchTime,
              topProduct: searchResults.length > 0 ? {
                  name: searchResults[0].productName,
                  sku: searchResults[0].sku,
                  score: searchResults[0].score,
                  businessScore: searchResults[0].businessScore
              } : null
          },
          answerResult: {
              success: answerResult.success,
              hasAnswer: !!answerResult.answer,
              productsFound: answerResult.relevantProducts?.length || 0,
              statistics: answerResult.statistics,
              time: totalTime
          },
          performance: {
              searchTime: `${searchTime}ms`,
              totalTime: `${totalTime}ms`,
              rating: totalTime < 10000 ? 'fast' : totalTime < 20000 ? 'acceptable' : 'slow'
          }
      };
      
  } catch (error) {
      console.error('❌ Error testing enhanced RAG system:', error);
      return {
          success: false,
          error: error.message,
          question: customQuestion,
          enhanced: true
      };
  }
}

// ดึงสถิติการใช้งาน
async function getRAGStatistics() {
  try {
      const pineconeStatus = await checkPineconeStatus();
      
      if (!pineconeStatus.success) {
          throw new Error('Cannot connect to Pinecone');
      }
      
      const stats = pineconeStatus.stats;
      const products = await getAllProducts();
      const interactions = await getAllUserInteractions();
      const analysis = analyzeProductData(products, interactions);
      
      return {
          success: true,
          enhanced: true,
          vectorDatabase: {
              totalVectors: stats.totalVectorCount || 0,
              dimensions: stats.dimension || 0,
              indexFullness: stats.indexFullness || 0,
              namespaces: stats.namespaces || {}
          },
          products: {
              totalProducts: products.length,
              withSKU: products.filter(p => p.sku).length,
              withStock: products.filter(p => p.stock_quantity > 0).length,
              withStoredData: products.filter(p => p.stock_data).length,
              hotProducts: analysis.hotProducts.length,
              qualityInteractions: analysis.qualityInteractions.length
          },
          dataQuality: {
              averageRelevance: analysis.matchingStats.averageRelevanceOverall,
              totalInteractions: analysis.totalInteractions,
              averageSalesVelocity: analysis.matchingStats.averageSalesVelocity,
              productsWithMovementHistory: analysis.matchingStats.productsWithMovementHistory,
              productsWithRecentActivity: analysis.matchingStats.productsWithRecentMovement
          },
          searchConfig: {
              maxResults: SEARCH_CONFIG.MAX_RESULTS,
              similarityThreshold: SEARCH_CONFIG.SIMILARITY_THRESHOLD,
              maxRetries: SEARCH_CONFIG.MAX_RETRIES,
              retryDelay: SEARCH_CONFIG.RETRY_DELAY,
              queryTimeout: SEARCH_CONFIG.QUERY_TIMEOUT,
              fallbackEnabled: SEARCH_CONFIG.FALLBACK_ENABLED
          },
          system: {
              nodeVersion: process.version,
              memoryUsage: process.memoryUsage(),
              uptime: process.uptime()
          },
          lastUpdated: new Date().toISOString()
      };
      
  } catch (error) {
      console.error('❌ Error getting enhanced RAG statistics:', error);
      return {
          success: false,
          error: error.message,
          enhanced: true
      };
  }
}

// อัปเดตข้อมูลสินค้าเดี่ยว
async function upsertSingleProduct(productId) {
  try {
      console.log(`🔄 Enhanced upserting single product: ${productId}`);
      
      const products = await getAllProducts();
      const interactions = await getAllUserInteractions();
      const analysis = analyzeProductData(products, interactions);
      
      const product = analysis.combinedProducts.find(p => p.id == productId);
      
      if (!product) {
          throw new Error(`Product with ID ${productId} not found`);
      }
      
      const doc = createProductDocument(product, interactions, analysis);
      const embedding = await createEmbedding(doc.metadata.fullText);
      
      if (!validateVector(embedding)) {
          throw new Error('Invalid embedding generated for product');
      }
      
      const index = await initializePineconeIndex();
      
      await retryUpsert(index, [{
          id: doc.id,
          values: embedding,
          metadata: doc.metadata
      }]);
      
      console.log(`✅ Successfully upserted enhanced product: ${product.product_name}`);
      
      return {
          success: true,
          productId: productId,
          productName: product.product_name,
          enhanced: true,
          metadata: {
              salesVelocity: doc.metadata.salesVelocity,
              totalSold: doc.metadata.totalSold,
              totalInteractions: doc.metadata.totalInteractions,
              hotScore: doc.metadata.hotScore,
              businessScore: doc.metadata.businessScore,
              keywords: doc.metadata.keywords
          }
      };
      
  } catch (error) {
      console.error(`❌ Error upserting enhanced single product ${productId}:`, error);
      throw error;
  }
}

// ค้นหาสินค้าโดย ID
async function searchProductById(productId) {
  try {
      const index = await initializePineconeIndex();
      
      const result = await index.namespace(NAMESPACE).fetch([`product_${productId}`]);
      
      if (result.vectors && result.vectors[`product_${productId}`]) {
          const vectorData = result.vectors[`product_${productId}`];
          return {
              success: true,
              enhanced: true,
              product: {
                  id: vectorData.id,
                  metadata: vectorData.metadata,
                  summary: {
                      name: vectorData.metadata.productName,
                      sku: vectorData.metadata.sku,
                      salesVelocity: vectorData.metadata.salesVelocity,
                      totalSold: vectorData.metadata.totalSold,
                      totalInteractions: vectorData.metadata.totalInteractions,
                      hotScore: vectorData.metadata.hotScore,
                      businessScore: vectorData.metadata.businessScore,
                      keywords: vectorData.metadata.keywords
                  }
              }
          };
      } else {
          return {
              success: false,
              message: 'Product not found in enhanced vector database'
          };
      }
      
  } catch (error) {
      console.error(`❌ Error searching enhanced product by ID ${productId}:`, error);
      return {
          success: false,
          error: error.message
      };
  }
}

// ลบสินค้าเดี่ยว
async function deleteSingleProduct(productId) {
  try {
      const index = await initializePineconeIndex();
      
      await index.namespace(NAMESPACE).deleteOne(`product_${productId}`);
      
      console.log(`🗑️ Successfully deleted enhanced product: ${productId}`);
      
      return {
          success: true,
          productId: productId,
          enhanced: true
      };
      
  } catch (error) {
      console.error(`❌ Error deleting enhanced product ${productId}:`, error);
      throw error;
  }
}

// สร้างรายงานสุขภาพระบบ
async function generateHealthReport() {
  try {
      console.log('🏥 Generating enhanced RAG system health report...');
      
      const [pineconeStatus, products, interactions, ragStats] = await Promise.allSettled([
          checkPineconeStatus(),
          getAllProducts(),
          getAllUserInteractions(),
          getRAGStatistics()
      ]);
      
      const report = {
          timestamp: new Date().toISOString(),
          enhanced: true,
          overall: 'healthy',
          issues: [],
          recommendations: [],
          components: {
              pinecone: {
                  status: pineconeStatus.status === 'fulfilled' && pineconeStatus.value.success ? 'healthy' : 'unhealthy',
                  details: pineconeStatus.status === 'fulfilled' ? pineconeStatus.value : { error: pineconeStatus.reason }
              },
              products: {
                  status: products.status === 'fulfilled' && products.value.length > 0 ? 'healthy' : 'warning',
                  count: products.status === 'fulfilled' ? products.value.length : 0,
                  details: products.status === 'rejected' ? { error: products.reason } : null
              },
              interactions: {
                  status: interactions.status === 'fulfilled' ? 'healthy' : 'warning',
                  count: interactions.status === 'fulfilled' ? Object.keys(interactions.value).length : 0,
                  details: interactions.status === 'rejected' ? { error: interactions.reason } : null
              },
              apiKeys: {
                  openai: !!process.env.OPENAI_API_KEY_RAG,
                  gemini: !!process.env.GEMINI_API_KEY_RAG,
                  pinecone: !!process.env.PINECONE_API_KEY_RAG
              },
              enhancedFeatures: {
                  enhancedRanking: true,
                  keywordExtraction: true,
                  businessScoring: true,
                  diversityFactor: true,
                  errorHandling: true,
                  retryMechanism: true,
                  fallbackSearch: SEARCH_CONFIG.FALLBACK_ENABLED,
                  maxResults: SEARCH_CONFIG.MAX_RESULTS
              }
          },
          dataQuality: {
              vectorsInDb: pineconeStatus.status === 'fulfilled' ? pineconeStatus.value.stats?.totalVectorCount || 0 : 0,
              expectedVectors: products.status === 'fulfilled' ? products.value.length : 0,
              syncStatus: 'unknown'
          }
      };
      
      // Calculate sync status
      if (report.dataQuality.vectorsInDb === report.dataQuality.expectedVectors && report.dataQuality.expectedVectors > 0) {
          report.dataQuality.syncStatus = 'synced';
      } else if (report.dataQuality.vectorsInDb < report.dataQuality.expectedVectors) {
          report.dataQuality.syncStatus = 'needs_sync';
      } else if (report.dataQuality.vectorsInDb > report.dataQuality.expectedVectors) {
          report.dataQuality.syncStatus = 'over_synced';
      }
      
      // Check for issues
      if (report.components.pinecone.status !== 'healthy') {
          report.overall = 'unhealthy';
          report.issues.push('Enhanced Pinecone connection failed');
          report.recommendations.push('Check Pinecone API key and network connectivity');
      }
      
      if (!report.components.apiKeys.openai) {
          report.overall = 'unhealthy';
          report.issues.push('OpenAI API key missing (required for enhanced embeddings)');
          report.recommendations.push('Set OPENAI_API_KEY_RAG in environment variables');
      }
      
      if (!report.components.apiKeys.gemini) {
          report.overall = 'unhealthy';
          report.issues.push('Gemini API key missing (required for enhanced responses)');
          report.recommendations.push('Set GEMINI_API_KEY_RAG in environment variables');
      }
      
      if (report.components.products.count === 0) {
          report.overall = report.overall === 'unhealthy' ? 'unhealthy' : 'warning';
          report.issues.push('No products found for enhanced processing');
          report.recommendations.push('Check product data files');
      }
      
      if (report.dataQuality.syncStatus === 'needs_sync') {
          report.overall = report.overall === 'unhealthy' ? 'unhealthy' : 'warning';
          report.issues.push(`Enhanced vector database out of sync: ${report.dataQuality.vectorsInDb}/${report.dataQuality.expectedVectors} products`);
          report.recommendations.push('Run POST /api/rag/upsert to sync enhanced vector database');
      }
      
      return report;
      
  } catch (error) {
      console.error('❌ Error generating enhanced health report:', error);
      return {
          timestamp: new Date().toISOString(),
          enhanced: true,
          overall: 'error',
          error: error.message,
          issues: ['Failed to generate enhanced health report'],
          recommendations: ['Check system logs and try again']
      };
  }
}

// ฟังก์ชันทดสอบข้อมูลที่สร้างใน metadata
async function debugProductMetadata(productId) {
  try {
      const products = await getAllProducts();
      const interactions = await getAllUserInteractions();
      const analysis = analyzeProductData(products, interactions);
      
      const product = analysis.combinedProducts.find(p => p.id == productId);
      if (!product) {
          throw new Error(`Product ${productId} not found`);
      }
      
      const doc = createProductDocument(product, interactions, analysis);
      
      console.log(`\n=== Enhanced Debug Product Metadata for ${product.product_name} ===`);
      console.log(`Enhanced Features:`);
      console.log(`- Business Score: ${doc.metadata.businessScore}`);
      console.log(`- Keywords: ${doc.metadata.keywords}`);
      console.log(`- Business Keywords: ${doc.metadata.businessKeywords}`);
      console.log(`- Keyword Search Text: ${doc.metadata.keywordSearchText}`);
      console.log(`- Fast Moving: ${doc.metadata.isFastMoving}`);
      console.log(`- Slow Moving: ${doc.metadata.isSlowMoving}`);
      
      return {
          success: true,
          enhanced: true,
          productId: productId,
          originalData: {
              totalInteractions: product.totalInteractions,
              averageRelevance: product.averageRelevance,
              hotScore: product.hotScore,
              movementAnalysis: product.movementAnalysis
          },
          enhancedMetadata: doc.metadata,
          enhancedFeatures: {
              businessScore: doc.metadata.businessScore,
              keywords: doc.metadata.keywords,
              businessKeywords: doc.metadata.businessKeywords,
              isFastMoving: doc.metadata.isFastMoving,
              isSlowMoving: doc.metadata.isSlowMoving
          },
          fullText: doc.metadata.fullText
      };
      
  } catch (error) {
      console.error(`❌ Error debugging enhanced product metadata:`, error);
      return {
          success: false,
          error: error.message,
          enhanced: true
      };
  }
}

// ===============================
// EXPORTS
// ===============================

module.exports = {
  // Main functions
AI_MODES,
 answerQuestion,
  generateResponseWithGemini,
  upsertProducts,
  answerQuestion,
  answerStockQuestion,
  searchRelevantProducts,
  
  // Utility functions
  checkPineconeStatus,
  clearNamespace,
  createEmbedding,
  createBatchEmbeddings,
  initializePineconeIndex,
  
  // Advanced functions
  testRAGSystem,
  getRAGStatistics,
  upsertSingleProduct,
  searchProductById,
  deleteSingleProduct,
  generateHealthReport,
  
  // Helper functions
  sanitizeValue,
  cleanMetadata,
  createProductDocument,
  extractKeywords,
  createKeywordSearchText,
  calculateEnhancedScore,
  debugProductMetadata,
  
  // New error handling functions
  validateVector,
  sanitizeQueryParams,
  queryPineconeWithRetry,
  retryUpsert,
  fallbackSearch,
  delay
};