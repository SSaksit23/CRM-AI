const cheerio = require('cheerio');
const axios = require('axios');
const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs').promises;

class ScrapeTracker {
   constructor(logger) {
       this.logger = logger;
       this.results = {
           successful: [],
           failed: [],
           skipped: [],
           startTime: null,
           endTime: null,
           totalUrls: 0,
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
   }

   initializeTracking(urls) {
       this.results.startTime = new Date().toISOString();
       this.results.totalUrls = urls.length;
       this.results.endTime = null;
       this.results.successful = [];
       this.results.failed = [];
       this.results.skipped = [];
       this.results.summary = {
           totalSuccess: 0,
           totalFailed: 0,
           totalSkipped: 0,
           averageProcessingTime: 0,
           categories: {},
           errors: {},
           skippedReasons: {}
       };
       this.logger.info(`Started tracking ${urls.length} URLs`);
   }

   trackSuccess(url, product, processingTime) {
       this.results.successful.push({
           url,
           timestamp: new Date().toISOString(),
           processingTime,
           productName: product.product_name,
           category: product.category,
           imagesDownloaded: product.images ? product.images.filter(img => img.localPath).length : 0,
           imagesSkipped: product.images ? product.images.filter(img => img.skipped).length : 0,
           syncOptionsUsed: product.sync_options_used || null
       });

       // Update categories summary
       const category = product.category || 'uncategorized';
       this.results.summary.categories[category] = 
           (this.results.summary.categories[category] || 0) + 1;

       this.updateSummary();
   }

   trackFailure(url, error, processingTime) {
       this.results.failed.push({
           url,
           timestamp: new Date().toISOString(),
           processingTime,
           error: error.message
       });

       // Update error summary
       const errorType = error.name || 'UnknownError';
       this.results.summary.errors[errorType] = 
           (this.results.summary.errors[errorType] || 0) + 1;

       this.updateSummary();
   }

   trackSkipped(url, reason, processingTime, productData = {}) {
       this.results.skipped = this.results.skipped || [];
       this.results.skipped.push({
           url,
           timestamp: new Date().toISOString(),
           processingTime,
           reason,
           productName: productData.product_name || null,
           sku: productData.sku || null
       });

       // Update summary
       this.results.summary.totalSkipped = (this.results.summary.totalSkipped || 0) + 1;
       
       if (!this.results.summary.skippedReasons) {
           this.results.summary.skippedReasons = {};
       }
       this.results.summary.skippedReasons[reason] = 
           (this.results.summary.skippedReasons[reason] || 0) + 1;

       this.updateSummary();
   }

   updateSummary() {
       this.results.summary.totalSuccess = this.results.successful.length;
       this.results.summary.totalFailed = this.results.failed.length;
       this.results.summary.totalSkipped = (this.results.skipped || []).length;
       
       const totalTime = [
           ...this.results.successful, 
           ...this.results.failed,
           ...(this.results.skipped || [])
       ].reduce((sum, result) => sum + result.processingTime, 0);
       
       const totalItems = this.results.summary.totalSuccess + 
                         this.results.summary.totalFailed + 
                         this.results.summary.totalSkipped;
       
       this.results.summary.averageProcessingTime = totalItems > 0 ? 
           Math.round(totalTime / totalItems) : 0;
   }

   finalize() {
       this.results.endTime = new Date().toISOString();
       return this.results;
   }

   getStatus() {
       return {
           isActive: this.results.endTime === null,
           progress: {
               total: this.results.totalUrls,
               completed: this.results.successful.length + this.results.failed.length + (this.results.skipped || []).length,
               successful: this.results.successful.length,
               failed: this.results.failed.length,
               skipped: (this.results.skipped || []).length
           },
           startTime: this.results.startTime,
           endTime: this.results.endTime,
           summary: this.results.summary
       };
   }
}

class ProductScraper {
   constructor(logger) {
       this.logger = logger;
       this.productsDir = path.join(__dirname, 'products');
       this.imagesDir = path.join(__dirname, 'products', 'images');
       this.scrapeTracker = new ScrapeTracker(logger);
       this.eventEmitter = null;
       this.retryDelay = 1000;
       this.maxRetries = 3;
       this.timeoutDuration = 30000;
       
       // Initialize default sync options
       this.syncOptions = {
           syncImages: true,
           syncStock: true,
           syncPrices: true,
           syncDetails: true,
           syncDescriptions: true,
           syncCategories: true,
           syncRelatedProducts: true,
           syncCompatibleProducts: true,
           syncVoodooPricing: true,
           overwriteExisting: false,
           preserveProductionLinks: true
       };
       
       this.logger.info('ProductScraper initialized with default sync options');
       this.ensureDirectoryExists();
   }

   // *** Sync Options Management ***
   setSyncOptions(options = {}) {
       this.syncOptions = {
           syncImages: options.syncImages !== false,
           syncStock: options.syncStock !== false,
           syncPrices: options.syncPrices !== false,
           syncDetails: options.syncDetails !== false,
           syncDescriptions: options.syncDescriptions !== false,
           syncCategories: options.syncCategories !== false,
           syncRelatedProducts: options.syncRelatedProducts !== false,
           syncCompatibleProducts: options.syncCompatibleProducts !== false,
           syncVoodooPricing: options.syncVoodooPricing !== false,
           overwriteExisting: options.overwriteExisting !== false,
           preserveProductionLinks: options.preserveProductionLinks !== false,
           ...options
       };
       
       this.logger.info('Sync options updated:', this.syncOptions);
       return this.syncOptions;
   }

   getSyncOptions() {
       return this.syncOptions || {
           syncImages: true,
           syncStock: true,
           syncPrices: true,
           syncDetails: true,
           syncDescriptions: true,
           syncCategories: true,
           syncRelatedProducts: true,
           syncCompatibleProducts: true,
           syncVoodooPricing: true,
           overwriteExisting: false,
           preserveProductionLinks: true
       };
   }

   // *** Quick Sync Methods ***
   async quickSync(urls) {
       const quickSyncOptions = {
           syncImages: false,
           syncStock: true,
           syncPrices: true,
           syncDetails: false,
           syncDescriptions: false,
           syncCategories: false,
           syncRelatedProducts: false,
           syncCompatibleProducts: false,
           syncVoodooPricing: true,
           overwriteExisting: false,
           preserveProductionLinks: true
       };
       
       this.logger.info('Starting quick sync (stock + prices only)');
       return await this.scrapeUrls(urls, quickSyncOptions);
   }

   async syncImagesOnly(urls) {
       const imageSyncOptions = {
           syncImages: true,
           syncStock: false,
           syncPrices: false,
           syncDetails: false,
           syncDescriptions: false,
           syncCategories: false,
           syncRelatedProducts: false,
           syncCompatibleProducts: false,
           syncVoodooPricing: false,
           overwriteExisting: false,
           preserveProductionLinks: true
       };
       
       this.logger.info('Starting image-only sync');
       return await this.scrapeUrls(urls, imageSyncOptions);
   }

   async syncContentOnly(urls) {
       const contentSyncOptions = {
           syncImages: false,
           syncStock: false,
           syncPrices: false,
           syncDetails: true,
           syncDescriptions: true,
           syncCategories: true,
           syncRelatedProducts: true,
           syncCompatibleProducts: true,
           syncVoodooPricing: false,
           overwriteExisting: false,
           preserveProductionLinks: true
       };
       
       this.logger.info('Starting content-only sync');
       return await this.scrapeUrls(urls, contentSyncOptions);
   }

   async syncSpecificFields(urls, syncOptions) {
       this.logger.info('Starting selective field sync with options:', syncOptions);
       return await this.scrapeUrls(urls, syncOptions);
   }

   setEventEmitter(emitter) {
       this.eventEmitter = emitter;
   }

   emitEvent(event, data) {
       if (this.eventEmitter) {
           this.eventEmitter.emit(event, data);
       }
   }

   async ensureDirectoryExists() {
       try {
           await fs.mkdir(this.productsDir, { recursive: true });
           await fs.mkdir(this.imagesDir, { recursive: true });
           this.logger.info(`Ensured products directory exists: ${this.productsDir}`);
           this.logger.info(`Ensured images directory exists: ${this.imagesDir}`);
       } catch (error) {
           this.logger.error('Error creating directories:', error);
           throw error;
       }
   }

   cleanHTML(text) {
       if (!text) return '';
       return text
           .replace(/<[^>]*>/g, ' ')
           .replace(/&nbsp;|&amp;|&quot;|&lt;|&gt;|&copy;|&reg;/g, ' ')
           .replace(/\S+@\S+\.\S+/g, '')
           .replace(/(?:https?|ftp):\/\/[\n\S]+/g, '')
           .replace(/[#$%^*_{}~]/g, ' ')
           .replace(/\s+/g, ' ')
           .replace(/\.(jpg|jpeg|png|gif|pdf|doc|docx)\b/gi, '')
           .replace(/[\n\r\t]/g, ' ')
           .replace(/\b(oz)\b/gi, 'ออนซ์')
           .trim();
   }

   // *** Image Processing Methods ***
   isPlaceholderImage(imageUrl) {
       if (!imageUrl) return true;
       
       // ตรวจสอบ SVG placeholder
       if (imageUrl.includes('data:image/svg+xml')) {
           return true;
       }
       
       // ตรวจสอบ empty data URLs
       if (imageUrl.startsWith('data:') && imageUrl.length < 100) {
           return true;
       }
       
       // ตรวจสอบ lazy loading placeholder patterns
       const placeholderPatterns = [
           /placeholder/i,
           /loading/i,
           /lazy-load/i,
           /data:image\/svg\+xml/i,
           /1x1\.png/i,
           /blank\.gif/i,
           /transparent\.png/i,
           /viewBox.*xmlns/i,
           /%3Csvg%20viewBox/i
       ];
       
       return placeholderPatterns.some(pattern => pattern.test(imageUrl));
   }

   normalizeImageUrl(imageUrl, baseUrl) {
       try {
           if (imageUrl.startsWith('//')) {
               return 'https:' + imageUrl;
           } else if (imageUrl.startsWith('/')) {
               const urlObj = new URL(baseUrl);
               return urlObj.origin + imageUrl;
           } else if (imageUrl.startsWith('http')) {
               return imageUrl;
           } else {
               // Relative URL
               const urlObj = new URL(baseUrl);
               return new URL(imageUrl, urlObj.origin).href;
           }
       } catch (error) {
           this.logger.warn(`Failed to normalize image URL: ${imageUrl}`, error);
           return imageUrl;
       }
   }

   convertThumbnailToFullSize(thumbnailUrl) {
       if (!thumbnailUrl) return null;
       
       try {
           // รูปแบบ WordPress thumbnail: image-100x100.jpg -> image.jpg
           let fullSizeUrl = thumbnailUrl;
           
           // ลบขนาด thumbnail ออก (เช่น -100x100, -150x150, -300x300)
           fullSizeUrl = fullSizeUrl.replace(/-\d+x\d+(\.(jpg|jpeg|png|gif|webp))/gi, '$1');
           
           // ลบ query parameters ที่อาจมี
           fullSizeUrl = fullSizeUrl.split('?')[0];
           
           // ตรวจสอบว่าได้ URL ที่แตกต่างจากต้นฉบับหรือไม่
           if (fullSizeUrl !== thumbnailUrl) {
               this.logger.debug(`Converted thumbnail: ${thumbnailUrl} -> ${fullSizeUrl}`);
               return fullSizeUrl;
           }
           
           return null;
       } catch (error) {
           this.logger.warn(`Failed to convert thumbnail URL: ${thumbnailUrl}`, error);
           return null;
       }
   }

   getBestImageFromSrcset(srcset) {
       if (!srcset) return null;
       
       try {
           const urls = srcset.split(',').map(item => {
               const parts = item.trim().split(' ');
               return {
                   url: parts[0],
                   width: parts[1] ? parseInt(parts[1].replace('w', '')) : 0
               };
           });
           
           // เลือก URL ที่มีความละเอียดสูงสุด
           const bestUrl = urls.reduce((best, current) => {
               return current.width > best.width ? current : best;
           });
           
           return bestUrl.url;
       } catch (error) {
           this.logger.warn(`Failed to parse srcset: ${srcset}`, error);
           return null;
       }
   }

   getRealImageUrl($, imgElement) {
       try {
           const $img = $(imgElement);
           
           // ลำดับความสำคัญของ attributes สำหรับ WooCommerce
           const urlAttributes = [
               'data-large_image',      // WooCommerce large image (ความละเอียดสูงสุด)
               'data-src',              // Lazy loading src
               'data-original',         // Original image
               'data-full-src',         // Full size image
               'data-zoom-image',       // Zoom image
               'src'                    // Default src (อาจเป็น placeholder)
           ];
           
           for (const attr of urlAttributes) {
               let url = $img.attr(attr);
               
               if (url && !this.isPlaceholderImage(url)) {
                   return url;
               }
           }
           
           // ลองดูจาก srcset และ data-srcset
           const srcsetAttributes = ['data-srcset', 'srcset'];
           for (const attr of srcsetAttributes) {
               const srcset = $img.attr(attr);
               if (srcset && srcset.trim() !== '') {
                   const bestUrl = this.getBestImageFromSrcset(srcset);
                   if (bestUrl && !this.isPlaceholderImage(bestUrl)) {
                       return bestUrl;
                   }
               }
           }
           
           return null;
       } catch (error) {
           this.logger.warn('Error getting real image URL:', error);
           return null;
       }
   }

   async scrapeProductImages($, baseUrl) {
       const images = [];
       const imageUrls = new Set();
       
       try {
           this.logger.info('Starting to scrape product images from gallery structure');
           
           // *** 1. ดึงจาก main product gallery slider ***
           const mainGalleryImages = $('.product-gallery-slider .woocommerce-product-gallery__image img');
           this.logger.info(`Found ${mainGalleryImages.length} images in main gallery slider`);
           
           mainGalleryImages.each((i, imgElement) => {
               try {
                   let imageUrl = this.getRealImageUrl($, imgElement);
                   
                   if (imageUrl && !this.isPlaceholderImage(imageUrl)) {
                       imageUrl = this.normalizeImageUrl(imageUrl, baseUrl);
                       
                       if (!imageUrls.has(imageUrl)) {
                           imageUrls.add(imageUrl);
                           
                           const $img = $(imgElement);
                           const imageInfo = {
                               url: imageUrl,
                               alt: $img.attr('alt') || '',
                               title: $img.attr('title') || '',
                               order: images.length + 1,
                               isPrimary: i === 0,
                               source: 'main_gallery',
                               slideIndex: i
                           };
                           
                           images.push(imageInfo);
                           this.logger.debug(`Added main gallery image ${i + 1}: ${imageUrl}`);
                       }
                   } else {
                       this.logger.debug(`Skipped placeholder/invalid image at main gallery index ${i}`);
                   }
               } catch (error) {
                   this.logger.warn(`Error processing main gallery image ${i}:`, error);
               }
           });
           
           // *** 2. ดึงจาก product thumbnails ***
           const thumbnailImages = $('.product-thumbnails img');
           this.logger.info(`Found ${thumbnailImages.length} thumbnail images`);
           
           thumbnailImages.each((i, imgElement) => {
               try {
                   let imageUrl = this.getRealImageUrl($, imgElement);
                   
                   if (imageUrl && !this.isPlaceholderImage(imageUrl)) {
                       imageUrl = this.normalizeImageUrl(imageUrl, baseUrl);
                       
                       if (!imageUrls.has(imageUrl)) {
                           imageUrls.add(imageUrl);
                           
                           // แปลง thumbnail URL เป็น full size URL
                           const fullSizeUrl = this.convertThumbnailToFullSize(imageUrl);
                           
                           if (fullSizeUrl && fullSizeUrl !== imageUrl && !imageUrls.has(fullSizeUrl)) {
                               imageUrls.add(fullSizeUrl);
                               
                               const $img = $(imgElement);
                               const imageInfo = {
                                   url: fullSizeUrl,
                                   thumbnailUrl: imageUrl,
                                   alt: $img.attr('alt') || '',
                                   title: $img.attr('title') || '',
                                   order: images.length + 1,
                                   isPrimary: false,
                                   source: 'thumbnail_converted',
                                   thumbnailIndex: i
                               };
                               
                               images.push(imageInfo);
                               this.logger.debug(`Added converted thumbnail image ${i + 1}: ${fullSizeUrl}`);
                           }
                       }
                   }
               } catch (error) {
                   this.logger.warn(`Error processing thumbnail image ${i}:`, error);
               }
           });
           
           // *** 3. ดึงจาก data-thumb attributes ***
           const dataThumbElements = $('.woocommerce-product-gallery__image[data-thumb]');
           this.logger.info(`Found ${dataThumbElements.length} elements with data-thumb`);
           
           dataThumbElements.each((i, element) => {
               try {
                   const $element = $(element);
                   let thumbnailUrl = $element.attr('data-thumb');
                   
                   if (thumbnailUrl && !this.isPlaceholderImage(thumbnailUrl)) {
                       thumbnailUrl = this.normalizeImageUrl(thumbnailUrl, baseUrl);
                       
                       // แปลง thumbnail เป็น full size
                       const fullSizeUrl = this.convertThumbnailToFullSize(thumbnailUrl);
                       
                       if (fullSizeUrl && !imageUrls.has(fullSizeUrl)) {
                           imageUrls.add(fullSizeUrl);
                           
                           const imageInfo = {
                               url: fullSizeUrl,
                               thumbnailUrl: thumbnailUrl,
                               alt: $element.attr('data-thumb-alt') || '',
                               title: $element.attr('data-thumb-alt') || '',
                               order: images.length + 1,
                               isPrimary: false,
                               source: 'data_thumb',
                               thumbIndex: i
                           };
                           
                           images.push(imageInfo);
                           this.logger.debug(`Added data-thumb image ${i + 1}: ${fullSizeUrl}`);
                       }
                   }
               } catch (error) {
                   this.logger.warn(`Error processing data-thumb element ${i}:`, error);
               }
           });
           
           // *** 4. ดึงจาก href links ใน gallery ***
           const galleryLinks = $('.woocommerce-product-gallery__image a[href]');
           this.logger.info(`Found ${galleryLinks.length} gallery links`);
           
           galleryLinks.each((i, linkElement) => {
               try {
                   const $link = $(linkElement);
                   let imageUrl = $link.attr('href');
                   
                   if (imageUrl && !this.isPlaceholderImage(imageUrl)) {
                       imageUrl = this.normalizeImageUrl(imageUrl, baseUrl);
                       
                       if (!imageUrls.has(imageUrl)) {
                           imageUrls.add(imageUrl);
                           
                           const $img = $link.find('img');
                           const imageInfo = {
                               url: imageUrl,
                               alt: $img.attr('alt') || '',
                               title: $img.attr('title') || '',
                               order: images.length + 1,
                               isPrimary: false,
                               source: 'gallery_link',
                               linkIndex: i
                           };
                           
                           images.push(imageInfo);
                           this.logger.debug(`Added gallery link image ${i + 1}: ${imageUrl}`);
                       }
                   }
               } catch (error) {
                   this.logger.warn(`Error processing gallery link ${i}:`, error);
               }
           });
           
           // *** 5. ดึงจาก WooCommerce standard gallery (fallback) ***
           if (images.length === 0) {
               this.logger.info('No images found, trying fallback selectors');
               
               const fallbackSelectors = [
                   '.woocommerce-product-gallery img',
                   '.product-images img',
                   '.product-gallery img',
                   '.product-image img',
                   '.single-product-main-image img'
               ];
               
               for (const selector of fallbackSelectors) {
                   const fallbackImages = $(selector);
                   this.logger.info(`Trying fallback selector "${selector}": found ${fallbackImages.length} images`);
                   
                   if (fallbackImages.length > 0) {
                       fallbackImages.each((i, imgElement) => {
                           try {
                               let imageUrl = this.getRealImageUrl($, imgElement);
                               
                               if (imageUrl && !this.isPlaceholderImage(imageUrl)) {
                                   imageUrl = this.normalizeImageUrl(imageUrl, baseUrl);
                                   
                                   if (!imageUrls.has(imageUrl)) {
                                       imageUrls.add(imageUrl);
                                       
                                       const $img = $(imgElement);
                                       const imageInfo = {
                                           url: imageUrl,
                                           alt: $img.attr('alt') || '',
                                           title: $img.attr('title') || '',
                                           order: images.length + 1,
                                           isPrimary: i === 0 && images.length === 0,
                                           source: 'fallback',
                                           selector: selector
                                       };
                                       
                                       images.push(imageInfo);
                                       this.logger.debug(`Added fallback image ${i + 1}: ${imageUrl}`);
                                   }
                               }
                           } catch (error) {
                               this.logger.warn(`Error processing fallback image ${i}:`, error);
                           }
                       });
                       
                       if (images.length > 0) break; // หยุดเมื่อพบรูปภาพแล้ว
                   }
               }
           }
           
           // *** จัดเรียงรูปภาพตามลำดับความสำคัญ ***
           images.sort((a, b) => {
               // Primary image มาก่อน
               if (a.isPrimary && !b.isPrimary) return -1;
               if (!a.isPrimary && b.isPrimary) return 1;
               
               // เรียงตาม source priority
               const sourcePriority = {
                   'main_gallery': 1,
                   'gallery_link': 2,
                   'data_thumb': 3,
                   'thumbnail_converted': 4,
                   'fallback': 5
               };
               
               const aPriority = sourcePriority[a.source] || 999;
               const bPriority = sourcePriority[b.source] || 999;
               
               if (aPriority !== bPriority) {
                   return aPriority - bPriority;
               }
               
               // เรียงตาม order
               return a.order - b.order;
           });
           
           // อัปเดต order หลังจัดเรียง
           images.forEach((image, index) => {
               image.order = index + 1;
               if (index === 0) {
                   image.isPrimary = true;
               }
           });
           
           this.logger.info(`Successfully extracted ${images.length} unique images for product`);
           
           // แสดงรายละเอียดรูปภาพที่ดึงได้
           images.forEach((image, index) => {
               this.logger.info(`Image ${index + 1}: ${image.url} (source: ${image.source}, primary: ${image.isPrimary})`);
           });
           
           return images;
           
       } catch (error) {
           this.logger.error('Error scraping product images:', error);
           return [];
       }
   }

   async downloadImage(imageUrl, filename, retryCount = 2) {
       // ตรวจสอบ placeholder ก่อนดาวน์โหลด
       if (this.isPlaceholderImage(imageUrl)) {
           return {
               success: false,
               error: 'Skipped placeholder image',
               skipped: true
           };
       }

       for (let attempt = 0; attempt <= retryCount; attempt++) {
           try {
               this.logger.info(`Downloading image: ${imageUrl} (attempt ${attempt + 1}/${retryCount + 1})`);
               
               // ตรวจสอบว่า URL เป็น HTTP/HTTPS จริงหรือไม่
               if (!imageUrl.startsWith('http://') && !imageUrl.startsWith('https://')) {
                   throw new Error('Invalid image URL format');
               }

               const response = await axios.get(imageUrl, {
                   responseType: 'arraybuffer',
                   timeout: 15000,
                   validateStatus: (status) => status < 400,
                   headers: {
                       'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                       'Accept': 'image/webp,image/apng,image/*,*/*;q=0.8',
                       'Accept-Encoding': 'gzip, deflate, br'
                   }
               });

               // ตรวจสอบว่าเป็นไฟล์รูปภาพจริงหรือไม่
               const contentType = response.headers['content-type'];
               if (!contentType || !contentType.startsWith('image/')) {
                   throw new Error(`Not an image file: ${contentType}`);
               }

               // ตรวจสอบขนาดไฟล์
               if (response.data.length < 100) {
                   throw new Error('Image file too small (possibly corrupted)');
               }

               const filepath = path.join(this.imagesDir, filename);
               await fs.writeFile(filepath, response.data);
               
               this.logger.info(`Successfully downloaded image: ${filename} (${response.data.length} bytes)`);
               return {
                   success: true,
                   filepath,
                   size: response.data.length,
                   contentType: contentType
               };
               
           } catch (error) {
               this.logger.warn(`Attempt ${attempt + 1} failed for image ${imageUrl}: ${error.message}`);
               
               if (attempt < retryCount) {
                   await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
               }
           }
       }
       
       return {
           success: false,
           error: `Failed to download after ${retryCount + 1} attempts`
       };
   }

   generateSafeFilename(sku, productName, imageIndex, imageUrl) {
       try {
           // ดึงนามสกุลไฟล์จาก URL
           let extension = '.jpg'; // default
           
           if (imageUrl && imageUrl.includes('.')) {
               const urlPath = imageUrl.split('?')[0]; // remove query parameters
               const urlExtension = path.extname(urlPath);
               if (urlExtension && /\.(jpg|jpeg|png|gif|webp|bmp)$/i.test(urlExtension)) {
                   extension = urlExtension.toLowerCase();
               }
           }
           
           // สร้างชื่อไฟล์ที่ปลอดภัย
           const baseName = sku || this.slugify(productName) || 'unknown_product';
           const timestamp = Date.now();
           const safeIndex = String(imageIndex).padStart(2, '0');
           
           return `${baseName}_img${safeIndex}_${timestamp}${extension}`;
           
       } catch (error) {
           const baseName = sku || 'unknown_product';
           const timestamp = Date.now();
           const safeIndex = String(imageIndex).padStart(2, '0');
           return `${baseName}_img${safeIndex}_${timestamp}.jpg`;
       }
   }

   // *** Content Scraping Methods ***
   scrapeCompatibleProducts($) {
       const compatibleProducts = [];
       $('.compatible_product_list li a').each((_, el) => {
           const $el = $(el);
           compatibleProducts.push({
               title: this.cleanHTML($el.text()),
               url: $el.attr('href')
           });
       });
       return compatibleProducts;
   }

   scrapeRelatedProducts($) {
       const relatedProducts = [];
       $('.related .product-small').each((_, product) => {
           const $product = $(product);
           const $link = $product.find('.product-title a');
           const $price = $product.find('.price_start_at_text').first().text();
           const $minOrder = $product.find('.price_start_at_text').eq(1).text();
           const $priceAmount = $product.find('.woocommerce-Price-amount').text();
           
           relatedProducts.push({
               title: this.cleanHTML($link.text()),
               url: $link.attr('href'),
               min_order: this.cleanHTML($minOrder),
               price_text: this.cleanHTML($priceAmount),
           });
       });
       return relatedProducts;
   }

   scrapeTableDetails($) {
       const details = {};
       $('.tbl-desc tbody tr').each((_, row) => {
           const $row = $(row);
           const label = $row.find('td:first').text().trim();
           const $valueCell = $row.find('td:last');
           
           const hasUrl = $valueCell.find('a').length > 0;
           if (hasUrl) return;
           
           let value = $valueCell.text().trim();
           const listItems = $valueCell.find('li');
           if (listItems.length > 0) {
               value = [];
               listItems.each((_, li) => {
                   const $li = $(li);
                   if ($li.find('a').length === 0) {
                       value.push($li.text().trim());
                   }
               });
           }
           
           if (label && value && (Array.isArray(value) ? value.length > 0 : true)) {
               const cleanLabel = this.cleanHTML(label);
               const cleanValue = Array.isArray(value) 
                   ? value.map(v => this.cleanHTML(v))
                   : this.cleanHTML(value);
               details[cleanLabel] = cleanValue;
           }
       });
       return details;
   }

   scrapeVoodooPricing($) {
       let voodooPricing = null;
       const pricingTable = $('.voodoo_dynamic_pricing_wrap table.tbl-dynamic-pricing tbody tr');
       
       if (pricingTable.length) {
           voodooPricing = {
               title: this.cleanHTML($('.voodoo_dynamic_pricing_wrap h4').text()),
               prices: []
           };

           pricingTable.each((_, row) => {
               const columns = $(row).find('td');
              if (columns.length === 2) {
                  voodooPricing.prices.push({
                      quantity: this.cleanHTML($(columns[0]).text()),
                      price: this.cleanHTML($(columns[1]).text())
                  });
              }
          });
      }
      
      return voodooPricing;
  }

  // *** Main Scraping Method with Sync Options ***
  async scrapeProduct(url, retryCount = 2, syncOptions = null) {
       const options = syncOptions || this.getSyncOptions();
       let lastError = null;
       
       for (let attempt = 0; attempt <= retryCount; attempt++) {
           try {
               this.logger.info(`Scraping ${url} (attempt ${attempt + 1}/${retryCount + 1}) with options:`, {
                   syncImages: options.syncImages,
                   syncStock: options.syncStock,
                   syncPrices: options.syncPrices,
                   syncDetails: options.syncDetails
               });
               
               const response = await axios.get(url, {
                   timeout: this.timeoutDuration,
                   maxRedirects: 5,
                   headers: {
                       'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                       'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
                       'Accept-Language': 'th-TH,th;q=0.9,en;q=0.8'
                   }
               });
   
               const $ = cheerio.load(response.data);
               
               // ดึงข้อมูลพื้นฐานที่จำเป็น
               const productName = this.cleanHTML($('h1.product-title.product_title.entry-title').text());
               if (!productName) {
                   throw new Error('Could not find product name');
               }

               // สร้าง object สำหรับเก็บข้อมูลที่ sync
               const product = {
                   url: url,
                   product_name: productName,
                   last_updated: new Date().toISOString(),
                   sync_options_used: options
               };

               // ดึง SKU (จำเป็นสำหรับการระบุตัวตน)
               let sku = '';
               const skuElement = $('.sku_wrapper .sku');
               if (skuElement.length) {
                   sku = skuElement.text().trim();
                   product.sku = sku;
               }

               // *** Sync Stock Quantity ***
               if (options.syncStock) {
                   let stockQuantity = null;
                   const stockElement = $('p.stock.in-stock');
                   if (stockElement.length) {
                       const stockText = stockElement.text().trim();
                       const match = stockText.match(/\d+/);
                       if (match) {
                           stockQuantity = parseInt(match[0], 10);
                       }
                   }
                   product.stock_quantity = stockQuantity;
                   this.logger.debug(`Synced stock quantity: ${stockQuantity} for ${productName}`);
               }

               // *** Sync Categories ***
               if (options.syncCategories) {
                   let category = '';
                   const categoryText = $('.posted_in a').last().text();
                   if (categoryText) {
                       category = this.cleanHTML(categoryText);
                   }
                   product.category = category;
                   this.logger.debug(`Synced category: ${category} for ${productName}`);
               }

               // *** Sync Prices ***
               if (options.syncPrices) {
                   product.price = this.cleanHTML($('p.price.product-page-price').text());
                   this.logger.debug(`Synced price: ${product.price} for ${productName}`);
                   
                   // Sync Voodoo Pricing
                   if (options.syncVoodooPricing) {
                       product.voodoo_pricing = this.scrapeVoodooPricing($);
                       this.logger.debug(`Synced voodoo pricing for ${productName}`);
                   }
               }

               // *** Sync Descriptions ***
               if (options.syncDescriptions) {
                   let shortDescription = this.cleanHTML($('div.product-short-description').text());
                   if (shortDescription) {
                       shortDescription = shortDescription.replace(/\[email protected\]/g, 'Sales@hongthai.co.th');
                   }
                   product.short_description = shortDescription;
                   this.logger.debug(`Synced description for ${productName}`);
               }

               // *** Sync Details ***
               if (options.syncDetails) {
                   product.details = this.scrapeTableDetails($);
                   this.logger.debug(`Synced details for ${productName}`);
               }

               // *** Sync Related Products ***
               if (options.syncRelatedProducts) {
                   product.related_products = this.scrapeRelatedProducts($);
                   this.logger.debug(`Synced ${product.related_products.length} related products for ${productName}`);
               }

               // *** Sync Compatible Products ***
               if (options.syncCompatibleProducts) {
                   product.compatible_products = this.scrapeCompatibleProducts($);
                   this.logger.debug(`Synced ${product.compatible_products.length} compatible products for ${productName}`);
               }

               // *** Sync Images ***
               if (options.syncImages) {
                   this.logger.info(`Starting image sync for ${productName}`);
                   const imageData = await this.scrapeProductImages($, url);
                   this.logger.info(`Found ${imageData.length} images for product: ${productName}`);
                   
                   // ดาวน์โหลดรูปภาพ
                   const downloadedImages = [];
                   let successfulDownloads = 0;
                   let skippedImages = 0;
                   
                   for (let i = 0; i < imageData.length; i++) {
                       const imageInfo = imageData[i];
                       const filename = this.generateSafeFilename(sku, productName, i + 1, imageInfo.url);
                       
                       this.emitEvent('downloading_image', {
                           imageUrl: imageInfo.url,
                           imageIndex: i + 1,
                           totalImages: imageData.length,
                           filename,
                           productName,
                           syncMode: 'images_only'
                       });
                       
                       const downloadResult = await this.downloadImage(imageInfo.url, filename);
                       
                       if (downloadResult.success) {
                           downloadedImages.push({
                               ...imageInfo,
                               localPath: downloadResult.filepath,
                               filename: filename,
                               size: downloadResult.size,
                               contentType: downloadResult.contentType,
                               downloadedAt: new Date().toISOString(),
                               status: 'downloaded'
                           });
                           successfulDownloads++;
                           
                           this.emitEvent('image_downloaded', {
                               imageUrl: imageInfo.url,
                               filename,
                               size: downloadResult.size,
                               productName,
                               syncMode: 'images_only'
                           });
                       } else if (downloadResult.skipped) {
                           downloadedImages.push({
                               ...imageInfo,
                               skipped: true,
                               skipReason: downloadResult.error,
                               downloadedAt: new Date().toISOString(),
                               status: 'skipped'
                           });
                           skippedImages++;
                       } else {
                           this.logger.warn(`Failed to download image: ${imageInfo.url} - ${downloadResult.error}`);
                           downloadedImages.push({
                               ...imageInfo,
                               downloadError: downloadResult.error,
                               downloadedAt: new Date().toISOString(),
                               status: 'failed'
                           });
                           
                           this.emitEvent('image_download_failed', {
                               imageUrl: imageInfo.url,
                               error: downloadResult.error,
                               productName,
                               syncMode: 'images_only'
                           });
                       }
                   }
                   
                   product.images = downloadedImages;
                   product.image_stats = {
                       total_found: imageData.length,
                       successfully_downloaded: successfulDownloads,
                       skipped_placeholders: skippedImages,
                       failed_downloads: downloadedImages.filter(img => img.status === 'failed').length
                   };
                   
                   this.logger.info(`Image sync completed for ${productName}: ${successfulDownloads}/${imageData.length} downloaded, ${skippedImages} skipped`);
               }

               // Log sync summary
               const syncedFields = Object.keys(options).filter(key => 
                   options[key] && key.startsWith('sync') && product.hasOwnProperty(key.replace('sync', '').toLowerCase())
               );

               this.logger.info(`Successfully scraped product: ${product.product_name} with selective sync`, {
                   syncedFields: syncedFields,
                   imagesSynced: options.syncImages ? (product.image_stats?.successfully_downloaded || 0) : 'skipped',
                   stockSynced: options.syncStock ? product.stock_quantity || 'null' : 'skipped',
                   pricesSynced: options.syncPrices ? 'yes' : 'skipped'
               });

               return product;
   
           } catch (error) {
               lastError = error;
               this.logger.error(`Attempt ${attempt + 1} failed for ${url}:`, error.message);
   
               if (attempt < retryCount) {
                   const delay = (attempt + 1) * this.retryDelay;
                   await new Promise(resolve => setTimeout(resolve, delay));
               }
           }
       }
   
       throw new Error(`Failed to scrape product after ${retryCount + 1} attempts: ${lastError.message}`);
   }

   // *** Enhanced Save Product Method with Merge Support ***
   async saveProduct(product, syncOptions = null) {
       try {
           const options = syncOptions || this.getSyncOptions();
           let filename;
           
           // Use SKU if available, otherwise use timestamp
           if (product.sku && product.sku.trim() !== '') {
               filename = `product_${product.sku}_${this.slugify(product.product_name)}.json`;
           } else {
               filename = `product_${Date.now()}_${this.slugify(product.product_name)}.json`;
               this.logger.warn(`SKU not found for product "${product.product_name}", using timestamp instead`);
           }
           
           const filepath = path.join(this.productsDir, filename);
           
           // Check if file already exists
           let existingData = {};
           let shouldMerge = false;
           
           try {
               const existingContent = await fs.readFile(filepath, 'utf8');
               existingData = JSON.parse(existingContent);
               shouldMerge = true;
               
               this.logger.info(`Found existing product file for ${product.product_name}, will merge data based on sync options`);
           } catch (readError) {
               this.logger.info(`No existing product file found for ${product.product_name} or unable to read it`);
           }
           
           let finalProduct;
           
           if (shouldMerge && !options.overwriteExisting) {
               // Merge ข้อมูลใหม่เข้ากับข้อมูลเดิม
               finalProduct = { ...existingData };
               
               // อัปเดตเฉพาะ fields ที่เลือกใน sync options
               if (options.syncImages && product.images) {
                   finalProduct.images = product.images;
                   finalProduct.image_stats = product.image_stats;
                   this.logger.debug(`Merged images: ${product.images.length} images for ${product.product_name}`);
               }
               
               if (options.syncStock && product.hasOwnProperty('stock_quantity')) {
                   finalProduct.stock_quantity = product.stock_quantity;
                   this.logger.debug(`Merged stock quantity: ${product.stock_quantity} for ${product.product_name}`);
               }
               
               if (options.syncPrices && product.price) {
                   finalProduct.price = product.price;
                   this.logger.debug(`Merged price: ${product.price} for ${product.product_name}`);
               }
               
               if (options.syncVoodooPricing && product.voodoo_pricing) {
                   finalProduct.voodoo_pricing = product.voodoo_pricing;
                   this.logger.debug(`Merged voodoo pricing for ${product.product_name}`);
               }
               
               if (options.syncCategories && product.category) {
                   finalProduct.category = product.category;
                   this.logger.debug(`Merged category: ${product.category} for ${product.product_name}`);
               }
               
               if (options.syncDescriptions && product.short_description) {
                   finalProduct.short_description = product.short_description;
                   this.logger.debug(`Merged description for ${product.product_name}`);
               }
               
               if (options.syncDetails && product.details) {
                   finalProduct.details = product.details;
                   this.logger.debug(`Merged details for ${product.product_name}`);
               }
               
               if (options.syncRelatedProducts && product.related_products) {
                   finalProduct.related_products = product.related_products;
                   this.logger.debug(`Merged ${product.related_products.length} related products for ${product.product_name}`);
               }
               
               if (options.syncCompatibleProducts && product.compatible_products) {
                   finalProduct.compatible_products = product.compatible_products;
                   this.logger.debug(`Merged ${product.compatible_products.length} compatible products for ${product.product_name}`);
               }
               
               // อัปเดตข้อมูลพื้นฐาน
               finalProduct.last_updated = product.last_updated;
               finalProduct.sync_options_used = product.sync_options_used;
               
               // *** Preserve production links และข้อมูลที่เกี่ยวข้อง ***
               if (options.preserveProductionLinks) {
                   const preserveFields = [
                       'production_links', 
                       'production_pack_details', 
                       'production_pricing', 
                       'production_dimensions'
                   ];
                   
                   preserveFields.forEach(field => {
                       if (existingData[field]) {
                           finalProduct[field] = existingData[field];
                           this.logger.debug(`Preserved existing ${field} for ${product.product_name}`);
                       }
                   });
               }
               
               this.logger.info(`Merged data for ${product.product_name} based on sync options`, {
                   syncOptionsUsed: options,
                   fieldsUpdated: Object.keys(options).filter(key => options[key] && key.startsWith('sync'))
               });
               
           } else {
               // ใช้ข้อมูลใหม่ทั้งหมด หรือ overwrite
               finalProduct = { ...product };
               
               // Preserve production links if requested
               if (shouldMerge && options.preserveProductionLinks) {
                   const preserveFields = [
                       'production_links', 
                       'production_pack_details', 
                       'production_pricing', 
                       'production_dimensions'
                   ];
                   
                   preserveFields.forEach(field => {
                       if (existingData[field]) {
                           finalProduct[field] = existingData[field];
                           this.logger.debug(`Preserved existing ${field} for ${product.product_name}`);
                       }
                   });
               }
               
               this.logger.info(`${options.overwriteExisting ? 'Overwrote' : 'Created new'} product file for ${product.product_name}`);
           }
           
           await fs.writeFile(
               filepath, 
               JSON.stringify(finalProduct, null, 2),
               'utf8'
           );
           
           this.logger.info(`Saved product to ${filepath}`, {
               merged: shouldMerge && !options.overwriteExisting,
               overwritten: options.overwriteExisting,
               syncOptions: options,
               finalFieldCount: Object.keys(finalProduct).length
           });
           
           return { 
               success: true, 
               filepath, 
               merged: shouldMerge && !options.overwriteExisting,
               overwritten: options.overwriteExisting
           };
       } catch (error) {
           this.logger.error('Error saving product:', error);
           throw error;
       }
   }

   // *** Enhanced Scrape URLs Method with Sync Options ***
   async scrapeUrls(urls, syncOptions = null) {
       const options = syncOptions || this.getSyncOptions();
       
       this.scrapeTracker.initializeTracking(urls);
       this.emitEvent('scraping_started', {
           totalUrls: urls.length,
           syncOptions: options
       });
       
       this.logger.info(`Starting scraping with sync options:`, {
           totalUrls: urls.length,
           syncImages: options.syncImages,
           syncStock: options.syncStock,
           syncPrices: options.syncPrices,
           syncDetails: options.syncDetails,
           syncDescriptions: options.syncDescriptions,
           overwriteExisting: options.overwriteExisting
       });
       
       for (const [index, url] of urls.entries()) {
           const startTime = Date.now();
           try {
               this.emitEvent('scraping_url', { 
                   url,
                   progress: {
                       current: index + 1,
                       total: urls.length
                   },
                   syncOptions: options
               });
   
               const product = await this.scrapeProduct(url, 2, options);
               const saveResult = await this.saveProduct(product, options);
               
               const processingTime = Date.now() - startTime;
               this.scrapeTracker.trackSuccess(url, product, processingTime);
               
               this.emitEvent('url_scraped', {
                   url,
                   success: true,
                   productName: product.product_name,
                   processingTime,
                   imageStats: product.image_stats,
                   merged: saveResult.merged,
                   overwritten: saveResult.overwritten,
                   syncOptions: options,
                   progress: {
                       current: index + 1,
                       total: urls.length
                   }
               });
           } catch (error) {
               const processingTime = Date.now() - startTime;
               this.scrapeTracker.trackFailure(url, error, processingTime);
               
               this.emitEvent('url_failed', {
                   url,
                   error: error.message,
                   processingTime,
                   syncOptions: options,
                   progress: {
                       current: index + 1,
                       total: urls.length
                   }
               });
           }
       }
   
       const report = this.scrapeTracker.finalize();
       report.syncOptions = options;
       
       this.emitEvent('scraping_complete', report);
       
       this.logger.info(`Scraping completed with sync options`, {
           totalUrls: urls.length,
           successful: report.summary.totalSuccess,
           failed: report.summary.totalFailed,
           syncOptions: options
       });
       
       return report;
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

   // *** File Management Methods ***
   async cleanupOldImages(maxAge = 30) {
       try {
           const files = await fs.readdir(this.imagesDir);
           const now = new Date();
           let deletedCount = 0;
           let totalSize = 0;

           for (const file of files) {
               const filepath = path.join(this.imagesDir, file);
               const stats = await fs.stat(filepath);
               const ageInDays = (now - stats.mtime) / (1000 * 60 * 60 * 24);

               if (ageInDays > maxAge) {
                   totalSize += stats.size;
                   await fs.unlink(filepath);
                   deletedCount++;
                   this.logger.info(`Deleted old image: ${file}`);
               }
           }

           return {
               success: true,
               deletedCount,
               totalSizeFreed: totalSize,
               message: `Deleted ${deletedCount} images older than ${maxAge} days (${Math.round(totalSize / 1024 / 1024)}MB freed)`
           };
       } catch (error) {
           this.logger.error('Error cleaning up old images:', error);
           throw error;
       }
   }

   async getImageStatistics() {
       try {
           const files = await fs.readdir(this.imagesDir);
           let totalSize = 0;
           let totalFiles = 0;
           const imageTypes = {};

           for (const file of files) {
               const filepath = path.join(this.imagesDir, file);
               const stats = await fs.stat(filepath);
               const extension = path.extname(file).toLowerCase();

               totalSize += stats.size;
               totalFiles++;

               imageTypes[extension] = (imageTypes[extension] || 0) + 1;
           }

           return {
               totalFiles,
               totalSize,
               totalSizeMB: Math.round(totalSize / 1024 / 1024 * 100) / 100,
               imageTypes,
               averageFileSize: totalFiles > 0 ? Math.round(totalSize / totalFiles) : 0
           };
       } catch (error) {
           this.logger.error('Error getting image statistics:', error);
           throw error;
       }
   }

   async readUrlsFromExcel(filePath) {
       try {
           this.logger.info(`Processing Excel file: ${filePath}`);
           const workbook = new ExcelJS.Workbook();
           await workbook.xlsx.readFile(filePath);
           const worksheet = workbook.getWorksheet(1);
           
           const urls = [];
           worksheet.eachRow((row, rowNumber) => {
               if (rowNumber > 1) {  // Skip header row
                   const url = row.getCell(1).text.trim();
                   if (url && url.startsWith('http')) {
                       urls.push(url);
                   }
               }
           });

           if (urls.length === 0) {
               throw new Error('No URLs found in file');
           }

           this.logger.info(`Found ${urls.length} URLs to process`);
           return urls;
       } catch (error) {
           this.logger.error('Error processing Excel file:', error);
           throw error;
       }
   }

   async processExcelFile(filePath, syncOptions = null) {
       const urls = await this.readUrlsFromExcel(filePath);
       const report = await this.scrapeUrls(urls, syncOptions);
       return report;
   }

   async saveScrapeReport(report) {
       try {
           const filename = `scrape_report_${Date.now()}.json`;
           const filepath = path.join(this.productsDir, filename);
           
           await fs.writeFile(
               filepath, 
               JSON.stringify(report, null, 2),
               'utf8'
           );
           
           this.logger.info(`Saved scrape report to ${filepath}`);
           return { success: true, filepath };
       } catch (error) {
           this.logger.error('Error saving scrape report:', error);
           throw error;
       }
   }

   async getScrapingStatus() {
       return this.scrapeTracker.getStatus();
   }

   async getAllProducts() {
       try {
           const files = await fs.readdir(this.productsDir);
           const products = [];
           
           for (const file of files) {
               if (file.endsWith('.json') && file.startsWith('product_')) {
                   const filePath = path.join(this.productsDir, file);
                   const content = await fs.readFile(filePath, 'utf8');
                   products.push(JSON.parse(content));
               }
           }
           
           return products;
       } catch (error) {
           this.logger.error('Error reading products:', error);
           throw error;
       }
   }

   async getReports() {
       try {
           const files = await fs.readdir(this.productsDir);
           const reports = [];
           
           for (const file of files) {
               if (file.endsWith('.json') && file.startsWith('scrape_report_')) {
                   const filePath = path.join(this.productsDir, file);
                   const content = await fs.readFile(filePath, 'utf8');
                   reports.push({
                       filename: file,
                       ...JSON.parse(content)
                   });
               }
           }
           
           return reports.sort((a, b) => {
               return new Date(b.startTime) - new Date(a.startTime);
           });
       } catch (error) {
           this.logger.error('Error reading reports:', error);
           throw error;
       }
   }

   async deleteReport(filename) {
       try {
           if (!filename.startsWith('scrape_report_') || !filename.endsWith('.json')) {
               throw new Error('Invalid report filename');
           }

           const filepath = path.join(this.productsDir, filename);
           await fs.unlink(filepath);
           
           this.logger.info(`Deleted report: ${filename}`);
           return { success: true };
       } catch (error) {
           this.logger.error(`Error deleting report ${filename}:`, error);
           throw error;
       }
   }

   async cleanupOldReports(maxAge = 30) {
       try {
           const files = await fs.readdir(this.productsDir);
           const now = new Date();
           let deletedCount = 0;

           for (const file of files) {
               if (file.startsWith('scrape_report_') && file.endsWith('.json')) {
                   const filepath = path.join(this.productsDir, file);
                   const stats = await fs.stat(filepath);
                   const ageInDays = (now - stats.mtime) / (1000 * 60 * 60 * 24);

                   if (ageInDays > maxAge) {
                       await fs.unlink(filepath);
                       deletedCount++;
                       this.logger.info(`Deleted old report: ${file}`);
                   }
               }
           }

           return {
               success: true,
               deletedCount,
               message: `Deleted ${deletedCount} reports older than ${maxAge} days`
           };
       } catch (error) {
           this.logger.error('Error cleaning up old reports:', error);
           throw error;
       }
   }

   // *** Validation and Testing Methods ***
   async validateUrl(url) {
       try {
           if (!url) {
               return { valid: false, reason: 'URL is empty' };
           }

           if (!url.startsWith('http://') && !url.startsWith('https://')) {
               return { valid: false, reason: 'URL must start with http:// or https://' };
           }

           const response = await axios.head(url, {
               timeout: 5000,
               validateStatus: (status) => status < 500
           });

           if (response.status === 404) {
               return { valid: false, reason: 'Page not found' };
           }

           if (response.status >= 400) {
               return { valid: false, reason: `HTTP error ${response.status}` };
           }

           return { valid: true };
       } catch (error) {
           return {
               valid: false,
               reason: error.code === 'ECONNREFUSED' ? 
                   'Connection refused' : 
                   'Failed to connect to URL'
           };
       }
   }

   async validateUrls(urls) {
    const results = await Promise.all(
           urls.map(async (url) => ({
               url,
               ...(await this.validateUrl(url))
           }))
       );

       return {
           valid: results.every(r => r.valid),
           results
       };
   }

   // *** Debug and Analysis Methods ***
   async debugImageExtraction($, baseUrl) {
       const debug = {
           selectors: {},
           imageElements: [],
           errors: []
       };
       
       try {
           // ตรวจสอบ selectors ต่างๆ
           const selectors = [
               '.product-gallery-slider .woocommerce-product-gallery__image img',
               '.product-thumbnails img',
               '.woocommerce-product-gallery__image[data-thumb]',
               '.woocommerce-product-gallery__image a[href]',
               '.woocommerce-product-gallery img',
               '.product-images img',
               '.product-gallery img'
           ];
           
           selectors.forEach(selector => {
               try {
                   const count = $(selector).length;
                   debug.selectors[selector] = count;
                   this.logger.debug(`Selector "${selector}" found ${count} elements`);
               } catch (error) {
                   debug.errors.push(`Error with selector "${selector}": ${error.message}`);
               }
           });
           
           // ตรวจสอบ image elements แต่ละตัว
           $('.woocommerce-product-gallery img').each((i, imgElement) => {
               try {
                   const $img = $(imgElement);
                   const imageInfo = {
                       index: i,
                       src: $img.attr('src'),
                       dataSrc: $img.attr('data-src'),
                       dataLargeImage: $img.attr('data-large_image'),
                       srcset: $img.attr('srcset'),
                       dataSrcset: $img.attr('data-srcset'),
                       alt: $img.attr('alt'),
                       classes: $img.attr('class'),
                       isPlaceholder: this.isPlaceholderImage($img.attr('src')),
                       extractedUrl: this.getRealImageUrl($, imgElement)
                   };
                   
                   debug.imageElements.push(imageInfo);
               } catch (error) {
                   debug.errors.push(`Error processing image element ${i}: ${error.message}`);
               }
           });
           
           return debug;
       } catch (error) {
           debug.errors.push(`General error: ${error.message}`);
           return debug;
       }
   }

   async testImageExtraction(url) {
       try {
           this.logger.info(`Testing image extraction for URL: ${url}`);
           
           const response = await axios.get(url, {
               timeout: 30000,
               headers: {
                   'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
                   'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8'
               }
           });

           const $ = cheerio.load(response.data);
           
           // ทดสอบการดึงรูปภาพ
           const images = await this.scrapeProductImages($, url);
           
           // วิเคราะห์โครงสร้าง HTML เพิ่มเติม
           const debug = await this.debugImageExtraction($, url);
           
           return {
               success: true,
               url,
               extractedImages: images,
               debug,
               summary: {
                   totalExtracted: images.length,
                   bySource: images.reduce((acc, img) => {
                       acc[img.source] = (acc[img.source] || 0) + 1;
                       return acc;
                   }, {}),
                   primaryImage: images.find(img => img.isPrimary)
               }
           };
           
       } catch (error) {
           this.logger.error('Error testing image extraction:', error);
           throw error;
       }
   }

   async analyzeHtmlStructure(url) {
       try {
           const response = await axios.get(url, {
               timeout: 30000,
               headers: {
                   'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
               }
           });

           const $ = cheerio.load(response.data);
           
           // ดึงโครงสร้าง gallery
           const galleryHtml = $('.product-gallery').html();
           
           return {
               success: true,
               url,
               galleryHtml: galleryHtml ? galleryHtml.substring(0, 5000) : 'Not found',
               selectors: {
                   '.product-gallery': $('.product-gallery').length,
                   '.product-gallery-slider': $('.product-gallery-slider').length,
                   '.woocommerce-product-gallery': $('.woocommerce-product-gallery').length,
                   '.woocommerce-product-gallery__image': $('.woocommerce-product-gallery__image').length,
                   '.product-thumbnails': $('.product-thumbnails').length,
                   '.flickity-slider': $('.flickity-slider').length
               }
           };
           
       } catch (error) {
           this.logger.error('Error analyzing HTML structure:', error);
           throw error;
       }
   }

   // *** Image Management Methods ***
   async verifyImageDownloads(productData) {
       const results = {
           totalImages: 0,
           validImages: 0,
           invalidImages: 0,
           skippedImages: 0,
           missingFiles: [],
           corruptFiles: [],
           placeholderImages: []
       };

       if (!productData.images || !Array.isArray(productData.images)) {
           return results;
       }

       results.totalImages = productData.images.length;

       for (const image of productData.images) {
           if (image.skipped || image.status === 'skipped') {
               results.skippedImages++;
               results.placeholderImages.push({
                   url: image.url,
                   reason: image.skipReason || 'Placeholder image'
               });
           } else if (image.localPath) {
               try {
                   const stats = await fs.stat(image.localPath);
                   
                   if (stats.size > 0) {
                       results.validImages++;
                   } else {
                       results.invalidImages++;
                       results.corruptFiles.push({
                           filename: image.filename,
                           reason: 'Empty file'
                       });
                   }
               } catch (error) {
                   results.invalidImages++;
                   results.missingFiles.push({
                       filename: image.filename || 'unknown',
                       path: image.localPath,
                       reason: 'File not found'
                   });
               }
           } else {
               results.invalidImages++;
               results.missingFiles.push({
                   url: image.url,
                   reason: 'Download failed'
               });
           }
       }

       return results;
   }

   async redownloadMissingImages(productData, syncOptions = null) {
       if (!productData.images || !Array.isArray(productData.images)) {
           return { success: false, message: 'No image data found' };
       }

       const options = syncOptions || { syncImages: true, preserveProductionLinks: true };
       const results = {
           attempted: 0,
           successful: 0,
           failed: 0,
           skipped: 0,
           errors: []
       };

       for (let i = 0; i < productData.images.length; i++) {
           const image = productData.images[i];
           
           // ข้าม placeholder images
           if (image.skipped || image.status === 'skipped') {
               results.skipped++;
               continue;
           }
           
           // ตรวจสอบว่ารูปภาพมีอยู่หรือไม่
           if (!image.localPath || !await this.fileExists(image.localPath)) {
               results.attempted++;
               
               try {
                   const filename = this.generateSafeFilename(
                       productData.sku, 
                       productData.product_name, 
                       i + 1, 
                       image.url
                   );
                   
                   const downloadResult = await this.downloadImage(image.url, filename);
                   
                   if (downloadResult.success) {
                       // อัปเดตข้อมูลรูปภาพ
                       productData.images[i] = {
                           ...image,
                           localPath: downloadResult.filepath,
                           filename: filename,
                           size: downloadResult.size,
                           contentType: downloadResult.contentType,
                           redownloadedAt: new Date().toISOString(),
                           status: 'downloaded'
                       };
                       
                       results.successful++;
                   } else if (downloadResult.skipped) {
                       // อัปเดตสถานะเป็น skipped
                       productData.images[i] = {
                           ...image,
                           skipped: true,
                           skipReason: downloadResult.error,
                           status: 'skipped'
                       };
                       
                       results.skipped++;
                   } else {
                       results.failed++;
                       results.errors.push({
                           imageUrl: image.url,
                           error: downloadResult.error
                       });
                   }
               } catch (error) {
                   results.failed++;
                   results.errors.push({
                       imageUrl: image.url,
                       error: error.message
                   });
               }
           }
       }

       return {
           success: results.attempted > 0,
           ...results,
           message: `Redownload completed: ${results.successful}/${results.attempted} successful, ${results.skipped} skipped`
       };
   }

   async fileExists(filepath) {
       try {
           await fs.access(filepath);
           return true;
       } catch {
           return false;
       }
   }

   generateImageUrl(imagePath, baseUrl = '/api/images/files/') {
       if (!imagePath) return null;
       
       const filename = path.basename(imagePath);
       return `${baseUrl}${filename}`;
   }

   async downloadAdditionalImages(urls, productData, syncOptions = null) {
       const options = syncOptions || { syncImages: true };
       const results = {
           attempted: 0,
           successful: 0,
           failed: 0,
           skipped: 0,
           newImages: [],
           errors: []
       };

       for (const imageUrl of urls) {
           results.attempted++;
           
           // ตรวจสอบ placeholder ก่อน
           if (this.isPlaceholderImage(imageUrl)) {
               results.skipped++;
               continue;
           }
           
           try {
               const imageIndex = (productData.images ? productData.images.length : 0) + results.newImages.length + 1;
               const filename = this.generateSafeFilename(
                   productData.sku,
                   productData.product_name,
                   imageIndex,
                   imageUrl
               );

               const downloadResult = await this.downloadImage(imageUrl, filename);

               if (downloadResult.success) {
                   const newImage = {
                       url: imageUrl,
                       alt: '',
                       title: '',
                       order: imageIndex,
                       isPrimary: false,
                       localPath: downloadResult.filepath,
                       filename: filename,
                       size: downloadResult.size,
                       contentType: downloadResult.contentType,
                       downloadedAt: new Date().toISOString(),
                       additionalDownload: true,
                       status: 'downloaded'
                   };

                   results.newImages.push(newImage);
                   results.successful++;
               } else if (downloadResult.skipped) {
                   results.skipped++;
               } else {
                   results.failed++;
                   results.errors.push({
                       imageUrl,
                       error: downloadResult.error
                   });
               }
           } catch (error) {
               results.failed++;
               results.errors.push({
                   imageUrl,
                   error: error.message
               });
           }
       }

       return results;
   }

   // *** Backup and Restore Methods ***
   async backupImages(backupDir) {
       try {
           await fs.mkdir(backupDir, { recursive: true });
           
           const files = await fs.readdir(this.imagesDir);
           let copiedCount = 0;
           let totalSize = 0;

           for (const file of files) {
               const sourcePath = path.join(this.imagesDir, file);
               const destPath = path.join(backupDir, file);
               
               const sourceStats = await fs.stat(sourcePath);
               await fs.copyFile(sourcePath, destPath);
               
               copiedCount++;
               totalSize += sourceStats.size;
           }

           // สร้างไฟล์ metadata
           const metadata = {
               backupDate: new Date().toISOString(),
               totalFiles: copiedCount,
               totalSize: totalSize,
               sourceDirectory: this.imagesDir,
               backupDirectory: backupDir
           };

           await fs.writeFile(
               path.join(backupDir, 'backup_metadata.json'),
               JSON.stringify(metadata, null, 2)
           );

           return {
               success: true,
               copiedCount,
               totalSize,
               totalSizeMB: Math.round(totalSize / 1024 / 1024 * 100) / 100,
               backupDir,
               metadata
           };
       } catch (error) {
           this.logger.error('Error backing up images:', error);
           throw error;
       }
   }

   async restoreImages(backupDir) {
       try {
           const metadataPath = path.join(backupDir, 'backup_metadata.json');
           let metadata = null;

           try {
               const metadataContent = await fs.readFile(metadataPath, 'utf8');
               metadata = JSON.parse(metadataContent);
           } catch {
               this.logger.warn('No backup metadata found, proceeding without it');
           }

           const files = await fs.readdir(backupDir);
           let restoredCount = 0;
           let totalSize = 0;

           for (const file of files) {
               if (file === 'backup_metadata.json') continue;

               const sourcePath = path.join(backupDir, file);
               const destPath = path.join(this.imagesDir, file);
               
               const sourceStats = await fs.stat(sourcePath);
               await fs.copyFile(sourcePath, destPath);
               
               restoredCount++;
               totalSize += sourceStats.size;
           }

           return {
               success: true,
               restoredCount,
               totalSize,
               totalSizeMB: Math.round(totalSize / 1024 / 1024 * 100) / 100,
               metadata,
               backupDir
           };
       } catch (error) {
           this.logger.error('Error restoring images:', error);
           throw error;
       }
   }

   // *** Quality Analysis Methods ***
   async analyzeImageQuality(productData) {
       const analysis = {
           totalImages: 0,
           highQuality: 0,
           mediumQuality: 0,
           lowQuality: 0,
           corrupted: 0,
           details: []
       };

       if (!productData.images || !Array.isArray(productData.images)) {
           return analysis;
       }

       analysis.totalImages = productData.images.length;

       for (const image of productData.images) {
           const imageAnalysis = {
               url: image.url,
               filename: image.filename,
               size: image.size || 0,
               status: image.status || 'unknown'
           };

           if (image.skipped || image.status === 'skipped') {
               imageAnalysis.quality = 'skipped';
               imageAnalysis.reason = image.skipReason || 'Placeholder image';
           } else if (image.localPath && await this.fileExists(image.localPath)) {
               try {
                   const stats = await fs.stat(image.localPath);
                   imageAnalysis.actualSize = stats.size;

                   if (stats.size === 0) {
                       imageAnalysis.quality = 'corrupted';
                       analysis.corrupted++;
                   } else if (stats.size > 100000) { // > 100KB
                       imageAnalysis.quality = 'high';
                       analysis.highQuality++;
                   } else if (stats.size > 20000) { // > 20KB
                       imageAnalysis.quality = 'medium';
                       analysis.mediumQuality++;
                   } else {
                       imageAnalysis.quality = 'low';
                       analysis.lowQuality++;
                   }
               } catch (error) {
                   imageAnalysis.quality = 'corrupted';
                   imageAnalysis.error = error.message;
                   analysis.corrupted++;
               }
           } else {
               imageAnalysis.quality = 'missing';
               analysis.corrupted++;
           }

           analysis.details.push(imageAnalysis);
       }

       return analysis;
   }

   // *** Configuration and System Methods ***
   getDefaultHeaders() {
       return {
           'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
           'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
           'Accept-Language': 'th-TH,th;q=0.9,en;q=0.8'
       };
   }

   setConfig(config) {
       if (config.retryDelay) {
           this.retryDelay = config.retryDelay;
       }
       if (config.maxRetries) {
           this.maxRetries = config.maxRetries;
       }
       if (config.timeoutDuration) {
           this.timeoutDuration = config.timeoutDuration;
       }
       this.logger.info('Scraper configuration updated:', {
           retryDelay: this.retryDelay,
           maxRetries: this.maxRetries,
           timeoutDuration: this.timeoutDuration
       });
   }

   async findImagesByProductName(productName) {
       try {
           const files = await fs.readdir(this.imagesDir);
           const sluggedName = this.slugify(productName);
           
           const matchingImages = files.filter(file => {
               return file.toLowerCase().includes(sluggedName.toLowerCase());
           });

           const imageDetails = await Promise.all(
               matchingImages.map(async (file) => {
                   const filepath = path.join(this.imagesDir, file);
                   const stats = await fs.stat(filepath);
                   
                   return {
                       filename: file,
                       path: filepath,
                       size: stats.size,
                       lastModified: stats.mtime,
                       extension: path.extname(file)
                   };
               })
           );

           return imageDetails;
       } catch (error) {
           this.logger.error('Error finding images by product name:', error);
           throw error;
       }
   }

   async deleteProductImages(productName) {
       try {
           const images = await this.findImagesByProductName(productName);
           let deletedCount = 0;
           let totalSize = 0;

           for (const image of images) {
               await fs.unlink(image.path);
               deletedCount++;
               totalSize += image.size;
               this.logger.info(`Deleted image: ${image.filename}`);
           }

           return {
               success: true,
               deletedCount,
               totalSizeFreed: totalSize,
               message: `Deleted ${deletedCount} images for product: ${productName}`
           };
       } catch (error) {
           this.logger.error('Error deleting product images:', error);
           throw error;
       }
   }

   // *** System Status and Maintenance ***
   resetTracker() {
       this.scrapeTracker = new ScrapeTracker(this.logger);
       this.logger.info('Scraping tracker reset');
   }

   getSystemStatus() {
       return {
           isActive: this.scrapeTracker.getStatus().isActive,
           directories: {
               products: this.productsDir,
               images: this.imagesDir
           },
           config: {
               retryDelay: this.retryDelay,
               maxRetries: this.maxRetries,
               timeoutDuration: this.timeoutDuration
           },
           syncOptions: this.syncOptions,
           hasEventEmitter: !!this.eventEmitter,
           timestamp: Date.now()
       };
   }

   async cleanup() {
       try {
           this.logger.info('Starting ProductScraper cleanup');
           
           // หยุด tracking ที่อาจกำลังทำงาน
           if (this.scrapeTracker.getStatus().isActive) {
               this.scrapeTracker.finalize();
           }
           
           // ล้าง event emitter
           this.eventEmitter = null;
           
           this.logger.info('ProductScraper cleanup completed');
           return { success: true };
       } catch (error) {
           this.logger.error('Error during cleanup:', error);
           throw error;
       }
   }

   async healthCheck() {
       try {
           const status = {
               directories: {
                   products: await this.fileExists(this.productsDir),
                   images: await this.fileExists(this.imagesDir)
               },
               tracker: {
                   isActive: this.scrapeTracker.getStatus().isActive,
                   hasData: this.scrapeTracker.getStatus().progress.total > 0
               },
               config: {
                   retryDelay: this.retryDelay,
                   maxRetries: this.maxRetries,
                   timeoutDuration: this.timeoutDuration
               },
               syncOptions: this.syncOptions,
               eventEmitter: !!this.eventEmitter
           };

           // ทดสอบการเข้าถึงไดเรกทอรี
           try {
               await fs.readdir(this.productsDir);
               status.directories.productsReadable = true;
           } catch {
               status.directories.productsReadable = false;
           }

           try {
               await fs.readdir(this.imagesDir);
               status.directories.imagesReadable = true;
           } catch {
               status.directories.imagesReadable = false;
           }

           // ดูสถิติไฟล์
           try {
               const productFiles = await fs.readdir(this.productsDir);
               const imageFiles = await fs.readdir(this.imagesDir);
               
               status.stats = {
                   productFiles: productFiles.filter(f => f.endsWith('.json') && f.startsWith('product_')).length,
                   imageFiles: imageFiles.filter(f => /\.(jpg|jpeg|png|gif|webp)$/i.test(f)).length,
                   reportFiles: productFiles.filter(f => f.startsWith('scrape_report_')).length
               };
           } catch (error) {
               status.stats = { error: error.message };
           }

           return {
               healthy: status.directories.products && status.directories.images,
               status,
               timestamp: Date.now()
           };
       } catch (error) {
           return {
               healthy: false,
               error: error.message,
               timestamp: Date.now()
           };
       }
   }
}

module.exports = ProductScraper;