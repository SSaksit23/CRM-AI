'use strict';

const path = require('path');
const fs = require('fs').promises;
const { VectorDBService } = require('./services/VectorDBService');
const { ProductIndexingService } = require('./services/ProductIndexingService');
const { ProductMetadataService } = require('./services/ProductMetadataService');
const { ProductCacheService } = require('./services/ProductCacheService');
const { ProductSearchService } = require('./services/ProductSearchService');
const { ProductEnhancementService } = require('./services/ProductEnhancementService');
const { ConfigurationService } = require('./services/ConfigurationService');

class ProductManager {
    constructor(logger, chatHistory) {
        if (!logger || !chatHistory) {
            throw new Error('Logger and chatHistory are required dependencies');
        }

        this.logger = logger;
        this.chatHistory = chatHistory;
        this.productsDir = path.join(__dirname, 'products');
        this.imagesDir = path.join(__dirname, 'products', 'images');
        this.initialized = false;

        // Initialize services
        this.cacheService = new ProductCacheService(logger);
        this.vectorDBService = new VectorDBService(logger);
        this.metadataService = new ProductMetadataService(logger);
        this.enhancementService = new ProductEnhancementService(logger);
        this.configService = new ConfigurationService(logger);
        this.indexingService = new ProductIndexingService(
            logger, 
            this.vectorDBService, 
            this.metadataService, 
            this.cacheService
        );
        this.searchService = new ProductSearchService(
            logger, 
            this.vectorDBService, 
            this.cacheService, 
            this.chatHistory
        );

        // Cache สำหรับเก็บข้อมูลที่ใช้บ่อย
        this.cache = {
            categories: null,
            stats: null,
            lastCacheUpdate: null
        };
    }

    async initialize() {
        try {
            if (this.initialized) {
                this.logger.info('Product manager already initialized');
                return true;
            }

            // สร้าง directories ที่จำเป็น
            await fs.mkdir(this.productsDir, { recursive: true });
            await fs.mkdir(this.imagesDir, { recursive: true });
            
            // Initialize configuration first
            await this.configService.loadConfiguration();
            
            // Initialize services
            try {
                if (process.env.PINECONE_API_KEY && process.env.PINECONE_INDEX_NAME) {
                    await this.vectorDBService.initialize(
                        process.env.PINECONE_API_KEY, 
                        process.env.PINECONE_INDEX_NAME
                    );
                    this.logger.info('Vector DB service initialized successfully');
                } else {
                    this.logger.warn('Pinecone credentials not found, vector search will be limited');
                }
            } catch (vectorError) {
                this.logger.warn('Vector DB service initialization failed:', vectorError);
                this.logger.warn('Continuing without vector search functionality');
            }

            this.metadataService.initialize();
            this.enhancementService.initialize();
            
            this.initialized = true;
            this.logger.info('Product manager initialized successfully');
            
            return true;

        } catch (error) {
            this.initialized = false;
            this.logger.error('Failed to initialize product manager:', {
                error: error.message,
                stack: error.stack
            });
            throw error;
        }
    }

    // ========== Product CRUD Operations ==========

    async createProduct(productData) {
        try {
            if (!this.initialized) {
                await this.initialize();
            }

            // Validate product data
            const validation = this.validateProductData(productData);
            if (!validation.isValid) {
                throw new Error(`Invalid product data: ${validation.errors.join(', ')}`);
            }

            // Generate ID if not provided
            const id = productData.sku || `product_${Date.now()}`;
            
            // เช็คว่า product มีอยู่แล้วหรือไม่
            const existingProduct = await this.getProductById(id);
            if (existingProduct) {
                throw new Error(`Product with ID "${id}" already exists`);
            }
            
            // สร้าง product object
            const product = {
                id: id,
                sku: productData.sku || id,
                product_name: productData.product_name,
                category: productData.category || '',
                short_description: productData.short_description || '',
                price: productData.price || '',
                stock_quantity: this.parseStockQuantity(productData.stock_quantity),
                details: productData.details || {},
                related_products: productData.related_products || [],
                compatible_products: productData.compatible_products || [],
                voodoo_pricing: productData.voodoo_pricing || null,
                images: productData.images || [],
                url: productData.url || '',
                tags: productData.tags || [],
                status: productData.status || 'active',
                created_at: new Date().toISOString(),
                last_updated: new Date().toISOString(),
                created_manually: true,
                created_by: productData.created_by || 'system'
            };

            // บันทึกลง file system
            const result = await this.saveProductToFile(product);
            
            // Auto index to vector database if available
            if (this.vectorDBService && this.vectorDBService.initialized) {
                try {
                    await this.indexProductToVector(product);
                    this.logger.info(`Auto-indexed product ${product.id} to vector database`);
                } catch (indexError) {
                    this.logger.warn(`Failed to auto-index product ${product.id}:`, indexError);
                }
            }
            
            // Clear cache
            this.clearCache();
            
            this.logger.info(`Created new product: ${product.product_name} (ID: ${id})`);
            
            return {
                success: true,
                product: product,
                filepath: result.filepath,
                message: `Product "${product.product_name}" created successfully`
            };

        } catch (error) {
            this.logger.error('Error creating product:', error);
            throw error;
        }
    }

    async getProductById(id) {
        try {
            if (!this.initialized) {
                await this.initialize();
            }

            // Try cache first
            const cacheKey = `product_${id}`;
            const cachedProduct = this.cacheService.get(cacheKey);
            if (cachedProduct) {
                return cachedProduct;
            }

            // หาไฟล์ที่ตรงกับ ID
            const files = await fs.readdir(this.productsDir);
            const productFile = files.find(file => {
                return file.includes(`product_${id}_`) && file.endsWith('.json') ||
                       file === `${id}.json` ||
                       file === `product_${id}.json`;
            });

            if (!productFile) {
                return null;
            }

            const filepath = path.join(this.productsDir, productFile);
            const content = await fs.readFile(filepath, 'utf8');
            const product = JSON.parse(content);
            
            // Ensure product has an ID
            if (!product.id) {
                product.id = product.sku || id;
            }

            // Cache the result
            this.cacheService.set(cacheKey, product, 300); // 5 minutes cache

            return product;

        } catch (error) {
            if (error.code === 'ENOENT') {
                return null;
            }
            this.logger.error('Error getting product by ID:', error);
            throw error;
        }
    }

async updateProductById(id, updates) {
    try {
        if (!this.initialized) {
            await this.initialize();
        }

        // Get existing product
        const existingProduct = await this.getProductById(id);
        if (!existingProduct) {
            throw new Error(`Product with ID "${id}" not found`);
        }

        // Filter out immutable fields that shouldn't be updated
        const filteredUpdates = { ...updates };
        delete filteredUpdates.id;           // Remove ID
        delete filteredUpdates.created_at;   // Remove creation timestamp
        delete filteredUpdates.sku;          // Remove SKU if you want it immutable

        // Validate filtered updates
        const validation = this.validateProductUpdates(filteredUpdates);
        if (!validation.isValid) {
            throw new Error(`Invalid update data: ${validation.errors.join(', ')}`);
        }

        // Merge updates with existing data
        const updatedProduct = {
            ...existingProduct,
            ...filteredUpdates, // Use filtered updates
            id: id, // Preserve original ID
            last_updated: new Date().toISOString(),
            updated_manually: true,
            updated_by: filteredUpdates.updated_by || 'system'
        };

        // Parse stock quantity if provided
        if (filteredUpdates.hasOwnProperty('stock_quantity')) {
            updatedProduct.stock_quantity = this.parseStockQuantity(filteredUpdates.stock_quantity);
        }

        // Save updated product to file
        const result = await this.saveProductToFile(updatedProduct);
        
        // Auto reindex to vector database if available
        if (this.vectorDBService && this.vectorDBService.initialized) {
            try {
                await this.indexProductToVector(updatedProduct);
                this.logger.info(`Auto-reindexed updated product ${id} to vector database`);
            } catch (indexError) {
                this.logger.warn(`Failed to auto-reindex product ${id}:`, indexError);
            }
        }
        
        // Clear cache
        this.clearCache();
        this.cacheService.del(`product_${id}`);
        
        this.logger.info(`Updated product: ${updatedProduct.product_name} (ID: ${id})`);
        
        return {
            success: true,
            product: updatedProduct,
            filepath: result.filepath,
            message: `Product "${updatedProduct.product_name}" updated successfully`
        };

    } catch (error) {
        this.logger.error('Error updating product:', error);
        throw error;
    }
}

    async deleteProductById(id) {
        try {
            if (!this.initialized) {
                await this.initialize();
            }

            // หา existing product
            const existingProduct = await this.getProductById(id);
            if (!existingProduct) {
                throw new Error(`Product with ID "${id}" not found`);
            }

            // หาไฟล์ product
            const files = await fs.readdir(this.productsDir);
            const productFile = files.find(file => {
                return file.includes(`product_${id}_`) && file.endsWith('.json') ||
                       file === `${id}.json` ||
                       file === `product_${id}.json`;
            });

            if (!productFile) {
                throw new Error(`Product file for ID "${id}" not found`);
            }

            const filepath = path.join(this.productsDir, productFile);
            
            // ลบไฟล์รูปภาพที่เกี่ยวข้อง
            if (existingProduct.images && Array.isArray(existingProduct.images)) {
                for (const image of existingProduct.images) {
                    if (image.localPath) {
                        try {
                            await fs.unlink(image.localPath);
                            this.logger.info(`Deleted image: ${image.filename}`);
                        } catch (imageError) {
                            this.logger.warn(`Failed to delete image ${image.filename}:`, imageError);
                        }
                    }
                }
            }
            
            // ลบไฟล์ product
            await fs.unlink(filepath);
            
            // Delete from vector database if available
            if (this.vectorDBService && this.vectorDBService.initialized) {
                try {
                    await this.vectorDBService.deleteVector(`product_${id}`);
                    this.logger.info(`Deleted vector for product ${id}`);
                } catch (vectorError) {
                    this.logger.warn(`Failed to delete vector for product ${id}:`, vectorError);
                }
            }
            
            // Clear cache
            this.clearCache();
            this.cacheService.del(`product_${id}`);
            
            this.logger.info(`Deleted product: ${existingProduct.product_name} (ID: ${id})`);
            
            return {
                success: true,
                deletedProduct: existingProduct,
                message: `Product "${existingProduct.product_name}" deleted successfully`
            };

        } catch (error) {
            this.logger.error('Error deleting product:', error);
            throw error;
        }
    }

    async duplicateProduct(id, newProductData = {}) {
        try {
            if (!this.initialized) {
                await this.initialize();
            }

            // Get original product
            const originalProduct = await this.getProductById(id);
            if (!originalProduct) {
                throw new Error(`Product with ID "${id}" not found`);
            }

            // สร้าง duplicate data
            const duplicateData = {
                ...originalProduct,
                ...newProductData,
                sku: newProductData.sku || `${originalProduct.sku}_copy_${Date.now()}`,
                product_name: newProductData.product_name || `${originalProduct.product_name} (Copy)`,
                id: undefined, // จะ generate ใหม่
                created_at: undefined,
                last_updated: undefined,
                created_manually: true,
                duplicated_from: id,
                created_by: newProductData.created_by || 'system'
            };

            // ลบ metadata เดิม
            delete duplicateData.id;
            delete duplicateData.created_at;
            delete duplicateData.last_updated;

            return await this.createProduct(duplicateData);

        } catch (error) {
            this.logger.error('Error duplicating product:', error);
            throw error;
        }
    }

    // ========== Bulk Operations ==========

    async bulkDeleteProducts(productIds) {
        const results = {
            successful: [],
            failed: [],
            total: productIds.length
        };

        for (const id of productIds) {
            try {
                const result = await this.deleteProductById(id);
                results.successful.push({
                    id: id,
                    name: result.deletedProduct.product_name
                });
            } catch (error) {
                results.failed.push({
                    id: id,
                    error: error.message
                });
            }
        }

        return results;
    }

    async bulkUpdateProducts(updates) {
        const results = {
            successful: [],
            failed: [],
            total: updates.length
        };

        for (const update of updates) {
            try {
                const result = await this.updateProductById(update.id, update.data);
                results.successful.push({
                    id: update.id,
                    name: result.product.product_name
                });
            } catch (error) {
                results.failed.push({
                    id: update.id,
                    error: error.message
                });
            }
        }

        return results;
    }

    // ========== Product Listing and Filtering ==========

    async getAllProducts(options = {}) {
        try {
            if (!this.initialized) {
                await this.initialize();
            }

            const files = await fs.readdir(this.productsDir);
            const productFiles = files.filter(file => file.endsWith('.json') && 
                (file.startsWith('product_') || /^[a-zA-Z0-9_-]+\.json$/.test(file))
            );
            
            const products = [];
            
            for (const file of productFiles) {
                try {
                    const filePath = path.join(this.productsDir, file);
                    const content = await fs.readFile(filePath, 'utf8');
                    const product = JSON.parse(content);
                    
                    // Ensure product has an ID
                    if (!product.id) {
                        product.id = product.sku || file.replace('.json', '').replace('product_', '');
                    }
                    
                    products.push(product);
                } catch (error) {
                    this.logger.error(`Error reading product file ${file}:`, error);
                }
            }
            
            this.logger.info(`Retrieved ${products.length} products`);
            return products;
            
        } catch (error) {
            this.logger.error('Error getting all products:', error);
            throw error;
        }
    }

    async getFilteredProducts(filters = {}) {
        try {
            let products = await this.getAllProducts();

            // Apply category filter
            if (filters.category && filters.category !== 'all') {
                products = products.filter(product => 
                    product.category === filters.category
                );
            }

            // Apply search filter
            if (filters.search && filters.search.trim() !== '') {
                const searchLower = filters.search.toLowerCase();
                products = products.filter(product =>
                    product.product_name.toLowerCase().includes(searchLower) ||
                    product.sku?.toLowerCase().includes(searchLower) ||
                    product.category?.toLowerCase().includes(searchLower) ||
                    product.short_description?.toLowerCase().includes(searchLower) ||
                    (product.tags && product.tags.some(tag => tag.toLowerCase().includes(searchLower)))
                );
            }

            // Apply status filter
            if (filters.status && filters.status !== 'all') {
                products = products.filter(product => 
                    (product.status || 'active') === filters.status
                );
            }

            // Apply stock filter
            if (filters.stockFilter) {
                switch (filters.stockFilter) {
                    case 'in_stock':
                        products = products.filter(product => 
                            product.stock_quantity > 0
                        );
                        break;
                    case 'out_of_stock':
                        products = products.filter(product => 
                            product.stock_quantity === 0
                        );
                        break;
                    case 'low_stock':
                        products = products.filter(product => 
                            product.stock_quantity > 0 && product.stock_quantity <= 10
                        );
                        break;
                }
            }

            // Apply created filter
            if (filters.createdFilter) {
                switch (filters.createdFilter) {
                    case 'manual':
                        products = products.filter(product => product.created_manually);
                        break;
                    case 'scraped':
                        products = products.filter(product => !product.created_manually);
                        break;
                }
            }

            // Apply sorting
            const sortBy = filters.sortBy || 'last_updated';
            const sortOrder = filters.sortOrder || 'desc';
            
            products.sort((a, b) => {
                let aValue = a[sortBy] || '';
                let bValue = b[sortBy] || '';
                
                if (sortBy === 'last_updated' || sortBy === 'created_at') {
                    aValue = new Date(aValue);
                    bValue = new Date(bValue);
                } else if (sortBy === 'stock_quantity') {
                    aValue = parseInt(aValue) || 0;
                    bValue = parseInt(bValue) || 0;
                }
                
                if (sortOrder === 'asc') {
                    return aValue > bValue ? 1 : -1;
                } else {
                    return aValue < bValue ? 1 : -1;
                }
            });

            return products;

        } catch (error) {
            this.logger.error('Error getting filtered products:', error);
            throw error;
        }
    }

    async getPaginatedProducts(page = 1, limit = 20, filters = {}) {
        try {
            const filteredProducts = await this.getFilteredProducts(filters);
            
            const pageNum = parseInt(page);
            const limitNum = parseInt(limit);
            const startIndex = (pageNum - 1) * limitNum;
            const endIndex = startIndex + limitNum;
            
            const paginatedProducts = filteredProducts.slice(startIndex, endIndex);

            return {
                products: paginatedProducts,
                pagination: {
                    page: pageNum,
                    limit: limitNum,
                    total: filteredProducts.length,
                    totalPages: Math.ceil(filteredProducts.length / limitNum),
                    hasNext: endIndex < filteredProducts.length,
                    hasPrev: startIndex > 0
                }
            };

        } catch (error) {
            this.logger.error('Error getting paginated products:', error);
            throw error;
        }
    }

    // ========== Categories and Statistics ==========

    async getProductCategories() {
        try {
            // ใช้ cache ถ้ามี และไม่เก่าเกิน 5 นาที
            if (this.cache.categories && this.cache.lastCacheUpdate && 
                (Date.now() - this.cache.lastCacheUpdate) < 300000) {
                return this.cache.categories;
            }

            const products = await this.getAllProducts();
            const categories = new Set();
            
            products.forEach(product => {
                if (product.category && product.category.trim() !== '') {
                    categories.add(product.category);
                }
            });
            
            const sortedCategories = Array.from(categories).sort();
            
            // Update cache
            this.cache.categories = sortedCategories;
            this.cache.lastCacheUpdate = Date.now();
            
            return sortedCategories;
        } catch (error) {
            this.logger.error('Error getting product categories:', error);
            return [];
        }
    }

    async getProductStats() {
        try {
            // ใช้ cache ถ้ามี และไม่เก่าเกิน 2 นาที
            if (this.cache.stats && this.cache.lastCacheUpdate && 
                (Date.now() - this.cache.lastCacheUpdate) < 120000) {
                return this.cache.stats;
            }

            const products = await this.getAllProducts();
            const categories = {};
            const statuses = {};
            let totalWithImages = 0;
            let totalWithStock = 0;
            let totalManuallyCreated = 0;
            let totalWithPrices = 0;
            let totalStockValue = 0;
            let lowStockProducts = 0;

            products.forEach(product => {
                // Count categories
                const category = product.category || 'Uncategorized';
                categories[category] = (categories[category] || 0) + 1;

                // Count statuses
                const status = product.status || 'active';
                statuses[status] = (statuses[status] || 0) + 1;

                // Count products with images
                if (product.images && product.images.length > 0) {
                    totalWithImages++;
                }

                // Count products with stock info
                if (product.stock_quantity !== null && product.stock_quantity !== undefined) {
                    totalWithStock++;
                    totalStockValue += parseInt(product.stock_quantity) || 0;
                    
                    if (product.stock_quantity <= 10 && product.stock_quantity > 0) {
                        lowStockProducts++;
                    }
                }

                // Count manually created products
                if (product.created_manually) {
                    totalManuallyCreated++;
                }

                // Count products with prices
                if (product.price && product.price.trim() !== '') {
                    totalWithPrices++;
                }
            });

            const stats = {
                totalProducts: products.length,
                categoryCounts: categories,
                statusCounts: statuses,
                totalCategories: Object.keys(categories).length,
                productsWithImages: totalWithImages,
                productsWithStock: totalWithStock,
                productsWithPrices: totalWithPrices,
                manuallyCreated: totalManuallyCreated,
                scraped: products.length - totalManuallyCreated,
                totalStockValue: totalStockValue,
                lowStockProducts: lowStockProducts,
                outOfStockProducts: products.filter(p => p.stock_quantity === 0).length,
                averageStockPerProduct: totalWithStock > 0 ? Math.round(totalStockValue / totalWithStock) : 0
            };

            // Update cache
            this.cache.stats = stats;
            this.cache.lastCacheUpdate = Date.now();

            return stats;
        } catch (error) {
            this.logger.error('Error getting product stats:', error);
            throw error;
        }
    }

    // ========== Search Operations ==========

    async searchProducts(query, userId = 'default') {
    try {
        if (!this.initialized) {
            await this.initialize();
        }

        this.logger.info('🔍 ProductManager.searchProducts START:', {
            query: query,
            userId: userId,
            hasSearchService: !!this.searchService,
            hasVectorDB: !!this.vectorDBService
        });

        // Try vector search first if available
        if (this.searchService && this.vectorDBService && this.vectorDBService.initialized) {
            try {
                const result = await this.searchService.searchProducts(query, userId);
                
                this.logger.info('📊 ProductManager received from SearchService:', {
                    hasResult: !!result,
                    hasResults: !!result?.results,
                    resultsLength: result?.results?.length || 0,
                    resultType: typeof result,
                    resultKeys: result ? Object.keys(result) : [],
                    query: query
                });
                
                // ตรวจสอบว่าได้ผลลัพธ์มาหรือไม่
                if (result && result.results && Array.isArray(result.results) && result.results.length > 0) {
                    this.logger.info(`✅ ProductManager SUCCESS: Returning ${result.results.length} products from vector search`, {
                        products: result.results.map(p => ({
                            id: p.id,
                            name: p.product_name,
                            score: p.boostedScore || p.score
                        }))
                    });
                    
                    return result.results; // ← ส่งคืน results เท่านั้น
                } else {
                    this.logger.warn('❌ ProductManager: SearchService returned invalid results', {
                        result: result,
                        hasResults: !!result?.results,
                        resultsLength: result?.results?.length
                    });
                }
            } catch (searchError) {
                this.logger.error('❌ ProductManager: Vector search failed:', searchError);
            }
        }

        // Fallback to basic text search
        this.logger.info('Using fallback text search');
        const products = await this.getAllProducts();
        const searchLower = query.toLowerCase();
        
        const matchedProducts = products.filter(product => {
            return product.product_name?.toLowerCase().includes(searchLower) ||
                   product.sku?.toLowerCase().includes(searchLower) ||
                   product.category?.toLowerCase().includes(searchLower) ||
                   product.short_description?.toLowerCase().includes(searchLower) ||
                   (product.tags && product.tags.some(tag => tag.toLowerCase().includes(searchLower))) ||
                   (product.details && JSON.stringify(product.details).toLowerCase().includes(searchLower));
        });

        this.logger.info(`Fallback search found ${matchedProducts.length} products`);
        return matchedProducts.slice(0, 50);

    } catch (error) {
        this.logger.error('ProductManager searchProducts error:', error);
        throw error;
    }
}

    // ========== Vector Database Operations ==========

    async indexProductToVector(product) {
        if (!this.vectorDBService || !this.vectorDBService.initialized) {
            throw new Error('Vector database service not available');
        }

        try {
            const embeddingText = this.metadataService.createProductEmbeddingText(product);
            const embedding = await this.vectorDBService.getEmbedding(embeddingText);
            const metadata = this.metadataService.prepareMetadata(product);
            
            const vectorId = `product_${product.id}`;
            await this.vectorDBService.upsertVector(vectorId, embedding, metadata);
            
            return {
                success: true,
                vectorId: vectorId,
                embeddingLength: embedding.length
            };
        } catch (error) {
            this.logger.error('Error indexing product to vector database:', error);
            throw error;
        }
    }

    async uploadAllProducts(progressCallback) {
        if (!this.indexingService) {
            throw new Error('Indexing service not available');
        }
        return await this.indexingService.uploadAllProducts(this.productsDir, progressCallback);
    }

    async getIndexStats() {
        try {
            if (this.vectorDBService && this.vectorDBService.initialized) {
                return await this.vectorDBService.getIndexStats(this.productsDir);
            }
            
            // Fallback to basic stats
            const products = await this.getAllProducts();
            return {
                totalProducts: products.length,
                lastUpdate: this.cache.lastCacheUpdate,
                connected: false
            };
        } catch (error) {
            this.logger.error('Error getting index stats:', error);
            throw error;
        }
    }

    // ========== Validation Methods ==========

    validateProductData(productData) {
        const errors = [];

        // Required fields
        if (!productData.product_name || productData.product_name.trim() === '') {
            errors.push('Product name is required');
        }

        // Optional field validations
        if (productData.price && typeof productData.price !== 'string') {
            errors.push('Price must be a string');
        }

        if (productData.stock_quantity !== null && productData.stock_quantity !== undefined) {
            const stockNum = parseInt(productData.stock_quantity);
            if (isNaN(stockNum) || stockNum < 0) {
                errors.push('Stock quantity must be a non-negative number');
            }
        }

        if (productData.images && !Array.isArray(productData.images)) {
            errors.push('Images must be an array');
        }

        if (productData.details && typeof productData.details !== 'object') {
            errors.push('Details must be an object');
        }

        if (productData.tags && !Array.isArray(productData.tags)) {
            errors.push('Tags must be an array');
        }

        if (productData.status && !['active', 'inactive', 'draft'].includes(productData.status)) {
            errors.push('Status must be one of: active, inactive, draft');
        }

        return {
            isValid: errors.length === 0,
            errors: errors
        };
    }

validateProductUpdates(updates, currentProductId = null) {
    const errors = [];

    // Allow ID field if it matches current product ID, but reject if different
    if (updates.hasOwnProperty('id')) {
        if (currentProductId && updates.id !== currentProductId) {
            errors.push('Product ID cannot be changed');
        }
        // If ID matches current ID, it's fine - just ignore it
    }

    // Validate other fields if present
    if (updates.product_name !== undefined && updates.product_name.trim() === '') {
        errors.push('Product name cannot be empty');
    }

    if (updates.stock_quantity !== null && updates.stock_quantity !== undefined) {
        const stockNum = parseInt(updates.stock_quantity);
        if (isNaN(stockNum) || stockNum < 0) {
            errors.push('Stock quantity must be a non-negative number');
        }
    }

    if (updates.images && !Array.isArray(updates.images)) {
        errors.push('Images must be an array');
    }

    if (updates.details && typeof updates.details !== 'object') {
        errors.push('Details must be an object');
    }

    if (updates.tags && !Array.isArray(updates.tags)) {
        errors.push('Tags must be an array');
    }

    if (updates.status && !['active', 'inactive', 'draft'].includes(updates.status)) {
        errors.push('Status must be one of: active, inactive, draft');
    }

    return {
        isValid: errors.length === 0,
        errors: errors
    };
}

    // ========== Helper Methods ==========

    async saveProductToFile(product) {
        try {
            const filename = this.getProductFilename(product.id, product.product_name);
            const filepath = path.join(this.productsDir, filename);
            
            await fs.writeFile(
                filepath, 
                JSON.stringify(product, null, 2),
                'utf8'
            );
            
            return { 
                success: true, 
                filepath,
                filename
            };
        } catch (error) {
            this.logger.error('Error saving product to file:', error);
            throw error;
        }
    }

    getProductFilename(id, productName) {
        const safeName = this.slugify(productName);
        return `product_${id}_${safeName}.json`;
    }

    slugify(text) {
        return text
            .toString()
            .toLowerCase()
            .replace(/\s+/g, '_')
            .replace(/[^\w\-]+/g, '')
            .replace(/\-\-+/g, '_')
            .replace(/^-+/, '')
            .replace(/-+$/, '');
    }

    parseStockQuantity(stockQuantity) {
        if (stockQuantity === null || stockQuantity === undefined || stockQuantity === '') {
            return null;
        }
        
        const num = parseInt(stockQuantity);
        return isNaN(num) ? null : num;
    }

    clearCache() {
        this.cache.categories = null;
        this.cache.stats = null;
        this.cache.lastCacheUpdate = null;
        
        // Clear service caches
        if (this.cacheService) {
            this.cacheService.clearSearchCache?.();
        }
    }

    async validateProductExists(id) {
        try {
            const product = await this.getProductById(id);
            return !!product;
        } catch (error) {
            return false;
        }
    }

    // ========== Configuration Management ==========

    async updateConfig(newConfig) {
        return await this.configService.updateConfig(newConfig);
    }

    async getConfig() {
        return await this.configService.getConfig();
    }

    // ========== File System Health ==========

    async healthCheck() {
        try {
            if (!this.initialized) {
                await this.initialize();
            }
            
            const fileSystemHealth = await this.checkFileSystemHealth();
            const vectorHealth = this.vectorDBService ? await this.vectorDBService.healthCheck() : { status: 'not_available' };
            const cacheHealth = this.cacheService ? this.cacheService.healthCheck() : { status: 'not_available' };
            
            return {
                status: fileSystemHealth.status === 'healthy' ? 'healthy' : 'error',
                initialized: this.initialized,
                fileSystem: fileSystemHealth,
                vectorDatabase: vectorHealth,
                cache: cacheHealth,
                services: {
                    vectorDB: !!this.vectorDBService,
                    indexing: !!this.indexingService,
                    search: !!this.searchService,
                    metadata: !!this.metadataService,
                    enhancement: !!this.enhancementService,
                    config: !!this.configService
                },
                timestamp: new Date().toISOString()
            };
        } catch (error) {
            return {
                status: 'error',
                error: error.message,
                initialized: this.initialized,
                timestamp: new Date().toISOString()
            };
        }
    }

    async checkFileSystemHealth() {
        try {
            const testFile = path.join(this.productsDir, '_health_check.tmp');
            
            // Test write
            await fs.writeFile(testFile, 'health check');
            
            // Test read
            await fs.readFile(testFile, 'utf8');
            
            // Test delete
            await fs.unlink(testFile);

            const files = await fs.readdir(this.productsDir);
            const jsonFiles = files.filter(file => file.endsWith('.json'));
            
            return {
                status: 'healthy',
                accessRights: 'read-write',
                productFiles: jsonFiles.length,
                directories: {
                    products: await this.directoryExists(this.productsDir),
                    images: await this.directoryExists(this.imagesDir)
                }
            };
        } catch (error) {
            return {
                status: 'error',
                error: error.message,
                initialized: this.initialized,
                accessRights: 'unknown'
            };
        }
    }

    async directoryExists(dirPath) {
        try {
            const stats = await fs.stat(dirPath);
            return stats.isDirectory();
        } catch {
            return false;
        }
    }

    async cleanup() {
        try {
            // Clear cache
            this.clearCache();
            
            // Clear service caches
            if (this.cacheService) {
                this.cacheService.clearAll();
            }
            
            // ลบไฟล์ temp
            const tempPattern = /^_.*\.tmp$/;
            const files = await fs.readdir(this.productsDir);
            const tempFiles = files.filter(file => tempPattern.test(file));
            
            await Promise.all(
                tempFiles.map(file => fs.unlink(path.join(this.productsDir, file)))
            );

            this.logger.info(`Cleanup completed successfully. Removed ${tempFiles.length} temp files`);
            return { 
                success: true, 
                tempFilesRemoved: tempFiles.length 
            };
        } catch (error) {
            this.logger.error('Cleanup failed:', error);
            return { 
                success: false, 
                error: error.message 
            };
        }
    }

    // ========== Compatibility Methods (for backward compatibility) ==========
    
    async getProducts(query, userId) {
        return await this.searchProducts(query, userId);
    }

    async updateProduct(id, updates) {
        return await this.updateProductById(id, updates);
    }

    async checkProductFiles() {
        try {
            const files = await fs.readdir(this.productsDir);
            const jsonFiles = files.filter(file => file.endsWith('.json'));
            
            const fileStats = await Promise.all(
                jsonFiles.map(async file => {
                    const filePath = path.join(this.productsDir, file);
                    const stats = await fs.stat(filePath);
                    return {
                        file,
                        mtime: stats.mtime
                    };
                })
            );

            const sampleSize = Math.min(10, jsonFiles.length);
            const sampleFiles = jsonFiles.slice(0, sampleSize);
            const categories = new Set();
            let totalSize = 0;
            
            for (const file of sampleFiles) {
                try {
                    const filePath = path.join(this.productsDir, file);
                    const content = await fs.readFile(filePath, 'utf8');
                    totalSize += Buffer.from(content).length;
                    
                    const product = JSON.parse(content);
                    if (product.category) {
                        categories.add(product.category);
                    }
                } catch (error) {
                    this.logger.error(`Error reading sample file ${file}:`, error);
                }
            }

            const lastModified = fileStats.length > 0 
                ? new Date(Math.max(...fileStats.map(stat => stat.mtime.getTime())))
                : null;

            return {
                totalFiles: jsonFiles.length,
                files: jsonFiles,
                lastModified: lastModified,
                categories: Array.from(categories),
                averageSize: sampleFiles.length > 0 ? totalSize / sampleFiles.length : 0
            };
        } catch (error) {
            this.logger.error('Error checking product files:', error);
            return {
                totalFiles: 0,
                files: [],
                lastModified: null,
                categories: [],
                averageSize: 0,
                error: error.message
            };
        }
    }
}

module.exports = ProductManager;