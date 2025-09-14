// services/VectorDBService.js
'use strict';

const { OpenAI } = require('openai');
const { Pinecone } = require('@pinecone-database/pinecone');
const _ = require('lodash');
const NodeCache = require('node-cache');
const fs = require('fs').promises;
const path = require('path');

class VectorDBService {
    constructor(logger) {
        this.logger = logger;
        this.initialized = false;
        this.embedCache = new NodeCache({ stdTTL: 86400 }); // 24 hours
    }

    async search(embedding, topK = 10, filter = null) {
    try {
        if (!this.initialized) {
            throw new Error('Vector DB service not initialized');
        }

        if (!embedding || embedding.length !== 3072) {
            throw new Error('Invalid embedding dimension');
        }

        const queryParams = {
            vector: embedding,
            topK: topK,
            includeMetadata: true,
            includeValues: false
        };

        // เพิ่ม filter ถ้ามี
        if (filter && Object.keys(filter).length > 0) {
            queryParams.filter = filter;
        }

        this.logger.info('🎯 Vector search with parameters:', {
            topK: topK,
            embedding: !!embedding,
            embeddingLength: embedding ? embedding.length : 0,
            filter: filter || {},
            hasFilter: !!(filter && Object.keys(filter).length > 0)
        });

        const results = await this.index.query(queryParams);

        if (!results || !results.matches) {
            this.logger.warn('Search returned no results or invalid response structure');
            return [];
        }

        this.logger.info('📊 Raw vector results from DB:', {
            count: results.matches.length,
            results: results.matches.map(match => ({
                id: match.id,
                score: match.score,
                productName: match.metadata?.product_name || match.metadata?.name,
                hasMetadata: !!match.metadata
            }))
        });

        return results.matches.map(match => {
            const transformedResult = {
                id: match.id,
                score: match.score,
                metadata: match.metadata || {}
            };
            
            this.logger.info('🔄 Transformed result:', {
                originalId: match.id,
                transformedId: transformedResult.id,
                score: match.score,
                productName: match.metadata?.product_name || match.metadata?.name
            });
            
            return transformedResult;
        });
        
    } catch (error) {
        this.logger.error('Error searching vector DB:', error);
        throw error;
    }
}


    async initialize(apiKey, indexName) {
        try {
            if (!apiKey || !indexName) {
                throw new Error('API key and index name are required');
            }

            this.openai = new OpenAI({ 
                apiKey: process.env.OPENAI_API_KEY 
            });

            this.pinecone = new Pinecone({
                apiKey: apiKey
            });

            this.indexName = indexName;
            this.index = this.pinecone.index(this.indexName);

            await this.verifyConnection();
            
            this.initialized = true;
            this.logger.info('Vector DB service initialized successfully');
            
            return true;
        } catch (error) {
            this.initialized = false;
            this.logger.error('Failed to initialize vector DB service:', error);
            throw error;
        }
    }

    async verifyConnection() {
        try {
            const stats = await this.index.describeIndexStats();
            this.logger.info('Connected to Pinecone index', {
                indexName: this.indexName,
                vectorCount: stats.totalVectorCount
            });
            return true;
        } catch (error) {
            throw new Error(`Pinecone connection failed: ${error.message}`);
        }
    }

    async getEmbedding(text) {
        const cacheKey = `emb_${Buffer.from(text).toString('base64')}`;
        const cached = this.embedCache.get(cacheKey);
        if (cached) return cached;

        const response = await this.openai.embeddings.create({
            input: text,
            model: "text-embedding-3-large"
        });

        if (!response.data?.[0]?.embedding) {
            throw new Error('Invalid embedding response');
        }

        const embedding = response.data[0].embedding;
        this.embedCache.set(cacheKey, embedding);
        return embedding;
    }

    async upsertVector(id, values, metadata) {
        if (!this.initialized) {
            throw new Error('Vector DB service not initialized');
        }

        try {
            await this.index.upsert([{
                id,
                values,
                metadata
            }]);
            this.logger.info(`Vector ${id} upserted successfully`);
            return true;
        } catch (error) {
            this.logger.error(`Error upserting vector ${id}:`, error);
            throw error;
        }
    }

    async queryVectors(embedding, topK, filter = {}) {
        if (!this.initialized) {
            throw new Error('Vector DB service not initialized');
        }

        try {
            if (!embedding || embedding.length !== 3072) {
                throw new Error('Invalid embedding dimension');
            }
            
            const response = await this.index.query({
                topK,
                vector: embedding,
                includeMetadata: true,
                includeValues: true,
                filter
            });
            
            return response.matches || [];
        } catch (error) {
            this.logger.error('Vector query failed:', error);
            throw error;
        }
    }

    async deleteVector(id) {
        if (!this.initialized) {
            throw new Error('Vector DB service not initialized');
        }

        try {
            await this.index.deleteOne(id);
            this.logger.info(`Vector ${id} deleted successfully`);
            return true;
        } catch (error) {
            this.logger.error(`Error deleting vector ${id}:`, error);
            throw error;
        }
    }

    async getIndexStats(productsDir) {
        try {
            if (!this.initialized) {
                throw new Error('Vector DB service not initialized');
            }

            // Get Pinecone stats
            const stats = await this.index.describeIndexStats();
            
            // Get local file stats
            const files = await fs.readdir(productsDir);
            const jsonFiles = files.filter(file => file.endsWith('.json'));
            
            // Get file modification stats
            const fileStats = await Promise.all(
                jsonFiles.map(async file => {
                    const filePath = path.join(productsDir, file);
                    const stats = await fs.stat(filePath);
                    return {
                        file,
                        mtime: stats.mtime
                    };
                })
            );
            
            const lastModified = fileStats.length > 0 
                ? new Date(Math.max(...fileStats.map(stat => stat.mtime.getTime())))
                : null;
            
            // Calculate database size
            const vectorSize = 3072 * 4; // 3072 dimensions * 4 bytes per float
            const estimatedMetadataSize = 1000; // Average metadata size in bytes
            const totalBytes = (stats.totalVectorCount || 0) * (vectorSize + estimatedMetadataSize);
            
            return {
                connected: true,
                totalVectorCount: stats.totalVectorCount || 0,
                dimension: 3072,
                namespaces: stats.namespaces ? Object.keys(stats.namespaces) : [],
                namespaceCount: stats.namespaces ? Object.keys(stats.namespaces).length : 0,
                databaseSize: totalBytes,
                indexName: this.indexName,
                lastUpdated: lastModified,
                localFileCount: jsonFiles.length,
                metrics: {
                    vectorsPerNamespace: this.calculateNamespaceMetrics(stats),
                    averageVectorsPerProduct: jsonFiles.length > 0 ? 
                        (stats.totalVectorCount || 0) / jsonFiles.length : 0
                }
            };
        } catch (error) {
            this.logger.error('Error getting index stats:', error);
            throw error;
        }
    }

    calculateNamespaceMetrics(stats) {
        if (!stats.namespaces) return {};

        return Object.entries(stats.namespaces).reduce((acc, [namespace, data]) => {
            acc[namespace] = {
                vectorCount: data.vectorCount || 0,
                percentageOfTotal: stats.totalVectorCount ?
                    ((data.vectorCount || 0) / stats.totalVectorCount * 100).toFixed(2) + '%' :
                    '0%'
            };
            return acc;
        }, {});
    }

    async healthCheck() {
        try {
            if (!this.initialized) {
                return {
                    status: 'not_initialized',
                    error: 'Vector DB service not initialized'
                };
            }

            const stats = await this.index.describeIndexStats();
            
            return {
                status: 'healthy',
                totalVectors: stats.totalVectorCount,
                namespaces: stats.namespaces,
                indexName: this.indexName,
                embeddingCacheStats: this.embedCache.getStats()
            };
        } catch (error) {
            return {
                status: 'error',
                error: error.message,
                indexName: this.indexName
            };
        }
    }
}

module.exports = { VectorDBService };