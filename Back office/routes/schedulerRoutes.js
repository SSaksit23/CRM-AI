// routes/schedulerRoutes.js

const express = require('express');

module.exports = (schedulerService, logger) => {
   const router = express.Router();

   // GET /api/schedules/sync-options - Get available sync options (ต้องมาก่อน /:id)
   router.get('/sync-options', (req, res) => {
       try {
           const syncOptions = {
               available: {
                   syncImages: {
                       label: 'ซิงค์รูปภาพ',
                       description: 'ดาวน์โหลดและอัปเดตรูปภาพสินค้า',
                       default: true,
                       impact: 'high'
                   },
                   syncStock: {
                       label: 'ซิงค์สต็อก',
                       description: 'อัปเดตจำนวนสินค้าในสต็อก',
                       default: true,
                       impact: 'medium'
                   },
                   syncPrices: {
                       label: 'ซิงค์ราคา',
                       description: 'อัปเดตราคาสินค้า',
                       default: true,
                       impact: 'medium'
                   },
                   syncVoodooPricing: {
                       label: 'ซิงค์ราคาขั้นบันได',
                       description: 'อัปเดตราคาขั้นบันไดจาก Voodoo Pricing',
                       default: true,
                       impact: 'low'
                   },
                   syncDetails: {
                       label: 'ซิงค์รายละเอียด',
                       description: 'อัปเดตตารางรายละเอียดสินค้า',
                       default: true,
                       impact: 'medium'
                   },
                   syncDescriptions: {
                       label: 'ซิงค์คำอธิบาย',
                       description: 'อัปเดตคำอธิบายสั้นของสินค้า',
                       default: true,
                       impact: 'low'
                   },
                   syncCategories: {
                       label: 'ซิงค์หมวดหมู่',
                       description: 'อัปเดตหมวดหมู่สินค้า',
                       default: true,
                       impact: 'low'
                   },
                   syncRelatedProducts: {
                       label: 'ซิงค์สินค้าที่เกี่ยวข้อง',
                       description: 'อัปเดตรายการสินค้าที่เกี่ยวข้อง',
                       default: true,
                       impact: 'low'
                   },
                   syncCompatibleProducts: {
                       label: 'ซิงค์สินค้าที่เข้ากันได้',
                       description: 'อัปเดตรายการสินค้าที่เข้ากันได้',
                       default: true,
                       impact: 'low'
                   },
                   overwriteExisting: {
                       label: 'เขียนทับข้อมูลเดิม',
                       description: 'เขียนทับข้อมูลเดิมทั้งหมด หรือผสานข้อมูลใหม่เข้ากับเดิม',
                       default: false,
                       impact: 'high'
                   },
                   preserveProductionLinks: {
                       label: 'เก็บข้อมูลการเชื่อมโยง Production',
                       description: 'รักษาข้อมูลการเชื่อมโยงกับระบบ Production ไว้',
                       default: true,
                       impact: 'high'
                   }
               },
               presets: {
                   fullSync: {
                       name: 'ซิงค์ทั้งหมด',
                       description: 'ซิงค์ข้อมูลทุกประเภท (ใช้เวลานาน)',
                       estimatedTime: 'นาน',
                       icon: '🔄',
                       options: {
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
                       }
                   },
                   quickSync: {
                       name: 'ซิงค์เร็ว',
                       description: 'ซิงค์เฉพาะสต็อกและราคา (เร็ว)',
                       estimatedTime: 'เร็ว',
                       icon: '⚡',
                       options: {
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
                       }
                   },
                   imageSync: {
                       name: 'ซิงค์รูปภาพเท่านั้น',
                       description: 'ซิงค์เฉพาะรูปภาพสินค้า (ใช้เวลาปานกลาง)',
                       estimatedTime: 'ปานกลาง',
                       icon: '🖼️',
                       options: {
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
                       }
                   },
                   contentSync: {
                       name: 'ซิงค์เนื้อหา',
                       description: 'ซิงค์รายละเอียดและคำอธิบายสินค้า (เร็ว)',
                       estimatedTime: 'เร็ว',
                       icon: '📝',
                       options: {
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
                       }
                   },
                   stockPriceOnly: {
                       name: 'สต็อกและราคาเท่านั้น',
                       description: 'ซิงค์เฉพาะสต็อกและราคาปกติ (เร็วมาก)',
                       estimatedTime: 'เร็วมาก',
                       icon: '💰',
                       options: {
                           syncImages: false,
                           syncStock: true,
                           syncPrices: true,
                           syncDetails: false,
                           syncDescriptions: false,
                           syncCategories: false,
                           syncRelatedProducts: false,
                           syncCompatibleProducts: false,
                           syncVoodooPricing: false,
                           overwriteExisting: false,
                           preserveProductionLinks: true
                       }
                   },
                   imageRefresh: {
                       name: 'รีเฟรชรูปภาพ',
                       description: 'ดาวน์โหลดรูปภาพใหม่ทั้งหมด (นาน)',
                       estimatedTime: 'นาน',
                       icon: '🔄🖼️',
                       options: {
                           syncImages: true,
                           syncStock: false,
                           syncPrices: false,
                           syncDetails: false,
                           syncDescriptions: false,
                           syncCategories: false,
                           syncRelatedProducts: false,
                           syncCompatibleProducts: false,
                           syncVoodooPricing: false,
                           overwriteExisting: true,
                           preserveProductionLinks: true
                       }
                   },
                   essentialOnly: {
                       name: 'ข้อมูลสำคัญเท่านั้น',
                       description: 'ซิงค์เฉพาะข้อมูลที่สำคัญต่อการขาย (เร็วมาก)',
                       estimatedTime: 'เร็วมาก',
                       icon: '⭐',
                       options: {
                           syncImages: false,
                           syncStock: true,
                           syncPrices: true,
                           syncDetails: false,
                           syncDescriptions: false,
                           syncCategories: true,
                           syncRelatedProducts: false,
                           syncCompatibleProducts: false,
                           syncVoodooPricing: true,
                           overwriteExisting: false,
                           preserveProductionLinks: true
                       }
                   },
                   mediaOnly: {
                       name: 'สื่อและรูปภาพเท่านั้น',
                       description: 'ซิงค์เฉพาะสื่อต่างๆ (ปานกลาง)',
                       estimatedTime: 'ปานกลาง',
                       icon: '📷',
                       options: {
                           syncImages: true,
                           syncStock: false,
                           syncPrices: false,
                           syncDetails: false,
                           syncDescriptions: true,
                           syncCategories: false,
                           syncRelatedProducts: false,
                           syncCompatibleProducts: false,
                           syncVoodooPricing: false,
                           overwriteExisting: false,
                           preserveProductionLinks: true
                       }
                   }
               },
               categories: {
                   essential: {
                       name: 'ข้อมูลสำคัญ',
                       fields: ['syncStock', 'syncPrices'],
                       description: 'ข้อมูลที่สำคัญต่อการขาย'
                   },
                   content: {
                       name: 'เนื้อหาสินค้า',
                       fields: ['syncDetails', 'syncDescriptions', 'syncCategories'],
                       description: 'ข้อมูลเนื้อหาและรายละเอียดสินค้า'
                   },
                   media: {
                       name: 'สื่อสินค้า',
                       fields: ['syncImages'],
                       description: 'รูปภาพและสื่อต่างๆ'
                   },
                   relationships: {
                       name: 'ความสัมพันธ์สินค้า',
                       fields: ['syncRelatedProducts', 'syncCompatibleProducts'],
                       description: 'สินค้าที่เกี่ยวข้องและเข้ากันได้'
                   },
                   pricing: {
                       name: 'ระบบราคา',
                       fields: ['syncVoodooPricing'],
                       description: 'ราคาขั้นบันไดและโปรโมชั่น'
                   },
                   system: {
                       name: 'การตั้งค่าระบบ',
                       fields: ['overwriteExisting', 'preserveProductionLinks'],
                       description: 'การจัดการข้อมูลและความปลอดภัย'
                   }
               },
               tips: {
                   performance: [
                       'การซิงค์รูปภาพใช้เวลานานที่สุด เนื่องจากต้องดาวน์โหลดไฟล์',
                       'การซิงค์สต็อกและราคาเป็นการอัปเดตข้อมูลเพียงอย่างเดียว จึงเร็วที่สุด',
                       'หากมีสินค้าจำนวนมาก แนะนำให้ใช้ Quick Sync เป็นประจำ และ Full Sync เป็นครั้งคราว'
                   ],
                   scheduling: [
                       'ตั้งเวลา Quick Sync ทุก 15-30 นาทีสำหรับข้อมูลที่เปลี่ยนแปลงบ่อย',
                       'ตั้งเวลา Full Sync ทุก 6-12 ชั่วโมงสำหรับการอัปเดตแบบสมบูรณ์',
                       'หลีกเลี่ยงการซิงค์รูปภาพในช่วงเวลาที่มีการใช้งานสูง'
                   ],
                   best_practices: [
                       'เปิดใช้ "เก็บข้อมูลการเชื่อมโยง Production" เสมอ เพื่อรักษาข้อมูลสำคัญ',
                       'ใช้ "เขียนทับข้อมูลเดิม" เฉพาะเมื่อต้องการล้างข้อมูลเก่าทั้งหมด',
                       'ทดสอบ Sync Options ด้วย URLs จำนวนน้อยก่อนใช้กับข้อมูลจริงทั้งหมด'
                   ]
               }
           };

           res.json({
               success: true,
               syncOptions
           });
       } catch (error) {
           logger.error('Error getting sync options:', error);
           res.status(500).json({
               success: false,
               error: 'Failed to retrieve sync options'
           });
       }
   });

   // GET /api/schedules/presets/:presetName - Get specific preset details
   router.get('/presets/:presetName', (req, res) => {
       try {
           const { presetName } = req.params;
           
           // Get sync options data
           const syncOptionsResponse = require('./schedulerRoutes.js')(schedulerService, logger);
           
           // This is a simplified version - in practice, you'd want to extract the sync options data
           const presets = {
               fullSync: {
                   name: 'ซิงค์ทั้งหมด',
                   description: 'ซิงค์ข้อมูลทุกประเภท (ใช้เวลานาน)',
                   estimatedTime: 'นาน',
                   icon: '🔄',
                   options: {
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
                   }
               },
               quickSync: {
                   name: 'ซิงค์เร็ว',
                   description: 'ซิงค์เฉพาะสต็อกและราคา (เร็ว)',
                   estimatedTime: 'เร็ว',
                   icon: '⚡',
                   options: {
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
                   }
               }
               // Add other presets as needed
           };
           
           const preset = presets[presetName];
           
           if (!preset) {
               return res.status(404).json({
                   success: false,
                   error: 'Preset not found'
               });
           }
           
           res.json({
               success: true,
               preset
           });
       } catch (error) {
           logger.error(`Error getting preset ${req.params.presetName}:`, error);
           res.status(500).json({
               success: false,
               error: 'Failed to retrieve preset'
           });
       }
   });

   // GET /api/schedules - Get all schedules
   router.get('/', async (req, res) => {
       try {
           const schedules = await schedulerService.getSchedules();
           
           // Add next run times
           const schedulesWithNextRun = schedules.map(schedule => ({
               ...schedule,
               nextRun: schedulerService.getNextRunTime(schedule.id)
           }));
           
           res.json({
               success: true,
               schedules: schedulesWithNextRun
           });
       } catch (error) {
           logger.error('Error getting schedules:', error);
           res.status(500).json({
               success: false,
               error: 'Failed to retrieve schedules',
               details: error.message
           });
       }
   });

   // GET /api/schedules/:id - Get a specific schedule
   router.get('/:id', async (req, res) => {
       try {
           const { id } = req.params;
           
           // ป้องกันไม่ให้ sync-options, presets ถูกตีความเป็น schedule ID
           if (id === 'sync-options' || id === 'presets') {
               return res.status(404).json({
                   success: false,
                   error: 'Route not found'
               });
           }
           
           const schedule = await schedulerService.getSchedule(id);
           
           if (!schedule) {
               return res.status(404).json({
                   success: false,
                   error: 'Schedule not found'
               });
           }
           
           const nextRun = schedulerService.getNextRunTime(id);
           
           res.json({
               success: true,
               schedule: {
                   ...schedule,
                   nextRun
               }
           });
       } catch (error) {
           logger.error(`Error getting schedule ${req.params.id}:`, error);
           
           if (error.code === 'ENOENT') {
               return res.status(404).json({
                   success: false,
                   error: 'Schedule not found'
               });
           }
           
           res.status(500).json({
               success: false,
               error: 'Failed to retrieve schedule',
               details: error.message
           });
       }
   });

   // POST /api/schedules - Create a new schedule
   router.post('/', async (req, res) => {
       try {
           const scheduleData = req.body;
           
           // Validate required fields
           if (!scheduleData.name || !scheduleData.type) {
               return res.status(400).json({
                   success: false,
                   error: 'Schedule name and type are required'
               });
           }
           
           // Validate sync options if provided
           if (scheduleData.syncOptions) {
               const validSyncFields = [
                   'syncImages', 'syncStock', 'syncPrices', 'syncDetails',
                   'syncDescriptions', 'syncCategories', 'syncRelatedProducts',
                   'syncCompatibleProducts', 'syncVoodooPricing', 'overwriteExisting',
                   'preserveProductionLinks'
               ];
               
               const invalidFields = Object.keys(scheduleData.syncOptions).filter(field => 
                   !validSyncFields.includes(field)
               );
               
               if (invalidFields.length > 0) {
                   return res.status(400).json({
                       success: false,
                       error: `Invalid sync option fields: ${invalidFields.join(', ')}`,
                       validFields: validSyncFields
                   });
               }
           }
           
           const newSchedule = await schedulerService.createSchedule(scheduleData);
           
           res.status(201).json({
               success: true,
               message: 'Schedule created successfully',
               schedule: newSchedule,
               nextRun: schedulerService.getNextRunTime(newSchedule.id)
           });
       } catch (error) {
           logger.error('Error creating schedule:', error);
           res.status(400).json({
               success: false,
               error: 'Failed to create schedule',
               details: error.message
           });
       }
   });

   // PUT /api/schedules/:id - Update a schedule
   router.put('/:id', async (req, res) => {
       try {
           const { id } = req.params;
           const updates = req.body;
           
           // Validate sync options if provided in updates
           if (updates.syncOptions) {
               const validSyncFields = [
                   'syncImages', 'syncStock', 'syncPrices', 'syncDetails',
                   'syncDescriptions', 'syncCategories', 'syncRelatedProducts',
                   'syncCompatibleProducts', 'syncVoodooPricing', 'overwriteExisting',
                   'preserveProductionLinks'
               ];
               
               const invalidFields = Object.keys(updates.syncOptions).filter(field => 
                   !validSyncFields.includes(field)
               );
               
               if (invalidFields.length > 0) {
                   return res.status(400).json({
                       success: false,
                       error: `Invalid sync option fields: ${invalidFields.join(', ')}`,
                       validFields: validSyncFields
                   });
               }
           }
           
           const updatedSchedule = await schedulerService.updateSchedule(id, updates);
           
           res.json({
               success: true,
               message: 'Schedule updated successfully',
               schedule: updatedSchedule,
               nextRun: schedulerService.getNextRunTime(id)
           });
       } catch (error) {
           logger.error(`Error updating schedule ${req.params.id}:`, error);
           
           if (error.code === 'ENOENT') {
               return res.status(404).json({
                   success: false,
                   error: 'Schedule not found'
               });
           }
           
           res.status(500).json({
               success: false,
               error: 'Failed to update schedule',
               details: error.message
           });
       }
   });

   // DELETE /api/schedules/:id - Delete a schedule
   router.delete('/:id', async (req, res) => {
       try {
           const { id } = req.params;
           
           await schedulerService.deleteSchedule(id);
           
           res.json({
               success: true,
               message: 'Schedule deleted successfully'
           });
       } catch (error) {
           logger.error(`Error deleting schedule ${req.params.id}:`, error);
           
           if (error.code === 'ENOENT') {
               return res.status(404).json({
                   success: false,
                   error: 'Schedule not found'
               });
           }
           
           res.status(500).json({
               success: false,
               error: 'Failed to delete schedule',
               details: error.message
           });
       }
   });

   // POST /api/schedules/:id/run - Run a schedule immediately
   router.post('/:id/run', async (req, res) => {
       try {
           const { id } = req.params;
           
           // Start the schedule in background
           process.nextTick(async () => {
               try {
                   await schedulerService.runScheduleNow(id);
               } catch (error) {
                   logger.error(`Background schedule run failed for ${id}:`, error);
               }
           });
           
           res.json({
               success: true,
               message: 'Schedule execution started in background',
               scheduleId: id,
               timestamp: Date.now()
           });
       } catch (error) {
           logger.error(`Error starting schedule ${req.params.id}:`, error);
           
           if (error.code === 'ENOENT') {
               return res.status(404).json({
                   success: false,
                   error: 'Schedule not found'
               });
           }
           
           res.status(500).json({
               success: false,
               error: 'Failed to start schedule',
               details: error.message
           });
       }
   });

   // POST /api/schedules/:id/test-sync - Test sync with specific options
   router.post('/:id/test-sync', async (req, res) => {
       try {
           const { id } = req.params;
           const { syncOptions, testUrls } = req.body;
           
           if (!testUrls || !Array.isArray(testUrls) || testUrls.length === 0) {
               return res.status(400).json({
                   success: false,
                   error: 'Test URLs are required (max 5 URLs)'
               });
           }
           
           if (testUrls.length > 5) {
               return res.status(400).json({
                   success: false,
                   error: 'Maximum 5 URLs allowed for testing'
               });
           }
           
           const schedule = await schedulerService.getSchedule(id);
           if (!schedule) {
               return res.status(404).json({
                   success: false,
                   error: 'Schedule not found'
               });
           }
           
           logger.info(`Testing sync for schedule ${id} with ${testUrls.length} URLs`);
           
           // Use provided sync options or schedule's sync options
           const testSyncOptions = syncOptions || schedule.syncOptions;
           
           // Set sync options in product scraper
           if (testSyncOptions) {
               schedulerService.productScraper.setSyncOptions(testSyncOptions);
           }
           
           const result = await schedulerService.productScraper.scrapeUrls(testUrls, testSyncOptions);
           
           res.json({
               success: true,
               message: 'Test sync completed',
               result: {
                   totalUrls: testUrls.length,
                   successCount: result.summary.totalSuccess,
                   failedCount: result.summary.totalFailed,
                   skippedCount: result.summary.totalSkipped || 0,
                   syncOptionsUsed: result.syncOptions,
                   executionTime: result.endTime ? 
                       new Date(result.endTime) - new Date(result.startTime) : null,
                   summary: result.summary,
                   details: {
                       successful: result.successful.map(item => ({
                           url: item.url,
                           productName: item.productName,
                           processingTime: item.processingTime
                       })),
                       failed: result.failed.map(item => ({
                           url: item.url,
                           error: item.error,
                           processingTime: item.processingTime
                       }))
                   }
               }
           });
       } catch (error) {
           logger.error(`Error testing sync for schedule ${req.params.id}:`, error);
           res.status(500).json({
               success: false,
               error: 'Failed to test sync',
               details: error.message
           });
       }
   });

   // PUT /api/schedules/:id/sync-options - Update sync options for a schedule
   router.put('/:id/sync-options', async (req, res) => {
       try {
           const { id } = req.params;
           const { syncOptions } = req.body;
           
           if (!syncOptions || typeof syncOptions !== 'object') {
               return res.status(400).json({
                   success: false,
                   error: 'Valid sync options are required'
               });
           }
           
           // Validate sync options
           const validFields = [
               'syncImages', 'syncStock', 'syncPrices', 'syncDetails',
               'syncDescriptions', 'syncCategories', 'syncRelatedProducts',
               'syncCompatibleProducts', 'syncVoodooPricing', 'overwriteExisting',
               'preserveProductionLinks'
           ];
           
           const invalidFields = Object.keys(syncOptions).filter(field => 
               !validFields.includes(field)
           );
           
           if (invalidFields.length > 0) {
               return res.status(400).json({
                   success: false,
                   error: `Invalid sync option fields: ${invalidFields.join(', ')}`,
                   validFields
               });
           }
           
           const updatedSchedule = await schedulerService.updateSchedule(id, {
               syncOptions
           });
           
           res.json({
               success: true,
               message: 'Sync options updated successfully',
               schedule: updatedSchedule,
               syncOptions: updatedSchedule.syncOptions
           });
       } catch (error) {
           logger.error(`Error updating sync options for schedule ${req.params.id}:`, error);
           
           if (error.code === 'ENOENT') {
               return res.status(404).json({
                   success: false,
                   error: 'Schedule not found'
               });
           }
           
           res.status(500).json({
               success: false,
               error: 'Failed to update sync options',
               details: error.message
           });
       }
   });

   // POST /api/schedules/:id/duplicate - Duplicate a schedule
   router.post('/:id/duplicate', async (req, res) => {
       try {
           const { id } = req.params;
           const { name } = req.body;
           
           const originalSchedule = await schedulerService.getSchedule(id);
           if (!originalSchedule) {
               return res.status(404).json({
                   success: false,
                   error: 'Schedule not found'
               });
           }
           
           const duplicateData = {
               ...originalSchedule,
               name: name || `${originalSchedule.name} (Copy)`,
               enabled: false // Start disabled
           };
           
           // Remove ID and timestamps
           delete duplicateData.id;
           delete duplicateData.created;
           delete duplicateData.lastModified;
           delete duplicateData.lastRun;
           delete duplicateData.lastCompleted;
           delete duplicateData.lastStatus;
           delete duplicateData.lastError;

           const newSchedule = await schedulerService.createSchedule(duplicateData);
           
           res.json({
               success: true,
               message: 'Schedule duplicated successfully',
               schedule: newSchedule,
               originalScheduleId: id
           });
       } catch (error) {
           logger.error(`Error duplicating schedule ${req.params.id}:`, error);
           
           if (error.code === 'ENOENT') {
               return res.status(404).json({
                   success: false,
                   error: 'Schedule not found'
               });
           }
           
           res.status(500).json({
               success: false,
               error: 'Failed to duplicate schedule',
               details: error.message
           });
       }
   });

   // GET /api/schedules/:id/history - Get schedule execution history
   router.get('/:id/history', async (req, res) => {
       try {
           const { id } = req.params;
           const { limit = 20 } = req.query;
           
           const schedule = await schedulerService.getSchedule(id);
           if (!schedule) {
               return res.status(404).json({
                   success: false,
                   error: 'Schedule not found'
               });
           }
           
           // Get execution history
           const history = schedule.executionHistory || [];
           
           res.json({
               success: true,
               schedule: {
                   id: schedule.id,
                   name: schedule.name,
                   type: schedule.type,
                   syncOptions: schedule.syncOptions
               },
               history: history.slice(0, parseInt(limit)),
               totalExecutions: history.length,
               lastExecution: schedule.lastRun,
               lastStatus: schedule.lastStatus
           });
       } catch (error) {
           logger.error(`Error getting history for schedule ${req.params.id}:`, error);
           res.status(500).json({
               success: false,
               error: 'Failed to retrieve schedule history',
               details: error.message
           });
       }
   });

   // POST /api/schedules/bulk-action - Perform bulk actions on schedules
   router.post('/bulk-action', async (req, res) => {
       try {
           const { action, scheduleIds } = req.body;
           
           if (!action || !scheduleIds || !Array.isArray(scheduleIds)) {
               return res.status(400).json({
                   success: false,
                   error: 'Action and schedule IDs array are required'
               });
           }
           
           const validActions = ['enable', 'disable', 'delete', 'run'];
           if (!validActions.includes(action)) {
               return res.status(400).json({
                   success: false,
                   error: `Invalid action. Valid actions: ${validActions.join(', ')}`
               });
           }
           
           const results = {
               successful: [],
               failed: []
           };
           
           for (const scheduleId of scheduleIds) {
               try {
                   switch (action) {
                       case 'enable':
                           await schedulerService.updateSchedule(scheduleId, { enabled: true });
                           results.successful.push({ id: scheduleId, action: 'enabled' });
                           break;
                       case 'disable':
                           await schedulerService.updateSchedule(scheduleId, { enabled: false });
                           results.successful.push({ id: scheduleId, action: 'disabled' });
                           break;
                       case 'delete':
                           await schedulerService.deleteSchedule(scheduleId);
                           results.successful.push({ id: scheduleId, action: 'deleted' });
                           break;
                       case 'run':
                           // Run in background
                           process.nextTick(() => schedulerService.runScheduleNow(scheduleId));
                           results.successful.push({ id: scheduleId, action: 'started' });
                           break;
                   }
               } catch (error) {
                   results.failed.push({ 
                       id: scheduleId, 
                       error: error.message 
                   });
               }
           }
           
           res.json({
               success: true,
               message: `Bulk ${action} completed`,
               results: results,
               summary: {
                   total: scheduleIds.length,
                   successful: results.successful.length,
                   failed: results.failed.length
               }
           });
       } catch (error) {
           logger.error('Error performing bulk action:', error);
           res.status(500).json({
               success: false,
               error: 'Failed to perform bulk action',
               details: error.message
           });
       }
   });

   // POST /api/schedules/validate-sync-options - Validate sync options
   router.post('/validate-sync-options', (req, res) => {
       try {
           const { syncOptions } = req.body;
           
           if (!syncOptions || typeof syncOptions !== 'object') {
               return res.status(400).json({
                   success: false,
                   error: 'Sync options object is required'
               });
           }
           
           const validFields = [
               'syncImages', 'syncStock', 'syncPrices', 'syncDetails',
               'syncDescriptions', 'syncCategories', 'syncRelatedProducts',
               'syncCompatibleProducts', 'syncVoodooPricing', 'overwriteExisting',
               'preserveProductionLinks'
           ];
           
           const providedFields = Object.keys(syncOptions);
           const invalidFields = providedFields.filter(field => !validFields.includes(field));
           const missingFields = validFields.filter(field => !providedFields.includes(field));
           
           // Count enabled options
           const enabledOptions = providedFields.filter(field => syncOptions[field] === true);
           
           // Estimate processing time based on enabled options
           let estimatedTime = 'เร็วมาก';
           if (syncOptions.syncImages) {
               estimatedTime = 'นาน';
           } else if (enabledOptions.length > 6) {
               estimatedTime = 'ปานกลาง';
           } else if (enabledOptions.length > 3) {
               estimatedTime = 'เร็ว';
           }
           
           // Check for potential conflicts
           const warnings = [];
           if (syncOptions.overwriteExisting && !syncOptions.preserveProductionLinks) {
               warnings.push('การเขียนทับข้อมูลโดยไม่เก็บการเชื่อมโยง Production อาจทำให้ข้อมูลสำคัญหายไป');
           }
           
           if (syncOptions.syncImages && enabledOptions.length === 1) {
               warnings.push('การซิงค์เฉพาะรูปภาพอาจใช้เวลานานมาก แนะนำให้เพิ่มตัวเลือกอื่นด้วย');
           }
           
           if (!syncOptions.syncStock && !syncOptions.syncPrices) {
               warnings.push('ไม่ได้เลือกซิงค์ข้อมูลสำคัญ (สต็อกและราคา) ข้อมูลอาจไม่เป็นปัจจุบัน');
           }
           
           res.json({
               success: true,
               validation: {
                   isValid: invalidFields.length === 0,
                   invalidFields,
                   missingFields,
                   enabledOptionsCount: enabledOptions.length,
                   estimatedTime,
                   warnings,
                   summary: {
                       totalOptions: validFields.length,
                       enabledOptions: enabledOptions.length,
                       disabledOptions: validFields.length - enabledOptions.length
                   }
               }
           });
       } catch (error) {
           logger.error('Error validating sync options:', error);
           res.status(500).json({
               success: false,
               error: 'Failed to validate sync options'
           });
       }
   });

   // GET /api/schedules/stats/summary - Get schedules statistics
   router.get('/stats/summary', async (req, res) => {
       try {
           const schedules = await schedulerService.getSchedules();
           
           const stats = {
               total: schedules.length,
               enabled: schedules.filter(s => s.enabled).length,
               disabled: schedules.filter(s => !s.enabled).length,
               byType: {
                   'sync-all': schedules.filter(s => s.type === 'sync-all').length,
                   'upload-all': schedules.filter(s => s.type === 'upload-all').length,
                   'sync-and-upload': schedules.filter(s => s.type === 'sync-and-upload').length
               },
               byStatus: {
                   success: schedules.filter(s => s.lastStatus === 'success').length,
                   failed: schedules.filter(s => s.lastStatus === 'failed').length,
                   running: schedules.filter(s => s.lastStatus === 'running').length,
                   never_run: schedules.filter(s => !s.lastStatus).length
               },
               withSyncOptions: schedules.filter(s => s.syncOptions).length,
               nextRunning: schedules.filter(s => s.enabled && s.nextRun).length,
               lastWeekExecutions: schedules.reduce((count, schedule) => {
                   if (schedule.lastRun) {
                       const weekAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
                       if (schedule.lastRun > weekAgo) {
                           return count + 1;
                       }
                   }
                   return count;
               }, 0)
           };
           
           // Find next scheduled run
           const activeSchedules = schedules.filter(s => s.enabled && s.nextRun);
           const nextSchedule = activeSchedules.length > 0 ? 
               activeSchedules.reduce((next, current) => 
                   (current.nextRun || 0) < (next.nextRun || Infinity) ? current : next
               ) : null;
           
           res.json({
               success: true,
               stats,
               nextSchedule: nextSchedule ? {
                   id: nextSchedule.id,
                   name: nextSchedule.name,
                   type: nextSchedule.type,
                   nextRun: nextSchedule.nextRun,
                   syncOptions: nextSchedule.syncOptions
               } : null
           });
       } catch (error) {
           logger.error('Error getting schedule statistics:', error);
           res.status(500).json({
               success: false,
               error: 'Failed to retrieve schedule statistics'
           });
       }
   });

   // POST /api/schedules/quick-create - Quick create schedule with preset
   router.post('/quick-create', async (req, res) => {
       try {
           const { preset, name, intervalValue, intervalType, enabled = true } = req.body;
           
           if (!preset || !name) {
               return res.status(400).json({
                   success: false,
                   error: 'Preset and name are required'
               });
           }
           
           // Get preset sync options
           const presets = {
               fullSync: {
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
               },
               quickSync: {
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
               },
               imageSync: {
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
               },
               essentialOnly: {
                   syncImages: false,
                   syncStock: true,
                   syncPrices: true,
                   syncDetails: false,
                   syncDescriptions: false,
                   syncCategories: true,
                   syncRelatedProducts: false,
                   syncCompatibleProducts: false,
                   syncVoodooPricing: true,
                   overwriteExisting: false,
                   preserveProductionLinks: true
               }
           };
           
           const syncOptions = presets[preset];
           if (!syncOptions) {
               return res.status(400).json({
                   success: false,
                   error: 'Invalid preset name',
                   availablePresets: Object.keys(presets)
               });
           }
           
           const scheduleData = {
               name,
               type: 'sync-and-upload',
               intervalType: intervalType || 'hours',
               intervalValue: intervalValue || 1,
               syncOptions,
               description: `Quick created with ${preset} preset`,
               enabled
           };
           
           const newSchedule = await schedulerService.createSchedule(scheduleData);
           
           res.status(201).json({
               success: true,
               message: 'Quick schedule created successfully',
               schedule: newSchedule,
               preset: preset,
               syncOptions: syncOptions,
               nextRun: schedulerService.getNextRunTime(newSchedule.id)
           });
       } catch (error) {
           logger.error('Error creating quick schedule:', error);
           res.status(400).json({
               success: false,
               error: 'Failed to create quick schedule',
               details: error.message
           });
       }
   });

   // GET /api/schedules/export/all - Export all schedules
   router.get('/export/all', async (req, res) => {
       try {
           const schedules = await schedulerService.getSchedules();
           
           const exportData = {
               exportDate: new Date().toISOString(),
               version: '1.0',
               totalSchedules: schedules.length,
               schedules: schedules.map(schedule => ({
                   ...schedule,
                   // Remove runtime data for clean export
                   nextRun: undefined,
                   lastRun: undefined,
                   lastStatus: undefined,
                   lastError: undefined
               }))
           };
           
           res.setHeader('Content-Type', 'application/json');
           res.setHeader('Content-Disposition', `attachment; filename="schedules_export_${Date.now()}.json"`);
           res.json(exportData);
       } catch (error) {
           logger.error('Error exporting schedules:', error);
           res.status(500).json({
               success: false,
               error: 'Failed to export schedules'
           });
       }
   });

   // POST /api/schedules/import - Import schedules
   router.post('/import', async (req, res) => {
       try {
           const { schedules, overwriteExisting = false } = req.body;
           
           if (!schedules || !Array.isArray(schedules)) {
               return res.status(400).json({
                   success: false,
                   error: 'Schedules array is required'
               });
           }
           
           const results = {
               imported: [],
               skipped: [],
               failed: []
           };
           
           for (const scheduleData of schedules) {
               try {
                   // Remove ID to create new schedule
                   const importData = { ...scheduleData };
                   delete importData.id;
                   
                   // Check if schedule with same name exists
                   const existingSchedules = await schedulerService.getSchedules();
                   const nameExists = existingSchedules.some(s => s.name === importData.name);
                   
                   if (nameExists && !overwriteExisting) {
                       results.skipped.push({
                           name: importData.name,
                           reason: 'Schedule with this name already exists'
                       });
                       continue;
                   }
                   
                   if (nameExists && overwriteExisting) {
                       // Update existing schedule
                       const existingSchedule = existingSchedules.find(s => s.name === importData.name);
                       await schedulerService.updateSchedule(existingSchedule.id, importData);
                       results.imported.push({
                           name: importData.name,
                           action: 'updated'
                       });
                   } else {
                       // Create new schedule
                       const newSchedule = await schedulerService.createSchedule(importData);
                       results.imported.push({
                           name: newSchedule.name,
                           id: newSchedule.id,
                           action: 'created'
                       });
                   }
               } catch (error) {
                   results.failed.push({
                       name: scheduleData.name || 'Unknown',
                       error: error.message
                   });
               }
           }
           
           res.json({
               success: true,
               message: 'Import completed',
               results,
               summary: {
                   total: schedules.length,
                   imported: results.imported.length,
                   skipped: results.skipped.length,
                   failed: results.failed.length
               }
           });
       } catch (error) {
           logger.error('Error importing schedules:', error);
           res.status(500).json({
               success: false,
               error: 'Failed to import schedules'
           });
       }
   });

   return router;
};