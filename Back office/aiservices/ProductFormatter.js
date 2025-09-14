// ProductFormatter.js
'use strict';

class ProductFormatter {
  constructor(logger) {
      this.logger = logger;
      
      // Default formatting configuration
      // Default formatting configuration
// Default formatting configuration
this.formatConfig = {
    sections: {
        basicInfo: {
            enabled: true,
            order: 1,
            title: "ข้อมูลสินค้า",
            fields: [
                { key: "product_name", label: "ชื่อสินค้า" },
                { key: "sku", label: "รหัสสินค้า" },
                { key: "url", label: "URL" },
                { key: "price", label: "ราคา" },
                { key: "stock_quantity", label: "จำนวนสินค้าคงเหลือ", suffix: "ชิ้น" }
            ]
        },
        // เพิ่มส่วนแสดงข้อมูล voodoo_pricing
        voodooPricing: {
            enabled: true,
            order: 2,
            title: "ราคาตามจำนวนสั่งซื้อ",
            iterateOver: ["voodoo_pricing", "prices"],
            format: (price) => `${price.quantity}: ${price.price} บาท/ชิ้น`
        },
        // เพิ่มส่วนแสดงข้อมูลราคาพิมพ์ตามจำนวนสี
        colorPrinting: {
            enabled: true,
            order: 3,
            title: "ราคาพิมพ์ตามจำนวนสี",
            fields: [],
            customFormatter: function(product) {
                try {
                    this.logger.info(`Processing color printing for ${product.product_name || 'unknown product'}`, {
                        hasColorPrinting: !!product.production_color_printing,
                        colorPrintingType: typeof product.production_color_printing,
                        hasColorRanges: !!product.supported_color_ranges,
                        productKeys: Object.keys(product)
                    });
                    
                    // Check for data in production_pricing as a fallback
                    if (!product.production_color_printing && product.production_pricing) {
                        try {
                            let pricingData;
                            if (typeof product.production_pricing === 'string') {
                                pricingData = JSON.parse(product.production_pricing);
                            } else {
                                pricingData = product.production_pricing;
                            }
                            
                            if (pricingData && pricingData.printing && Array.isArray(pricingData.printing)) {
                                this.logger.info('Found color pricing data in production_pricing', {
                                    productName: product.product_name,
                                    dataLength: pricingData.printing.length
                                });
                                product.production_color_printing = pricingData.printing;
                            }
                        } catch (error) {
                            this.logger.warn(`Error accessing production_pricing: ${error.message}`);
                        }
                    }
                    
                    if (!product.production_color_printing) {
                        return null;
                    }
                    
                    let colorPricing;
                    try {
                        // Parse color printing data if it's a string
                        if (typeof product.production_color_printing === 'string') {
                            colorPricing = JSON.parse(product.production_color_printing);
                            this.logger.info('Successfully parsed production_color_printing string', {
                                result: typeof colorPricing,
                                isArray: Array.isArray(colorPricing),
                                count: Array.isArray(colorPricing) ? colorPricing.length : 0,
                                sample: colorPricing ? JSON.stringify(colorPricing).substring(0, 100) : 'null'
                            });
                        } else {
                            colorPricing = product.production_color_printing;
                        }
                        
                        // Parse supported color ranges if it's a string
                        let colorRanges;
                        if (typeof product.supported_color_ranges === 'string') {
                            colorRanges = JSON.parse(product.supported_color_ranges);
                        } else {
                            colorRanges = product.supported_color_ranges;
                        }
                        
                        if (!Array.isArray(colorPricing) || colorPricing.length === 0) {
                            this.logger.warn('Color pricing data is not an array or is empty', {
                                type: typeof colorPricing,
                                isArray: Array.isArray(colorPricing),
                                length: Array.isArray(colorPricing) ? colorPricing.length : 0
                            });
                            return null;
                        }
                        
                        const lines = [];
                        
                        // Format color pricing data
                        colorPricing.forEach(tier => {
                            lines.push(`จำนวน ${tier.min}-${tier.max || 'มากกว่า'} ชิ้น:`);
                            
                            if (tier.prices) {
                                Object.entries(tier.prices).forEach(([colorRange, price]) => {
                                    lines.push(`  • พิมพ์ ${colorRange} สี: ${price} บาท/ชิ้น`);
                                });
                            }
                        });
                        
                        const result = lines.join('\n');
                        this.logger.info('Successfully formatted color printing section', {
                            lineCount: lines.length,
                            resultLength: result.length,
                            sample: result.length > 0 ? result.substring(0, Math.min(100, result.length)) : 'empty'
                        });
                        
                        return result;
                    } catch (error) {
                        this.logger.warn(`Error parsing or formatting color printing data: ${error.message}`, {
                            stack: error.stack,
                            rawData: typeof product.production_color_printing === 'string' && product.production_color_printing
                                ? product.production_color_printing.substring(0, Math.min(100, product.production_color_printing.length)) 
                                : product.production_color_printing
                                ? JSON.stringify(product.production_color_printing).substring(0, 100)
                                : 'undefined or null'
                        });
                        return null;
                    }
                } catch (outerError) {
                    this.logger.error(`Outer error in color printing formatter: ${outerError.message}`, {
                        stack: outerError.stack
                    });
                    return null;
                }
            }
        },
        productDetails: {
            enabled: true,
            order: 4,
            title: "รายละเอียดสินค้า",
            fields: [], // เอาฟิลด์ปกติออก และใช้ customFormatter แทน
            customFormatter: function(product) {
                try {
                    if (!product.details) {
                        return null;
                    }
                    
                    // แปลงข้อมูล details เป็น object ถ้าอยู่ในรูปแบบ string
                    let detailsObj;
                    if (typeof product.details === 'string') {
                        try {
                            detailsObj = JSON.parse(product.details);
                        } catch (e) {
                            // ถ้าแปลงเป็น JSON ไม่ได้ ให้ใช้ค่าเดิม
                            this.logger.warn(`Cannot parse details as JSON: ${e.message}`);
                            return `รายละเอียด: ${product.details}`;
                        }
                    } else {
                        detailsObj = product.details;
                    }
                    
                    // ตรวจสอบว่าเป็น object หรือไม่
                    if (typeof detailsObj !== 'object' || detailsObj === null) {
                        return `รายละเอียด: ${product.details}`;
                    }
                    
                    const lines = [];
                    
                    // วนลูปแสดงคุณสมบัติทั้งหมดใน details
                    Object.entries(detailsObj).forEach(([key, value]) => {
                        // กรณีค่าเป็น array
                        if (Array.isArray(value)) {
                            lines.push(`${key}:`);
                            value.forEach(item => {
                                lines.push(`  • ${item}`);
                            });
                        } 
                        // กรณีค่าเป็น object
                        else if (typeof value === 'object' && value !== null) {
                            lines.push(`${key}:`);
                            Object.entries(value).forEach(([subKey, subValue]) => {
                                lines.push(`  • ${subKey}: ${subValue}`);
                            });
                        } 
                        // กรณีค่าเป็นข้อมูลพื้นฐาน
                        else {
                            lines.push(`${key}: ${value}`);
                        }
                    });
                    
                    this.logger.info('Generated product details', {
                        lineCount: lines.length,
                        keys: Object.keys(detailsObj)
                    });
                    
                    return lines.join('\n');
                } catch (error) {
                    this.logger.error(`Error formatting product details: ${error.message}`, {
                        stack: error.stack,
                        detailsType: typeof product.details
                    });
                    // ในกรณีเกิดข้อผิดพลาด ลองส่งข้อมูลดิบกลับไป
                    if (product.details) {
                        return `รายละเอียด: ${typeof product.details === 'object' ? JSON.stringify(product.details) : product.details}`;
                    }
                    return null;
                }
            }
        },
        compatibleProducts: {
            enabled: true,
            order: 5,
            title: "สินค้าใช้ร่วมกัน",
            iterateOver: "compatible_products",
            format: (comp) => [`${comp.title}`, `URL: ${comp.url}`]
        },
        relatedProducts: {
            enabled: true,
            order: 6,
            title: "สินค้าที่เกี่ยวข้อง",
            iterateOver: "related_products",
            format: (rel) => {
                const lines = [`${rel.title}`, `URL: ${rel.url}`];
                if (rel.price_text) lines.push(`ราคา: ${rel.price_text}`);
                return lines;
            }
        }
    },
    indentation: {
        section: "",
        field: "  - ",
        subfield: "    • "
    }
 };

}

  // Method to extract nested values safely with proper logging
  getNestedValue(obj, path) {
      try {
          if (typeof path === 'string') return obj[path];
          
          // Log access for debugging
          if (path.length >= 2 && path[0] === 'voodoo_pricing') {
              this.logger.debug(`Accessing voodoo_pricing path: ${path.join('.')}`, {
                  hasVoodoo: !!obj.voodoo_pricing,
                  voodooType: typeof obj.voodoo_pricing
              });
          }
          
          // กรณีพิเศษสำหรับ voodoo_pricing ที่อาจเป็น string
          if (path.length >= 2 && path[0] === 'voodoo_pricing') {
              const voodoo = obj.voodoo_pricing;
              if (typeof voodoo === 'string') {
                  try {
                      const parsed = JSON.parse(voodoo);
                      // ดึงข้อมูลจาก object ที่แปลงแล้ว
                      return this.getNestedValue(parsed, path.slice(1));
                  } catch (e) {
                      this.logger.warn(`Error parsing voodoo_pricing string: ${e.message}`);
                      return undefined;
                  }
              } else if (voodoo && typeof voodoo === 'object') {
                  // ถ้า voodoo_pricing เป็น object ที่มี prices ให้เข้าถึงโดยตรง
                  if (path[1] === 'prices' && voodoo.prices) {
                      return voodoo.prices;
                  }
              }
          }
          
          return path.reduce((current, key) => {
              if (current === undefined || current === null) return undefined;
              return current[key];
          }, obj);
      } catch (error) {
          this.logger.warn(`Error getting nested value for path: ${Array.isArray(path) ? path.join('.') : path}`, {
              error: error.message,
              object: typeof obj === 'object' ? JSON.stringify(obj).substring(0, 100) + '...' : 'not an object'
          });
          return undefined;
      }
  }

  // Format a single product with improved error handling
  formatProduct(product, index) {
      try {
          if (!product) {
              this.logger.warn(`Cannot format undefined product at index ${index}`);
              return `สินค้าอันดับที่ ${index + 1}: ไม่มีข้อมูล`;
          }

          const sections = [`สินค้าอันดับที่ ${index + 1}:`];
          
          // Log product for debugging
          this.logger.debug(`Formatting product at index ${index}`, {
              productName: product.product_name || 'unnamed',
              keys: Object.keys(product),
              hasVoodooPricing: !!product.voodoo_pricing
          });
          
          // Log voodoo_pricing specifically for debugging
          if (product.voodoo_pricing) {
              this.logger.debug(`Product has voodoo_pricing:`, {
                  type: typeof product.voodoo_pricing,
                  sample: typeof product.voodoo_pricing === 'string' && product.voodoo_pricing
                      ? product.voodoo_pricing.substring(0, Math.min(100, product.voodoo_pricing.length)) 
                      : typeof product.voodoo_pricing === 'object' && product.voodoo_pricing
                      ? JSON.stringify(product.voodoo_pricing).substring(0, 100)
                      : 'undefined or null'
              });
          }
          
          const enabledSections = Object.entries(this.formatConfig.sections)
              .filter(([, config]) => config.enabled)
              .sort(([, a], [, b]) => a.order - b.order);

          let sectionsAdded = 0;
          for (const [sectionKey, sectionConfig] of enabledSections) {
              try {
                  const formattedSection = this.formatSection(product, sectionConfig);
                  if (formattedSection) {
                      sections.push(formattedSection);
                      sectionsAdded++;
                  }
              } catch (sectionError) {
                  this.logger.warn(`Error formatting section ${sectionKey} for product ${index}`, {
                      error: sectionError.message,
                      productName: product.product_name || 'unnamed'
                  });
              }
          }

          // เพิ่มการตรวจสอบพิเศษสำหรับ voodoo_pricing
          const hasVoodooSection = sections.some(section => section.includes('ราคาตามจำนวนสั่งซื้อ'));
          if (!hasVoodooSection && product.voodoo_pricing) {
              try {
                  let voodooData;
                  if (typeof product.voodoo_pricing === 'string') {
                      voodooData = JSON.parse(product.voodoo_pricing);
                  } else {
                      voodooData = product.voodoo_pricing;
                  }
                  
                  if (voodooData && voodooData.prices && voodooData.prices.length > 0) {
                      const voodooSection = [
                          `${this.formatConfig.indentation.section}• ราคาตามจำนวนสั่งซื้อ:`
                      ];
                      
                      voodooData.prices.forEach(price => {
                          voodooSection.push(
                              `${this.formatConfig.indentation.field}${price.quantity}: ${price.price} บาท/ชิ้น`
                          );
                      });
                      
                      // Add voodoo section near the top
                      sections.splice(2, 0, voodooSection.join('\n'));
                      sectionsAdded++;
                      
                      this.logger.info(`Added manual voodoo pricing section for product ${index}`, {
                          productName: product.product_name,
                          priceCount: voodooData.prices.length
                      });
                  }
              } catch (voodooError) {
                  this.logger.warn(`Error adding manual voodoo pricing for product ${index}`, {
                      error: voodooError.message
                  });
              }
          }

          // If we couldn't add any sections, create a minimal fallback format
          if (sectionsAdded === 0) {
              this.logger.warn(`No sections could be formatted for product ${index}, using fallback`, {
                  productName: product.product_name || 'unnamed'
              });
              
              return this.generateFallbackProductFormat(product, index);
          }

          const result = sections.filter(Boolean).join('\n');
          this.logger.debug(`Formatted product ${index} successfully`, {
              productName: product.product_name || 'unnamed',
              sectionCount: sectionsAdded,
              resultLength: result.length
          });
          
          return result;
      } catch (error) {
          this.logger.error(`Error formatting product at index ${index}:`, {
              error: error.message,
              stack: error.stack,
              productSample: product ? JSON.stringify(product).substring(0, 100) + '...' : 'undefined'
          });
          
          return this.generateFallbackProductFormat(product, index);
      }
  }

  // Generate a simple fallback format for a product when normal formatting fails
  generateFallbackProductFormat(product, index) {
      try {
          const lines = [`สินค้าอันดับที่ ${index + 1}:`];
          
          if (product.product_name) {
              lines.push(`• ชื่อสินค้า: ${product.product_name}`);
          }
          
          if (product.stock_quantity !== undefined) {
              lines.push(`• จำนวนสินค้าคงเหลือ: ${product.stock_quantity} ชิ้น`);
          }
          
          if (product.stock_status) {
              lines.push(`• สถานะสินค้า: ${product.stock_status}`);
          }
          
          if (product.sku || product.code || product.id) {
              lines.push(`• รหัสสินค้า: ${product.sku || product.code || product.id}`);
          }
          
          if (product.url) {
              lines.push(`• URL: ${product.url}`);
          }
          
          if (product.short_description) {
              lines.push(`• รายละเอียด: ${product.short_description}`);
          }
          
          if (product.category) {
              lines.push(`• หมวดหมู่: ${product.category}`);
          }
          
          if (product.price) {
              lines.push(`• ราคา: ${product.price}`);
          }
          
          // เพิ่มข้อมูล voodoo_pricing แม้ในรูปแบบ fallback
          if (product.voodoo_pricing) {
              try {
                  let voodooData;
                  if (typeof product.voodoo_pricing === 'string') {
                      voodooData = JSON.parse(product.voodoo_pricing);
                  } else {
                      voodooData = product.voodoo_pricing;
                  }
                  
                  if (voodooData.prices && voodooData.prices.length > 0) {
                      lines.push(`• ราคาตามจำนวนสั่งซื้อ:`);
                      voodooData.prices.forEach(price => {
                          lines.push(`  - ${price.quantity}: ${price.price} บาท/ชิ้น`);
                      });
                  }
              } catch (e) {
                  this.logger.warn(`Error parsing voodoo_pricing in fallback: ${e.message}`);
              }
          }
          
          // เพิ่มข้อมูลราคาพิมพ์ตามจำนวนสี
          if (product.production_color_printing || product.supported_color_ranges) {
              try {
                  let colorPricing;
                  if (typeof product.production_color_printing === 'string') {
                      colorPricing = JSON.parse(product.production_color_printing);
                  } else {
                      colorPricing = product.production_color_printing;
                  }
                  
                  if (Array.isArray(colorPricing) && colorPricing.length > 0) {
                      lines.push(`• ราคาพิมพ์ตามจำนวนสี:`);
                      
                      colorPricing.forEach(tier => {
                          lines.push(`  - จำนวน ${tier.min}-${tier.max || 'มากกว่า'} ชิ้น:`);
                          
                          if (tier.prices) {
                              Object.entries(tier.prices).forEach(([colorRange, price]) => {
                                  lines.push(`    • พิมพ์ ${colorRange} สี: ${price} บาท/ชิ้น`);
                              });
                          }
                      });
                  }
              } catch (e) {
                  this.logger.warn(`Error parsing color printing in fallback: ${e.message}`);
              }
          }
          
          this.logger.info(`Created fallback format for product ${index}`, {
              lineCount: lines.length,
              productName: product.product_name || 'unnamed'
          });
          
          return lines.join('\n');
      } catch (fallbackError) {
          this.logger.error(`Error creating fallback format for product ${index}:`, fallbackError);
          return `สินค้าอันดับที่ ${index + 1}: ข้อมูลไม่สมบูรณ์`;
      }
  }

  // Format a section of product information with improved error handling
  formatSection(product, sectionConfig) {
      try {
          const lines = [];
          if (sectionConfig.title) {
              lines.push(`${this.formatConfig.indentation.section}• ${sectionConfig.title}:`);
          }

          // Special debugging for voodoo_pricing section
          if (sectionConfig.title === "ราคาตามจำนวนสั่งซื้อ") {
              this.logger.debug(`Processing voodoo_pricing section for product: ${product.product_name}`, {
                  hasVoodooPricing: !!product.voodoo_pricing,
                  voodooType: typeof product.voodoo_pricing
              });
          }

          // Special debugging for color printing section
          if (sectionConfig.title === "ราคาพิมพ์ตามจำนวนสี") {
              this.logger.debug(`Processing color printing section for product: ${product.product_name}`, {
                  hasColorPrinting: !!product.production_color_printing,
                  colorPrintingType: typeof product.production_color_printing,
                  colorPrintingSample: typeof product.production_color_printing === 'string' && product.production_color_printing
                      ? product.production_color_printing.substring(0, Math.min(100, product.production_color_printing.length)) 
                      : typeof product.production_color_printing === 'object' && product.production_color_printing
                      ? JSON.stringify(product.production_color_printing).substring(0, 100)
                      : 'undefined or null'
              });
          }

          // Use custom formatter if provided
          if (typeof sectionConfig.customFormatter === 'function') {
              try {
                  const formattedContent = sectionConfig.customFormatter.call(this, product);
                  if (formattedContent) {
                      // Add each line with proper indentation
                      formattedContent.split('\n').forEach(line => {
                          lines.push(`${this.formatConfig.indentation.field}${line}`);
                      });
                      
                      this.logger.debug(`Custom formatter generated content for ${sectionConfig.title}`, {
                          contentLength: formattedContent.length,
                          sample: formattedContent.substring(0, Math.min(100, formattedContent.length))
                      });
                  }
              } catch (customFormatterError) {
                  this.logger.warn(`Error in custom formatter for ${sectionConfig.title}:`, {
                      error: customFormatterError.message,
                      stack: customFormatterError.stack
                  });
              }
          }

          // Process regular fields
          if (sectionConfig.fields) {
              for (const field of sectionConfig.fields) {
                  try {
                      const value = this.getNestedValue(product, field.key);
                      if (value !== undefined && value !== null && value !== '') {
                          const suffix = field.suffix ? ` ${field.suffix}` : '';
                          lines.push(`${this.formatConfig.indentation.field}${field.label}: ${value}${suffix}`);
                      }
                  } catch (fieldError) {
                      this.logger.warn(`Error formatting field ${field.label}:`, fieldError);
                  }
              }
          }

          // Process iterable fields (like pricing tiers)
          if (sectionConfig.iterateOver) {
              try {
                  const items = this.getNestedValue(product, sectionConfig.iterateOver);
                  
                  // Debug log for voodoo_pricing items
                  if (sectionConfig.title === "ราคาตามจำนวนสั่งซื้อ") {
                      this.logger.debug(`Voodoo pricing items:`, {
                          hasItems: !!items,
                          isArray: Array.isArray(items),
                          itemCount: Array.isArray(items) ? items.length : 0
                      });
                  }
                  
                  if (Array.isArray(items) && items.length > 0) {
                      items.forEach(item => {
                          try {
                              const formattedLines = sectionConfig.format(item);
                              if (Array.isArray(formattedLines)) {
                                  formattedLines.forEach(line => 
                                      lines.push(`${this.formatConfig.indentation.field}${line}`));
                              } else if (formattedLines) {
                                  lines.push(`${this.formatConfig.indentation.field}${formattedLines}`);
                              }
                          } catch (itemError) {
                              this.logger.warn(`Error formatting iterable item:`, {
                                  error: itemError.message,
                                  item: JSON.stringify(item).substring(0, 100)
                              });
                          }
                      });
                  }
              } catch (iterableError) {
                  this.logger.warn(`Error processing iterable field:`, {
                      error: iterableError.message,
                      section: sectionConfig.title,
                      iterateOver: sectionConfig.iterateOver
                  });
              }
          }

          // Only return the section if it has content beyond the title
          const result = lines.length > 1 ? lines.join('\n') : '';
          
          // Log successful section formatting
          if (result && result.length > 0) {
              this.logger.debug(`Successfully formatted section ${sectionConfig.title}`, {
                  lineCount: lines.length,
                  contentLength: result.length
              });
          }
          
          return result;
      } catch (error) {
          this.logger.error(`Error formatting section ${sectionConfig.title}:`, {
              error: error.message,
              stack: error.stack
          });
          return '';
      }
  }

  // Format all products with comprehensive error handling and fallbacks
  formatProducts(products) {
      // Input validation with detailed logging
      if (!products) {
          this.logger.warn('Null products data received');
          return 'ขออภัย ไม่พบข้อมูลสินค้าในระบบ';
      }
      
      if (!Array.isArray(products)) {
          this.logger.warn('Invalid products data type', { 
              type: typeof products,
              sample: typeof products === 'string' ? 
                  products.substring(0, 100) : 
                  JSON.stringify(products).substring(0, 100)
          });
          
          try {
              products = JSON.parse(products);
              if (!Array.isArray(products)) {
                  this.logger.error('Parsed data is still not an array', {
                      parsedType: typeof products
                  });
                  return 'ขออภัย ข้อมูลสินค้าไม่อยู่ในรูปแบบที่ถูกต้อง';
              }
          } catch (error) {
              // Extremely simple emergency format to ensure something is returned
              return 'พบข้อมูลสินค้าในระบบ แต่ไม่สามารถแสดงในรูปแบบที่ถูกต้องได้';
          }
      }
      
      if (products.length === 0) {
          this.logger.warn('Empty products array received');
          return 'ขออภัย ไม่พบสินค้าที่ตรงกับคำค้นหาของคุณ กรุณาลองใช้คำค้นหาอื่น';
      }
  
      // ตรวจสอบและเตรียมข้อมูล voodoo_pricing ก่อนการจัดรูปแบบ
      const productsWithPricing = products.map(product => {
          const prepared = { ...product };
          // แปลง voodoo_pricing จาก string เป็น object ถ้าจำเป็น
          if (typeof prepared.voodoo_pricing === 'string') {
              try {
                  prepared.voodoo_pricing = JSON.parse(prepared.voodoo_pricing);
                  this.logger.info(`Parsed voodoo_pricing for ${prepared.product_name || 'unnamed'}`, {
                      hasPrice: !!prepared.voodoo_pricing.prices,
                      priceCount: prepared.voodoo_pricing.prices?.length || 0
                  });
              } catch (e) {
                  this.logger.warn(`Failed to parse voodoo_pricing for ${prepared.product_name || 'unnamed'}: ${e.message}`);
              }
          }
          return prepared;
      });
      
      // Check for voodoo_pricing availability
      const hasVoodooPricing = productsWithPricing.some(p => 
          p.voodoo_pricing && 
          p.voodoo_pricing.prices && 
          p.voodoo_pricing.prices.length > 0
      );
      
      this.logger.info('Starting product formatting', {
          productCount: products.length,
          productsWithVoodooPricing: productsWithPricing.filter(p => p.voodoo_pricing).length,
          formatConfig: Object.keys(this.formatConfig.sections)
      });
      
      // Format each product
      const formattedProducts = productsWithPricing.map((product, index) => {
          return this.formatProduct(product, index);
      }).join('\n\n---\n\n');
      
      this.logger.info('Product formatting completed', {
          inputCount: products.length,
          outputLength: formattedProducts.length,
          includedVoodooPricing: hasVoodooPricing
      });
      
      return formattedProducts;
  }

  // Update formatter configuration
  updateConfig(newConfig) {
      try {
          this.logger.info('Updating formatter configuration');
          this.formatConfig = this.deepMerge(this.formatConfig, newConfig);
          this.logger.info('Formatter configuration updated successfully');
          return true;
      } catch (error) {
          this.logger.error('Error updating format configuration:', {
              error: error.message,
              stack: error.stack
          });
          return false;
      }
  }

  // Get current configuration
  getConfig() {
      return this.formatConfig;
  }

  // Reset to default configuration
  resetConfig() {
      try {
          this.formatConfig = this.getDefaultConfig();
          this.logger.info('Formatter configuration reset to defaults');
          return true;
      } catch (error) {
          this.logger.error('Error resetting configuration:', error);
          return false;
      }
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

  // Get a fresh copy of the default configuration
  getDefaultConfig() {
      return JSON.parse(JSON.stringify(this.formatConfig));
  }
}

module.exports = ProductFormatter;