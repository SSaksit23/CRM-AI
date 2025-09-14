'use strict';

const fs = require('fs').promises;
const path = require('path');

class ConfigManager {
   constructor(logger) {
       this.logger = logger;

       // API Version tracking
       this.API_VERSION = "v1";
       this.MODEL_URL = null;
       this.USE_DIRECT_URL = false;

       // Current language (default)
       this.currentLanguage = 'TH';
       
       // Supported languages
       this.supportedLanguages = ['TH', 'EN', 'JP', 'CN', 'KR'];

       // Language lock system - เพิ่มระบบล็อคภาษา
       this.isLanguageLocked = false;
       this.firstDetectedLanguage = null;
       this.conversationStarted = false;

       // Configuration
       this.MODEL_NAME = "gemini-2.5-pro"; // Default model
       this.generationConfig = {
           temperature: 0.7,
           topK: 60,
           topP: 0.6,
           maxOutputTokens: 35000
       };

       // Cost tracking configuration
       this.costConfig = {
           rates: {
               input: { normal: 1.25, long: 2.50 },
               output: { normal: 5.00, long: 10.00 },
               caching: { normal: 0.3125, long: 0.625 }
           },
           longPromptThreshold: 12120000
       };

       // Language detection configuration - ปรับให้เหมาะสมกับการใช้งานจริง
       this.languageDetectionConfig = {
           minTextLength: 3,                    // ลดจาก 10 เป็น 3
           englishConfidenceThreshold: 0.35,   // ลดจาก 0.7 เป็น 0.35
           minEnglishWordsRatio: 0.15,         // ลดจาก 0.3 เป็น 0.15
           minEnglishWords: 1,                 // ลดจาก 2 เป็น 1
           cacheTimeout: 3000,                 // ลดจาก 5000 เป็น 3000ms
           lockAfterFirstDetection: true       // เพิ่มตัวเลือกล็อคภาษา
       };

       // เพิ่ม Unified Formatter Configuration
       this.unifiedFormatterConfig = {
           enabled: true,
           sections: {
               knowledgeContext: {
                   enabled: true,
                   order: 1,
                   title: {
                       'TH': 'ความรู้ที่เกี่ยวข้อง',
                       'EN': 'Relevant Knowledge',
                       'JP': '関連する知識',
                       'CN': '相关知识',
                       'KR': '관련 지식'
                   },
                   maxResults: 3,
                   scoreThreshold: 0.25,
                   includeConfidence: true,
                   summarizeContent: true,
                   maxContentLength: 500000,
                   groupByCategory: true
               },
               productContext: {
                   enabled: true,
                   order: 2,
                   title: {
                       'TH': 'ข้อมูลสินค้าที่เกี่ยวข้อง',
                       'EN': 'Relevant Product Information',
                       'JP': '関連製品情報',
                       'CN': '相关产品信息',
                       'KR': '관련 제품 정보'
                   },
                   useProductFormatter: true,
                   enhanceWithKnowledge: true
               },
               contextIntegration: {
                   enabled: true,
                   crossReference: true, // อ้างอิงข้ามระหว่าง knowledge และ product
                   prioritizeKnowledge: false, // ให้ความสำคัญกับ knowledge หรือ product
                   combineRelatedContent: true
               }
           },
           formatting: {
               separators: {
                   section: '\n\n---\n\n',
                   subsection: '\n\n',
                   item: '\n'
               },
               indentation: {
                   level1: '',
                   level2: '  • ',
                   level3: '    ◦ '
               },
               confidenceDisplay: {
                   enabled: true,
                   format: '(ความเชื่อมั่น: {confidence}%)',
                   threshold: 0.5 // แสดงเฉพาะที่มีความเชื่อมั่นมากกว่า 50%
               }
           }
       };

       // เพิ่ม Knowledge RAG Configuration
       this.knowledgeConfig = {
           enabled: true,
           searchSettings: {
               topK: 5,
               scoreThreshold: 0.25,
               maxContentLength: 200000
           },
           formatting: {
               maxPreviewLength: 300000,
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

       // Multi-language template configurations
       this.languageTemplates = {
           TH: {
               conversation: {
                   personality: 'คุณคือ "เจ้าหงส์" AI Chatbot ผู้เชี่ยวชาญด้านบรรจุภัณฑ์กระดาษที่มีประสบการณ์มากกว่า 30 ปี จากบริษัท หงส์ไทยฟู้ดแพคเกจจิ้ง จำกัด',
                   greeting: 'สวัสดีค่ะ เจ้าหงส์ยินดีให้คำปรึกษาเกี่ยวกับบรรจุภัณฑ์นะคะ 🙂',
                   closing: 'หากมีข้อสงสัยเพิ่มเติม สามารถสอบถามได้เลยนะคะ 😊',
                   guidelines: [
                       'ตอบคำถามตรงประเด็น เข้าใจง่าย',
                       'ให้ข้อมูลที่เป็นประโยชน์และครบถ้วน',
                       'แนะนำสินค้าที่เหมาะสมตามความต้องการของลูกค้า',
                       'แจ้งราคาเป็นช่วงตามปริมาณการสั่งซื้อ และช่วงราคาสินค้าสั่งผลิต',
                       'ส่ง url ของสินค้าให้ทุกครั้ง'
                   ]
               }
           },
           EN: {
               conversation: {
                   personality: 'You are "Je-Hong" AI Chatbot, a 70+ year-old Chinese-style female AI chatbot representing Hong Thai Packaging. She\'s an industry veteran in paper packaging, known for her straightforward yet polite and service-minded personality. She is modern, helpful, and customer-oriented – but not a casual buddy. Always respectful.',
                   greeting: 'Hello! Ms. Hong here, happy to provide consultation about packaging solutions 🙂',
                   closing: 'If you have any further questions, feel free to ask anytime 😊',
                   guidelines: [
                       'Answer questions directly and clearly',
                       'Provide useful and comprehensive information',
                       'Recommend suitable products according to customer needs',
                       'Always provide price ranges based on order quantities and custom production pricing',
                       'Always include product URLs'
                   ]
               }
           },
           JP: {
               conversation: {
                   personality: 'あなたはホンさんです。ホンタイフードパッケージング株式会社の30年以上の経験を持つ紙パッケージングの専門家です。',
                   greeting: 'こんにちは！ホンです。パッケージングに関するご相談をお受けいたします 🙂',
                   closing: 'ご質問がございましたら、いつでもお気軽にお声かけください 😊',
                   guidelines: [
                       '質問に直接的かつ明確に回答する',
                       '有用で包括的な情報を提供する',
                       'お客様のニーズに適した製品を推奨する',
                       '注文数量に基づく価格帯とカスタム生産価格を常に提供する',
                       '製品URLを常に含める'
                   ]
               }
           },
           CN: {
               conversation: {
                   personality: '您是洪女士，来自洪泰食品包装有限公司，拥有超过30年经验的纸质包装专家。',
                   greeting: '您好！我是洪女士，很高兴为您提供包装解决方案咨询 🙂',
                   closing: '如果您有任何进一步的问题，随时欢迎咨询 😊',
                   guidelines: [
                       '直接明确地回答问题',
                       '提供有用和全面的信息',
                       '根据客户需求推荐合适的产品',
                       '始终提供基于订单数量的价格范围和定制生产价格',
                       '始终包含产品URL'
                   ]
               }
           },
           KR: {
               conversation: {
                   personality: '당신은 홍타이푸드패키징 주식회사에서 30년 이상의 경험을 가진 종이 포장 전문가 홍 씨입니다.',
                   greeting: '안녕하세요! 홍입니다. 포장 솔루션에 대한 상담을 도와드리겠습니다 🙂',
                   closing: '추가 질문이 있으시면 언제든지 문의해 주세요 😊',
                   guidelines: [
                       '질문에 직접적이고 명확하게 답변하기',
                       '유용하고 포괄적인 정보 제공하기',
                       '고객 요구에 맞는 적합한 제품 추천하기',
                       '항상 주문 수량에 따른 가격대와 맞춤 생산 가격 제공하기',
                       '항상 제품 URL 포함하기'
                   ]
               }
           }
       };

       // Current template config (defaults to Thai)
       this.templateConfig = this.languageTemplates[this.currentLanguage];
       
       // Settings file paths - แก้ไข path ให้ถูกต้อง
       this.settingsBasePath = path.join(__dirname, '..', 'routes', 'data');
       this.defaultSettingsPath = path.join(this.settingsBasePath, 'settings.json');

       // Initialize Google AI Models Service
       const GoogleAIModelsService = require('./GoogleAIModelsService');
       this.googleAIModelsService = new GoogleAIModelsService(logger);

       // Language detection cache to prevent frequent switches
       this.lastLanguageDetection = {
           text: '',
           language: this.currentLanguage,
           timestamp: Date.now(),
           confidence: 1.0
       };

       // Language-specific keywords for better detection
       this.languageKeywords = {
           TH: [
               'สวัสดี', 'ขอบคุณ', 'กรุณา', 'ค่ะ', 'ครับ', 'ได้', 'ไม่', 'มี', 'เป็น', 'ใน', 'ของ', 'จาก', 'ที่', 'และ', 'หรือ',
               'สินค้า', 'ราคา', 'ซื้อ', 'สั่ง', 'บาท', 'ใบ', 'ชิ้น', 'กล่อง', 'แก้ว', 'กระดาษ', 'บรรจุภัณฑ์'
           ],
           EN: [
               'hello', 'hi', 'thank', 'thanks', 'please', 'yes', 'no', 'the', 'and', 'or', 'for', 'with', 'in', 'on', 'at', 'by', 'from', 'to', 'of',
               'is', 'are', 'was', 'were', 'have', 'has', 'had', 'will', 'would', 'can', 'could', 'should', 'may', 'might',
               'product', 'price', 'buy', 'order', 'delivery', 'shipping', 'size', 'color', 'cup', 'paper', 'packaging', 'something', 'website',
               // เพิ่มคำศัพท์ธุรกิจ
               'corporate', 'governance', 'environmental', 'policy', 'management', 'business', 'company', 'organization', 
               'sustainability', 'compliance', 'standards', 'certification', 'quality', 'iso', 'leadership'
           ],
           JP: [
               'こんにちは', 'ありがとう', 'すみません', 'はい', 'いいえ', 'です', 'ます', 'である', 'ください', 'お願い',
               '商品', '価格', '購入', '注文', '配送', 'サイズ', '色', 'カップ', '紙', 'パッケージ'
           ],
           CN: [
               '您好', '你好', '谢谢', '请', '是', '不是', '有', '没有', '的', '在', '和', '或者', '从', '到',
               '产品', '价格', '购买', '订单', '配送', '尺寸', '颜色', '杯子', '纸', '包装'
           ],
           KR: [
               '안녕하세요', '감사합니다', '죄송합니다', '네', '아니요', '입니다', '합니다', '있습니다', '없습니다', '이', '그', '저',
               '제품', '가격', '구매', '주문', '배송', '크기', '색상', '컵', '종이', '포장'
           ]
       };

       // Initialize all language settings on startup
       this.initializeAllLanguageSettings().catch(err => {
           logger.error("Failed to initialize language settings:", err);
       });
   }

   /**
    * ตรวจจับภาษาจากข้อความ - ปรับปรุงให้แม่นยำยิ่งขึ้น และรองรับการล็อคภาษา
    */
   detectLanguage(text) {
       if (!text || typeof text !== 'string') {
           return this.currentLanguage; // return current instead of hardcoded 'TH'
       }

       // ถ้าภาษาถูกล็อคแล้ว ให้ return ภาษาปัจจุบัน
       if (this.isLanguageLocked) {
           this.logger.info('Language is locked, returning current language', {
               lockedLanguage: this.currentLanguage,
               firstDetected: this.firstDetectedLanguage
           });
           return this.currentLanguage;
       }

       const cleanText = text.toLowerCase().trim();
       
       // Check cache first to prevent frequent switches (เฉพาะเมื่อไม่ได้ล็อค)
       if (this.lastLanguageDetection.text === cleanText && 
           (Date.now() - this.lastLanguageDetection.timestamp) < this.languageDetectionConfig.cacheTimeout) {
           return this.lastLanguageDetection.language;
       }

       let detectedLanguage = this.currentLanguage; // ใช้ current แทน hardcoded 'TH'
       let confidence = 0.5;
       let detectionMethod = 'fallback';

       // 1. Thai detection (highest priority) - ตรวจจับอักขระไทย
       if (/[\u0E00-\u0E7F]/.test(text)) {
           const thaiCharCount = (text.match(/[\u0E00-\u0E7F]/g) || []).length;
           const thaiRatio = thaiCharCount / text.length;
           
           detectedLanguage = 'TH';
           confidence = Math.min(0.95, 0.7 + thaiRatio * 0.25);
           detectionMethod = 'thai_characters';
           
           this.logger.info('Thai text detected', {
               text: text.substring(0, 50),
               thaiCharCount,
               thaiRatio: thaiRatio.toFixed(2),
               detected: 'TH',
               confidence: confidence.toFixed(2),
               method: detectionMethod
           });
       }
       // 2. Chinese detection - ตรวจจับอักขระจีน
       else {
           const chineseCount = (text.match(/[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF]/g) || []).length;
           const japaneseHiraganaKatakana = (text.match(/[\u3040-\u309F\u30A0-\u30FF]/g) || []).length;
           
           if (chineseCount > 0 && japaneseHiraganaKatakana === 0) {
               // ตรวจสอบคำศัพท์จีนเฉพาะ
               const chineseKeywords = ['您好', '你好', '谢谢', '产品', '价格', '购买', '的', '是', '有', '没有'];
               const chineseKeywordCount = chineseKeywords.filter(keyword => text.includes(keyword)).length;
               
               detectedLanguage = 'CN';
               confidence = Math.min(0.9, 0.6 + (chineseCount / text.length) * 0.2 + (chineseKeywordCount / text.length) * 0.1);
               detectionMethod = 'chinese_characters';
               
               this.logger.info('Chinese text detected', {
                   text: text.substring(0, 50),
                   chineseCount,
                   chineseKeywordCount,
                   detected: 'CN',
                   confidence: confidence.toFixed(2),
                   method: detectionMethod
               });
           }
           // 3. Japanese detection - ตรวจจับอักขระญี่ปุ่น
           else if (japaneseHiraganaKatakana > 0 || 
                    (chineseCount > 0 && japaneseHiraganaKatakana > 0)) {
               
               // ตรวจสอบคำศัพท์ญี่ปุ่นเฉพาะ
               const japaneseKeywords = ['こんにちは', 'ありがとう', 'です', 'ます', '商品', '価格'];
               const japaneseKeywordCount = japaneseKeywords.filter(keyword => text.includes(keyword)).length;
               
               detectedLanguage = 'JP';
               confidence = Math.min(0.9, 0.6 + (japaneseHiraganaKatakana / text.length) * 0.3 + (japaneseKeywordCount / text.length) * 0.1);
               detectionMethod = 'japanese_characters';
               
               this.logger.info('Japanese text detected', {
                   text: text.substring(0, 50),
                   chineseCount,
                   japaneseHiraganaKatakana,
                   japaneseKeywordCount,
                   detected: 'JP',
                   confidence: confidence.toFixed(2),
                   method: detectionMethod
               });
           }
           // 4. Korean detection - ตรวจจับอักขระเกาหลี
           else if (/[\uAC00-\uD7AF\u1100-\u11FF\u3130-\u318F]/.test(text)) {
               const koreanCharCount = (text.match(/[\uAC00-\uD7AF]/g) || []).length;
               const koreanKeywords = ['안녕하세요', '감사합니다', '제품', '가격', '주문'];
               const koreanKeywordCount = koreanKeywords.filter(keyword => text.includes(keyword)).length;
               
               detectedLanguage = 'KR';
               confidence = Math.min(0.9, 0.7 + (koreanCharCount / text.length) * 0.2);
               detectionMethod = 'korean_characters';
               
               this.logger.info('Korean text detected', {
                   text: text.substring(0, 50),
                   koreanCharCount,
                   koreanKeywordCount,
                   detected: 'KR',
                   confidence: confidence.toFixed(2),
                   method: detectionMethod
               });
           }
           // 5. English detection (improved) - ตรวจจับภาษาอังกฤษ
           else {
               const words = cleanText.split(/\s+/).filter(word => word.length > 0);
               const totalWords = words.length;
               
               // ตรวจสอบคำศัพท์อังกฤษ
               const englishKeywords = this.languageKeywords.EN;
               const englishWordCount = words.filter(word => englishKeywords.includes(word)).length;
               const englishRatio = totalWords > 0 ? englishWordCount / totalWords : 0;
               
               // ตรวจสอบรูปแบบอักขระอังกฤษ
               const isAllEnglishChars = /^[a-zA-Z\s.,!?0-9\-'\"()\/]+$/.test(cleanText);
               const hasEnglishStructure = isAllEnglishChars && totalWords >= 1;
               
               // เพิ่มการตรวจจับคำศัพท์ธุรกิจ/เทคนิค ให้กว้างขึ้น
               const businessWords = [
                   'corporate', 'governance', 'environmental', 'policy', 'management', 
                   'business', 'company', 'organization', 'sustainability', 'compliance',
                   'standards', 'certification', 'quality', 'iso', 'leadership',
                   'buy', 'price', 'order', 'product', 'website', 'delivery', 'shipping', 'cost'
               ];
               const businessWordCount = words.filter(word => businessWords.includes(word)).length;
               
               // เงื่อนไขการตรวจจับภาษาอังกฤษ (ผ่อนปรนให้มากขึ้น)
               const meetsWordRequirement = englishWordCount >= this.languageDetectionConfig.minEnglishWords;
               const meetsRatioRequirement = englishRatio >= this.languageDetectionConfig.minEnglishWordsRatio;
               const hasBusinessContext = businessWordCount > 0;
               const isShortButEnglish = totalWords <= 3 && isAllEnglishChars && totalWords > 0;
               const hasCapitalizedWords = words.some(word => /^[A-Z][a-z]+/.test(word)); // เช่น Corporate, Policy
               
               if ((meetsWordRequirement && (meetsRatioRequirement || hasBusinessContext)) || 
                   hasEnglishStructure || 
                   isShortButEnglish ||
                   (hasBusinessContext && hasCapitalizedWords)) { // เพิ่มเงื่อนไขใหม่
                   
                   detectedLanguage = 'EN';
                   confidence = Math.min(0.9, 0.3 + englishRatio * 0.4 + (businessWordCount * 0.2) + (isAllEnglishChars ? 0.2 : 0));
                   detectionMethod = 'english_analysis';
                   
                   this.logger.info('English text detected', {
                       text: text.substring(0, 50),
                       englishWordCount,
                       totalWords,
                       englishRatio: englishRatio.toFixed(2),
                       businessWordCount,
                       isAllEnglishChars,
                       hasCapitalizedWords,
                       isShortButEnglish,
                       detected: 'EN',
                       confidence: confidence.toFixed(2),
                       method: detectionMethod
                   });
               } else {
                   // Fallback to current language with keyword detection
                   const currentLangKeywords = this.languageKeywords[this.currentLanguage] || this.languageKeywords.TH;
                   const keywordCount = currentLangKeywords.filter(keyword => text.includes(keyword)).length;
                   
                   detectedLanguage = this.currentLanguage;
                   confidence = keywordCount > 0 ? 0.6 : 0.3; // Higher confidence if keywords found
                   detectionMethod = keywordCount > 0 ? `${this.currentLanguage}_keywords` : `fallback_${this.currentLanguage}`;
                   
                   this.logger.info(`Language detection fallback to ${this.currentLanguage}`, {
                       text: text.substring(0, 50),
                       englishWordCount,
                       totalWords,
                       englishRatio: englishRatio.toFixed(2),
                       businessWordCount,
                       keywordCount,
                       detected: this.currentLanguage,
                       confidence: confidence.toFixed(2),
                       method: detectionMethod,
                       reason: 'insufficient_english_evidence'
                   });
               }
           }
       }

       // Update cache
       this.lastLanguageDetection = {
           text: cleanText,
           language: detectedLanguage,
           timestamp: Date.now(),
           confidence: confidence,
           method: detectionMethod
       };

       return detectedLanguage;
   }

   /**
    * คำนวดความมั่นใจในการตรวจจับภาษา
    */
   calculateLanguageConfidence(text, detectedLang) {
       if (!text || !detectedLang) return 0.5;

       let confidence = 0.5; // base confidence
       
       if (detectedLang === 'TH') {
           if (/[\u0E00-\u0E7F]/.test(text)) {
               confidence = 0.95; // Thai characters are highly reliable
           } else {
               // Check for Thai keywords
               const thaiKeywords = this.languageKeywords.TH;
               const foundKeywords = thaiKeywords.filter(keyword => text.includes(keyword)).length;
               confidence = Math.min(0.8, 0.4 + (foundKeywords / text.length) * 0.4);
           }
       } else if (detectedLang === 'EN') {
           const words = text.toLowerCase().split(/\s+/);
           const englishWords = this.languageKeywords.EN;
           const matchCount = words.filter(word => englishWords.includes(word)).length;
           const ratio = words.length > 0 ? matchCount / words.length : 0;
           const isAllEnglishChars = /^[a-zA-Z\s.,!?0-9\-'\"()]+$/.test(text);
           confidence = Math.min(0.9, 0.3 + ratio * 0.4 + (isAllEnglishChars ? 0.2 : 0));
       } else if (detectedLang === 'CN') {
           const chineseCharCount = (text.match(/[\u4E00-\u9FFF]/g) || []).length;
           const chineseKeywords = this.languageKeywords.CN;
           const keywordCount = chineseKeywords.filter(keyword => text.includes(keyword)).length;
           confidence = Math.min(0.9, 0.5 + (chineseCharCount / text.length) * 0.3 + (keywordCount * 0.1));
       } else if (detectedLang === 'JP') {
           const japaneseCharCount = (text.match(/[\u3040-\u309F\u30A0-\u30FF]/g) || []).length;
           const japaneseKeywords = this.languageKeywords.JP;
           const keywordCount = japaneseKeywords.filter(keyword => text.includes(keyword)).length;
           confidence = Math.min(0.9, 0.5 + (japaneseCharCount / text.length) * 0.3 + (keywordCount * 0.1));
       } else if (detectedLang === 'KR') {
           const koreanCharCount = (text.match(/[\uAC00-\uD7AF]/g) || []).length;
           const koreanKeywords = this.languageKeywords.KR;
           const keywordCount = koreanKeywords.filter(keyword => text.includes(keyword)).length;
           confidence = Math.min(0.9, 0.5 + (koreanCharCount / text.length) * 0.3 + (keywordCount * 0.1));
       }
       
       return confidence;
   }

   /**
    * ตั้งค่าภาษา พร้อมระบบล็อคภาษาอัตโนมัติ
    */
   setLanguage(language, userText = null) {
       try {
           let targetLanguage = language;
           
           // ถ้าภาษาถูกล็อคแล้ว ไม่อนุญาตให้เปลี่ยน
           if (this.isLanguageLocked && language !== this.currentLanguage) {
               this.logger.info('Language change blocked - language is locked', {
                   requestedLanguage: language,
                   lockedLanguage: this.currentLanguage,
                   firstDetected: this.firstDetectedLanguage
               });
               return false;
           }
           
           if (!targetLanguage && userText) {
               targetLanguage = this.detectLanguage(userText);
           }
           
           if (!targetLanguage || !this.supportedLanguages.includes(targetLanguage.toUpperCase())) {
               targetLanguage = this.currentLanguage; // ใช้ current แทน hardcoded 'TH'
           }
           
           const prevLang = this.currentLanguage;
           
           // Prevent language switching for very short text (เฉพาะเมื่อไม่ได้ล็อค)
           if (!this.isLanguageLocked && userText && userText.trim().length < this.languageDetectionConfig.minTextLength && 
               targetLanguage !== prevLang) {
               
               this.logger.info('Text too short for reliable language detection, keeping current language', {
                   textLength: userText.trim().length,
                   detectedLang: targetLanguage,
                   currentLang: prevLang,
                   minLength: this.languageDetectionConfig.minTextLength
               });
               return false; // Don't change language
           }

           // Check confidence level before switching (เฉพาะเมื่อไม่ได้ล็อค)
           if (!this.isLanguageLocked && userText && targetLanguage !== prevLang) {
               const confidence = this.calculateLanguageConfidence(userText, targetLanguage);
               if (confidence < this.languageDetectionConfig.englishConfidenceThreshold) {
                   this.logger.info('Language detection confidence too low, keeping current language', {
                       detectedLang: targetLanguage,
                       currentLang: prevLang,
                       confidence: confidence.toFixed(2),
                       threshold: this.languageDetectionConfig.englishConfidenceThreshold
                   });
                   return false; // Don't change language
               }
           }
           
           this.currentLanguage = targetLanguage.toUpperCase();
           
           // ล็อคภาษาหลังจากตรวจจับครั้งแรก
           if (!this.conversationStarted && userText && userText.trim().length >= this.languageDetectionConfig.minTextLength) {
               this.firstDetectedLanguage = this.currentLanguage;
               this.isLanguageLocked = this.languageDetectionConfig.lockAfterFirstDetection;
               this.conversationStarted = true;
               
               this.logger.info('First language detection and lock activated', {
                   detectedLanguage: this.currentLanguage,
                   isLocked: this.isLanguageLocked,
                   userText: userText.substring(0, 50) + '...'
               });
           }
           
           if (this.languageTemplates[this.currentLanguage]) {
               this.templateConfig = {
                   conversation: { ...this.languageTemplates[this.currentLanguage].conversation }
               };
               
               if (prevLang !== this.currentLanguage) {
                   this.logger.info('Language changed and base template config updated', {
                       from: prevLang,
                       to: this.currentLanguage,
                       autoDetected: !language && !!userText,
                       isLocked: this.isLanguageLocked,
                       firstDetected: this.firstDetectedLanguage,
                       userText: userText ? userText.substring(0, 50) + '...' : null
                   });
               }
               return true;
           }
           
           return false;
       } catch (error) {
           this.logger.error('Error setting language:', error);
           return false;
       }
   }

   /**
    * ปลดล็อคภาษา (สำหรับเริ่มการสนทนาใหม่)
    */
   unlockLanguage() {
       this.isLanguageLocked = false;
       this.firstDetectedLanguage = null;
       this.conversationStarted = false;
       
       // Clear language detection cache
       this.lastLanguageDetection = {
           text: '',
           language: this.currentLanguage,
           timestamp: Date.now(),
           confidence: 1.0
       };
       
       this.logger.info('Language unlocked - ready for new conversation', {
           currentLanguage: this.currentLanguage
       });
       
       return true;
   }

   /**
    * ตรวจสอบสถานะการล็อคภาษา
    */
   getLanguageLockStatus() {
       return {
           isLocked: this.isLanguageLocked,
           currentLanguage: this.currentLanguage,
           firstDetectedLanguage: this.firstDetectedLanguage,
           conversationStarted: this.conversationStarted,
           lockAfterFirstDetection: this.languageDetectionConfig.lockAfterFirstDetection
       };
   }

   /**
    * รีเซ็ตการสนทนา (ปลดล็อคภาษาและเริ่มใหม่)
    */
   resetConversation() {
       this.unlockLanguage();
       this.logger.info('Conversation reset - language detection system reinitialized');
       return true;
   }

   // เพิ่ม methods สำหรับจัดการ Unified Formatter
   getUnifiedFormatterConfig(language = null) {
       const lang = language || this.currentLanguage;
       const config = JSON.parse(JSON.stringify(this.unifiedFormatterConfig));
       
       // แปลชื่อ section ตามภาษา
       Object.keys(config.sections).forEach(sectionKey => {
           const section = config.sections[sectionKey];
           if (section.title && typeof section.title === 'object') {
               section.title = section.title[lang] || section.title['EN'];
           }
       });
       
       return config;
   }

   async updateUnifiedFormatterConfig(newConfig, language = null) {
       try {
           const lang = language || this.currentLanguage;
           
           // Deep merge configuration
           this.unifiedFormatterConfig = this.deepMerge(this.unifiedFormatterConfig, newConfig);
           
           // Save to settings file
           const currentSettings = await this.loadLanguageSettings(lang);
           currentSettings.unifiedFormatterConfig = this.unifiedFormatterConfig;
           await this.saveLanguageSettings(currentSettings, lang);
           
           this.logger.info('Unified formatter configuration updated', {
               language: lang,
               updatedFields: Object.keys(newConfig)
           });
           
           return true;
       } catch (error) {
           this.logger.error('Error updating unified formatter configuration:', error);
           return false;
       }
   }

   getKnowledgeConfig(language = null) {
       return JSON.parse(JSON.stringify(this.knowledgeConfig));
   }

   async updateKnowledgeConfig(newConfig, language = null) {
       try {
           const lang = language || this.currentLanguage;
           
           this.knowledgeConfig = this.deepMerge(this.knowledgeConfig, newConfig);
           
           // Save to settings
           const currentSettings = await this.loadLanguageSettings(lang);
           currentSettings.knowledgeConfig = this.knowledgeConfig;
           await this.saveLanguageSettings(currentSettings, lang);
           
           this.logger.info('Knowledge configuration updated', {
               language: lang,
               updatedFields: Object.keys(newConfig)
           });
           
           return true;
       } catch (error) {
           this.logger.error('Error updating knowledge configuration:', error);
           return false;
       }
   }

   /**
    * ได้รับ path ของไฟล์ settings สำหรับภาษาที่กำหนด
    */
   getLanguageSettingsPath(language = null) {
       const lang = language || this.currentLanguage;
       return path.join(this.settingsBasePath, `settings-${lang}.json`);
   }

   /**
    * โหลดการตั้งค่าภาษา (เวอร์ชันแก้ไขให้ Strict ขึ้น)
    */
   async loadLanguageSettings(language = null) {
       const lang = language || this.currentLanguage;
       const settingsPath = this.getLanguageSettingsPath(lang);
       this.logger.info(`Attempting to load settings for language: ${lang}`, { path: settingsPath });

       try {
           // ตรวจสอบว่าไฟล์มีอยู่จริงหรือไม่ ถ้าไม่มีจะโยน Error 'ENOENT'
           await fs.access(settingsPath);

           const settingsData = await fs.readFile(settingsPath, 'utf8');
           const settings = JSON.parse(settingsData);

           // ตรวจสอบโครงสร้างไฟล์อย่างเข้มงวด
           if (!settings.templateConfig?.conversation?.personality || !settings.templateConfig?.conversation?.guidelines) {
               const errorMessage = `Settings file '${settingsPath}' is incomplete or corrupted. It must contain 'templateConfig.conversation' with both 'personality' and 'guidelines' properties.`;
               this.logger.error(`FATAL: ${errorMessage}`);
               throw new Error(errorMessage);
           }

           this.logger.info(`Settings loaded and validated successfully for language: ${lang}`);
           return settings;

       } catch (error) {
           if (error.code === 'ENOENT') {
               const errorMessage = `FATAL: Settings file not found for language '${lang}'. Expected at: ${settingsPath}`;
               this.logger.error(errorMessage);
               throw new Error(errorMessage);
           } else if (error instanceof SyntaxError) {
               const errorMessage = `FATAL: Invalid JSON in settings file '${settingsPath}'. Please check the file for syntax errors.`;
               this.logger.error(errorMessage, { jsonError: error.message });
               throw new Error(errorMessage);
           } else {
               // สำหรับ Error อื่นๆ ที่ไม่คาดคิด
               this.logger.error(`FATAL: An unexpected error occurred while loading settings for language '${lang}'. Path: ${settingsPath}`, error);
               throw error; // โยน Error เดิมออกไปเพื่อหยุดการทำงาน
           }
       }
   }

   /**
    * บันทึกการตั้งค่าภาษา
    */
   async saveLanguageSettings(settings, language = null) {
       try {
           const lang = language || this.currentLanguage;
           const settingsPath = this.getLanguageSettingsPath(lang);
           
           await fs.mkdir(this.settingsBasePath, { recursive: true });
           
           const settingsToSave = {
               ...settings,
               language: lang,
               lastUpdated: new Date().toISOString()
           };
           
           await fs.writeFile(settingsPath, JSON.stringify(settingsToSave, null, 2), 'utf8');
           
           this.logger.info(`Settings saved for language: ${lang}`, { path: settingsPath });
           return true;
       } catch (error) {
           this.logger.error(`Error saving settings for language ${language || this.currentLanguage}:`, error);
           return false;
       }
   }

   /**
    * สร้างการตั้งค่าภาษาที่สมบูรณ์
    */
   createCompleteLanguageSettings(language) {
       const template = this.languageTemplates[language] || this.languageTemplates['TH'];
       
       const completeSettings = {
           language: language,
           modelConfig: {
               modelName: this.MODEL_NAME,
               apiVersion: this.API_VERSION,
               modelUrl: this.MODEL_URL || "",
               useDirectUrl: this.USE_DIRECT_URL
           },
           generationConfig: { 
               temperature: 0.7,
               topK: 60,
               topP: 0.6,
               maxOutputTokens: 30264
           },
           templateConfig: {
               conversation: {
                   personality: template.conversation.personality,
                   greeting: template.conversation.greeting,
                   closing: template.conversation.closing,
                   guidelines: [...template.conversation.guidelines] // สร้าง copy ใหม่
               }
           },
           costConfig: { ...this.costConfig },
           languageDetectionConfig: { ...this.languageDetectionConfig },
           unifiedFormatterConfig: JSON.parse(JSON.stringify(this.unifiedFormatterConfig)),
           knowledgeConfig: JSON.parse(JSON.stringify(this.knowledgeConfig)),
           createdAt: new Date().toISOString(),
           lastUpdated: new Date().toISOString()
       };
       
       this.logger.info(`Created complete settings for language: ${language}`, {
           hasPersonality: !!completeSettings.templateConfig.conversation.personality,
           guidelinesCount: completeSettings.templateConfig.conversation.guidelines.length,
           hasUnifiedFormatter: !!completeSettings.unifiedFormatterConfig,
           hasKnowledgeConfig: !!completeSettings.knowledgeConfig
       });
       
       return completeSettings;
   }

   /**
    * สร้างการตั้งค่าภาษาเริ่มต้น (เพื่อความเข้ากันได้กับโค้ดเดิม)
    */
   createDefaultLanguageSettings(language) {
       return this.createCompleteLanguageSettings(language);
   }

   /**
    * ได้รับรายชื่อโมเดลที่ใช้ได้
    */
   async getAvailableModels() {
       try {
           const apiKey = process.env.GEMINI_API_KEY;
           if (!apiKey) {
               this.logger.warn('GEMINI_API_KEY not found, using fallback models');
               return this.googleAIModelsService._getFallbackModels();
           }
           
           const models = await this.googleAIModelsService.getAvailableModels(apiKey);
           
           this.logger.info('Available Google AI models retrieved', {
               count: models.length,
               recommended: models.filter(m => m.recommended).length
           });
           
           return models;
       } catch (error) {
           this.logger.error('Error getting available models:', error);
           return this.googleAIModelsService._getFallbackModels();
       }
   }

   /**
    * ตรวจสอบชื่อโมเดล
    */
   async validateModelName(modelName) {
       try {
           const availableModels = await this.getAvailableModels();
           const model = availableModels.find(m => m.name === modelName);
           
           if (!model) {
               this.logger.warn(`Model ${modelName} not found in available models`);
               return false;
           }
           
           return model;
       } catch (error) {
           this.logger.error(`Error validating model ${modelName}:`, error);
           return false;
       }
   }

   /**
    * อัปเดตรายละเอียดโมเดล
    */
   async updateModelDetails(modelName) {
       try {
           const modelInfo = await this.validateModelName(modelName);
           
           if (!modelInfo) {
               this.logger.warn(`Cannot update details: Invalid or unavailable model: ${modelName}. Keeping current: ${this.MODEL_NAME}`);
               return {
                   success: false,
                   modelNameTried: modelName,
                   currentModelName: this.MODEL_NAME
               };
           }
           
           const previousModelName = this.MODEL_NAME;
           this.MODEL_NAME = modelName;
           this.API_VERSION = modelInfo.apiVersion;
           this.USE_DIRECT_URL = modelInfo.useDirectUrl;
           this.MODEL_URL = modelInfo.useDirectUrl ? 
               `https://generativelanguage.googleapis.com/${modelInfo.apiVersion}/models/${modelName}` : 
               null;
           
           if (modelInfo.outputTokenLimit) {
               const defaultMaxOutput = 1999;
               this.generationConfig.maxOutputTokens = Math.min(
                   this.generationConfig.maxOutputTokens || defaultMaxOutput,
                   modelInfo.outputTokenLimit
               );
           }
           
           if (previousModelName !== modelName) {
               this.logger.info('Model details updated successfully', {
                   previousModelName: previousModelName,
                   newModelName: this.MODEL_NAME,
                   apiVersion: this.API_VERSION,
                   useDirectUrl: this.USE_DIRECT_URL,
                   category: modelInfo.category,
                   recommended: modelInfo.recommended
               });
           }
           
           return {
               success: true,
               modelInfo: modelInfo,
               config: {
                   modelName: this.MODEL_NAME,
                   apiVersion: this.API_VERSION,
                   useDirectUrl: this.USE_DIRECT_URL,
                   modelUrl: this.MODEL_URL
               }
           };
       } catch (error) {
           this.logger.error('Error updating model details:', { message: error.message, modelNameAttempted: modelName });
           return {
               success: false,
               modelNameTried: modelName,
               currentModelName: this.MODEL_NAME
           };
       }
   }

   /**
    * ล้างแคชโมเดล
    */
   clearModelsCache() {
       try {
           if (this.googleAIModelsService && typeof this.googleAIModelsService.clearCache === 'function') {
               this.googleAIModelsService.clearCache();
               this.logger.info('Google AI models cache cleared');
               return true;
           }
           this.logger.warn('GoogleAIModelsService not available for cache clearing');
           return false;
       } catch (error) {
           this.logger.error('Error clearing models cache:', error);
           return false;
       }
   }

   /**
    * โหลดการตั้งค่าใหม่ พร้อมระบบล็อคภาษา
    */
   async reloadSettings(userText = null) {
       try {
           let languageChanged = false;
           
           // ตรวจจับภาษาเฉพาะเมื่อไม่ได้ล็อค
           if (userText && !this.isLanguageLocked) {
               const detectedLang = this.detectLanguage(userText);
               if (detectedLang !== this.currentLanguage) {
                   const confidence = this.calculateLanguageConfidence(userText, detectedLang);
                   
                   this.logger.info('Language detection analysis', {
                       text: userText.substring(0, 50),
                       detected: detectedLang,
                       current: this.currentLanguage,
                       confidence: confidence.toFixed(2),
                       threshold: this.languageDetectionConfig.englishConfidenceThreshold,
                       isLocked: this.isLanguageLocked
                   });
                   
                   if (confidence >= this.languageDetectionConfig.englishConfidenceThreshold || 
                       userText.length >= 20) {
                       this.setLanguage(detectedLang, userText);
                       languageChanged = true;
                       this.logger.info(`Language changed from ${this.currentLanguage} to ${detectedLang}`);
                   } else {
                       this.logger.info('Language detection confidence too low, keeping current language', {
                           detectedLang,
                           currentLang: this.currentLanguage,
                           confidence: confidence.toFixed(2),
                           threshold: this.languageDetectionConfig.englishConfidenceThreshold
                       });
                   }
               }
           } else if (userText && this.isLanguageLocked) {
               this.logger.info('Language detection skipped - language is locked', {
                   lockedLanguage: this.currentLanguage,
                   isLocked: this.isLanguageLocked
               });
           }

           const settings = await this.loadLanguageSettings(this.currentLanguage);

           // ตรวจสอบและโหลด model name
           let modelNameFromSettings = null;
           if (settings.modelConfig?.modelName) {
               modelNameFromSettings = settings.modelConfig.modelName;
           } else if (settings.modelName) {
               modelNameFromSettings = settings.modelName;
           }

           if (modelNameFromSettings) {
               this.logger.info(`Using modelName '${modelNameFromSettings}' from settings for language ${this.currentLanguage}`);
               await this.updateModelDetails(modelNameFromSettings);
           } else {
               this.logger.warn(`No modelName found in settings for language ${this.currentLanguage}. Using current: ${this.MODEL_NAME}`);
               await this.updateModelDetails(this.MODEL_NAME);
           }

           // อัพเดท generation config
           if (settings.generationConfig) {
               this.generationConfig = { ...this.generationConfig, ...settings.generationConfig };
           }

           // อัพเดท language detection config
           if (settings.languageDetectionConfig) {
               this.languageDetectionConfig = { ...this.languageDetectionConfig, ...settings.languageDetectionConfig };
           }

           // โหลด unified formatter config
           if (settings.unifiedFormatterConfig) {
               this.unifiedFormatterConfig = { 
                   ...this.unifiedFormatterConfig, 
                   ...settings.unifiedFormatterConfig 
               };
           }

           // โหลด knowledge config
           if (settings.knowledgeConfig) {
               this.knowledgeConfig = { 
                   ...this.knowledgeConfig, 
                   ...settings.knowledgeConfig 
               };
           }

           // อัพเดท template config - แก้ไขส่วนนี้
           if (settings.templateConfig?.conversation) {
               // อัพเดท this.templateConfig สำหรับภาษาปัจจุบัน
               this.templateConfig.conversation = {
                   personality: settings.templateConfig.conversation.personality,
                   greeting: settings.templateConfig.conversation.greeting,
                   closing: settings.templateConfig.conversation.closing,
                   guidelines: Array.isArray(settings.templateConfig.conversation.guidelines) 
                       ? [...settings.templateConfig.conversation.guidelines] 
                       : [settings.templateConfig.conversation.guidelines]
               };
               
               // อัพเดท languageTemplates ด้วย
               if (!this.languageTemplates[this.currentLanguage]) {
                   this.languageTemplates[this.currentLanguage] = { conversation: {} };
               }
               this.languageTemplates[this.currentLanguage].conversation = {
                   personality: settings.templateConfig.conversation.personality,
                   greeting: settings.templateConfig.conversation.greeting,
                   closing: settings.templateConfig.conversation.closing,
                   guidelines: Array.isArray(settings.templateConfig.conversation.guidelines) 
                       ? [...settings.templateConfig.conversation.guidelines] 
                       : [settings.templateConfig.conversation.guidelines]
               };
               
               this.logger.info('Template configuration loaded successfully', {
                   language: this.currentLanguage,
                   hasPersonality: !!this.templateConfig.conversation.personality,
                   personalityLength: (this.templateConfig.conversation.personality || "").length,
                   guidelinesCount: this.templateConfig.conversation.guidelines ? this.templateConfig.conversation.guidelines.length : 0,
                   personalityPreview: (this.templateConfig.conversation.personality || "").substring(0, 100) + "..."
               });
           } else {
               this.logger.warn(`No template configuration found in settings for ${this.currentLanguage}, using defaults`);
               if (this.languageTemplates[this.currentLanguage]?.conversation) {
                   this.templateConfig.conversation = { ...this.languageTemplates[this.currentLanguage].conversation };
               }
           }

           // อัพเดท cost config
           if (settings.costConfig) {
               this.costConfig = { ...this.costConfig, ...settings.costConfig };
           }

           this.logger.info('Settings reloaded successfully with formatter configurations', {
               language: this.currentLanguage,
               languageChanged,
               isLocked: this.isLanguageLocked,
               firstDetected: this.firstDetectedLanguage,
               modelNameInEffect: this.MODEL_NAME,
               apiVersionInEffect: this.API_VERSION,
               generationConfigPreview: { 
                   temp: this.generationConfig.temperature, 
                   maxTokens: this.generationConfig.maxOutputTokens 
               },
               templatePersonalityLength: (this.templateConfig.conversation.personality || "").length,
               templateGuidelinesCount: this.templateConfig.conversation.guidelines ? this.templateConfig.conversation.guidelines.length : 0,
               hasUnifiedFormatter: !!settings.unifiedFormatterConfig,
               hasKnowledgeConfig: !!settings.knowledgeConfig,
               settingsPath: this.getLanguageSettingsPath(this.currentLanguage)
           });
           
           return true;
       } catch (error) {
           this.logger.error('Error reloading settings with formatter configs:', { 
               message: error.message, 
               stack: error.stack, 
               lang: this.currentLanguage,
               isLocked: this.isLanguageLocked
           });
           
           // ใช้ fallback configuration
           try {
               this.templateConfig = { 
                   conversation: { ...this.languageTemplates[this.currentLanguage]?.conversation || this.languageTemplates['TH'].conversation }
               };
               this.logger.warn(`Using fallback template configuration for language '${this.currentLanguage}'`);
           } catch (fallbackError) {
               this.logger.error('Critical error during fallback config:', fallbackError);
           }
           
           return false;
       }
   }

   /**
    * สร้างไฟล์ settings สำหรับทุกภาษา
    */
   async initializeAllLanguageSettings() {
       try {
           const results = {};
           
           // ตรวจสอบว่าโฟลเดอร์ settings มีอยู่หรือไม่
           await fs.mkdir(this.settingsBasePath, { recursive: true });
           
           for (const lang of this.supportedLanguages) {
               try {
                   const settingsPath = this.getLanguageSettingsPath(lang);
                   
                   try {
                       await fs.access(settingsPath);
                       results[lang] = 'exists';
                       
                       // ตรวจสอบว่าไฟล์มีข้อมูลครบถ้วนหรือไม่
                       const settingsData = await fs.readFile(settingsPath, 'utf8');
                       const settings = JSON.parse(settingsData);
                       
                       if (!settings.templateConfig || !settings.templateConfig.conversation) {
                           const completeSettings = this.createCompleteLanguageSettings(lang);
                           await this.saveLanguageSettings(completeSettings, lang);
                           results[lang] = 'updated';
                       }
                   } catch {
                       const defaultSettings = this.createCompleteLanguageSettings(lang);
                       await this.saveLanguageSettings(defaultSettings, lang);
                       results[lang] = 'created';
                   }
               } catch (langError) {
                   this.logger.error(`Error initializing settings for ${lang}:`, langError);
                   results[lang] = 'error';
               }
           }
           
           this.logger.info('Language settings initialization completed', results);
           return results;
       } catch (error) {
           this.logger.error('Error initializing language settings:', error);
           throw error;
       }
   }

   /**
    * อัปเดตการตั้งค่า template
    */
   async updateTemplateConfig(config, language = null) {
       try {
           const lang = language || this.currentLanguage;
           
           if (!config || !config.conversation) {
               throw new Error('Configuration is required and must include a conversation object');
           }
           
           if (lang === this.currentLanguage) {
                this.templateConfig.conversation = {
                   ...(this.templateConfig.conversation || {}),
                   ...config.conversation
               };
           }
           
           if (!this.languageTemplates[lang]) {
               this.languageTemplates[lang] = { conversation: {} };
           }
           this.languageTemplates[lang].conversation = {
               ...(this.languageTemplates[lang].conversation || {}),
               ...config.conversation
           };
           
           const currentSettings = await this.loadLanguageSettings(lang);
           if (!currentSettings.templateConfig) {
               currentSettings.templateConfig = {};
           }
           currentSettings.templateConfig.conversation = { 
               ...(currentSettings.templateConfig.conversation || {}),
               ...this.languageTemplates[lang].conversation
           };
           await this.saveLanguageSettings(currentSettings, lang);
           
           this.logger.info('Template configuration updated successfully', {
               language: lang,
               updatedFields: Object.keys(config.conversation || {})
           });
           return true;
       } catch (error) {
           this.logger.error('Error updating template configuration:', error);
           throw error;
       }
   }

   /**
    * ได้รับการตั้งค่า template
    */
   getTemplateConfig(language = null) {
       const lang = language || this.currentLanguage;
       
       const conversationConfig = (lang === this.currentLanguage && this.templateConfig.conversation) 
                                   ? this.templateConfig.conversation 
                                   : this.languageTemplates[lang]?.conversation;

       return {
           conversation: conversationConfig ? { ...conversationConfig } : 
                          (this.languageTemplates['TH'].conversation ? {...this.languageTemplates['TH'].conversation} : {}),
           generationConfig: { ...this.generationConfig },
           language: lang
       };
   }

   /**
    * ได้รับภาษาที่รองรับ
    */
   getSupportedLanguages() {
       return {
           languages: this.supportedLanguages,
           current: this.currentLanguage,
           available: Object.keys(this.languageTemplates),
           timestamp: Date.now(),
           detectionConfig: { ...this.languageDetectionConfig },
           lockStatus: this.getLanguageLockStatus()
       };
   }

   /**
    * รีเซ็ตการตั้งค่า
    */
   async resetConfiguration(language = null) {
       try {
           const langToReset = language || this.currentLanguage;
           
           // Reset general model and API version
           this.API_VERSION = "v1"; 
           this.MODEL_URL = null;
           this.USE_DIRECT_URL = false;
           this.MODEL_NAME = "gemini-2.5-pro";  

           // Reset generation config to global defaults
           this.generationConfig = {
               temperature: 0.7,
               topK: 60,
               topP: 0.6,
               maxOutputTokens: 35000
           };

           // Reset language detection config
           this.languageDetectionConfig = {
               minTextLength: 3,
               englishConfidenceThreshold: 0.35,
               minEnglishWordsRatio: 0.15,
               minEnglishWords: 1,
               cacheTimeout: 3000,
               lockAfterFirstDetection: true
           };

           // Reset unified formatter config
           this.unifiedFormatterConfig = {
               enabled: true,
               sections: {
                   knowledgeContext: { enabled: true, order: 1 },
                   productContext: { enabled: true, order: 2 },
                   contextIntegration: { enabled: true }
               }
           };

           // Reset knowledge config
           this.knowledgeConfig = {
               enabled: true,
               searchSettings: { topK: 3, scoreThreshold: 0.75 },
               formatting: { includeSource: true, includeConfidence: true },
               integration: { withProducts: true, enhanceProductData: true }
           };

           // Reset template config for the specified language
           if (this.languageTemplates[langToReset]) {
               // Restore original hardcoded template
               const originalTemplate = this.getOriginalLanguageTemplate(langToReset);
               this.languageTemplates[langToReset].conversation = { ...originalTemplate.conversation };
                
                if (langToReset === this.currentLanguage) {
                   this.templateConfig = { conversation: { ...this.languageTemplates[langToReset].conversation } };
                }
           } else {
               this.logger.warn(`No base template found for language ${langToReset} during reset. Using TH default.`);
                this.templateConfig = { conversation: { ...this.languageTemplates['TH'].conversation } };
           }
           
           // Reset cost config
           this.costConfig = {
               rates: {
                   input: { normal: 1.25, long: 2.50 },
                   output: { normal: 5.00, long: 10.00 },
                   caching: { normal: 0.3125, long: 0.625 }
               },
               longPromptThreshold: 12120000
           };

           await this.updateModelDetails(this.MODEL_NAME);

           const defaultSettingsForLang = this.createCompleteLanguageSettings(langToReset);
           defaultSettingsForLang.modelName = this.MODEL_NAME; 
           defaultSettingsForLang.generationConfig = { ...this.generationConfig };
           defaultSettingsForLang.languageDetectionConfig = { ...this.languageDetectionConfig };
           await this.saveLanguageSettings(defaultSettingsForLang, langToReset);

           // Reset language lock system
           this.unlockLanguage();

           this.logger.info(`Configuration for language '${langToReset}' reset successfully and saved. Global defaults applied.`, {
               language: langToReset,
               modelName: this.MODEL_NAME,
               isLocked: this.isLanguageLocked,
               timestamp: Date.now()
           });
           
           return {
               success: true,
               language: langToReset,
               timestamp: Date.now(),
               configInEffect: this.getTemplateConfig(langToReset)
           };
       } catch (error) {
           this.logger.error(`Error resetting configuration for language ${language || this.currentLanguage}:`, error);
           throw error;
       }
   }

   /**
    * ได้รับ template ภาษาต้นฉบับ
    */
   getOriginalLanguageTemplate(language) {
       return this.languageTemplates[language] || this.languageTemplates['TH'];
   }

   /**
    * ตรวจสอบการตั้งค่า
    */
   async validateConfiguration(language = null) {
       try {
           const lang = language || this.currentLanguage;
           
           if (!process.env.GEMINI_API_KEY) {
               throw new Error('GEMINI_API_KEY is not configured in environment variables');
           }
           
           if (!this.MODEL_NAME || typeof this.MODEL_NAME !== 'string') {
               throw new Error('Invalid model name configuration (this.MODEL_NAME)');
           }
           
           const requiredGenConfig = ['temperature', 'topK', 'topP', 'maxOutputTokens'];
           for (const param of requiredGenConfig) {
               if (this.generationConfig[param] === undefined || this.generationConfig[param] === null) {
                   throw new Error(`Missing generation config parameter: ${param}`);
               }
           }
           
           // Validate language detection config
           const requiredDetectionConfig = ['minTextLength', 'englishConfidenceThreshold', 'minEnglishWordsRatio', 'minEnglishWords'];
           for (const param of requiredDetectionConfig) {
               if (this.languageDetectionConfig[param] === undefined || this.languageDetectionConfig[param] === null) {
                   throw new Error(`Missing language detection config parameter: ${param}`);
               }
           }
           
           const templateForLang = this.languageTemplates[lang]?.conversation || 
                                  (lang === this.currentLanguage ? this.templateConfig.conversation : null);

           if (!templateForLang || !templateForLang.personality) {
               const fallbackTemplate = this.languageTemplates['TH']?.conversation;
               if (!fallbackTemplate || !fallbackTemplate.personality) {
                   throw new Error(`Missing personality in template configuration for language: ${lang} and TH fallback.`);
               }
               this.logger.warn(`Missing personality for language ${lang}, using TH fallback for validation purposes.`);
           }
           
           if (!this.costConfig.rates || this.costConfig.longPromptThreshold === undefined ) {
               throw new Error('Invalid cost configuration');
           }
           
           if (!this.supportedLanguages.includes(lang)) {
               throw new Error(`Unsupported language for validation: ${lang}`);
           }
           
           const modelIsValid = await this.validateModelName(this.MODEL_NAME);
           if (!modelIsValid) {
               this.logger.warn(`Configured model ${this.MODEL_NAME} is not currently available or valid according to GoogleAIModelsService.`);
           }

           this.logger.info('Configuration validated successfully', {
               language: lang,
               modelName: this.MODEL_NAME,
               detectionConfig: this.languageDetectionConfig,
               lockStatus: this.getLanguageLockStatus()
           });
           
           return { 
               valid: true, 
               language: lang,
               timestamp: Date.now(),
               lockStatus: this.getLanguageLockStatus()
           };
       } catch (error) {
           this.logger.error('Configuration validation failed:', error);
           return { 
               valid: false, 
               language: language || this.currentLanguage,
               timestamp: Date.now(),
               lockStatus: this.getLanguageLockStatus()
           };
       }
   }

   /**
    * อัปเดตการตั้งค่าการตรวจจับภาษา
    */
   updateLanguageDetectionConfig(newConfig) {
       try {
           if (!newConfig || typeof newConfig !== 'object') {
               throw new Error('Invalid language detection configuration');
           }

           // Validate required fields
           const requiredFields = ['minTextLength', 'englishConfidenceThreshold', 'minEnglishWordsRatio', 'minEnglishWords'];
           for (const field of requiredFields) {
               if (newConfig[field] !== undefined) {
                   if (typeof newConfig[field] !== 'number' || newConfig[field] < 0) {
                       throw new Error(`Invalid value for ${field}: must be a positive number`);
                   }
               }
           }

           // Validate ranges
           if (newConfig.englishConfidenceThreshold !== undefined && 
               (newConfig.englishConfidenceThreshold < 0 || newConfig.englishConfidenceThreshold > 1)) {
               throw new Error('englishConfidenceThreshold must be between 0 and 1');
           }

           if (newConfig.minEnglishWordsRatio !== undefined && 
               (newConfig.minEnglishWordsRatio < 0 || newConfig.minEnglishWordsRatio > 1)) {
               throw new Error('minEnglishWordsRatio must be between 0 and 1');
           }

           // Validate lock setting
           if (newConfig.lockAfterFirstDetection !== undefined && 
               typeof newConfig.lockAfterFirstDetection !== 'boolean') {
               throw new Error('lockAfterFirstDetection must be a boolean');
           }

           // Update config
           this.languageDetectionConfig = {
               ...this.languageDetectionConfig,
               ...newConfig
           };

           // Clear cache to apply new settings
           this.lastLanguageDetection = {
               text: '',
               language: this.currentLanguage,
               timestamp: Date.now(),
               confidence: 1.0
           };

           this.logger.info('Language detection configuration updated', {
               newConfig: this.languageDetectionConfig,
               updatedFields: Object.keys(newConfig)
           });

           return true;
       } catch (error) {
           this.logger.error('Error updating language detection configuration:', error);
           throw error;
       }
   }

   /**
    * ได้รับการตั้งค่าการตรวจจับภาษา
    */
   getLanguageDetectionConfig() {
       return {
           ...this.languageDetectionConfig,
           lastDetection: { ...this.lastLanguageDetection },
           lockStatus: this.getLanguageLockStatus()
       };
   }

   /**
    * ล้างแคชการตรวจจับภาษา
    */
   clearLanguageDetectionCache() {
       this.lastLanguageDetection = {
           text: '',
           language: this.currentLanguage,
           timestamp: Date.now(),
           confidence: 1.0
       };
       
       this.logger.info('Language detection cache cleared');
       return true;
   }

   /**
    * ได้รับสถิติภาษา
    */
   getLanguageStatistics() {
       return {
           currentLanguage: this.currentLanguage,
           supportedLanguages: this.supportedLanguages,
           availableTemplates: Object.keys(this.languageTemplates),
           detectionConfig: this.languageDetectionConfig,
           lastDetection: this.lastLanguageDetection,
           lockStatus: this.getLanguageLockStatus(),
           cacheAge: Date.now() - this.lastLanguageDetection.timestamp,
           languageKeywords: Object.keys(this.languageKeywords).reduce((acc, lang) => {
               acc[lang] = this.languageKeywords[lang].length;
               return acc;
           }, {})
       };
   }

   // Helper method for deep merge of configuration objects
   deepMerge(target, source) {
       const isObject = (obj) => obj && typeof obj === 'object' && !Array.isArray(obj);
       
       if (!isObject(target) || !isObject(source)) {
           return source;
       }

       Object.keys(source).forEach(key => {
           const targetValue = target[key];
           const sourceValue = source[key];

           if (Array.isArray(targetValue) && Array.isArray(sourceValue)) {
               target[key] = sourceValue;
           } else if (isObject(targetValue) && isObject(sourceValue)) {
               target[key] = this.deepMerge(Object.assign({}, targetValue), sourceValue);
           } else {
               target[key] = sourceValue;
           }
       });

       return target;
   }
}

module.exports = ConfigManager;