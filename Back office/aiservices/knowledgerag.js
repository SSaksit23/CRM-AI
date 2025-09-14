'use strict';

const { Pinecone } = require('@pinecone-database/pinecone');
const { OpenAIEmbeddings } = require('@langchain/openai');
const { RecursiveCharacterTextSplitter } = require('langchain/text_splitter');
const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');

// Import DocumentProcessor
const DocumentProcessor = require('./cor_services/DocumentProcessor');

class KnowledgeRAG {
    constructor(logger) {
        this.logger = logger;
        this.pinecone = null;
        this.index = null;
        this.embeddings = {};  // Store embeddings by language
        this.textSplitters = {}; // Store text splitters by language
        this.documentProcessor = null;
        this.initialized = false;
        
        // Language namespaces configuration
        this.SUPPORTED_LANGUAGES = ['TH', 'EN', 'CN', 'KR', 'JP'];
        this.DEFAULT_LANGUAGE = 'TH';
        
        // Language-specific configurations
        this.languageConfigs = {
            TH: {
                namespace: 'knowledge-th',
                chunkSize: 2000,
                chunkOverlap: 200,
                embeddingModel: 'text-embedding-3-large',
                separators: ['\n\n', '\n', ' ', '']
            },
            EN: {
                namespace: 'knowledge-en',
                chunkSize: 2000,
                chunkOverlap: 200,
                embeddingModel: 'text-embedding-3-large',
                separators: ['\n\n', '\n', '. ', ' ', '']
            },
            CN: {
                namespace: 'knowledge-cn',
                chunkSize: 1500,
                chunkOverlap: 150,
                embeddingModel: 'text-embedding-3-large',
                separators: ['。', '！', '？', '\n\n', '\n', ' ']
            },
            KR: {
                namespace: 'knowledge-kr',
                chunkSize: 1800,
                chunkOverlap: 180,
                embeddingModel: 'text-embedding-3-large',
                separators: ['. ', '! ', '? ', '\n\n', '\n', ' ']
            },
            JP: {
                namespace: 'knowledge-jp',
                chunkSize: 1500,
                chunkOverlap: 150,
                embeddingModel: 'text-embedding-3-large',
                separators: ['。', '！', '？', '\n\n', '\n', ' ']
            }
        };
        
        // Configuration
        this.config = {
            pinecone: {
                apiKey: process.env.PINECONE_API_KEY,
                indexName: process.env.PINECONE_INDEX_NAME1 || 'knowledge-base'
            },
            openai: {
                apiKey: process.env.OPENAI_API_KEY
            },
            search: {
                topK: 5,
                scoreThreshold: 0.2,
                maxTokens: 8000,
                crossLanguageSearch: false // Enable/disable cross-language search
            },
            embedding: {
                dimension: 3072 // text-embedding-3-large dimension
            }
        };

        // Knowledge storage paths per language
        this.knowledgeBasePath = path.join(__dirname, '..', 'data', 'knowledge');
        this.metadataPaths = {};
        
        // Initialize metadata paths for each language
        this.SUPPORTED_LANGUAGES.forEach(lang => {
            this.metadataPaths[lang] = path.join(this.knowledgeBasePath, `metadata_${lang.toLowerCase()}.json`);
        });
        
        // Initialize directory and DocumentProcessor
        this.ensureDirectoryExists();
        this.documentProcessor = new DocumentProcessor(logger);
    }

    // Detect language from text
    detectLanguage(text) {
        try {
            if (!text) return this.DEFAULT_LANGUAGE;
            
            // Language detection patterns
            const patterns = {
                TH: /[\u0E00-\u0E7F]/,  // Thai characters
                CN: /[\u4E00-\u9FFF]/,  // Chinese characters
                JP: /[\u3040-\u309F\u30A0-\u30FF]/,  // Hiragana and Katakana
                KR: /[\uAC00-\uD7AF]/,  // Hangul
                EN: /^[A-Za-z\s\d\.\,\!\?\-]+$/  // English (if no other scripts detected)
            };

            // Count characters for each language
            const counts = {};
            for (const [lang, pattern] of Object.entries(patterns)) {
                const matches = text.match(pattern);
                counts[lang] = matches ? matches.length : 0;
            }

            // Find language with most characters
            let detectedLang = this.DEFAULT_LANGUAGE;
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

            this.logger.debug(`Language detected: ${detectedLang} for text sample: ${text.substring(0, 50)}`);
            return detectedLang;

        } catch (error) {
            this.logger.error('Error detecting language:', error);
            return this.DEFAULT_LANGUAGE;
        }
    }

    // Initialize RAG system with language support
    async initialize() {
        try {
            // Validate environment variables
            if (!this.config.pinecone.apiKey) {
                throw new Error('PINECONE_API_KEY is required');
            }
            
            if (!this.config.openai.apiKey) {
                throw new Error('OPENAI_API_KEY is required');
            }

            // Initialize Pinecone
            this.pinecone = new Pinecone({
                apiKey: this.config.pinecone.apiKey
            });

            this.logger.info('Pinecone client initialized');

            // Initialize embeddings and text splitters for each language
            for (const lang of this.SUPPORTED_LANGUAGES) {
                const langConfig = this.languageConfigs[lang];
                
                // Initialize embeddings for this language
                this.embeddings[lang] = new OpenAIEmbeddings({
                    openAIApiKey: this.config.openai.apiKey,
                    modelName: langConfig.embeddingModel,
                    dimensions: this.config.embedding.dimension
                });

                // Initialize text splitter for this language
                this.textSplitters[lang] = new RecursiveCharacterTextSplitter({
                    chunkSize: langConfig.chunkSize,
                    chunkOverlap: langConfig.chunkOverlap,
                    separators: langConfig.separators
                });

                this.logger.info(`Initialized embeddings and text splitter for language: ${lang}`);
            }

            // Initialize Pinecone index with namespaces
            await this.initializePineconeIndex();

            // Test DocumentProcessor
            if (this.documentProcessor) {
                const testResult = await this.documentProcessor.testGeminiAPI();
                this.logger.info('DocumentProcessor Gemini test:', testResult);
            }

            this.initialized = true;
            this.logger.info('KnowledgeRAG system initialized successfully with multi-language support');

            return true;
        } catch (error) {
            this.logger.error('Error initializing KnowledgeRAG:', error);
            this.initialized = false;
            throw error;
        }
    }

    // Initialize Pinecone index with namespace support
    async initializePineconeIndex() {
        try {
            // Check if index exists
            const indexList = await this.pinecone.listIndexes();
            const indexExists = indexList.indexes?.some(
                index => index.name === this.config.pinecone.indexName
            );

            if (!indexExists) {
                this.logger.info(`Creating Pinecone index: ${this.config.pinecone.indexName}`);
                
                await this.pinecone.createIndex({
                    name: this.config.pinecone.indexName,
                    dimension: this.config.embedding.dimension,
                    metric: 'cosine',
                    spec: {
                        serverless: {
                            cloud: 'aws',
                            region: 'us-west-2'
                        }
                    }
                });

                this.logger.info('Pinecone index created, waiting for initialization...');
                
                // Wait for index to be ready
                let indexReady = false;
                let attempts = 0;
                const maxAttempts = 30;
                
                while (!indexReady && attempts < maxAttempts) {
                    await new Promise(resolve => setTimeout(resolve, 10000));
                    
                    try {
                        const indexDescription = await this.pinecone.describeIndex(this.config.pinecone.indexName);
                        if (indexDescription.status?.ready) {
                            indexReady = true;
                            this.logger.info('Pinecone index is ready');
                        }
                    } catch (error) {
                        this.logger.debug(`Index not ready yet, attempt ${attempts + 1}/${maxAttempts}`);
                    }
                    
                    attempts++;
                }
                
                if (!indexReady) {
                    throw new Error('Pinecone index failed to initialize within timeout period');
                }
            }

            // Get index reference
            this.index = this.pinecone.index(this.config.pinecone.indexName);
            
            // Log namespace information
            this.logger.info(`Pinecone index initialized with namespaces:`, {
                indexName: this.config.pinecone.indexName,
                namespaces: Object.values(this.languageConfigs).map(c => c.namespace),
                dimension: this.config.embedding.dimension
            });

        } catch (error) {
            this.logger.error('Error initializing Pinecone index:', error);
            throw error;
        }
    }

    // Add knowledge with language detection and namespace
    async addKnowledge(knowledge, language = null) {
        try {
            if (!this.initialized) {
                await this.initialize();
            }

            // Validate required fields
            if (!knowledge.category || !knowledge.file_name || !knowledge.text) {
                throw new Error('Missing required fields: category, file_name, text');
            }

            // Detect or use provided language
            const detectedLanguage = language || knowledge.language || this.detectLanguage(knowledge.text);
            const lang = this.SUPPORTED_LANGUAGES.includes(detectedLanguage) ? detectedLanguage : this.DEFAULT_LANGUAGE;
            const langConfig = this.languageConfigs[lang];

            this.logger.info(`Adding knowledge in language: ${lang}`, {
                category: knowledge.category,
                file_name: knowledge.file_name,
                namespace: langConfig.namespace
            });

            // Generate unique ID with language prefix
            const knowledgeId = `${lang}_${this.generateKnowledgeId(knowledge)}`;

            // Prepare document metadata
            const metadata = {
                id: knowledgeId,
                category: knowledge.category,
                file_name: knowledge.file_name,
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString(),
                word_count: knowledge.text.split(' ').length,
                language: lang,
                namespace: langConfig.namespace,
                tags: knowledge.tags || [],
                source: knowledge.source || 'manual'
            };

            // Use language-specific text splitter
            const textSplitter = this.textSplitters[lang];
            const textChunks = await textSplitter.splitText(knowledge.text);
            
            this.logger.info(`Splitting knowledge into ${textChunks.length} chunks`, {
                knowledgeId,
                category: knowledge.category,
                language: lang,
                namespace: langConfig.namespace,
                originalLength: knowledge.text.length
            });

            // Generate embeddings using language-specific model
            const embedModel = this.embeddings[lang];
            const vectors = [];
            
            for (let i = 0; i < textChunks.length; i++) {
                const chunk = textChunks[i];
                const chunkId = `${knowledgeId}_chunk_${i}`;
                
                this.logger.debug(`Generating embedding for chunk ${i + 1}/${textChunks.length}`, {
                    chunkId,
                    chunkLength: chunk.length,
                    language: lang
                });
                
                // Generate embedding
                const embedding = await embedModel.embedQuery(chunk);
                
                // Validate embedding dimension
                if (embedding.length !== this.config.embedding.dimension) {
                    this.logger.warn(`Embedding dimension mismatch: expected ${this.config.embedding.dimension}, got ${embedding.length}`);
                }
                
                // Prepare vector for Pinecone with namespace
                const vector = {
                    id: chunkId,
                    values: embedding,
                    metadata: {
                        ...metadata,
                        chunk_index: i,
                        chunk_count: textChunks.length,
                        chunk_id: chunkId,
                        text: chunk
                    }
                };
                
                vectors.push(vector);
            }

            // Upsert vectors to Pinecone in the language-specific namespace
            const batchSize = 100;
            for (let i = 0; i < vectors.length; i += batchSize) {
                const batch = vectors.slice(i, i + batchSize);
                await this.index.namespace(langConfig.namespace).upsert(batch);
                
                this.logger.debug(`Upserted batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(vectors.length / batchSize)} to namespace ${langConfig.namespace}`);
            }
            
            this.logger.info(`Added knowledge to Pinecone`, {
                knowledgeId,
                vectorCount: vectors.length,
                chunks: textChunks.length,
                language: lang,
                namespace: langConfig.namespace,
                embeddingModel: langConfig.embeddingModel,
                dimension: this.config.embedding.dimension
            });

            // Save metadata to language-specific storage
            await this.saveKnowledgeMetadata(knowledgeId, {
                ...metadata,
                text: knowledge.text,
                vector_ids: vectors.map(v => v.id),
                chunk_count: textChunks.length,
                embedding_model: langConfig.embeddingModel,
                embedding_dimension: this.config.embedding.dimension
            }, lang);

            this.logger.info('Knowledge added successfully', {
                id: knowledgeId,
                category: knowledge.category,
                file_name: knowledge.file_name,
                language: lang,
                namespace: langConfig.namespace
            });

            return {
                success: true,
                id: knowledgeId,
                language: lang,
                namespace: langConfig.namespace,
                chunks: textChunks.length,
                vector_ids: vectors.map(v => v.id),
                embedding_model: langConfig.embeddingModel,
                embedding_dimension: this.config.embedding.dimension
            };

        } catch (error) {
            this.logger.error('Error adding knowledge:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // Search knowledge with language-specific namespace
async searchKnowledge(query, options = {}) {
    try {
        if (!this.initialized) {
            await this.initialize();
        }

        // Detect language from query or use provided language
        const queryLanguage = options.language || this.detectLanguage(query);
        const searchLanguages = options.crossLanguage ? this.SUPPORTED_LANGUAGES : [queryLanguage];

        const searchOptions = {
            topK: options.topK || this.config.search.topK,
            filter: options.filter || {},
            scoreThreshold: options.scoreThreshold || this.config.search.scoreThreshold
        };

        this.logger.info('Searching knowledge', {
            query: query.substring(0, 100),
            languages: searchLanguages,
            options: searchOptions
        });

        let allResults = [];

        // Search in each language namespace
        for (const lang of searchLanguages) {
            const langConfig = this.languageConfigs[lang];
            const embedModel = this.embeddings[lang];

            this.logger.debug(`Searching in namespace: ${langConfig.namespace}`);

            // Generate query embedding
            const queryEmbedding = await embedModel.embedQuery(query);

            // Validate embedding dimension
            if (queryEmbedding.length !== this.config.embedding.dimension) {
                this.logger.warn(`Query embedding dimension mismatch for ${lang}: expected ${this.config.embedding.dimension}, got ${queryEmbedding.length}`);
            }

            // Build Pinecone query for this namespace - FIX HERE
            const pineconeQuery = {
                vector: queryEmbedding,
                topK: searchOptions.topK,
                includeMetadata: true,
                includeValues: false
                // Remove namespace from here - it should be in the query call
            };

            // Add filter if specified
            if (Object.keys(searchOptions.filter).length > 0) {
                pineconeQuery.filter = searchOptions.filter;
            }

            // Perform search - FIX: Use namespace properly
            let searchResults;
            try {
                // Correct way to query with namespace
                searchResults = await this.index.namespace(langConfig.namespace).query(pineconeQuery);
            } catch (queryError) {
                this.logger.error(`Error querying namespace ${langConfig.namespace}:`, queryError);
                continue; // Skip this namespace if error
            }

            this.logger.debug(`Pinecone search completed for ${lang}`, {
                namespace: langConfig.namespace,
                totalResults: searchResults.matches?.length || 0
            });

            // Process and add results
            const languageResults = (searchResults.matches || [])
                .filter(match => match.score >= searchOptions.scoreThreshold)
                .map(match => {
                    const metadata = match.metadata || {};
                    
                    return {
                        id: metadata.id,
                        category: metadata.category,
                        file_name: metadata.file_name,
                        text: metadata.text,
                        relevance_score: match.score,
                        confidence_score: this.calculateConfidenceScore(match.score),
                        chunk_index: metadata.chunk_index,
                        chunk_count: metadata.chunk_count,
                        created_at: metadata.created_at,
                        updated_at: metadata.updated_at,
                        word_count: metadata.word_count,
                        language: lang,
                        namespace: langConfig.namespace,
                        tags: metadata.tags,
                        source: metadata.source,
                        chunk_id: metadata.chunk_id,
                        embedding_model: langConfig.embeddingModel
                    };
                });

            allResults = allResults.concat(languageResults);
        }

        // Sort all results by relevance score
        allResults.sort((a, b) => b.relevance_score - a.relevance_score);

        // Limit to topK across all languages
        const finalResults = allResults.slice(0, searchOptions.topK);

        this.logger.info('Knowledge search completed', {
            totalResults: allResults.length,
            filteredResults: finalResults.length,
            query: query.substring(0, 50),
            languagesSearched: searchLanguages
        });

        return {
            success: true,
            query,
            results: finalResults,
            total_results: finalResults.length,
            languages_searched: searchLanguages,
            search_options: searchOptions
        };

    } catch (error) {
        this.logger.error('Error searching knowledge:', error);
        return {
            success: false,
            error: error.message,
            query,
            results: []
        };
    }
}

    // Delete knowledge from specific language namespace
    async deleteKnowledge(knowledgeId) {
        try {
            if (!this.initialized) {
                await this.initialize();
            }

            // Extract language from knowledgeId (format: LANG_hash)
            const lang = knowledgeId.split('_')[0];
            if (!this.SUPPORTED_LANGUAGES.includes(lang)) {
                throw new Error(`Invalid language in knowledge ID: ${lang}`);
            }

            const langConfig = this.languageConfigs[lang];

            // Get metadata to find vector IDs
            const metadata = await this.getKnowledgeMetadata(knowledgeId, lang);
            if (!metadata) {
                throw new Error(`Knowledge with ID ${knowledgeId} not found`);
            }

            // Delete vectors from Pinecone namespace
            await this.deleteKnowledgeVectors(knowledgeId, lang);

            // Delete local metadata
            await this.deleteKnowledgeMetadata(knowledgeId, lang);

            this.logger.info('Knowledge deleted successfully', {
                id: knowledgeId,
                language: lang,
                namespace: langConfig.namespace,
                category: metadata.category,
                file_name: metadata.file_name
            });

            return {
                success: true,
                id: knowledgeId,
                language: lang,
                namespace: langConfig.namespace,
                deleted_chunks: metadata.chunk_count || 0
            };

        } catch (error) {
            this.logger.error('Error deleting knowledge:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // Helper: Delete knowledge vectors from specific namespace
async deleteKnowledgeVectors(knowledgeId, language) {
    try {
        const langConfig = this.languageConfigs[language];
        const metadata = await this.getKnowledgeMetadata(knowledgeId, language);
        
        if (metadata && metadata.vector_ids) {
            // Delete vectors in batches from the specific namespace
            const batchSize = 100;
            for (let i = 0; i < metadata.vector_ids.length; i += batchSize) {
                const batch = metadata.vector_ids.slice(i, i + batchSize);
                // FIX: Use delete instead of deleteMany for namespace
                await this.index.namespace(langConfig.namespace).deleteMany(batch);
            }
            
            this.logger.info('Deleted vectors from Pinecone', { 
                knowledgeId,
                language,
                namespace: langConfig.namespace,
                vectorCount: metadata.vector_ids.length 
            });
        }
    } catch (error) {
        this.logger.error('Error deleting vectors:', error);
        throw error;
    }
}

    // Get knowledge by category with language filter
    async listKnowledgeByCategory(category = null, language = null) {
        try {
            const languagesToSearch = language ? [language] : this.SUPPORTED_LANGUAGES;
            let allKnowledge = [];

            for (const lang of languagesToSearch) {
                const metadata = await this.getAllKnowledgeMetadata(lang);
                let langKnowledge = Object.values(metadata);
                
                if (category) {
                    langKnowledge = langKnowledge.filter(
                        knowledge => knowledge.category === category
                    );
                }

                // Add language info to each item
                langKnowledge = langKnowledge.map(item => ({
                    ...item,
                    language: lang,
                    namespace: this.languageConfigs[lang].namespace
                }));

                allKnowledge = allKnowledge.concat(langKnowledge);
            }

            // Sort by updated_at descending
            allKnowledge.sort((a, b) => 
                new Date(b.updated_at) - new Date(a.updated_at)
            );

            return {
                success: true,
                knowledge: allKnowledge,
                total: allKnowledge.length,
                category: category || 'all',
                languages: languagesToSearch
            };

        } catch (error) {
            this.logger.error('Error listing knowledge:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // Get categories across all languages or specific language
    async getCategories(language = null) {
        try {
            const languagesToSearch = language ? [language] : this.SUPPORTED_LANGUAGES;
            const categoriesByLanguage = {};
            const allCategories = {};

            for (const lang of languagesToSearch) {
                const metadata = await this.getAllKnowledgeMetadata(lang);
                categoriesByLanguage[lang] = {};

                Object.values(metadata).forEach(knowledge => {
                    const category = knowledge.category || 'uncategorized';
                    
                    // Count by language
                    categoriesByLanguage[lang][category] = (categoriesByLanguage[lang][category] || 0) + 1;
                    
                    // Count overall
                    allCategories[category] = (allCategories[category] || 0) + 1;
                });
            }

            return {
                success: true,
                categories: allCategories,
                categoriesByLanguage,
                total_categories: Object.keys(allCategories).length,
                languages: languagesToSearch
            };

        } catch (error) {
            this.logger.error('Error getting categories:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // Generate context for AI from search results with language awareness
    async generateContext(query, options = {}) {
        try {
            const searchResults = await this.searchKnowledge(query, options);
            
            if (!searchResults.success || searchResults.results.length === 0) {
                return {
                    success: false,
                    context: '',
                    sources: []
                };
            }

            const contextParts = [];
            const sources = [];

            // Group results by language for better organization
            const resultsByLanguage = {};
            searchResults.results.forEach(result => {
                if (!resultsByLanguage[result.language]) {
                    resultsByLanguage[result.language] = [];
                }
                resultsByLanguage[result.language].push(result);
            });

            // Format context by language
            Object.entries(resultsByLanguage).forEach(([lang, langResults]) => {
                const langHeaders = {
                    TH: 'ความรู้ภาษาไทย',
                    EN: 'English Knowledge',
                    CN: '中文知识',
                    KR: '한국어 지식',
                    JP: '日本語の知識'
                };

                contextParts.push(`[${langHeaders[lang] || lang}]`);

                langResults.forEach((result, index) => {
                    const contextPart = [
                        `${index + 1}. ${result.category} - ${result.file_name}`,
                        result.text,
                        `(Confidence: ${(result.confidence_score * 100).toFixed(1)}%)`
                    ].join('\n');

                    contextParts.push(contextPart);
                    
                    sources.push({
                        id: result.id,
                        category: result.category,
                        file_name: result.file_name,
                        language: result.language,
                        namespace: result.namespace,
                        relevance_score: result.relevance_score,
                        confidence_score: result.confidence_score,
                        chunk_index: result.chunk_index
                    });
                });
            });

            const context = contextParts.join('\n\n---\n\n');

            return {
                success: true,
                context,
                sources,
                total_sources: sources.length,
                languages: Object.keys(resultsByLanguage),
                query
            };

        } catch (error) {
            this.logger.error('Error generating context:', error);
            return {
                success: false,
                context: '',
                sources: [],
                error: error.message
            };
        }
    }

    // Helper: Save knowledge metadata to language-specific storage
    async saveKnowledgeMetadata(knowledgeId, metadata, language) {
        try {
            const metadataPath = this.metadataPaths[language];
            let allMetadata = {};
            
            try {
                const existingData = await fs.readFile(metadataPath, 'utf8');
                allMetadata = JSON.parse(existingData);
            } catch (error) {
                // File doesn't exist or is empty, start with empty object
            }

            allMetadata[knowledgeId] = metadata;

            await fs.writeFile(
                metadataPath, 
                JSON.stringify(allMetadata, null, 2), 
                'utf8'
            );

            this.logger.debug('Saved knowledge metadata', { 
                knowledgeId, 
                language,
                file: metadataPath 
            });
        } catch (error) {
            this.logger.error('Error saving metadata:', error);
            throw error;
        }
    }

    // Helper: Get knowledge metadata from language-specific storage
    async getKnowledgeMetadata(knowledgeId, language) {
        try {
            const allMetadata = await this.getAllKnowledgeMetadata(language);
            return allMetadata[knowledgeId] || null;
        } catch (error) {
            this.logger.error('Error getting metadata:', error);
            return null;
        }
    }

    // Helper: Get all knowledge metadata for a specific language
    async getAllKnowledgeMetadata(language) {
        try {
            const metadataPath = this.metadataPaths[language];
            const data = await fs.readFile(metadataPath, 'utf8');
            return JSON.parse(data);
        } catch (error) {
            if (error.code === 'ENOENT') {
                return {}; // File doesn't exist
            }
            this.logger.error('Error reading metadata file:', error);
            throw error;
        }
    }

    // Helper: Delete knowledge metadata from language-specific storage
    async deleteKnowledgeMetadata(knowledgeId, language) {
        try {
            const metadataPath = this.metadataPaths[language];
            const allMetadata = await this.getAllKnowledgeMetadata(language);
            delete allMetadata[knowledgeId];

            await fs.writeFile(
                metadataPath, 
                JSON.stringify(allMetadata, null, 2), 
                'utf8'
            );

            this.logger.debug('Deleted knowledge metadata', { 
                knowledgeId,
                language 
            });
        } catch (error) {
            this.logger.error('Error deleting metadata:', error);
            throw error;
        }
    }

    // Health check with namespace information
    async healthCheck() {
        try {
            const status = {
                initialized: this.initialized,
                pinecone_connected: false,
                embeddings_ready: {},
                index_ready: false,
                index_stats_by_namespace: {},
                local_knowledge_count_by_language: {},
                supported_languages: this.SUPPORTED_LANGUAGES,
                default_language: this.DEFAULT_LANGUAGE
            };

            if (this.initialized) {
                // Check Pinecone connection
                try {
                    const indexList = await this.pinecone.listIndexes();
                    status.pinecone_connected = true;

                    const indexExists = indexList.indexes?.some(
                        index => index.name === this.config.pinecone.indexName
                    );

                    if (indexExists && this.index) {
                        status.index_ready = true;
                        
                        // Get stats for each namespace
                        for (const lang of this.SUPPORTED_LANGUAGES) {
                            const namespace = this.languageConfigs[lang].namespace;
                            try {
                                const stats = await this.index.describeIndexStats({
                                    filter: { namespace: { '$eq': namespace } }
                                });
                                status.index_stats_by_namespace[lang] = stats;
                            } catch (error) {
                                this.logger.warn(`Failed to get stats for namespace ${namespace}:`, error);
                            }
                        }
                    }
                } catch (error) {
                    this.logger.warn('Pinecone health check failed:', error);
                }

                // Check embeddings for each language
                for (const lang of this.SUPPORTED_LANGUAGES) {
                    try {
                        const embedModel = this.embeddings[lang];
                        const testEmbedding = await embedModel.embedQuery("test");
                        status.embeddings_ready[lang] = {
                            ready: true,
                            dimension: testEmbedding.length,
                            model: this.languageConfigs[lang].embeddingModel
                        };
                    } catch (error) {
                        status.embeddings_ready[lang] = {
                            ready: false,
                            error: error.message
                        };
                    }
                }

                // Count local knowledge by language
                for (const lang of this.SUPPORTED_LANGUAGES) {
                    try {
                        const metadata = await this.getAllKnowledgeMetadata(lang);
                        status.local_knowledge_count_by_language[lang] = Object.keys(metadata).length;
                    } catch (error) {
                        status.local_knowledge_count_by_language[lang] = 0;
                    }
                }
            }

            return {
                success: true,
                status,
                timestamp: new Date().toISOString()
            };

        } catch (error) {
            this.logger.error('Health check failed:', error);
            return {
                success: false,
                error: error.message,
                timestamp: new Date().toISOString()
            };
        }
    }

    // Get system statistics with language breakdown
    async getStatistics() {
        try {
            const stats = {
                total_knowledge: 0,
                by_language: {},
                categories: {},
                languages: {},
                sources: {},
                total_words: 0,
                total_chunks: 0,
                oldest_entry: null,
                newest_entry: null
            };

            for (const lang of this.SUPPORTED_LANGUAGES) {
                const metadata = await this.getAllKnowledgeMetadata(lang);
                const langKnowledge = Object.values(metadata);

                stats.by_language[lang] = {
                    total: langKnowledge.length,
                    categories: {},
                    total_words: 0,
                    total_chunks: 0
                };

                langKnowledge.forEach(k => {
                    // Overall stats
                    stats.total_knowledge++;
                    stats.total_words += k.word_count || 0;
                    stats.total_chunks += k.chunk_count || 0;

                    // Language-specific stats
                    stats.by_language[lang].total_words += k.word_count || 0;
                    stats.by_language[lang].total_chunks += k.chunk_count || 0;

                    // Categories
                    const category = k.category || 'uncategorized';
                    stats.categories[category] = (stats.categories[category] || 0) + 1;
                    stats.by_language[lang].categories[category] = 
                        (stats.by_language[lang].categories[category] || 0) + 1;

                    // Sources
                    const source = k.source || 'unknown';
                    stats.sources[source] = (stats.sources[source] || 0) + 1;

                    // Track dates
                    const createdAt = new Date(k.created_at);
                    if (!stats.oldest_entry || createdAt < new Date(stats.oldest_entry)) {
                        stats.oldest_entry = k.created_at;
                    }
                    if (!stats.newest_entry || createdAt > new Date(stats.newest_entry)) {
                        stats.newest_entry = k.created_at;
                    }
                });

                // Count language usage
                stats.languages[lang] = langKnowledge.length;
            }

            return {
                success: true,
                statistics: stats,
                timestamp: new Date().toISOString()
            };

        } catch (error) {
            this.logger.error('Error getting statistics:', error);
            return {
                success: false,
                error: error.message
            };
        }
    }

    // Helper methods
    generateKnowledgeId(knowledge) {
        const source = `${knowledge.category}_${knowledge.file_name}_${Date.now()}`;
        return crypto.createHash('md5').update(source).digest('hex');
    }

    calculateConfidenceScore(relevanceScore) {
        return Math.min(1, Math.max(0, relevanceScore * 1.2));
    }

    async ensureDirectoryExists() {
        try {
            await fs.mkdir(this.knowledgeBasePath, { recursive: true });
            this.logger.info(`Knowledge base directory ensured: ${this.knowledgeBasePath}`);
        } catch (error) {
            this.logger.error('Error creating knowledge directory:', error);
            throw error;
        }
    }
}

module.exports = KnowledgeRAG;