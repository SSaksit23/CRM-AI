// routes/productRoutes.js
const express = require('express');
const path = require('path');
const fs = require('fs').promises;
const multer = require('multer');

// Configure multer for file uploads
const upload = multer({
    dest: 'uploads/',
    limits: { 
        fileSize: 50 * 1024 * 1024 // 50MB max file size
    },
    fileFilter: (req, file, cb) => {
        const allowedTypes = [
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'application/vnd.ms-excel'
        ];
        
        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error('ไม่รองรับไฟล์ประเภทนี้ (รองรับเฉพาะ .xlsx และ .xls)'));
        }
    }
});

module.exports = (productManager, productScraper, logger) => {
    const router = express.Router();


    




    // GET /api/products/manage - Manage products with extended search
    router.get('/manage', async (req, res) => {
        try {
            const { 
                search, 
                category, 
                limit = 20, 
                page = 1, 
                sort = 'product_name', 
                order = 'asc' 
            } = req.query;
            
            const files = await fs.readdir(productManager.productsDir);
            const productFiles = files.filter(file => file.endsWith('.json'));
            
            let matchingProducts = [];
            
            for (const file of productFiles) {
                try {
                    const content = await fs.readFile(
                        path.join(productManager.productsDir, file),
                        'utf8'
                    );
                    const product = JSON.parse(content);
                    
                    // Apply filters
                    let isMatch = true;
                    
                    // Search filter (optional)
                    if (search) {
                        const searchRegex = new RegExp(search, 'i');
                        isMatch = isMatch && (
                            searchRegex.test(product.product_name) ||
                            searchRegex.test(product.sku) ||
                            searchRegex.test(product.short_description)
                        );
                    }
                    
                    // Category filter (optional)
                    if (category) {
                        isMatch = isMatch && product.category === category;
                    }
                    
                    if (isMatch) {
                        matchingProducts.push({
                            id: file.replace('.json', ''),
                            product_name: product.product_name,
                            category: product.category,
                            sku: product.sku,
                            price: product.price,
                            url: product.url,
                            stock_quantity: product.stock_quantity,
                            last_updated: product.last_updated,
                            production_links: product.production_links ? true : false
                        });
                    }
                } catch (error) {
                    logger.error(`Error processing file ${file}:`, error);
                }
            }
            
            // Apply sorting
            matchingProducts.sort((a, b) => {
                if (!a[sort] && !b[sort]) return 0;
                if (!a[sort]) return order === 'asc' ? 1 : -1;
                if (!b[sort]) return order === 'asc' ? -1 : 1;
                
                if (typeof a[sort] === 'string') {
                    return order === 'asc' ? 
                        a[sort].localeCompare(b[sort]) : 
                        b[sort].localeCompare(a[sort]);
                } else {
                    return order === 'asc' ? 
                        a[sort] - b[sort] : 
                        b[sort] - a[sort];
                }
            });
            
            const totalResults = matchingProducts.length;
            
            // Apply pagination
            const startIndex = (parseInt(page) - 1) * parseInt(limit);
            const endIndex = parseInt(page) * parseInt(limit);
            const paginatedResults = matchingProducts.slice(startIndex, endIndex);
            
            res.json({
                success: true,
                results: paginatedResults,
                pagination: {
                    total: totalResults,
                    page: parseInt(page),
                    limit: parseInt(limit),
                    pages: Math.ceil(totalResults / parseInt(limit))
                }
            });
        } catch (error) {
            logger.error('Error managing products:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to manage products',
                details: error.message
            });
        }
    });

    // GET /api/products - Get all products with pagination
    router.get('/', async (req, res) => {
        try {
            const { page = 1, limit = 20, category, sort = 'product_name', order = 'asc' } = req.query;
            
            const files = await fs.readdir(productManager.productsDir);
            const productFiles = files.filter(file => file.endsWith('.json'));
            
            let products = [];
            let totalProducts = 0;
            
            // Load all products that match the filter criteria
            for (const file of productFiles) {
                try {
                    const content = await fs.readFile(
                        path.join(productManager.productsDir, file),
                        'utf8'
                    );
                    const product = JSON.parse(content);
                    
                    // Apply category filter if provided
                    if (!category || product.category === category) {
                        products.push({
                            id: file.replace('.json', ''),
                            product_name: product.product_name,
                            category: product.category,
                            sku: product.sku,
                            price: product.price,
                            url: product.url,
                            last_updated: product.last_updated,
                            stock_quantity: product.stock_quantity
                        });
                    }
                } catch (error) {
                    logger.error(`Error processing file ${file}:`, error);
                }
            }
            
            totalProducts = products.length;
            
            // Apply sorting
            products.sort((a, b) => {
                if (!a[sort] && !b[sort]) return 0;
                if (!a[sort]) return order === 'asc' ? 1 : -1;
                if (!b[sort]) return order === 'asc' ? -1 : 1;
                
                if (typeof a[sort] === 'string') {
                    return order === 'asc' ? 
                        a[sort].localeCompare(b[sort]) : 
                        b[sort].localeCompare(a[sort]);
                } else {
                    return order === 'asc' ? 
                        a[sort] - b[sort] : 
                        b[sort] - a[sort];
                }
            });
            
            // Apply pagination
            const startIndex = (parseInt(page) - 1) * parseInt(limit);
            const endIndex = parseInt(page) * parseInt(limit);
            const paginatedProducts = products.slice(startIndex, endIndex);
            
            res.json({
                success: true,
                products: paginatedProducts,
                pagination: {
                    total: totalProducts,
                    page: parseInt(page),
                    limit: parseInt(limit),
                    pages: Math.ceil(totalProducts / parseInt(limit))
                }
            });
        } catch (error) {
            logger.error('Error getting all products:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to retrieve products',
                details: error.message
            });
        }
    });

    router.post('/upload-all', async (req, res) => {
        logger.info('POST /api/products/upload-all endpoint called', {
            body: req.body,
            headers: req.headers['content-type'],
            method: req.method
        });

        try {
            // Initialize if needed
            if (!productManager.initialized) {
                logger.info('Initializing product manager for upload-all');
                await productManager.initialize();
            }

            logger.info('Starting upload all products process');
            
            // Create a progress callback function for Socket.IO updates
            const progressCallback = (progress) => {
                logger.info('Upload progress update', progress);
                if (req.io) {
                    req.io.emit('message', {
                        type: 'uploadProgress',
                        ...progress,
                        timestamp: Date.now()
                    });
                }
            };

            // Start the process in the background
            process.nextTick(async () => {
                try {
                    logger.info('Beginning background upload task');
                    const result = await productManager.uploadAllProducts(progressCallback);
                    logger.info('Background upload completed successfully', result);
                    
                    if (req.io) {
                        req.io.emit('upload_complete', {
                            success: true,
                            result,
                            timestamp: Date.now()
                        });
                    }
                } catch (uploadError) {
                    logger.error('Background upload failed', uploadError);
                    
                    if (req.io) {
                        req.io.emit('upload_error', {
                            success: false,
                            error: uploadError.message,
                            timestamp: Date.now()
                        });
                    }
                }
            });

            // Return immediate success response
            logger.info('Sending immediate success response for upload-all');
            res.json({
                success: true,
                message: 'Product upload process initiated',
                timestamp: Date.now()
            });
            
        } catch (error) {
            logger.error('Error in upload-all endpoint handler', {
                message: error.message,
                stack: error.stack
            });
            res.status(500).json({
                success: false,
                error: 'Failed to start upload process',
                details: error.message
            });
        }
    });

    // GET /api/products/all-urls - Get all product URLs
router.get('/all-urls', async (req, res) => {
    try {
        const files = await fs.readdir(productManager.productsDir);
        const productFiles = files.filter(file => file.endsWith('.json'));
        
        let urls = [];
        
        for (const file of productFiles) {
            try {
                const content = await fs.readFile(
                    path.join(productManager.productsDir, file),
                    'utf8'
                );
                const product = JSON.parse(content);
                
                if (product.url) {
                    urls.push(product.url);
                }
            } catch (error) {
                logger.error(`Error processing file ${file}:`, error);
            }
        }
        
        // Sort URLs alphabetically
        urls.sort();
        
        // Check if plain text format is requested
        const format = req.query.format;
        
        if (format === 'text' || req.get('Accept') === 'text/plain') {
            // Return as plain text, one URL per line
            res.setHeader('Content-Type', 'text/plain');
            res.send(urls.join('\n'));
        } else {
            // Return as JSON
            res.json({
                success: true,
                urls: urls,
                total: urls.length
            });
        }
        
    } catch (error) {
        logger.error('Error getting all product URLs:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to retrieve product URLs',
            details: error.message
        });
    }
});

    // GET /api/products/categories - Get all product categories
    router.get('/categories', async (req, res) => {
        try {
            const files = await fs.readdir(productManager.productsDir);
            const productFiles = files.filter(file => file.endsWith('.json'));
            
            const categories = new Set();
            
            for (const file of productFiles) {
                try {
                    const content = await fs.readFile(
                        path.join(productManager.productsDir, file),
                        'utf8'
                    );
                    const product = JSON.parse(content);
                    
                    if (product.category) {
                        categories.add(product.category);
                    }
                } catch (error) {
                    logger.error(`Error processing file ${file}:`, error);
                }
            }
            
            res.json({
                success: true,
                categories: Array.from(categories).sort()
            });
        } catch (error) {
            logger.error('Error getting product categories:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to retrieve categories',
                details: error.message
            });
        }
    });

    // GET /api/products/search - Search products
    router.get('/search', async (req, res) => {
        try {
            const { 
                query, 
                category, 
                limit = 20, 
                page = 1, 
                sort = 'product_name', 
                order = 'asc' 
            } = req.query;
            
            if (!query) {
                return res.status(400).json({
                    success: false,
                    error: 'Search query is required'
                });
            }
            
            const files = await fs.readdir(productManager.productsDir);
            const productFiles = files.filter(file => file.endsWith('.json'));
            
            let matchingProducts = [];
            
            for (const file of productFiles) {
                try {
                    const content = await fs.readFile(
                        path.join(productManager.productsDir, file),
                        'utf8'
                    );
                    const product = JSON.parse(content);
                    
                    // Search logic
                    const isMatch = 
                        product.product_name?.toLowerCase().includes(query.toLowerCase()) ||
                        product.sku?.toLowerCase().includes(query.toLowerCase()) ||
                        product.short_description?.toLowerCase().includes(query.toLowerCase());
                        
                    const categoryMatch = !category || product.category === category;
                    
                    if (isMatch && categoryMatch) {
                        matchingProducts.push({
                            id: file.replace('.json', ''),
                            product_name: product.product_name,
                            category: product.category,
                            sku: product.sku,
                            price: product.price,
                            url: product.url,
                            stock_quantity: product.stock_quantity,
                            last_updated: product.last_updated
                        });
                    }
                } catch (error) {
                    logger.error(`Error processing file ${file}:`, error);
                }
            }
            
            // Apply sorting
            matchingProducts.sort((a, b) => {
                if (!a[sort] && !b[sort]) return 0;
                if (!a[sort]) return order === 'asc' ? 1 : -1;
                if (!b[sort]) return order === 'asc' ? -1 : 1;
                
                if (typeof a[sort] === 'string') {
                    return order === 'asc' ? 
                        a[sort].localeCompare(b[sort]) : 
                        b[sort].localeCompare(a[sort]);
                } else {
                    return order === 'asc' ? 
                        a[sort] - b[sort] : 
                        b[sort] - a[sort];
                }
            });
            
            const totalResults = matchingProducts.length;
            
            // Apply pagination
            const startIndex = (parseInt(page) - 1) * parseInt(limit);
            const endIndex = parseInt(page) * parseInt(limit);
            const paginatedResults = matchingProducts.slice(startIndex, endIndex);
            
            res.json({
                success: true,
                results: paginatedResults,
                pagination: {
                    total: totalResults,
                    page: parseInt(page),
                    limit: parseInt(limit),
                    pages: Math.ceil(totalResults / parseInt(limit))
                }
            });
        } catch (error) {
            logger.error('Error searching products:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to search products',
                details: error.message
            });
        }
    });

    // GET /api/products/:id - Get a single product by ID
    router.get('/:id', async (req, res) => {
        try {
            const { id } = req.params;
            const filePath = path.join(productManager.productsDir, `${id}.json`);
            
            try {
                // Check if file exists
                await fs.access(filePath);
            } catch (error) {
                return res.status(404).json({
                    success: false,
                    error: 'Product not found'
                });
            }
            
            // Read product file
            const content = await fs.readFile(filePath, 'utf8');
            const product = JSON.parse(content);
            
            res.json({
                success: true,
                product: {
                    id,
                    ...product
                }
            });
        } catch (error) {
            logger.error('Error getting product details:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to retrieve product details',
                details: error.message
            });
        }
    });

    // POST /api/products - Create a new product
    router.post('/', async (req, res) => {
        try {
            const productData = req.body;
            
            if (!productData) {
                return res.status(400).json({
                    success: false,
                    error: 'No product data provided'
                });
            }
            
            // Validate required fields
            const requiredFields = ['product_name', 'url'];
            const missingFields = requiredFields.filter(field => !productData[field]);
            
            if (missingFields.length > 0) {
                return res.status(400).json({
                    success: false,
                    error: `Missing required fields: ${missingFields.join(', ')}`
                });
            }
            
            // Generate a unique ID if not provided
            let productId;
            if (productData.sku && productData.sku.trim() !== '') {
                productId = `product_${productData.sku}_${slugify(productData.product_name)}`;
            } else {
                productId = `product_${Date.now()}_${slugify(productData.product_name)}`;
            }
            
            // Make sure we have a last_updated timestamp
            const newProduct = {
                ...productData,
                last_updated: new Date().toISOString()
            };
            
            // Save the new product
            const filePath = path.join(productManager.productsDir, `${productId}.json`);
            
            // Check if product already exists
            try {
                await fs.access(filePath);
                return res.status(409).json({
                    success: false,
                    error: 'A product with this ID already exists'
                });
            } catch (error) {
                // File doesn't exist, so we can create it
            }
            
            await fs.writeFile(
                filePath,
                JSON.stringify(newProduct, null, 2),
                'utf8'
            );
            
            res.status(201).json({
                success: true,
                message: 'Product created successfully',
                product: {
                    id: productId,
                    ...newProduct
                }
            });
        } catch (error) {
            logger.error('Error creating new product:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to create product',
                details: error.message
            });
        }
    });

    // PUT /api/products/:id - Update an existing product
    router.put('/:id', async (req, res) => {
        try {
            const { id } = req.params;
            const updates = req.body;
            
            if (!updates) {
                return res.status(400).json({
                    success: false,
                    error: 'No update data provided'
                });
            }
            
            const filePath = path.join(productManager.productsDir, `${id}.json`);
            
            try {
                // Check if file exists
                await fs.access(filePath);
            } catch (error) {
                return res.status(404).json({
                    success: false,
                    error: 'Product not found'
                });
            }
            
            // Read existing product file
            const content = await fs.readFile(filePath, 'utf8');
            let product = JSON.parse(content);
            
            // Apply updates
            product = {
                ...product,
                ...updates,
                last_updated: new Date().toISOString()
            };
            
            // Save updated product
            await fs.writeFile(
                filePath,
                JSON.stringify(product, null, 2),
                'utf8'
            );
            
            res.json({
                success: true,
                message: 'Product updated successfully',
                product: {
                    id,
                    ...product
                }
            });
        } catch (error) {
            logger.error('Error updating product:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to update product',
                details: error.message
            });
        }
    });

    // DELETE /api/products/:id - Delete a product
    router.delete('/:id', async (req, res) => {
        try {
            const { id } = req.params;
            const filePath = path.join(productManager.productsDir, `${id}.json`);
            
            try {
                // Check if file exists
                await fs.access(filePath);
            } catch (error) {
                return res.status(404).json({
                    success: false,
                    error: 'Product not found'
                });
            }
            
            // Delete the file
            await fs.unlink(filePath);
            
            res.json({
                success: true,
                message: 'Product deleted successfully'
            });
        } catch (error) {
            logger.error('Error deleting product:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to delete product',
                details: error.message
            });
        }
    });

    // POST /api/products/batch-update - Update multiple products
    router.post('/batch-update', async (req, res) => {
        try {
            const { products } = req.body;
            
            if (!Array.isArray(products)) {
                return res.status(400).json({
                    success: false,
                    error: 'Products must be an array'
                });
            }
            
            const results = {
                updated: 0,
                failed: 0,
                failures: []
            };
            
            for (const update of products) {
                try {
                    if (!update.id) {
                        throw new Error('Product ID is required');
                    }
                    
                    const filePath = path.join(productManager.productsDir, `${update.id}.json`);
                    
                    // Check if file exists
                    try {
                        await fs.access(filePath);
                    } catch (error) {
                        throw new Error(`Product with ID ${update.id} not found`);
                    }
                    
                    // Read existing product
                    const content = await fs.readFile(filePath, 'utf8');
                    const product = JSON.parse(content);
                    
                    // Apply updates
                    const updatedProduct = { 
                        ...product, 
                        ...update,
                        last_updated: new Date().toISOString()
                    };
                    
                    // Save updated product
                    await fs.writeFile(
                        filePath,
                        JSON.stringify(updatedProduct, null, 2),
                        'utf8'
                    );
                    
                    results.updated++;
                } catch (error) {
                    results.failed++;
                    results.failures.push({
                        id: update.id,
                        error: error.message
                    });
                }
            }
            
            res.json({
                success: true,
                updated: results.updated,
                failed: results.failed,
                failures: results.failures,
                total: products.length
            });
        } catch (error) {
            logger.error('Error batch updating products:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to batch update products',
                details: error.message
            });
        }
    });

    // POST /api/products/validate-url - Validate a product URL before scraping
    router.post('/validate-url', async (req, res) => {
        try {
            const { url } = req.body;
            
            if (!url) {
                return res.status(400).json({
                    success: false,
                    error: 'URL is required'
                });
            }
            
            const validation = await productScraper.validateUrl(url);
            
            res.json({
                success: true,
                validation
            });
        } catch (error) {
            logger.error('Error validating URL:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to validate URL',
                details: error.message
            });
        }
    });

    // POST /api/products/scrape - Scrape a single product
    router.post('/scrape', async (req, res) => {
        try {
            const { url } = req.body;
            
            if (!url) {
                return res.status(400).json({
                    success: false,
                    error: 'URL is required'
                });
            }
            
            const product = await productScraper.scrapeProduct(url);
            const saveResult = await productScraper.saveProduct(product);
            
            res.json({
                success: true,
                message: 'Product scraped and saved successfully',
                product,
                saveResult
            });
        } catch (error) {
            logger.error('Error scraping product:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to scrape product',
                details: error.message
            });
        }
    });

    // POST /api/products/bulk-scrape - Scrape multiple products from URLs
    router.post('/bulk-scrape', async (req, res) => {
        try {
            const { urls } = req.body;
            
            if (!Array.isArray(urls) || urls.length === 0) {
                return res.status(400).json({
                    success: false,
                    error: 'URLs array is required and must not be empty'
                });
            }
            
            // Start the scraping process and return an immediate response
            // The client can then poll for status updates
            const scrapeId = `scrape_${Date.now()}`;
            
            // Start scraping in the background
            process.nextTick(async () => {
                try {
                    await productScraper.scrapeUrls(urls);
                } catch (error) {
                    logger.error('Background scraping error:', error);
                }
            });
            
            res.json({
                success: true,
                message: 'Bulk scraping started',
                scrapeId,
                totalUrls: urls.length
            });
        } catch (error) {
            logger.error('Error starting bulk scrape:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to start bulk scraping',
                details: error.message
            });
        }
    });

    // GET /api/products/scrape-status - Get current scraping status
    router.get('/scrape-status', async (req, res) => {
        try {
            const status = await productScraper.getScrapingStatus();
            
            res.json({
                success: true,
                status
            });
        } catch (error) {
            logger.error('Error getting scrape status:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get scraping status',
                details: error.message
            });
        }
    });

    // POST /api/products/upload - Upload Excel file with URLs to scrape
    router.post('/upload', upload.single('file'), async (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    error: 'No file uploaded'
                });
            }
            
            logger.info('Excel file upload received', {
                originalName: req.file.originalname,
                size: req.file.size,
                path: req.file.path
            });
            
            // Process the Excel file to extract URLs
            const urls = await productScraper.readUrlsFromExcel(req.file.path);
            
            // Clean up the temporary file
            await fs.unlink(req.file.path);
            
            // Start the scraping process
            process.nextTick(async () => {
                try {
                    await productScraper.scrapeUrls(urls);
                } catch (error) {
                    logger.error('Background excel scraping error:', error);
                }
            });
            
            res.json({
                success: true,
                message: 'Excel file processed and scraping started',
                totalUrls: urls.length
            });
        } catch (error) {
            logger.error('Error processing Excel upload:', error);
            
            // Clean up uploaded file if it exists
            if (req.file) {
                await fs.unlink(req.file.path).catch(err => 
                    logger.error('Error deleting temporary file:', err)
                );
            }
            
            res.status(500).json({
                success: false,
                error: 'Failed to process Excel upload',
                details: error.message
            });
        }
    });

    // GET /api/products/reports - Get all scraping reports
    router.get('/reports', async (req, res) => {
        try {
            const reports = await productScraper.getReports();
            
            res.json({
                success: true,
                reports,
                total: reports.length
            });
        } catch (error) {
            logger.error('Error getting scraping reports:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to get scraping reports',
                details: error.message
            });
        }
    });

    // Add this to your productRoutes.js file

// POST /api/products/sync - Sync product by URL
router.post('/sync', async (req, res) => {
    try {
      const { url, productId } = req.body;
      
      if (!url) {
        return res.status(400).json({
          success: false,
          error: 'URL is required'
        });
      }
      
      // Validate URL format
      if (!url.startsWith('http://') && !url.startsWith('https://')) {
        return res.status(400).json({
          success: false,
          error: 'Invalid URL format'
        });
      }
      
      // Validate URL accessibility
      const urlValidation = await productScraper.validateUrl(url);
      if (!urlValidation.valid) {
        return res.status(400).json({
          success: false,
          error: `URL validation failed: ${urlValidation.reason}`
        });
      }
      
      // If productId is provided, verify the product exists
      let existingProduct = null;
      if (productId) {
        try {
          const filePath = path.join(productManager.productsDir, `${productId}.json`);
          const content = await fs.readFile(filePath, 'utf8');
          existingProduct = JSON.parse(content);
          
          logger.info(`Syncing existing product: ${existingProduct.product_name}`, {
            productId,
            oldUrl: existingProduct.url,
            newUrl: url
          });
        } catch (error) {
          return res.status(404).json({
            success: false,
            error: `Product with ID ${productId} not found`
          });
        }
      }
      
      // Scrape the product data
      logger.info(`Starting product sync for URL: ${url}`);
      const startTime = Date.now();
      const scrapedProduct = await productScraper.scrapeProduct(url);
      const scrapingTime = Date.now() - startTime;
      
      // If we have an existing product, merge the data
      let updatedProduct;
      let updateType;
      
      if (existingProduct) {
        // Keep important existing fields and merge with new data
        updatedProduct = {
          ...scrapedProduct,
          // Preserve these fields from the original product
          production_links: existingProduct.production_links || null,
          production_pack_details: existingProduct.production_pack_details || null,
          production_pricing: existingProduct.production_pricing || null,
          production_dimensions: existingProduct.production_dimensions || null,
          // Add sync metadata
          sync_history: [
            ...(existingProduct.sync_history || []),
            {
              sync_date: new Date().toISOString(),
              previous_url: existingProduct.url,
              new_url: url,
              sync_duration_ms: scrapingTime
            }
          ],
          last_synced: new Date().toISOString()
        };
        
        // Save the updated product with the original product ID
        const filePath = path.join(productManager.productsDir, `${productId}.json`);
        await fs.writeFile(filePath, JSON.stringify(updatedProduct, null, 2));
        updateType = 'updated';
      } else {
        // This is a new product
        updatedProduct = {
          ...scrapedProduct,
          sync_history: [
            {
              sync_date: new Date().toISOString(),
              sync_duration_ms: scrapingTime
            }
          ],
          last_synced: new Date().toISOString()
        };
        
        // Save as a new product
        const result = await productScraper.saveProduct(updatedProduct);
        updateType = 'created';
      }
      
      res.json({
        success: true,
        action: updateType,
        product: {
          product_name: updatedProduct.product_name,
          url: updatedProduct.url,
          last_synced: updatedProduct.last_synced,
          sync_duration_ms: scrapingTime
        }
      });
      
    } catch (error) {
      logger.error('Error syncing product:', error);
      res.status(500).json({
        success: false,
        error: error.message
      });
    }
  });
 // Modified code for the /api/products/urls endpoint
router.post('/urls', async (req, res) => {
    try {
        const { urls } = req.body;
        
        if (!urls || !Array.isArray(urls) || urls.length === 0) {
            return res.status(400).json({
                success: false,
                error: 'URLs must be provided as a non-empty array'
            });
        }
        
        // Validate URLs but continue even if some are invalid
        const validationResults = await productScraper.validateUrls(urls);
        
        // Extract valid URLs and proceed with those
        const validUrls = validationResults.results
            .filter(result => result.valid)
            .map(result => result.url);
        
        const invalidUrls = validationResults.results
            .filter(result => !result.valid);
        
        if (validUrls.length === 0) {
            return res.status(422).json({
                success: false,
                error: 'No valid URLs to process',
                validationResults: validationResults.results
            });
        }
        
        // *** เพิ่มฟังก์ชันตรวจสอบ SKU ที่มีอยู่แล้ว ***
        const getExistingSKUs = async () => {
            try {
                const files = await fs.readdir(productManager.productsDir);
                const productFiles = files.filter(file => file.endsWith('.json'));
                const existingSKUs = new Set();
                
                for (const file of productFiles) {
                    try {
                        const content = await fs.readFile(
                            path.join(productManager.productsDir, file),
                            'utf8'
                        );
                        const product = JSON.parse(content);
                        if (product.sku && product.sku.trim() !== '') {
                            existingSKUs.add(product.sku.trim());
                        }
                    } catch (error) {
                        logger.error(`Error reading product file ${file}:`, error);
                    }
                }
                
                return existingSKUs;
            } catch (error) {
                logger.error('Error getting existing SKUs:', error);
                return new Set();
            }
        };
        
        // Start scraping process with valid URLs
        logger.info(`Starting scraping for ${validUrls.length} valid URLs (${invalidUrls.length} invalid URLs skipped)`);
        
        // Use Socket.IO if available to provide real-time progress updates
        if (req.io) {
            req.io.emit('scrape_event', {
                type: 'scraping_started',
                data: {
                    totalUrls: validUrls.length,
                    skippedUrls: invalidUrls.length
                },
                timestamp: Date.now()
            });
        }
        
        // *** แก้ไข scraping process เพื่อตรวจสอบ SKU ซ้ำ ***
        const scrapeWithSKUCheck = async (urls) => {
            // ดึงรายการ SKU ที่มีอยู่แล้ว
            const existingSKUs = await getExistingSKUs();
            logger.info(`Found ${existingSKUs.size} existing SKUs in database`);
            
            const results = {
                successful: [],
                failed: [],
                skipped: [], // เพิ่มสำหรับ SKU ซ้ำ
                startTime: new Date().toISOString(),
                endTime: null,
                totalUrls: urls.length,
                summary: {
                    totalSuccess: 0,
                    totalFailed: 0,
                    totalSkipped: 0,
                    averageProcessingTime: 0,
                    categories: {},
                    errors: {},
                    skippedReasons: {}
                }
            };
            
            for (const [index, url] of urls.entries()) {
                const startTime = Date.now();
                
                try {
                    // แจ้งสถานะการ scrape
                    if (req.io) {
                        req.io.emit('scrape_event', {
                            type: 'scraping_url',
                            data: {
                                url,
                                progress: {
                                    current: index + 1,
                                    total: urls.length
                                }
                            },
                            timestamp: Date.now()
                        });
                    }
                    
                    // Scrape product data
                    logger.info(`Scraping ${url} (${index + 1}/${urls.length})`);
                    const product = await productScraper.scrapeProduct(url);
                    const processingTime = Date.now() - startTime;
                    
                    // *** ตรวจสอบ SKU ซ้ำ ***
                    if (product.sku && product.sku.trim() !== '') {
                        const productSKU = product.sku.trim();
                        
                        if (existingSKUs.has(productSKU)) {
                            // SKU ซ้ำ - ข้ามการบันทึก
                            logger.warn(`Skipping product with duplicate SKU: ${productSKU} from ${url}`);
                            
                            results.skipped.push({
                                url,
                                sku: productSKU,
                                productName: product.product_name,
                                reason: 'Duplicate SKU',
                                timestamp: new Date().toISOString(),
                                processingTime
                            });
                            
                            // อัปเดต summary
                            results.summary.totalSkipped++;
                            const reason = 'Duplicate SKU';
                            results.summary.skippedReasons[reason] = 
                                (results.summary.skippedReasons[reason] || 0) + 1;
                            
                            // แจ้งผ่าน Socket.IO
                            if (req.io) {
                                req.io.emit('scrape_event', {
                                    type: 'url_skipped',
                                    data: {
                                        url,
                                        reason: 'Duplicate SKU',
                                        sku: productSKU,
                                        productName: product.product_name,
                                        processingTime,
                                        progress: {
                                            current: index + 1,
                                            total: urls.length
                                        }
                                    },
                                    timestamp: Date.now()
                                });
                            }
                            
                            continue; // ข้ามไปยัง URL ถัดไป
                        } else {
                            // เพิ่ม SKU ใหม่เข้าไปในชุดข้อมูลเพื่อป้องกันการซ้ำในชุดเดียวกัน
                            existingSKUs.add(productSKU);
                        }
                    }
                    
                    // บันทึกสินค้าหาก SKU ไม่ซ้ำ
                    await productScraper.saveProduct(product);
                    logger.info(`Successfully saved product: ${product.product_name} (SKU: ${product.sku || 'N/A'})`);
                    
                    // บันทึกผลลัพธ์สำเร็จ
                    results.successful.push({
                        url,
                        timestamp: new Date().toISOString(),
                        processingTime,
                        productName: product.product_name,
                        sku: product.sku || null,
                        category: product.category
                    });
                    
                    // อัปเดต summary
                    results.summary.totalSuccess++;
                    const category = product.category || 'uncategorized';
                    results.summary.categories[category] = 
                        (results.summary.categories[category] || 0) + 1;
                    
                    // แจ้งความสำเร็จผ่าน Socket.IO
                    if (req.io) {
                        req.io.emit('scrape_event', {
                            type: 'url_scraped',
                            data: {
                                url,
                                success: true,
                                productName: product.product_name,
                                sku: product.sku,
                                processingTime,
                                progress: {
                                    current: index + 1,
                                    total: urls.length
                                }
                            },
                            timestamp: Date.now()
                        });
                    }
                    
                } catch (error) {
                    const processingTime = Date.now() - startTime;
                    logger.error(`Failed to scrape ${url}:`, error);
                    
                    // บันทึกความล้มเหลว
                    results.failed.push({
                        url,
                        timestamp: new Date().toISOString(),
                        processingTime,
                        error: error.message
                    });
                    
                    // อัปเดต summary
                    results.summary.totalFailed++;
                    const errorType = error.name || 'UnknownError';
                    results.summary.errors[errorType] = 
                        (results.summary.errors[errorType] || 0) + 1;
                    
                    // แจ้งความล้มเหลวผ่าน Socket.IO
                    if (req.io) {
                        req.io.emit('scrape_event', {
                            type: 'url_failed',
                            data: {
                                url,
                                error: error.message,
                                processingTime,
                                progress: {
                                    current: index + 1,
                                    total: urls.length
                                }
                            },
                            timestamp: Date.now()
                        });
                    }
                }
            }
            
            // คำนวณเวลาเฉลี่ย
            const totalTime = [...results.successful, ...results.failed, ...results.skipped]
                .reduce((sum, result) => sum + result.processingTime, 0);
            const totalItems = results.summary.totalSuccess + results.summary.totalFailed + results.summary.totalSkipped;
            results.summary.averageProcessingTime = totalItems > 0 ? 
                Math.round(totalTime / totalItems) : 0;
            
            results.endTime = new Date().toISOString();
            
            // แจ้งการเสร็จสิ้น
            if (req.io) {
                req.io.emit('scrape_event', {
                    type: 'scraping_complete',
                    data: results,
                    timestamp: Date.now()
                });
            }
            
            return results;
        };
        
        // Start the scraping process asynchronously with SKU checking
        const scrapePromise = scrapeWithSKUCheck(validUrls);
        
        // Respond with acknowledgment, including info about skipped URLs
        res.json({
            success: true,
            message: `Started scraping ${validUrls.length} valid URLs with SKU duplicate checking`,
            validUrls: validUrls,
            invalidUrls: invalidUrls.map(item => ({
                url: item.url,
                reason: item.reason
            })),
            totalSubmitted: urls.length,
            totalValid: validUrls.length,
            totalInvalid: invalidUrls.length,
            jobId: Date.now().toString(),
            features: [
                'SKU duplicate checking enabled',
                'Real-time progress updates',
                'Automatic error handling'
            ]
        });
        
        // Process the scraping results in the background
        scrapePromise
            .then(report => {
                logger.info('Scraping completed with SKU checking', {
                    totalSuccess: report.summary.totalSuccess,
                    totalFailed: report.summary.totalFailed,
                    totalSkipped: report.summary.totalSkipped,
                    skippedReasons: report.summary.skippedReasons
                });
            })
            .catch(error => {
                logger.error('Scraping process error:', error);
            });
            
    } catch (error) {
        logger.error('Error processing URLs:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});
  
  // GET /api/products/:id/sync-history - Get product sync history
  router.get('/:id/sync-history', async (req, res) => {
    try {
      const { id } = req.params;
      
      const filePath = path.join(productManager.productsDir, `${id}.json`);
      
      try {
        const content = await fs.readFile(filePath, 'utf8');
        const product = JSON.parse(content);
        
        res.json({
          success: true,
          product_name: product.product_name,
          url: product.url,
          last_synced: product.last_synced || null,
          sync_history: product.sync_history || []
        });
      } catch (error) {
        return res.status(404).json({
          success: false,
          error: `Product with ID ${id} not found`
        });
      }
      
    } catch (error) {
      logger.error('Error getting product sync history:', error);
      res.status(500).json({
        success: false,
        error: error.message
      });
    }
  });

    // DELETE /api/products/reports/:filename - Delete a scraping report
    router.delete('/reports/:filename', async (req, res) => {
        try {
            const { filename } = req.params;
            
            await productScraper.deleteReport(filename);
            
            res.json({
                success: true,
                message: 'Report deleted successfully'
            });
        } catch (error) {
            logger.error('Error deleting report:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to delete report',
                details: error.message
            });
        }
    });

    

    // Helper function to slugify text (used for product IDs)
    function slugify(text) {
        return text
            .toString()
            .toLowerCase()
            .replace(/\s+/g, '_')
            .replace(/[^\w\-]+/g, '')
            .replace(/\-\-+/g, '_')
            .replace(/^-+/, '')
            .replace(/-+$/, '');
    }

    return router;
};