// aiservices/UnifiedContextFormatter.js
'use strict';

class UnifiedContextFormatter {
    constructor(logger, configManager, productFormatter, knowledgeFormatter) {
        this.logger = logger;
        this.configManager = configManager;
        this.productFormatter = productFormatter;
        this.knowledgeFormatter = knowledgeFormatter;
        
        // Language detection patterns
        this.languagePatterns = {
            TH: /[\\u0E00-\\u0E7F]/,  // Thai characters
            CN: /[\\u4E00-\\u9FFF]/,  // Chinese characters  
            JP: /[\\u3040-\\u309F\\u30A0-\\u30FF]/,  // Hiragana and Katakana
            KR: /[\\uAC00-\\uD7AF]/,  // Hangul
            EN: /^[A-Za-z\\s\\d\\.\\,\\!\\?\\-]+$/  // English
        };
        
        // User language cache
        this.userLanguageCache = new Map();
        this.userContextCache = new Map();
        
        // Default configuration - เพิ่ม maxContentLength
        this.defaultConfig = {
            enabled: true,
            sections: {
                knowledgeContext: { 
                    enabled: true, 
                    order: 1,
                    title: 'ความรู้ที่เกี่ยวข้อง',
                    maxContentLength: 1000000, // เพิ่มเป็น 1MB - ไม่จำกัด
                    summarizeContent: false, // ปิดการย่อ
                    maxResults: 10, // เพิ่มจำนวนผลลัพธ์
                    scoreThreshold: 0.5,
                    groupByCategory: false,
                    includeConfidence: true
                },
                productContext: { 
                    enabled: true, 
                    order: 2,
                    title: 'ข้อมูลสินค้า',
                    useProductFormatter: true,
                    enhanceWithKnowledge: true,
                    maxProducts: 50 // เพิ่มจำนวนสินค้า
                },
                contextIntegration: { 
                    enabled: true,
                    crossReference: true,
                    maxCrossReferences: 10 // เพิ่มจำนวน cross references
                }
            },
            formatting: {
                indentation: {
                    level1: '',
                    level2: '  • ',
                    level3: '    ◦ '
                },
                separators: {
                    section: '\\n\\n',
                    subsection: '\\n',
                    item: '\\n'
                },
                confidenceDisplay: {
                    enabled: true,
                    threshold: 0.7,
                    format: 'ความเชื่อมั่น: {confidence}%'
                }
            }
        };
    }

    // Detect language from text
    detectLanguage(text) {
        try {
            if (!text) return 'TH'; // Default to Thai
            
            // Count characters for each language
            const counts = {};
            for (const [lang, pattern] of Object.entries(this.languagePatterns)) {
                const matches = text.match(pattern);
                counts[lang] = matches ? matches.length : 0;
            }

            // Find language with most characters
            let detectedLang = 'TH';
            let maxCount = 0;
            
            for (const [lang, count] of Object.entries(counts)) {
                if (count > maxCount) {
                    maxCount = count;
                    detectedLang = lang;
                }
            }

            // If no specific language detected, check for English
            if (maxCount === 0 && /[A-Za-z]/.test(text)) {
                detectedLang = 'EN';
            }

            this.logger.debug(`Language detected: ${detectedLang} from query: ${text.substring(0, 50)}`);
            return detectedLang;

        } catch (error) {
            this.logger.error('Error detecting language:', error);
            return 'TH';
        }
    }

    // Get or detect user language
    getUserLanguage(userId, query) {
        // Check cache first
        if (this.userLanguageCache.has(userId)) {
            const cachedLang = this.userLanguageCache.get(userId);
            
            // Verify if current query matches cached language
            const currentLang = this.detectLanguage(query);
            if (currentLang !== cachedLang) {
                this.logger.info(`User ${userId} language changed from ${cachedLang} to ${currentLang}`);
                this.userLanguageCache.set(userId, currentLang);
                return currentLang;
            }
            
            return cachedLang;
        }

        // Detect language for new user
        const detectedLang = this.detectLanguage(query);
        this.userLanguageCache.set(userId, detectedLang);
        
        this.logger.info(`New user ${userId} detected language: ${detectedLang}`);
        return detectedLang;
    }

    // Helper function - ปิดการตัดคำ
    truncateAtWordBoundary(text, maxLength) {
        // ไม่ตัดเลย - return ข้อความเต็ม
        return text || '';
    }

    // Main method to format unified context
    async formatUnifiedContext(options = {}) {
        try {
            const {
                query,
                userId,
                products = [],
                knowledgeResults = [],
                language = null,
                customConfig = null
            } = options;

            // Detect language from query for specific user
            const detectedLang = userId ? this.getUserLanguage(userId, query) : this.detectLanguage(query);
            const lang = language || detectedLang;

            // Create user-specific cache key
            const userCacheKey = userId ? `${userId}_${lang}` : lang;

            // Merge config
            const config = this.mergeConfig(customConfig || this.configManager?.getUnifiedFormatterConfig?.(lang) || this.defaultConfig);

            if (!config.enabled) {
                return this.formatFallbackContext(products, knowledgeResults, lang);
            }

            const sections = [];
            const enabledSections = Object.entries(config.sections)
                .filter(([, sectionConfig]) => sectionConfig.enabled)
                .sort(([, a], [, b]) => (a.order || 99) - (b.order || 99));

            this.logger.info('Formatting unified context for user', {
                userId,
                detectedLanguage: detectedLang,
                usedLanguage: lang,
                namespace: `knowledge-${lang.toLowerCase()}`,
                productsCount: products.length,
                knowledgeCount: knowledgeResults.length,
                enabledSections: enabledSections.map(([key]) => key)
            });

            // Process sections
            for (const [sectionKey, sectionConfig] of enabledSections) {
                let sectionContent = '';

                if (sectionKey === 'knowledgeContext' && knowledgeResults.length > 0) {
                    sectionContent = await this.formatKnowledgeSection(
                        knowledgeResults, 
                        sectionConfig, 
                        config.formatting,
                        lang,
                        userId
                    );
                } else if (sectionKey === 'productContext' && products.length > 0) {
                    sectionContent = await this.formatProductSection(
                        products, 
                        sectionConfig, 
                        config.formatting,
                        lang,
                        knowledgeResults,
                        userId
                    );
                }

                if (sectionContent) {
                    sections.push(sectionContent);
                }
            }

            // Cross-reference with language awareness
            if (config.sections.contextIntegration?.enabled && 
                config.sections.contextIntegration.crossReference &&
                products.length > 0 && knowledgeResults.length > 0) {
                const crossRefContent = this.formatCrossReference(
                    products, 
                    knowledgeResults, 
                    config.formatting,
                    lang,
                    userId
                );
                if (crossRefContent) {
                    sections.push(crossRefContent);
                }
            }

            const result = sections.join(config.formatting.separators.section);
            
            // Cache user context
            if (userId) {
                this.cacheUserContext(userId, lang, {
                    query,
                    result,
                    timestamp: Date.now()
                });
            }
            
            this.logger.info('Unified context formatted successfully for user', {
                userId,
                language: lang,
                namespace: `knowledge-${lang.toLowerCase()}`,
                sectionsCount: sections.length,
                totalLength: result.length
            });

            return result;

        } catch (error) {
            this.logger.error('Error formatting unified context:', error);
            return this.formatFallbackContext(options.products, options.knowledgeResults, options.language);
        }
    }

    // Format knowledge section
    async formatKnowledgeSection(knowledgeResults, sectionConfig, formatting, language, userId) {
        try {
            if (!knowledgeResults || knowledgeResults.length === 0) {
                return '';
            }

            const lines = [];
            
            // Add language-specific title
            const titles = {
                'TH': 'ความรู้ที่เกี่ยวข้อง',
                'EN': 'Related Knowledge',
                'CN': '相关知识',
                'KR': '관련 지식',
                'JP': '関連知識'
            };
            
            lines.push(`${formatting.indentation.level1}${titles[language] || sectionConfig.title}:`);

            // ไม่จำกัดจำนวนผลลัพธ์
            const filteredResults = knowledgeResults
                .filter(result => result.relevance_score >= (sectionConfig.scoreThreshold || 0.5));

            if (filteredResults.length === 0) {
                const noKnowledgeMsg = {
                    'TH': 'ไม่พบความรู้ที่เกี่ยวข้อง',
                    'EN': 'No relevant knowledge found',
                    'JP': '関連する知識が見つかりません',
                    'CN': '未找到相关知识',
                    'KR': '관련 지식을 찾을 수 없습니다'
                };
                lines.push(`${formatting.indentation.level2}${noKnowledgeMsg[language] || noKnowledgeMsg['EN']}`);
                return lines.join(formatting.separators.item);
            }

            // Group by category if enabled
            if (sectionConfig.groupByCategory) {
                const groupedResults = this.groupKnowledgeByCategory(filteredResults);
                
                Object.entries(groupedResults).forEach(([category, results]) => {
                    const categoryLabels = {
                        'TH': 'หมวดหมู่',
                        'EN': 'Category',
                        'CN': '类别',
                        'KR': '카테고리',
                        'JP': 'カテゴリー'
                    };
                    
                    lines.push(`${formatting.indentation.level2}${categoryLabels[language]}: ${category}`);
                    
                    results.forEach((result, index) => {
                        const content = this.formatKnowledgeItem(
                            result, 
                            index, 
                            sectionConfig, 
                            formatting,
                            language
                        );
                        lines.push(content);
                    });
                });
            } else {
                filteredResults.forEach((result, index) => {
                    const content = this.formatKnowledgeItem(
                        result, 
                        index, 
                        sectionConfig, 
                        formatting,
                        language
                    );
                    lines.push(content);
                });
            }

            return lines.join(formatting.separators.item || '\\n');

        } catch (error) {
            this.logger.error('Error formatting knowledge section:', error);
            return '';
        }
    }

    // Format individual knowledge item - ไม่ตัดข้อความ
    formatKnowledgeItem(result, index, sectionConfig, formatting, language) {
        const lines = [];
        
        // ไม่ตัด file name
        if (result.file_name) {
            lines.push(`${formatting.indentation.level2}${index + 1}. ${result.file_name}`);
        }

        // Add language/namespace indicator (only in debug mode)
        if (this.logger.level === 'debug' && result.language && result.namespace) {
            const langIndicator = {
                'TH': `[ภาษา: ${result.language}, Namespace: ${result.namespace}]`,
                'EN': `[Language: ${result.language}, Namespace: ${result.namespace}]`,
                'CN': `[语言: ${result.language}, 命名空间: ${result.namespace}]`,
                'KR': `[언어: ${result.language}, 네임스페이스: ${result.namespace}]`,
                'JP': `[言語: ${result.language}, ネームスペース: ${result.namespace}]`
            };
            lines.push(`${formatting.indentation.level3}${langIndicator[language] || langIndicator['EN']}`);
        }

        // ไม่ตัดเนื้อหา - แสดงเต็ม
        if (result.text) {
            lines.push(`${formatting.indentation.level3}${result.text}`);
        }

        // Confidence score (only if above threshold)
        if (sectionConfig.includeConfidence && result.confidence_score && 
            formatting.confidenceDisplay.enabled) {
            if (result.confidence_score >= formatting.confidenceDisplay.threshold) {
                const confidence = (result.confidence_score * 100).toFixed(1);
                
                const confidenceLabels = {
                    'TH': `ความเชื่อมั่น: ${confidence}%`,
                    'EN': `Confidence: ${confidence}%`,
                    'CN': `置信度: ${confidence}%`,
                    'KR': `신뢰도: ${confidence}%`,
                    'JP': `信頼度: ${confidence}%`
                };
                
                lines.push(`${formatting.indentation.level3}${confidenceLabels[language] || confidenceLabels['EN']}`);
            }
        }

        // Tags if available
        if (result.tags && result.tags.length > 0) {
            const tagLabels = {
                'TH': 'แท็ก',
                'EN': 'Tags',
                'CN': '标签',
                'KR': '태그',
                'JP': 'タグ'
            };
            lines.push(`${formatting.indentation.level3}${tagLabels[language]}: ${result.tags.join(', ')}`);
        }

        return lines.join('\\n');
    }

    // Format product section
    async formatProductSection(products, sectionConfig, formatting, language, knowledgeResults = [], userId) {
        try {
            if (!products || products.length === 0) {
                return '';
            }

            const lines = [];
            
            // Language-specific title
            const titles = {
                'TH': 'ข้อมูลสินค้า',
                'EN': 'Product Information',
                'CN': '产品信息',
                'KR': '제품 정보',
                'JP': '製品情報'
            };
            
            lines.push(`${formatting.indentation.level1}${titles[language] || sectionConfig.title}:`);

            // ไม่จำกัดจำนวนสินค้า
            const limitedProducts = products;

            if (sectionConfig.useProductFormatter && this.productFormatter) {
                // Use existing product formatter
                let formattedProducts = this.productFormatter.formatProducts(limitedProducts);
                
                // Adapt formatting
                formattedProducts = this.adaptProductFormatterOutput(
                    formattedProducts, 
                    formatting,
                    language
                );

                // Enhance with knowledge if enabled
                if (sectionConfig.enhanceWithKnowledge && knowledgeResults.length > 0) {
                    formattedProducts = this.enhanceProductsWithKnowledge(
                        formattedProducts, 
                        knowledgeResults, 
                        formatting,
                        language
                    );
                }

                lines.push(formattedProducts);
            } else {
                // Basic formatter with language support
                limitedProducts.forEach((product, index) => {
                    const productContent = this.formatBasicProduct(product, index, formatting, language);
                    lines.push(productContent);
                });
            }

            return lines.join(formatting.separators.subsection);

        } catch (error) {
            this.logger.error('Error formatting product section:', error);
            return '';
        }
    }

    // Format basic product information - ไม่ตัดข้อความ
    formatBasicProduct(product, index, formatting, language) {
        const lines = [];
        // ไม่ตัดชื่อสินค้า
        const productName = product.product_name || 'ไม่ระบุชื่อ';
        lines.push(`${formatting.indentation.level2}${index + 1}. ${productName}`);
        
        const labels = {
            price: {
                'TH': 'ราคา',
                'EN': 'Price',
                'CN': '价格',
                'KR': '가격',
                'JP': '価格'
            },
            stock: {
                'TH': 'จำนวนคงเหลือ',
                'EN': 'Stock',
                'CN': '库存',
                'KR': '재고',
                'JP': '在庫'
            },
            unit: {
                'TH': 'ชิ้น',
                'EN': 'units',
                'CN': '件',
                'KR': '개',
                'JP': '個'
            },
            category: {
                'TH': 'หมวดหมู่',
                'EN': 'Category',
                'CN': '类别',
                'KR': '카테고리',
                'JP': 'カテゴリー'
            }
        };
        
        if (product.price) {
            lines.push(`${formatting.indentation.level3}${labels.price[language] || labels.price['TH']}: ${product.price}`);
        }
        
        if (product.stock_quantity !== undefined) {
            lines.push(`${formatting.indentation.level3}${labels.stock[language] || labels.stock['TH']}: ${product.stock_quantity} ${labels.unit[language] || labels.unit['TH']}`);
        }

        if (product.category) {
            lines.push(`${formatting.indentation.level3}${labels.category[language] || labels.category['TH']}: ${product.category}`);
        }

        if (product.url) {
            lines.push(`${formatting.indentation.level3}URL: ${product.url}`);
        }

        return lines.join('\\n');
    }

    // Format cross references between products and knowledge
    formatCrossReference(products, knowledgeResults, formatting, language, userId) {
        try {
            if (!products.length || !knowledgeResults.length) {
                return '';
            }

            const crossRefs = this.findCrossReferences(products, knowledgeResults);
            if (crossRefs.length === 0) {
                return '';
            }

            const lines = [];
            const titles = {
                'TH': 'ข้อมูลที่เชื่อมโยงกัน',
                'EN': 'Related Information',
                'JP': '関連情報',
                'CN': '相关信息',
                'KR': '관련 정보'
            };

            lines.push(`${formatting.indentation.level1}${titles[language] || titles['EN']}:`);

            crossRefs.forEach((ref, index) => {
                const descriptionTemplates = {
                    'TH': `สินค้า "${ref.productName}" เชื่อมโยงกับเอกสาร "${ref.knowledgeName}"`,
                    'EN': `Product "${ref.productName}" is related to document "${ref.knowledgeName}"`,
                    'CN': `产品 "${ref.productName}" 与文档 "${ref.knowledgeName}" 相关`,
                    'KR': `제품 "${ref.productName}"이(가) 문서 "${ref.knowledgeName}"과(와) 관련됨`,
                    'JP': `製品「${ref.productName}」は文書「${ref.knowledgeName}」に関連しています`
                };
                
                lines.push(`${formatting.indentation.level2}${index + 1}. ${descriptionTemplates[language] || ref.description}`);
                
                if (ref.matches && ref.matches.length > 0) {
                    const detailsTemplates = {
                        'TH': `คำสำคัญที่ตรงกัน: ${ref.matches.join(', ')}`,
                        'EN': `Matching keywords: ${ref.matches.join(', ')}`,
                        'CN': `匹配关键词: ${ref.matches.join(', ')}`,
                        'KR': `일치하는 키워드: ${ref.matches.join(', ')}`,
                        'JP': `一致するキーワード: ${ref.matches.join(', ')}`
                    };
                    lines.push(`${formatting.indentation.level3}${detailsTemplates[language] || ref.details}`);
                }
            });

            return lines.join(formatting.separators.item);

        } catch (error) {
            this.logger.error('Error formatting cross reference:', error);
            return '';
        }
    }

    // Find cross references between products and knowledge - ไม่จำกัด
    findCrossReferences(products, knowledgeResults) {
        const crossRefs = [];

        try {
            products.forEach(product => {
                knowledgeResults.forEach(knowledge => {
                    if (product.product_name && knowledge.text) {
                        const productKeywords = product.product_name.toLowerCase().split(/\\s+/)
                            .filter(keyword => keyword.length > 2);
                        const knowledgeText = knowledge.text.toLowerCase();

                        const matches = productKeywords.filter(keyword => 
                            knowledgeText.includes(keyword)
                        );

                        if (matches.length > 0) {
                            crossRefs.push({
                                productName: product.product_name, // ไม่ตัด
                                knowledgeName: knowledge.file_name, // ไม่ตัด
                                description: `สินค้า "${product.product_name}" เชื่อมโยงกับเอกสาร "${knowledge.file_name}"`,
                                details: `คำสำคัญที่ตรงกัน: ${matches.join(', ')}`,
                                matches: matches,
                                productId: product.id,
                                knowledgeId: knowledge.id,
                                matchStrength: matches.length / productKeywords.length
                            });
                        }
                    }
                });
            });

            // Sort by match strength - ไม่จำกัดจำนวน
            return crossRefs.sort((a, b) => b.matchStrength - a.matchStrength);

        } catch (error) {
            this.logger.error('Error finding cross references:', error);
            return [];
        }
    }

    // Adapt product formatter output for unified format
    adaptProductFormatterOutput(formattedProducts, formatting, language) {
        const lines = formattedProducts.split('\\n');
        const adaptedLines = lines.map(line => {
            // Translate common product labels based on language
            if (language !== 'TH') {
                const translations = {
                    'EN': {
                        'สินค้าอันดับที่': 'Product #',
                        'ราคา': 'Price',
                        'จำนวน': 'Quantity',
                        'หมวดหมู่': 'Category',
                        'คงเหลือ': 'In stock'
                    },
                    'CN': {
                        'สินค้าอันดับที่': '产品 #',
                        'ราคา': '价格',
                        'จำนวน': '数量',
                        'หมวดหมู่': '类别',
                        'คงเหลือ': '库存'
                    },
                    'KR': {
                        'สินค้าอันดับที่': '제품 #',
                        'ราคา': '가격',
                        'จำนวน': '수량',
                        'หมวดหมู่': '카테고리',
                        'คงเหลือ': '재고'
                    },
                    'JP': {
                        'สินค้าอันดับที่': '製品 #',
                        'ราคา': '価格',
                        'จำนวน': '数量',
                        'หมวดหมู่': 'カテゴリー',
                        'คงเหลือ': '在庫'
                    }
                };

                if (translations[language]) {
                    let translatedLine = line;
                    Object.entries(translations[language]).forEach(([thai, translated]) => {
                        translatedLine = translatedLine.replace(thai, translated);
                    });
                    line = translatedLine;
                }
            }

            // Adjust indentation
            if (line.startsWith('สินค้า') || line.startsWith('Product')) {
                return `${formatting.indentation.level2}${line}`;
            } else if (line.startsWith('  • ')) {
                return `${formatting.indentation.level3}${line.substring(4)}`;
            } else if (line.startsWith('    ◦ ')) {
                return `${formatting.indentation.level3}  ${line.substring(6)}`;
            }
            return line;
        });

        return adaptedLines.join('\\n');
    }

    // Enhance products with knowledge information - ไม่ตัด
    enhanceProductsWithKnowledge(formattedProducts, knowledgeResults, formatting, language) {
        try {
            let enhanced = formattedProducts;

            const enhanceLabels = {
                'TH': 'ข้อมูลเพิ่มเติมจาก',
                'EN': 'Additional info from',
                'CN': '来自的附加信息',
                'KR': '추가 정보 출처',
                'JP': 'からの追加情報'
            };

            // Add all relevant knowledge snippets
            knowledgeResults.forEach(knowledge => {
                if (knowledge.text && knowledge.file_name) {
                    // ไม่ตัดข้อความ
                    enhanced += `\\n${formatting.indentation.level3}${enhanceLabels[language] || enhanceLabels['TH']} ${knowledge.file_name}: ${knowledge.text}`;
                }
            });

            return enhanced;

        } catch (error) {
            this.logger.error('Error enhancing products with knowledge:', error);
            return formattedProducts;
        }
    }

    // Group knowledge by category
    groupKnowledgeByCategory(knowledgeResults) {
        const grouped = {};
        
        knowledgeResults.forEach(result => {
            const category = result.category || 'ไม่ระบุหมวดหมู่';
            if (!grouped[category]) {
                grouped[category] = [];
            }
            grouped[category].push(result);
        });

        return grouped;
    }

    // Format fallback context when main formatting fails - ไม่ตัด
    formatFallbackContext(products, knowledgeResults, language) {
        const sections = [];
        
        const headers = {
            knowledge: {
                'TH': 'ความรู้ที่เกี่ยวข้อง:',
                'EN': 'Related Knowledge:',
                'CN': '相关知识:',
                'KR': '관련 지식:',
                'JP': '関連知識:'
            },
            products: {
                'TH': 'ข้อมูลสินค้าที่เกี่ยวข้อง:',
                'EN': 'Related Product Information:',
                'CN': '相关产品信息:',
                'KR': '관련 제품 정보:',
                'JP': '関連製品情報:'
            }
        };
        
        if (knowledgeResults && knowledgeResults.length > 0) {
            sections.push(headers.knowledge[language] || headers.knowledge['TH']);
            knowledgeResults.forEach((result, index) => {
                // ไม่ตัดข้อความ
                sections.push(`${index + 1}. ${result.file_name}: ${result.text || ''}`);
            });
        }

        if (products && products.length > 0) {
            sections.push('\\n' + (headers.products[language] || headers.products['TH']));
            products.forEach((product, index) => {
                sections.push(`${index + 1}. ${product.product_name || 'ไม่ระบุชื่อ'}`);
                if (product.price) sections.push(`   ราคา: ${product.price}`);
            });
        }

        return sections.join('\\n');
    }

    // Cache user context
    cacheUserContext(userId, language, context) {
        const cacheKey = `${userId}_${language}`;
        
        if (!this.userContextCache.has(userId)) {
            this.userContextCache.set(userId, new Map());
        }
        
        const userCache = this.userContextCache.get(userId);
        userCache.set(language, context);
        
        // No limit on cache size
    }

    // Get cached context for user
    getCachedUserContext(userId, language) {
        if (!this.userContextCache.has(userId)) {
            return null;
        }
        
        const userCache = this.userContextCache.get(userId);
        return userCache.get(language) || null;
    }

    // Clear user cache
    clearUserCache(userId = null) {
        if (userId) {
            this.userLanguageCache.delete(userId);
            this.userContextCache.delete(userId);
            this.logger.info(`Cleared cache for user ${userId}`);
        } else {
            this.userLanguageCache.clear();
            this.userContextCache.clear();
            this.logger.info('Cleared all user caches');
        }
    }

    // Get user statistics
    getUserStatistics() {
        const stats = {
            totalUsers: this.userLanguageCache.size,
            languageDistribution: {},
            contextCacheSize: this.userContextCache.size,
            cachedContexts: []
        };

        // Count language distribution
        for (const [userId, lang] of this.userLanguageCache.entries()) {
            stats.languageDistribution[lang] = (stats.languageDistribution[lang] || 0) + 1;
        }

        // Get cached context info
        for (const [userId, contexts] of this.userContextCache.entries()) {
            for (const [lang, context] of contexts.entries()) {
                stats.cachedContexts.push({
                    userId,
                    language: lang,
                    timestamp: context.timestamp,
                    size: context.result?.length || 0
                });
            }
        }

        return stats;
    }

    // Merge configuration
    mergeConfig(config) {
        const merged = JSON.parse(JSON.stringify(this.defaultConfig));
        
        if (!config) return merged;
        
        // Deep merge
        const deepMerge = (target, source) => {
            Object.keys(source).forEach(key => {
                if (source[key] && typeof source[key] === 'object' && !Array.isArray(source[key])) {
                    if (!target[key]) target[key] = {};
                    deepMerge(target[key], source[key]);
                } else {
                    target[key] = source[key];
                }
            });
        };
        
        deepMerge(merged, config);
        return merged;
    }

    // Configuration methods
    updateConfig(newConfig) {
        if (this.configManager) {
            return this.configManager.updateUnifiedFormatterConfig(newConfig);
        }
        this.defaultConfig = this.mergeConfig(newConfig);
        return true;
    }

    getConfig() {
        if (this.configManager) {
            return this.configManager.getUnifiedFormatterConfig();
        }
        return this.defaultConfig;
    }

    resetConfig() {
        const defaultConfig = {
            enabled: true,
            sections: {
                knowledgeContext: { enabled: true, order: 1 },
                productContext: { enabled: true, order: 2 },
                contextIntegration: { enabled: true }
            }
        };
        
        if (this.configManager) {
            return this.configManager.updateUnifiedFormatterConfig(defaultConfig);
        }
        
        this.defaultConfig = this.mergeConfig(defaultConfig);
        return true;
    }

    // Health check
    healthCheck() {
        return {
            status: 'healthy',
            userCacheSize: this.userLanguageCache.size,
            contextCacheSize: this.userContextCache.size,
            statistics: this.getUserStatistics()
        };
    }
}

module.exports = UnifiedContextFormatter;