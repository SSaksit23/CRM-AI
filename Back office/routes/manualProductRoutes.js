'use strict';

const express = require('express');

function createManualProductRoutes(productManager, logger) {
    const router = express.Router();

    // ========== GET ROUTES ==========

    // Get all products with pagination and filters
    router.get('/', async (req, res) => {
        try {
            const { 
                page = 1, 
                limit = 20, 
                category, 
                search,
                status,
                stockFilter,
                createdFilter,
                sortBy = 'last_updated',
                sortOrder = 'desc'
            } = req.query;

            const filters = {
                category,
                search,
                status,
                stockFilter,
                createdFilter,
                sortBy,
                sortOrder
            };

            const result = await productManager.getPaginatedProducts(page, limit, filters);
            
            // Get categories for filter options
            const categories = await productManager.getProductCategories();

            res.json({
                success: true,
                products: result.products,
                pagination: result.pagination,
                filters: {
                    categories: categories,
                    currentCategory: category || 'all',
                    currentSearch: search || '',
                    currentStatus: status || 'all',
                    currentStockFilter: stockFilter || 'all',
                    currentCreatedFilter: createdFilter || 'all'
                },
                timestamp: Date.now()
            });

        } catch (error) {
            logger.error('Error getting products:', error);
            res.status(500).json({
                success: false,
                error: error.message,
                timestamp: Date.now()
            });
        }
    });

    // Get single product by ID
    router.get('/:id', async (req, res) => {
        try {
            const { id } = req.params;
            const product = await productManager.getProductById(id);
            
            if (!product) {
                return res.status(404).json({
                    success: false,
                    error: `Product with ID "${id}" not found`,
                    timestamp: Date.now()
                });
            }

            res.json({
                success: true,
                product: product,
                timestamp: Date.now()
            });

        } catch (error) {
            logger.error('Error getting product by ID:', error);
            res.status(500).json({
                success: false,
                error: error.message,
                timestamp: Date.now()
            });
        }
    });

    // ========== POST ROUTES ==========

    // Create new product with auto indexing
    router.post('/', async (req, res) => {
        try {
            const productData = req.body;
            
            if (!productData) {
                return res.status(400).json({
                    success: false,
                    error: 'Product data is required',
                    timestamp: Date.now()
                });
            }

            // Add user info if available from auth
            if (req.user) {
                productData.created_by = req.user.username || req.user.id;
            }

            // Create product
            const result = await productManager.createProduct(productData);
            
            // Auto index to vector database
            let indexingResult = null;
            try {
                if (productManager.indexingService && productManager.vectorDBService) {
                    logger.info(`Auto-indexing new product: ${result.product.id}`);
                    
                    // Create embedding text
                    const embeddingText = productManager.metadataService.createProductEmbeddingText(result.product);
                    
                    // Get embedding
                    const embedding = await productManager.vectorDBService.getEmbedding(embeddingText);
                    
                    // Prepare metadata
                    const metadata = productManager.metadataService.prepareMetadata(result.product);
                    
                    // Upload to vector database
                    const vectorId = `product_${result.product.id}`;
                    await productManager.vectorDBService.upsertVector(vectorId, embedding, metadata);
                    
                    indexingResult = {
                        indexed: true,
                        vectorId: vectorId,
                        embeddingLength: embedding.length
                    };
                    
                    logger.info(`Successfully indexed product ${result.product.id} to vector database`);
                } else {
                    logger.warn('Vector indexing services not available');
                    indexingResult = {
                        indexed: false,
                        reason: 'Vector services not initialized'
                    };
                }
            } catch (indexError) {
                logger.error('Error indexing product to vector database:', indexError);
                indexingResult = {
                    indexed: false,
                    error: indexError.message
                };
            }
            
            res.status(201).json({
                success: true,
                message: result.message,
                product: result.product,
                filepath: result.filepath,
                indexing: indexingResult,
                timestamp: Date.now()
            });

        } catch (error) {
            logger.error('Error creating product:', error);
            
            // Handle specific error types
            if (error.message.includes('already exists')) {
                res.status(409).json({
                    success: false,
                    error: error.message,
                    errorType: 'PRODUCT_EXISTS',
                    timestamp: Date.now()
                });
            } else if (error.message.includes('Invalid product data')) {
                res.status(400).json({
                    success: false,
                    error: error.message,
                    errorType: 'VALIDATION_ERROR',
                    timestamp: Date.now()
                });
            } else {
                res.status(500).json({
                    success: false,
                    error: error.message,
                    timestamp: Date.now()
                });
            }
        }
    });

    // Search products
    router.post('/search', async (req, res) => {
        try {
            const { query, userId = 'api_user' } = req.body;
            
            if (!query || query.trim() === '') {
                return res.status(400).json({
                    success: false,
                    error: 'Search query is required',
                    timestamp: Date.now()
                });
            }

            const products = await productManager.searchProducts(query, userId);
            
            res.json({
                success: true,
                query: query,
                results: products,
                count: products.length,
                timestamp: Date.now()
            });

        } catch (error) {
            logger.error('Error searching products:', error);
            res.status(500).json({
                success: false,
                error: error.message,
                timestamp: Date.now()
            });
        }
    });

    // Duplicate product with auto indexing
    router.post('/:id/duplicate', async (req, res) => {
        try {
            const { id } = req.params;
            const newProductData = req.body || {};
            
            // Add user info if available
            if (req.user) {
                newProductData.created_by = req.user.username || req.user.id;
            }
            
            const result = await productManager.duplicateProduct(id, newProductData);
            
            // Auto index duplicated product
            let indexingResult = null;
            try {
                if (productManager.indexingService && productManager.vectorDBService) {
                    logger.info(`Auto-indexing duplicated product: ${result.product.id}`);
                    
                    const embeddingText = productManager.metadataService.createProductEmbeddingText(result.product);
                    const embedding = await productManager.vectorDBService.getEmbedding(embeddingText);
                    const metadata = productManager.metadataService.prepareMetadata(result.product);
                    
                    const vectorId = `product_${result.product.id}`;
                    await productManager.vectorDBService.upsertVector(vectorId, embedding, metadata);
                    
                    indexingResult = {
                        indexed: true,
                        vectorId: vectorId
                    };
                    
                    logger.info(`Successfully indexed duplicated product ${result.product.id}`);
                }
            } catch (indexError) {
                logger.error('Error indexing duplicated product:', indexError);
                indexingResult = {
                    indexed: false,
                    error: indexError.message
                };
            }
            
            res.status(201).json({
                success: true,
                message: result.message,
                originalId: id,
                newProduct: result.product,
                indexing: indexingResult,
                timestamp: Date.now()
            });

        } catch (error) {
            logger.error('Error duplicating product:', error);
            
            if (error.message.includes('not found')) {
                res.status(404).json({
                    success: false,
                    error: error.message,
                    errorType: 'PRODUCT_NOT_FOUND',
                    timestamp: Date.now()
                });
            } else {
                res.status(500).json({
                    success: false,
                    error: error.message,
                    timestamp: Date.now()
                });
            }
        }
    });

    // Manual reindex single product
    router.post('/:id/reindex', async (req, res) => {
        try {
            const { id } = req.params;
            
            // Get product data
            const product = await productManager.getProductById(id);
            if (!product) {
                return res.status(404).json({
                    success: false,
                    error: `Product with ID "${id}" not found`,
                    timestamp: Date.now()
                });
            }

            // Perform indexing
            if (!productManager.indexingService || !productManager.vectorDBService) {
                return res.status(503).json({
                    success: false,
                    error: 'Vector indexing services not available',
                    timestamp: Date.now()
                });
            }

            logger.info(`Manual reindexing product: ${id}`);

            const embeddingText = productManager.metadataService.createProductEmbeddingText(product);
            const embedding = await productManager.vectorDBService.getEmbedding(embeddingText);
            const metadata = productManager.metadataService.prepareMetadata(product);
            
            const vectorId = `product_${id}`;
            await productManager.vectorDBService.upsertVector(vectorId, embedding, metadata);
            
            logger.info(`Successfully reindexed product ${id}`);

            res.json({
                success: true,
                message: `Product "${product.product_name}" reindexed successfully`,
                productId: id,
                vectorId: vectorId,
                embeddingLength: embedding.length,
                timestamp: Date.now()
            });

        } catch (error) {
            logger.error('Error reindexing product:', error);
            res.status(500).json({
                success: false,
                error: error.message,
                timestamp: Date.now()
            });
        }
    });

    // Reindex all products
    router.post('/reindex-all', async (req, res) => {
        try {
            logger.info('Starting reindex all products process');

            if (!productManager.indexingService) {
                return res.status(503).json({
                    success: false,
                    error: 'Indexing service not available',
                    timestamp: Date.now()
                });
            }

            // Use the built-in upload method from indexing service
            const result = await productManager.uploadAllProducts((progress) => {
                // Progress callback - could emit to websocket if needed
                logger.info(`Reindexing progress: ${progress.current}/${progress.total} - ${progress.file}`);
            });

            res.json({
                success: true,
                message: 'Reindex completed',
                summary: result.summary,
                errors: result.errors,
                timing: result.timing,
                timestamp: Date.now()
            });

        } catch (error) {
            logger.error('Error reindexing all products:', error);
            res.status(500).json({
                success: false,
                error: error.message,
                timestamp: Date.now()
            });
        }
    });

    // Bulk delete products
    router.post('/bulk-delete', async (req, res) => {
        try {
            const { productIds } = req.body;
            
            if (!productIds || !Array.isArray(productIds) || productIds.length === 0) {
                return res.status(400).json({
                    success: false,
                    error: 'Product IDs array is required',
                    timestamp: Date.now()
                });
            }

            const results = await productManager.bulkDeleteProducts(productIds);

            // Also delete from vector database
            if (productManager.vectorDBService) {
                for (const productId of productIds) {
                    try {
                        await productManager.vectorDBService.deleteVector(`product_${productId}`);
                        logger.info(`Deleted vector for product ${productId}`);
                    } catch (vectorError) {
                        logger.warn(`Failed to delete vector for product ${productId}:`, vectorError);
                    }
                }
            }

            res.json({
                success: results.failed.length === 0,
                message: `Bulk delete completed: ${results.successful.length} successful, ${results.failed.length} failed`,
                results: results,
                timestamp: Date.now()
            });

        } catch (error) {
            logger.error('Error in bulk delete:', error);
            res.status(500).json({
                success: false,
                error: error.message,
                timestamp: Date.now()
            });
        }
    });

    // ========== PUT ROUTES ==========

    // Update existing product with auto reindexing
    router.put('/:id', async (req, res) => {
        try {
            const { id } = req.params;
            const updates = req.body;
            
            if (!updates) {
                return res.status(400).json({
                    success: false,
                    error: 'Update data is required',
                    timestamp: Date.now()
                });
            }

            // Add user info if available
            if (req.user) {
                updates.updated_by = req.user.username || req.user.id;
            }

            const result = await productManager.updateProductById(id, updates);
            
            // Auto reindex updated product
            let indexingResult = null;
            try {
                if (productManager.indexingService && productManager.vectorDBService) {
                    logger.info(`Auto-reindexing updated product: ${id}`);
                    
                    const embeddingText = productManager.metadataService.createProductEmbeddingText(result.product);
                    const embedding = await productManager.vectorDBService.getEmbedding(embeddingText);
                    const metadata = productManager.metadataService.prepareMetadata(result.product);
                    
                    const vectorId = `product_${id}`;
                    await productManager.vectorDBService.upsertVector(vectorId, embedding, metadata);
                    
                    indexingResult = {
                        indexed: true,
                        vectorId: vectorId,
                        reindexed: true
                    };
                    
                    logger.info(`Successfully reindexed updated product ${id}`);
                }
            } catch (indexError) {
                logger.error('Error reindexing updated product:', indexError);
                indexingResult = {
                    indexed: false,
                    error: indexError.message
                };
            }
            
            res.json({
                success: true,
                message: result.message,
                product: result.product,
                filepath: result.filepath,
                indexing: indexingResult,
                timestamp: Date.now()
            });

        } catch (error) {
            logger.error('Error updating product:', error);
            
            if (error.message.includes('not found')) {
                res.status(404).json({
                    success: false,
                    error: error.message,
                    errorType: 'PRODUCT_NOT_FOUND',
                    timestamp: Date.now()
                });
            } else if (error.message.includes('Invalid update data')) {
                res.status(400).json({
                    success: false,
                    error: error.message,
                    errorType: 'VALIDATION_ERROR',
                    timestamp: Date.now()
                });
            } else {
                res.status(500).json({
                    success: false,
                    error: error.message,
                    timestamp: Date.now()
                });
            }
        }
    });

    // Bulk update products
    router.put('/bulk-update', async (req, res) => {
        try {
            const { updates } = req.body; // Array of {id, data}
            
            if (!updates || !Array.isArray(updates) || updates.length === 0) {
                return res.status(400).json({
                    success: false,
                    error: 'Updates array is required',
                    timestamp: Date.now()
                });
            }

            // Add user info to each update if available
            if (req.user) {
                updates.forEach(update => {
                    if (update.data) {
                        update.data.updated_by = req.user.username || req.user.id;
                    }
                });
            }

            const results = await productManager.bulkUpdateProducts(updates);

            // Reindex updated products
            if (productManager.vectorDBService && productManager.metadataService) {
                for (const update of updates) {
                    if (results.successful.find(s => s.id === update.id)) {
                        try {
                            const product = await productManager.getProductById(update.id);
                            if (product) {
                                const embeddingText = productManager.metadataService.createProductEmbeddingText(product);
                                const embedding = await productManager.vectorDBService.getEmbedding(embeddingText);
                                const metadata = productManager.metadataService.prepareMetadata(product);
                                
                                await productManager.vectorDBService.upsertVector(`product_${update.id}`, embedding, metadata);
                                logger.info(`Reindexed bulk updated product ${update.id}`);
                            }
                        } catch (indexError) {
                            logger.warn(`Failed to reindex bulk updated product ${update.id}:`, indexError);
                        }
                    }
                }
            }

            res.json({
                success: results.failed.length === 0,
                message: `Bulk update completed: ${results.successful.length} successful, ${results.failed.length} failed`,
                results: results,
                timestamp: Date.now()
            });

        } catch (error) {
            logger.error('Error in bulk update:', error);
            res.status(500).json({
                success: false,
                error: error.message,
                timestamp: Date.now()
            });
        }
    });

    // ========== DELETE ROUTES ==========

    // Delete product with vector cleanup
    router.delete('/:id', async (req, res) => {
        try {
            const { id } = req.params;
            const result = await productManager.deleteProductById(id);
            
            // Delete from vector database
            if (productManager.vectorDBService) {
                try {
                    await productManager.vectorDBService.deleteVector(`product_${id}`);
                    logger.info(`Deleted vector for product ${id}`);
                } catch (vectorError) {
                    logger.warn(`Failed to delete vector for product ${id}:`, vectorError);
                }
            }
            
            res.json({
                success: true,
                message: result.message,
                deletedProduct: {
                    id: result.deletedProduct.id,
                    name: result.deletedProduct.product_name,
                    sku: result.deletedProduct.sku
                },
                timestamp: Date.now()
            });

        } catch (error) {
            logger.error('Error deleting product:', error);
            
            if (error.message.includes('not found')) {
                res.status(404).json({
                    success: false,
                    error: error.message,
                    errorType: 'PRODUCT_NOT_FOUND',
                    timestamp: Date.now()
                });
            } else {
                res.status(500).json({
                    success: false,
                    error: error.message,
                    timestamp: Date.now()
                });
            }
        }
    });

    // ========== METADATA ROUTES ==========

    // Get product categories
    router.get('/meta/categories', async (req, res) => {
        try {
            const categories = await productManager.getProductCategories();
            
            res.json({
                success: true,
                categories: categories,
                total: categories.length,
                timestamp: Date.now()
            });

        } catch (error) {
            logger.error('Error getting product categories:', error);
            res.status(500).json({
                success: false,
                error: error.message,
                timestamp: Date.now()
            });
        }
    });

    // Get product statistics
    router.get('/meta/stats', async (req, res) => {
        try {
            const stats = await productManager.getProductStats();
            
            res.json({
                success: true,
                statistics: stats,
                timestamp: Date.now()
            });

        } catch (error) {
            logger.error('Error getting product statistics:', error);
            res.status(500).json({
                success: false,
                error: error.message,
                timestamp: Date.now()
            });
        }
    });

    // Get health check
    router.get('/meta/health', async (req, res) => {
        try {
            const health = await productManager.healthCheck();
            
            const statusCode = health.status === 'healthy' ? 200 : 503;
            
            res.status(statusCode).json({
                success: health.status === 'healthy',
                health: health,
                timestamp: Date.now()
            });

        } catch (error) {
            logger.error('Error in health check:', error);
            res.status(503).json({
                success: false,
                error: error.message,
                timestamp: Date.now()
            });
        }
    });

    return router;
}

module.exports = createManualProductRoutes;