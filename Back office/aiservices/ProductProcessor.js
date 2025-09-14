'use strict';

const ProductFormatter = require('./ProductFormatter'); // Assuming ProductFormatter.js is in the same directory or adjust path

class ProductProcessor {
    constructor(logger, productionHandler = null) { // productionHandler can be injected if needed
        this.logger = logger;
        this.productFormatter = new ProductFormatter(logger);
        this.productionHandler = productionHandler; // For fetching all production products
    }

    convertToProductFormat(productionProduct) {
        try {
            if (!productionProduct || !productionProduct.code) {
                this.logger.warn('Invalid production product data for conversion');
                return null;
            }
            return {
                id: productionProduct.code,
                code: productionProduct.code,
                mc: productionProduct.mc,
                product_name: productionProduct.name || `Production Product ${productionProduct.code}`,
                short_description: productionProduct.specs || '',
                production_links: {
                    code: productionProduct.code,
                    mc: productionProduct.mc,
                    linked_at: new Date().toISOString()
                },
                production_pricing: {
                    regular: productionProduct.pricing?.regular || [],
                    printing: productionProduct.pricing?.printing || []
                },
                production_pack_details: {
                    pieces_per_pack: productionProduct.pack_details?.pieces_per_pack || 1,
                    boxes_per_case: productionProduct.pack_details?.boxes_per_case || 1,
                    pieces_per_case: productionProduct.pack_details?.pieces_per_case || 1
                },
                production_dimensions: {
                    length: productionProduct.dimensions?.length || 0,
                    width: productionProduct.dimensions?.width || 0,
                    height: productionProduct.dimensions?.height || 0,
                    weight: productionProduct.dimensions?.weight || 0
                },
                production_specs: productionProduct.specs || '',
                last_updated: new Date().toISOString()
            };
        } catch (error) {
            this.logger.error('Error converting production product:', {
                error: error.message,
                productCode: productionProduct?.code
            });
            return null;
        }
    }

    async processProductionProducts(productionProducts) {
        try {
            if (!Array.isArray(productionProducts)) {
                this.logger.warn('Invalid production products data for processing');
                return [];
            }
            const processedProducts = [];
            for (const product of productionProducts) {
                const standardProduct = this.convertToProductFormat(product);
                if (standardProduct) {
                    processedProducts.push(standardProduct);
                }
            }
            return processedProducts;
        } catch (error) {
            this.logger.error('Error processing production products:', error);
            return [];
        }
    }

    enhanceProductWithProductionDetails(product, productionProduct) {
        try {
            const enhancedProduct = JSON.parse(JSON.stringify(product)); // Deep copy
            enhancedProduct.production_links = {
                code: productionProduct.code,
                mc: productionProduct.mc,
                linked_at: new Date().toISOString()
            };
            if (productionProduct.pricing) {
                enhancedProduct.production_pricing = {
                    regular: productionProduct.pricing.regular || [],
                    printing: productionProduct.pricing.printing || []
                };
            }
            if (productionProduct.pack_details) {
                enhancedProduct.production_pack_details = { ...productionProduct.pack_details };
            }
            if (productionProduct.dimensions) {
                enhancedProduct.production_dimensions = { ...productionProduct.dimensions };
            }
            if (productionProduct.specs) {
                enhancedProduct.production_specs = productionProduct.specs;
            }
            return enhancedProduct;
        } catch (error) {
            this.logger.error('Error enhancing product with production details:', {
                error: error.message,
                productName: product?.product_name,
                productionProductCode: productionProduct?.code
            });
            return product; // Return original product on error
        }
    }

    async processProductionLinks(products, productionProductsData) {
        try {
            if (!products || !productionProductsData) {
                this.logger.warn('Invalid input for processing production links');
                return products;
            }
            const productionMap = new Map();
            productionProductsData.forEach(prod => {
                if (prod.code) productionMap.set(prod.code, prod);
                if (prod.mc) productionMap.set(prod.mc, prod);
            });

            return products.map(product => {
                const matchingProduction = Array.from(productionMap.values()).find(prod =>
                    prod.code === product.id || prod.mc === product.id ||
                    prod.code === product.code || prod.mc === product.code
                );
                if (matchingProduction) {
                    return this.enhanceProductWithProductionDetails(product, matchingProduction);
                }
                return product;
            });
        } catch (error) {
            this.logger.error('Error processing production links:', {
                error: error.message,
                productsCount: products?.length,
                productionProductsCount: productionProductsData?.length
            });
            return products;
        }
    }

    formatProductContext(products) {
        // This method now primarily uses ProductFormatter
        try {
            if (!products || !Array.isArray(products) || products.length === 0) {
                this.logger.warn('Empty or invalid products data received for formatting');
                return 'ไม่พบข้อมูลสินค้าที่เกี่ยวข้อง';
            }
            
            let formattedProducts = this.productFormatter.formatProducts(products);
            
            // Add user interaction data if available (similar to original)
            products.forEach((product) => {
                if (product.interaction_data) {
                    const productNamePos = formattedProducts.indexOf(product.product_name);
                    if (productNamePos !== -1) {
                        const interactionInfo = ` (ดู ${product.interaction_data.count} ครั้ง, ล่าสุดเมื่อ ${product.interaction_data.formatted_time})`;
                        formattedProducts = formattedProducts.substring(0, productNamePos + product.product_name.length) +
                                           interactionInfo +
                                           formattedProducts.substring(productNamePos + product.product_name.length);
                    }
                }
            });
             // Add category interest info if available
            const frequentCategories = products.reduce((cats, product) => {
                if (product.interaction_data && product.category && !cats.includes(product.category)) {
                    cats.push(product.category);
                }
                return cats;
            }, []);
            
            if (frequentCategories.length > 0) {
                formattedProducts += `\n\nหมวดหมู่ที่สนใจ: ${frequentCategories.join(', ')}`;
            }

            return formattedProducts;
        } catch (error) {
            this.logger.error('Error in product formatting via ProductProcessor:', {
                error: error.message,
                stack: error.stack
            });
            // Fallback
            return products.map((p, i) => `สินค้าที่ ${i+1}: ${p.product_name || 'ไม่ระบุชื่อ'}, รหัส: ${p.sku || p.code || p.id || 'ไม่ระบุ'}`).join('\n\n');
        }
    }
    
    updateProductFormatConfig(newConfig) {
        return this.productFormatter.updateConfig(newConfig);
    }

    getProductFormatConfig() {
        return this.productFormatter.getConfig();
    }

    resetProductFormatConfig() {
        return this.productFormatter.resetConfig();
    }

    async getProductionProducts() {
        try {
            if (!this.productionHandler || typeof this.productionHandler.getAllProducts !== 'function') {
                this.logger.warn('Production handler not available or missing getAllProducts method in ProductProcessor');
                return [];
            }
            const products = await this.productionHandler.getAllProducts();
            this.logger.info(`Production products retrieved by ProductProcessor`, { count: products?.length || 0 });
            return products || [];
        } catch (error) {
            this.logger.error(`Error getting production products in ProductProcessor: ${error.message}`, {
                stack: error.stack
            });
            return [];
        }
    }
    
    generateProductionContext(enhancedProducts) {
        try {
            if (!enhancedProducts || enhancedProducts.length === 0) {
                return 'ไม่พบข้อมูลการเชื่อมโยงสินค้าสั่งผลิต';
            }
            const contextParts = enhancedProducts
                .filter(product => product.production_links)
                .map(product => {
                    const parts = [];
                    parts.push(`สินค้า: ${product.product_name}`);
                    if (product.production_links) {
                        parts.push(`รหัสสินค้าสั่งผลิต: ${product.production_links.code || product.production_links.mc}`);
                    }
                    if (product.production_pricing) {
                        if (product.production_pricing.regular?.length > 0) {
                            const pricingDetails = product.production_pricing.regular
                                .map(tier => `${tier.min}-${tier.max || 'มากกว่า'} ชิ้น: ${tier.price} บาท`)
                                .join(', ');
                            parts.push(`ราคาปกติ: ${pricingDetails}`);
                        }
                        if (product.production_pricing.printing?.length > 0) {
                            const printingDetails = product.production_pricing.printing
                                .map(tier => `${tier.colors} สี: ${tier.price} บาท`)
                                .join(', ');
                            parts.push(`ราคาพิมพ์: ${printingDetails}`);
                        }
                    }
                    if (product.production_pack_details) {
                        parts.push(
                            `รายละเอียดการบรรจุ: ` +
                            `${product.production_pack_details.pieces_per_pack} ชิ้น/แพ็ค, ` +
                            `${product.production_pack_details.boxes_per_case} กล่อง/ลัง, ` +
                            `${product.production_pack_details.pieces_per_case} ชิ้น/ลัง`
                        );
                    }
                    return parts.join('\n');
                });
            return contextParts.length > 0
                ? 'ข้อมูลสินค้าสั่งผลิต:\n\n' + contextParts.join('\n\n')
                : 'สินค้านี้ยังไม่รับสั่งผลิตหรือติดต่อสอบถามก่อนได้';
        } catch (error) {
            this.logger.error('Error generating production context:', {
                error: error.message,
                stack: error.stack
            });
            return 'ไม่สามารถดึงข้อมูลสินค้าสั่งผลิตได้';
        }
    }

    async getColorPricingData(product) {
        try {
            if (product.production_color_printing) {
                return typeof product.production_color_printing === 'string' ? JSON.parse(product.production_color_printing) : product.production_color_printing;
            }
            if (product.production_pricing) {
                const pricingData = typeof product.production_pricing === 'string' ? JSON.parse(product.production_pricing) : product.production_pricing;
                if (pricingData && pricingData.printing) {
                    return pricingData.printing;
                }
            }
            return null;
        } catch (error) {
            this.logger.error(`Error getting color pricing data in ProductProcessor for product ${product?.id}: ${error.message}`);
            return null;
        }
    }
}

module.exports = ProductProcessor;
