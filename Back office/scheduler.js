const schedule = require('node-schedule');
const fs = require('fs').promises;
const path = require('path');

class SchedulerService {
    constructor(logger, productScraper, productManager) {
        this.logger = logger;
        this.productScraper = productScraper;
        this.productManager = productManager;
        this.schedulesDir = path.join(__dirname, 'schedules');
        this.scheduleJobs = {};
        this.initialized = false;
    }

    async initialize() {
        try {
            await fs.mkdir(this.schedulesDir, { recursive: true });
            this.logger.info('Scheduler service directory initialized');
            
            // Load and activate existing schedules
            await this.loadSchedules();
            this.initialized = true;
            return true;
        } catch (error) {
            this.logger.error('Error initializing scheduler service:', error);
            throw error;
        }
    }

    async loadSchedules() {
        try {
            const files = await fs.readdir(this.schedulesDir);
            const scheduleFiles = files.filter(file => file.endsWith('.json'));
            
            for (const file of scheduleFiles) {
                try {
                    const content = await fs.readFile(
                        path.join(this.schedulesDir, file),
                        'utf8'
                    );
                    const scheduleData = JSON.parse(content);
                    
                    if (scheduleData.enabled) {
                        this.activateSchedule(scheduleData);
                    }
                } catch (error) {
                    this.logger.error(`Error loading schedule file ${file}:`, error);
                }
            }
            
            this.logger.info(`Loaded ${scheduleFiles.length} schedule configurations`);
        } catch (error) {
            this.logger.error('Error loading schedules:', error);
            throw error;
        }
    }

    activateSchedule(scheduleData) {
        try {
            if (this.scheduleJobs[scheduleData.id]) {
                this.logger.info(`Cancelling existing job for schedule ${scheduleData.id}`);
                this.scheduleJobs[scheduleData.id].cancel();
            }
            
            if (!scheduleData.enabled) {
                this.logger.info(`Schedule ${scheduleData.id} is disabled, not activating`);
                return false;
            }
            
            this.logger.info(`Activating schedule: ${scheduleData.name} (${scheduleData.id})`);
            
            // Create the job
            const job = schedule.scheduleJob(scheduleData.cronExpression, async () => {
                try {
                    this.logger.info(`Executing scheduled job: ${scheduleData.name} (${scheduleData.id})`);
                    
                    // Update last run time
                    scheduleData.lastRun = new Date().toISOString();
                    await this.saveSchedule(scheduleData);
                    
                    // Execute the job based on type
                    switch (scheduleData.type) {
                        case 'sync-all':
                            await this.executeSyncAll(scheduleData);
                            break;
                        case 'upload-all':
                            await this.executeUploadAll(scheduleData);
                            break;
                        case 'sync-and-upload':
                            await this.executeSyncAndUpload(scheduleData);
                            break;
                        default:
                            this.logger.error(`Unknown job type: ${scheduleData.type}`);
                    }
                    
                    // Update completion status
                    scheduleData.lastCompleted = new Date().toISOString();
                    scheduleData.lastStatus = 'success';
                    await this.saveSchedule(scheduleData);
                    
                } catch (error) {
                    this.logger.error(`Error executing scheduled job ${scheduleData.id}:`, error);
                    
                    // Update error status
                    scheduleData.lastStatus = 'failed';
                    scheduleData.lastError = error.message;
                    await this.saveSchedule(scheduleData);
                }
            });
            
            this.scheduleJobs[scheduleData.id] = job;
            return true;
        } catch (error) {
            this.logger.error(`Error activating schedule ${scheduleData.id}:`, error);
            return false;
        }
    }

    async executeSyncAll(scheduleData) {
        try {
            this.logger.info(`Executing sync-all job: ${scheduleData.name}`);
            
            // Emit event if socket.io is available
            if (global.io) {
                global.io.emit('schedule_run_started', {
                    id: scheduleData.id,
                    name: scheduleData.name,
                    type: 'sync-all'
                });
            }
            
            // Get all product URLs
            const products = await this.productScraper.getAllProducts();
            const urls = products
                .filter(product => product.url)
                .map(product => product.url);
            
            if (urls.length === 0) {
                this.logger.warn('No product URLs found for syncing');
                return { syncedCount: 0, failedCount: 0, totalUrls: 0 };
            }
            
            this.logger.info(`Starting sync for ${urls.length} products`);
            const result = await this.productScraper.scrapeUrls(urls);
            
            // Emit completion event
            if (global.io) {
                global.io.emit('schedule_run_completed', {
                    id: scheduleData.id,
                    name: scheduleData.name,
                    type: 'sync-all',
                    status: 'success',
                    result: {
                        syncedCount: result.summary.totalSuccess,
                        failedCount: result.summary.totalFailed,
                        totalUrls: urls.length
                    }
                });
            }
            
            return {
                syncedCount: result.summary.totalSuccess,
                failedCount: result.summary.totalFailed,
                totalUrls: urls.length
            };
        } catch (error) {
            // Emit error event
            if (global.io) {
                global.io.emit('schedule_run_completed', {
                    id: scheduleData.id,
                    name: scheduleData.name,
                    type: 'sync-all',
                    status: 'failed',
                    error: error.message
                });
            }
            throw error;
        }
    }

        


    async executeUploadAll(scheduleData) {
        try {
            this.logger.info(`Executing upload-all job: ${scheduleData.name}`);
            
            // Emit event if socket.io is available
            if (global.io) {
                global.io.emit('schedule_run_started', {
                    id: scheduleData.id,
                    name: scheduleData.name,
                    type: 'upload-all'
                });
            }
            
            // Define filter function to exclude files starting with product_scrape_report_
            const fileFilter = (filename) => !filename.startsWith('product_scrape_report_');
            
            // Pass the filter to uploadAllProducts
            const result = await this.productManager.uploadAllProducts(null, fileFilter);
            
            // Emit completion event
            if (global.io) {
                global.io.emit('schedule_run_completed', {
                    id: scheduleData.id,
                    name: scheduleData.name,
                    type: 'upload-all',
                    status: 'success',
                    result: {
                        uploadedCount: result.summary.succeeded,
                        failedCount: result.summary.failed,
                        totalFiles: result.summary.total
                    }
                });
            }
            
            return {
                uploadedCount: result.summary.succeeded,
                failedCount: result.summary.failed,
                totalFiles: result.summary.total
            };
        } catch (error) {
            // Emit error event
            if (global.io) {
                global.io.emit('schedule_run_completed', {
                    id: scheduleData.id,
                    name: scheduleData.name,
                    type: 'upload-all',
                    status: 'failed',
                    error: error.message
                });
            }
            throw error;
        }
    }

   async executeSyncAndUpload(scheduleData) {
        try {
            this.logger.info(`Executing sync-and-upload job: ${scheduleData.name}`);
            
            // Emit event if socket.io is available
            if (global.io) {
                global.io.emit('schedule_run_started', {
                    id: scheduleData.id,
                    name: scheduleData.name,
                    type: 'sync-and-upload',
                    syncOptions: scheduleData.syncOptions
                });
            }
            
            // First, sync all products
            const products = await this.productScraper.getAllProducts();
            const urls = products
                .filter(product => product.url)
                .map(product => product.url);
            
            if (urls.length === 0) {
                this.logger.warn('No product URLs found for syncing');
                return { syncedCount: 0, uploadedCount: 0, totalUrls: 0 };
            }
            
            this.logger.info(`Starting sync for ${urls.length} products with options:`, scheduleData.syncOptions);
            
            // *** ใช้ sync options จาก schedule data ***
            const syncResult = scheduleData.syncOptions ? 
                await this.productScraper.scrapeUrls(urls, scheduleData.syncOptions) :
                await this.productScraper.scrapeUrls(urls);
            
            // Then, upload all products (excluding reports)
            this.logger.info('Starting upload after sync completion');
            const fileFilter = (filename) => !filename.startsWith('product_scrape_report_');
            const uploadResult = await this.productManager.uploadAllProducts(null, fileFilter);
            
            const result = {
                syncedCount: syncResult.summary.totalSuccess,
                syncFailedCount: syncResult.summary.totalFailed,
                totalUrls: urls.length,
                uploadedCount: uploadResult.summary.succeeded,
                uploadFailedCount: uploadResult.summary.failed,
                totalUploads: uploadResult.summary.total,
                syncOptionsUsed: syncResult.syncOptions
            };
            
            // Emit completion event
            if (global.io) {
                global.io.emit('schedule_run_completed', {
                    id: scheduleData.id,
                    name: scheduleData.name,
                    type: 'sync-and-upload',
                    status: 'success',
                    syncOptions: scheduleData.syncOptions,
                    result: result
                });
            }
            
            return result;
        } catch (error) {
            // Emit error event
            if (global.io) {
                global.io.emit('schedule_run_completed', {
                    id: scheduleData.id,
                    name: scheduleData.name,
                    type: 'sync-and-upload',
                    status: 'failed',
                    error: error.message
                });
            }
            throw error;
        }
    }

     async createSchedule(scheduleData) {
        try {
            if (!scheduleData.name || !scheduleData.type) {
                throw new Error('Missing required schedule data: name or type');
            }
            
            // Validate type
            if (!['sync-all', 'upload-all', 'sync-and-upload'].includes(scheduleData.type)) {
                throw new Error(`Invalid schedule type: ${scheduleData.type}`);
            }
            
            // Handle interval settings
            let cronExpression;
            
            if (scheduleData.intervalType && scheduleData.intervalValue) {
                // Generate cron expression based on interval type
                switch (scheduleData.intervalType) {
                    case 'minutes':
                        if (scheduleData.intervalValue < 1 || scheduleData.intervalValue > 59) {
                            throw new Error('Minute intervals must be between 1 and 59');
                        }
                        cronExpression = `*/${scheduleData.intervalValue} * * * *`;
                        break;
                    case 'hours':
                        if (scheduleData.intervalValue < 1 || scheduleData.intervalValue > 23) {
                            throw new Error('Hour intervals must be between 1 and 23');
                        }
                        cronExpression = `0 */${scheduleData.intervalValue} * * *`;
                        break;
                    default:
                        throw new Error(`Invalid interval type: ${scheduleData.intervalType}`);
                }
            } else if (scheduleData.cronExpression) {
                // Use provided cron expression
                cronExpression = scheduleData.cronExpression;
            } else {
                // Default to every hour if no interval provided
                cronExpression = '0 * * * *';
                this.logger.warn(`No interval or cron expression provided, defaulting to hourly (0 * * * *)`);
            }
            
            // Validate cron expression
            try {
                const testJob = schedule.scheduleJob(cronExpression, () => {});
                if (testJob) {
                    testJob.cancel(); // Clean up test job
                } else {
                    throw new Error('Invalid cron expression: Failed to create test job');
                }
            } catch (error) {
                throw new Error(`Invalid cron expression: ${error.message}`);
            }
            
            // *** Validate sync options ***
            let syncOptions = null;
            if (scheduleData.syncOptions && typeof scheduleData.syncOptions === 'object') {
                // Validate sync options structure
                const validSyncFields = [
                    'syncImages', 'syncStock', 'syncPrices', 'syncDetails',
                    'syncDescriptions', 'syncCategories', 'syncRelatedProducts',
                    'syncCompatibleProducts', 'syncVoodooPricing', 'overwriteExisting',
                    'preserveProductionLinks'
                ];
                
                syncOptions = {};
                for (const field of validSyncFields) {
                    if (scheduleData.syncOptions.hasOwnProperty(field)) {
                        syncOptions[field] = Boolean(scheduleData.syncOptions[field]);
                    }
                }
                
                this.logger.info('Validated sync options for schedule:', syncOptions);
            }
            
            // Create a new schedule object
            const newSchedule = {
                id: `schedule_${Date.now()}`,
                name: scheduleData.name,
                type: scheduleData.type,
                cronExpression: cronExpression,
                intervalType: scheduleData.intervalType || null,
                intervalValue: scheduleData.intervalValue || null,
                syncOptions: syncOptions, // *** เพิ่ม sync options ***
                description: scheduleData.description || '',
                enabled: scheduleData.enabled !== undefined ? scheduleData.enabled : false,
                created: new Date().toISOString(),
                lastModified: new Date().toISOString(),
                lastRun: null,
                lastCompleted: null,
                lastStatus: null,
                lastError: null
            };
            
            // Save the schedule
            await this.saveSchedule(newSchedule);
            
            // Activate if enabled
            if (newSchedule.enabled) {
                this.activateSchedule(newSchedule);
            }
            
            return newSchedule;
        } catch (error) {
            this.logger.error('Error creating schedule:', error);
            throw error;
        }
    }

    async saveSchedule(scheduleData) {
        try {
            scheduleData.lastModified = new Date().toISOString();
            
            const filePath = path.join(this.schedulesDir, `${scheduleData.id}.json`);
            
            await fs.writeFile(
                filePath,
                JSON.stringify(scheduleData, null, 2),
                'utf8'
            );
            
            this.logger.info(`Saved schedule: ${scheduleData.name} (${scheduleData.id})`);
            return true;
        } catch (error) {
            this.logger.error(`Error saving schedule ${scheduleData.id}:`, error);
            throw error;
        }
    }

    async getSchedules() {
        try {
            const files = await fs.readdir(this.schedulesDir);
            const schedules = [];
            
            for (const file of files) {
                if (file.endsWith('.json')) {
                    try {
                        const content = await fs.readFile(
                            path.join(this.schedulesDir, file),
                            'utf8'
                        );
                        schedules.push(JSON.parse(content));
                    } catch (error) {
                        this.logger.error(`Error reading schedule file ${file}:`, error);
                    }
                }
            }
            
            return schedules.sort((a, b) => new Date(b.created) - new Date(a.created));
        } catch (error) {
            this.logger.error('Error getting schedules:', error);
            throw error;
        }
    }

    async getSchedule(id) {
        try {
            const filePath = path.join(this.schedulesDir, `${id}.json`);
            
            const content = await fs.readFile(filePath, 'utf8');
            return JSON.parse(content);
        } catch (error) {
            this.logger.error(`Error getting schedule ${id}:`, error);
            throw error;
        }
    }

    async updateSchedule(id, updates) {
        try {
            const schedule = await this.getSchedule(id);
            
            if (!schedule) {
                throw new Error(`Schedule with ID ${id} not found`);
            }
            
            // Handle interval settings updates
            let cronExpression = schedule.cronExpression;
            
            if (updates.intervalType && updates.intervalValue) {
                // Generate new cron expression based on interval type
                switch (updates.intervalType) {
                    case 'minutes':
                        if (updates.intervalValue < 1 || updates.intervalValue > 59) {
                            throw new Error('Minute intervals must be between 1 and 59');
                        }
                        cronExpression = `*/${updates.intervalValue} * * * *`;
                        break;
                    case 'hours':
                        if (updates.intervalValue < 1 || updates.intervalValue > 23) {
                            throw new Error('Hour intervals must be between 1 and 23');
                        }
                        cronExpression = `0 */${updates.intervalValue} * * *`;
                        break;
                    default:
                        throw new Error(`Invalid interval type: ${updates.intervalType}`);
                }
                
                // Add cron expression to updates
                updates.cronExpression = cronExpression;
            }
            
            // Validate cron expression if provided
            if (updates.cronExpression) {
                try {
                    schedule.scheduleJob(updates.cronExpression, () => {});
                } catch (error) {
                    throw new Error(`Invalid cron expression: ${error.message}`);
                }
            }
            
            // Update schedule properties
            const updatedSchedule = {
                ...schedule,
                ...updates,
                lastModified: new Date().toISOString()
            };
            
            // Save updated schedule
            await this.saveSchedule(updatedSchedule);
            
            // If enabled status or cron expression changed, update the job
            if (
                updates.hasOwnProperty('enabled') || 
                updates.hasOwnProperty('cronExpression')
            ) {
                if (this.scheduleJobs[id]) {
                    this.scheduleJobs[id].cancel();
                }
                
                if (updatedSchedule.enabled) {
                    this.activateSchedule(updatedSchedule);
                }
            }
            
            return updatedSchedule;
        } catch (error) {
            this.logger.error(`Error updating schedule ${id}:`, error);
            throw error;
        }
    }

    async deleteSchedule(id) {
        try {
            const filePath = path.join(this.schedulesDir, `${id}.json`);
            
            // Cancel any active job
            if (this.scheduleJobs[id]) {
                this.scheduleJobs[id].cancel();
                delete this.scheduleJobs[id];
            }
            
            // Delete the file
            await fs.unlink(filePath);
            
            this.logger.info(`Deleted schedule: ${id}`);
            return true;
        } catch (error) {
            this.logger.error(`Error deleting schedule ${id}:`, error);
            throw error;
        }
    }

    async runScheduleNow(id) {
        try {
            const schedule = await this.getSchedule(id);
            
            if (!schedule) {
                throw new Error(`Schedule with ID ${id} not found`);
            }
            
            this.logger.info(`Manually running schedule: ${schedule.name} (${id})`);
            
            // Update last run time
            schedule.lastRun = new Date().toISOString();
            await this.saveSchedule(schedule);
            
            // Execute based on type
            let result;
            switch (schedule.type) {
                case 'sync-all':
                    result = await this.executeSyncAll(schedule);
                    break;
                case 'upload-all':
                    result = await this.executeUploadAll(schedule);
                    break;
                case 'sync-and-upload':
                    result = await this.executeSyncAndUpload(schedule);
                    break;
                default:
                    throw new Error(`Unknown job type: ${schedule.type}`);
            }
            
            // Update completion status
            schedule.lastCompleted = new Date().toISOString();
            schedule.lastStatus = 'success';
            await this.saveSchedule(schedule);
            
            return {
                success: true,
                schedule: schedule,
                result: result
            };
        } catch (error) {
            this.logger.error(`Error running schedule ${id}:`, error);
            
            try {
                // Try to update the schedule with the error
                const schedule = await this.getSchedule(id);
                schedule.lastStatus = 'failed';
                schedule.lastError = error.message;
                await this.saveSchedule(schedule);
            } catch (saveError) {
                this.logger.error(`Error updating schedule status for ${id}:`, saveError);
            }
            
            throw error;
        }
    }

    getNextRunTime(id) {
        if (!this.scheduleJobs[id]) {
            return null;
        }
        
        return this.scheduleJobs[id].nextInvocation();
    }
}

module.exports = SchedulerService;