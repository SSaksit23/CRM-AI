// services/ProductMetadataService.js
'use strict';

class ProductMetadataService {
    constructor(logger) {
        this.logger = logger;
        this.initialized = false;
    }

    initialize() {
        this.initialized = true;
        return true;
    }

        prepareMetadata(product) {
        try {
            const metadata = {
                url: this.validateField(product.url, ''),
                product_name: this.validateField(product.product_name, ''),
                category: this.validateField(product.category, ''),
                price: this.validateField(product.price, ''),
                short_description: this.validateField(product.short_description, ''),
                indexed_at: new Date().toISOString()
            };

            // Add stock information
            if (product.stock_quantity !== undefined) {
                metadata.stock_quantity = product.stock_quantity.toString();
            }

            if (product.stock_status) {
                metadata.stock_status = product.stock_status;
            }

            // Add pricing information
            if (product.voodoo_pricing && product.voodoo_pricing.prices) {
                metadata.voodoo_pricing = JSON.stringify(product.voodoo_pricing);
            }

            // Add details if present and not empty
            if (product.details && Object.keys(product.details).length > 0) {
                metadata.details = JSON.stringify(product.details);
            }

            // Add compatible products if present
            if (product.compatible_products && product.compatible_products.length > 0) {
                metadata.compatible_products = JSON.stringify(product.compatible_products);
            }

            // Add related products if present
            if (product.related_products && product.related_products.length > 0) {
                metadata.related_products = JSON.stringify(product.related_products);
            }

            // Add production data
            this.addProductionMetadata(metadata, product);

            // เพิ่มข้อมูลการสั่งผลิตตามสี
            this.addProductionColorPrinting(metadata, product);

            return metadata;
        } catch (error) {
            this.logger.error('Error preparing metadata:', error);
            return {
                url: product.url || '',
                product_name: product.product_name || '',
                category: product.category || '',
                indexed_at: new Date().toISOString()
            };
        }
    }

    // เพิ่มเมธอดใหม่สำหรับตรวจสอบและเพิ่มข้อมูลการสั่งผลิตตามสี
    addProductionColorPrinting(metadata, product) {
        try {
            // Log the incoming data to debug
            this.logger.info('Checking product for color printing data', {
                hasProductionPricing: !!product.production_pricing,
                hasPrinting: product.production_pricing?.printing?.length > 0
            });
            
            // ตรวจสอบว่ามีข้อมูลการพิมพ์ตามสีหรือไม่
            if (product.production_pricing && product.production_pricing.printing && 
                Array.isArray(product.production_pricing.printing) && 
                product.production_pricing.printing.length > 0) {
                
                this.logger.info('Found color printing data', {
                    tierCount: product.production_pricing.printing.length
                });
                
                // สร้าง structured data สำหรับการพิมพ์ตามสี
                const colorPrintingData = product.production_pricing.printing.map(tier => {
                    // จัดโครงสร้างข้อมูลของแต่ละช่วงราคา
                    const tierData = {
                        min: tier.min,
                        max: tier.max || null,
                        prices: {}
                    };
    
                    // จัดเก็บราคาตามจำนวนสี
                    if (tier.prices) {
                        if (tier.prices['1-2']) tierData.prices['1-2'] = tier.prices['1-2'];
                        if (tier.prices['3-4']) tierData.prices['3-4'] = tier.prices['3-4'];
                        if (tier.prices['5-6']) tierData.prices['5-6'] = tier.prices['5-6'];
                    }
    
                    return tierData;
                });
    
                // เพิ่มข้อมูลลงใน metadata แยกจาก production_pricing
                // เพื่อให้ค้นหาได้ง่ายขึ้นใน Pinecone
                metadata.production_color_printing = JSON.stringify(colorPrintingData);
                
                // เพิ่มฟิลด์ที่ระบุว่าสินค้านี้รองรับการสั่งผลิตตามสี
                metadata.has_color_printing = 'true';
                
                // เพิ่มข้อมูลช่วงสีที่รองรับ
                const supportedColors = new Set();
                colorPrintingData.forEach(tier => {
                    Object.keys(tier.prices).forEach(colorRange => {
                        supportedColors.add(colorRange);
                    });
                });
                
                metadata.supported_color_ranges = JSON.stringify(Array.from(supportedColors));
                
                this.logger.info('Added color printing metadata', {
                    has_color_printing: metadata.has_color_printing,
                    supported_colors: Array.from(supportedColors)
                });
            } else {
                // ระบุว่าสินค้านี้ไม่รองรับการสั่งผลิตตามสี
                metadata.has_color_printing = 'false';
                this.logger.info('No color printing data found', {
                    productName: product.product_name || 'unknown'
                });
            }
        } catch (error) {
            this.logger.error('Error adding production color printing data:', error);
            metadata.has_color_printing = 'error';
        }
    }
    addProductionMetadata(metadata, product) {
        // Add production links if present
        if (product.production_links) {
            metadata.production_links = JSON.stringify(product.production_links);
            if (product.production_links.code) {
                metadata.production_code = product.production_links.code;
            }
            if (product.production_links.mc) {
                metadata.production_mc = product.production_links.mc;
            }
        }

        // Add production details if present
        if (product.production_details) {
            metadata.production_details = JSON.stringify(product.production_details);
        }

        // Add pack details if present
        if (product.production_pack_details) {
            metadata.production_pack_details = JSON.stringify(product.production_pack_details);
        }

        // Add pricing if present
        if (product.production_pricing) {
            metadata.production_pricing = JSON.stringify(product.production_pricing);
        }

        // Add dimensions if present
        if (product.production_dimensions) {
            metadata.production_dimensions = JSON.stringify(product.production_dimensions);
        }
    }

    createProductEmbeddingText(product) {
        try {
            const parts = [];
            
            // Add essential product information
            parts.push(product.product_name || '');
            parts.push(product.short_description || '');
            
            if (product.url) {
                parts.push(`URL: ${product.url}`);
            }
            
            if (product.category) {
                parts.push(`หมวดหมู่: ${product.category}`);
            }

            // Add stock information
            if (product.stock_quantity !== undefined) {
                parts.push(`จำนวนสินค้าคงเหลือ: ${product.stock_quantity} ชิ้น`);
            }
            
            if (product.stock_status) {
                parts.push(`สถานะสินค้า: ${product.stock_status}`);
            }
    
            // Add detailed specifications
            if (product.details) {
                const details = typeof product.details === 'string' ? 
                    JSON.parse(product.details) : product.details;
                    
                Object.entries(details).forEach(([key, value]) => {
                    if (typeof value === 'string' || typeof value === 'number') {
                        parts.push(`${key}: ${value}`);
                    } else if (Array.isArray(value)) {
                        parts.push(`${key}: ${value.join(', ')}`);
                    }
                });
            }
    
            // Add pricing information
            if (product.voodoo_pricing?.prices) {
                const priceRanges = product.voodoo_pricing.prices
                    .map(p => `${p.quantity} ชิ้น ราคา ${p.price} บาท`)
                    .join(' ');
                parts.push(`ราคาตามจำนวนสั่งซื้อ: ${priceRanges}`);
            }
    
            // Add related product information
            if (product.compatible_products?.length > 0) {
                const compatibleNames = product.compatible_products
                    .map(p => p.title)
                    .join(', ');
                parts.push(`สินค้าที่ใช้ร่วมกันได้: ${compatibleNames}`);
            }
    
            if (product.related_products?.length > 0) {
                const relatedNames = product.related_products
                    .map(p => p.title)
                    .join(', ');
                parts.push(`สินค้าที่เกี่ยวข้อง: ${relatedNames}`);
            }
    
            // Add production information
            if (product.production_links) {
                parts.push(`รหัสการผลิต: ${product.production_links.code || ''}`);
                if (product.production_links.mc) {
                    parts.push(`รหัส MC: ${product.production_links.mc}`);
                }
            }
    
            if (product.production_dimensions) {
                parts.push(
                    `ขนาด: ${product.production_dimensions.length || 0}x` +
                    `${product.production_dimensions.width || 0}x` +
                    `${product.production_dimensions.height || 0} มม.`
                );
            }
    
            if (product.production_pack_details) {
                parts.push(
                    `รายละเอียดการบรรจุ: ` +
                    `${product.production_pack_details.pieces_per_pack || 0} ชิ้น/แพ็ค, ` +
                    `${product.production_pack_details.boxes_per_case || 0} กล่อง/ลัง, ` +
                    `${product.production_pack_details.pieces_per_case || 0} ชิ้น/ลัง`
                );
            }

            // เพิ่มข้อมูลการสั่งผลิตตามสี
            if (product.production_pricing?.printing?.length > 0) {
                parts.push('บริการพิมพ์ตามสี:');
                
                product.production_pricing.printing.forEach(tier => {
                    const quantityRange = tier.max ? 
                        `${tier.min}-${tier.max} ชิ้น` : 
                        `${tier.min} ชิ้นขึ้นไป`;
                    
                    parts.push(`จำนวน ${quantityRange} ราคาพิมพ์:`);
                    
                    if (tier.prices) {
                        if (tier.prices['1-2']) parts.push(`พิมพ์ 1-2 สี: ${tier.prices['1-2']} บาท/ชิ้น`);
                        if (tier.prices['3-4']) parts.push(`พิมพ์ 3-4 สี: ${tier.prices['3-4']} บาท/ชิ้น`);
                        if (tier.prices['5-6']) parts.push(`พิมพ์ 5-6 สี: ${tier.prices['5-6']} บาท/ชิ้น`);
                    }
                });
            }
    
            return parts.filter(part => part).join(' ');
        } catch (error) {
            this.logger.error('Error creating product embedding text:', error);
            return product.product_name || '';
        }
    }

    validateField(value, defaultValue = '') {
        if (value === null || value === undefined) {
            return defaultValue;
        }
        return String(value);
    }

    parseMetadata(metadata) {
        const parsed = {};
        for (const [key, value] of Object.entries(metadata)) {
            try {
                parsed[key] = typeof value === 'string' && 
                    (value.startsWith('{') || value.startsWith('[')) ?
                    JSON.parse(value) : value;
            } catch {
                parsed[key] = value;
            }
        }
        return parsed;
    }
}

module.exports = { ProductMetadataService };