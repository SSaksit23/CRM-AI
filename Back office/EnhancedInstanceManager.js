// EnhancedInstanceManager.js
const { spawn } = require('child_process');
const fs = require('fs').promises;
const path = require('path');
const portfinder = require('portfinder');

class EnhancedInstanceManager {
    constructor() {
        this.instances = new Map();
        this.basePort = 4000;
        this.setupGracefulShutdown();
        this.createUserInstancesDir();
        
        // รายการ environment variables ที่ต้อง share ไปทุก instance
        this.sharedEnvVars = [
            'PINECONE_API_KEY',
            'PINECONE_API_KEY_RAG',
            'GOOGLE_AI_API_KEY',
            'GEMINI_API_KEY',
            'GEMINI_API_KEY_RAG',
            'OPENAI_API_KEY',
            'OPENAI_API_KEY_RAG',
            'LINE_CHANNEL_ACCESS_TOKEN',
            'LINE_CHANNEL_SECRET',
            'DATABASE_URL',
            'MONGODB_URI',
            'JWT_SECRET',
            'ANTHROPIC_API_KEY',
            'HUGGINGFACE_API_KEY',
            'TOGETHER_API_KEY'
        ];
        
        // Validate environment variables on startup
        this.validateEnvironmentVariables();
    }

    async validateEnvironmentVariables() {
        console.log('Validating environment variables...');
        
        const missing = [];
        const present = [];
        
        for (const envVar of this.sharedEnvVars) {
            if (process.env[envVar]) {
                present.push(envVar);
            } else {
                missing.push(envVar);
            }
        }
        
        console.log(`Present environment variables: ${present.join(', ')}`);
        
        if (missing.length > 0) {
            console.warn(`Missing environment variables: ${missing.join(', ')}`);
            console.warn(`This may cause errors when creating instances`);
            
            // Check if .env file exists in main directory
            const envPath = path.join(__dirname, '.env');
            try {
                await fs.access(envPath);
                console.log(`Main .env file exists at: ${envPath}`);
                console.log(`Consider checking if all required variables are defined in .env`);
            } catch (error) {
                console.warn(`Main .env file not found at: ${envPath}`);
                console.warn(`Consider creating a .env file with all required API keys`);
            }
        }
        
        return { present, missing };
    }

    async createInstance(userId, options = {}) {
        try {
            // ตรวจสอบว่า instance มีอยู่แล้วหรือไม่
            if (this.instances.has(userId)) {
                const existing = this.instances.get(userId);
                if (existing.status === 'running') {
                    console.log(`Instance for ${userId} already running on port ${existing.port}`);
                    return {
                        userId,
                        port: existing.port,
                        status: 'already_running',
                        instancePath: path.join(__dirname, 'user_instances', userId)
                    };
                }
            }

            // หา port ที่ใช้ได้
            const port = await portfinder.getPortPromise({
                port: this.basePort,
                stopPort: this.basePort + 1000
            });

            console.log(`Found available port: ${port} for user ${userId}`);

            // สร้าง complete isolated instance
            await this.createCompleteInstance(userId);

            // เริ่ม instance process
            const instanceProcess = await this.startInstanceProcess(userId, port);
            
            // สร้าง instancePath
            const instancePath = path.join(__dirname, 'user_instances', userId);
            
            // เก็บข้อมูล instance
            this.instances.set(userId, {
                port,
                process: instanceProcess,
                status: 'running',
                startTime: new Date(),
                userId,
                instancePath
            });

            console.log(`Instance created for user ${userId} on port ${port}`);
            
            return {
                userId,
                port,
                status: 'created',
                instancePath,
                accessUrl: `http://localhost:3001/${userId}/`
            };

        } catch (error) {
            console.error(`Failed to create instance for ${userId}:`, error);
            throw error;
        }
    }

    async createCompleteInstance(userId) {
        const instancePath = path.join(__dirname, 'user_instances', userId);
        console.log(`Creating complete instance for user: ${userId}`);
        console.log(`Instance path: ${instancePath}`);

        try {
            // 1. สร้าง directory
            await fs.mkdir(instancePath, { recursive: true });

            // 2. Copy โปรเจ็กต์ทั้งหมด
            await this.copyProjectFiles(instancePath, userId);

            // 3. สร้าง .env file สำหรับ instance
            await this.createInstanceEnvFile(instancePath, userId);

            // 4. สร้าง user-specific config
            await this.createUserConfig(userId, instancePath);

            // 5. ติดตั้ง dependencies (ถ้าจำเป็น)
            await this.installDependencies(instancePath);

            console.log(`Complete instance created for user ${userId}`);

        } catch (error) {
            console.error(`Failed to create complete instance for ${userId}:`, error);
            throw error;
        }
    }

    async copyProjectFiles(instancePath, userId) {
        console.log(`Copying complete project to: ${instancePath}`);
        
        const excludeItems = [
            'node_modules',
            '.git',
            '.gitignore',
            'user_instances',
            'main-server.js',
            'InstanceManager.js',
            'EnhancedInstanceManager.js',
            '.env.local',
            '*.log',
            'logs/*.log',
            'temp_images',
            '.DS_Store',
            'Thumbs.db',
            '*.tmp',
            '*.temp'
        ];

        try {
            const items = await fs.readdir(__dirname);
            
            for (const item of items) {
                const shouldExclude = excludeItems.some(excludePattern => {
                    if (excludePattern.includes('*')) {
                        return item.match(excludePattern.replace('*', '.*'));
                    }
                    return item === excludePattern;
                });

                if (shouldExclude) {
                    console.log(`Skipping: ${item}`);
                    continue;
                }

                const sourcePath = path.join(__dirname, item);
                const targetPath = path.join(instancePath, item);
                
                await this.copyRecursive(sourcePath, targetPath);
                console.log(`Copied: ${item}`);
            }

            console.log(`Project copied successfully for user ${userId}`);
        } catch (error) {
            console.error(`Error copying project files:`, error);
            throw error;
        }
    }

    async copyRecursive(source, target) {
        const stats = await fs.stat(source);
        
        if (stats.isDirectory()) {
            await fs.mkdir(target, { recursive: true });
            const items = await fs.readdir(source);
            
            for (const item of items) {
                await this.copyRecursive(
                    path.join(source, item),
                    path.join(target, item)
                );
            }
        } else {
            await fs.copyFile(source, target);
        }
    }

    async createInstanceEnvFile(instancePath, userId) {
        console.log(`Creating .env file for user: ${userId}`);
        
        const envContent = [
            `# Environment variables for user: ${userId}`,
            `USER_ID=${userId}`,
            `USER_DATA_DIR=${instancePath}`,
            `NODE_ENV=development`,
            ``,
            `# Shared API Keys`,
        ];

        // เพิ่ม shared environment variables with validation
        for (const envVar of this.sharedEnvVars) {
            const value = process.env[envVar];
            if (value) {
                envContent.push(`${envVar}=${value}`);
                console.log(`Added ${envVar} to instance env`);
            } else {
                console.warn(`Missing ${envVar} in main process environment`);
                envContent.push(`# ${envVar}=`);
            }
        }

        // เพิ่ม user-specific variables
        envContent.push('');
        envContent.push('# User-specific settings');
        envContent.push(`INSTANCE_NAME=${userId}_instance`);
        envContent.push(`LOG_PREFIX=[${userId}]`);

        const envFilePath = path.join(instancePath, '.env');
        await fs.writeFile(envFilePath, envContent.join('\n'));
        
        console.log(`.env file created for user ${userId} at: ${envFilePath}`);
        
        // Verify the .env file was created correctly
        try {
            const envFileContent = await fs.readFile(envFilePath, 'utf8');
            console.log(`.env file preview (first 200 chars):`);
            console.log(envFileContent.substring(0, 200));
        } catch (error) {
            console.error(`Could not read created .env file:`, error);
        }
    }

    async createUserConfig(userId, instancePath) {
        console.log(`Creating user-specific config for ${userId}`);
        
        const configDir = path.join(instancePath, 'config');
        await fs.mkdir(configDir, { recursive: true });

        const config = {
            userId: userId,
            instancePath: instancePath,
            createdAt: new Date().toISOString(),
            settings: {
                aiEnabled: true,
                maxFileSize: '50mb',
                allowedFormats: ['jpg', 'png', 'pdf', 'doc', 'docx'],
                language: 'th',
                features: {
                    chat: true,
                    imageProcessing: true,
                    productManagement: true,
                    ragSystem: true
                }
            },
            paths: {
                data: path.join(instancePath, 'data'),
                uploads: path.join(instancePath, 'uploads'),
                logs: path.join(instancePath, 'logs'),
                tempImages: path.join(instancePath, 'temp_images')
            }
        };

        const configPath = path.join(configDir, 'user-config.json');
        await fs.writeFile(configPath, JSON.stringify(config, null, 2));
        
        console.log(`Config created for user ${userId}`);
    }

    async installDependencies(instancePath) {
        console.log(`Installing dependencies in ${instancePath}...`);
        
        return new Promise((resolve, reject) => {
            const installProcess = spawn('npm', ['install', '--production'], {
                cwd: instancePath,
                stdio: ['ignore', 'pipe', 'pipe']
            });

            let hasOutput = false;

            installProcess.stdout.on('data', (data) => {
                hasOutput = true;
                const output = data.toString().trim();
                if (output) {
                    console.log(`[NPM] ${output}`);
                }
            });

            installProcess.stderr.on('data', (data) => {
                hasOutput = true;
                const error = data.toString().trim();
                if (error && !error.includes('WARN')) {
                    console.log(`[NPM ERROR] ${error}`);
                }
            });

            installProcess.on('exit', (code) => {
                if (code === 0) {
                    console.log(`Dependencies installed successfully`);
                    resolve();
                } else {
                    console.warn(`npm install completed with code ${code}, continuing...`);
                    resolve();
                }
            });

            installProcess.on('error', (error) => {
                console.warn(`NPM install error (continuing anyway):`, error.message);
                resolve();
            });

            // Set a timeout for npm install
            setTimeout(() => {
                if (!hasOutput) {
                    console.warn(`NPM install taking too long, killing process and continuing...`);
                    installProcess.kill('SIGTERM');
                    resolve();
                }
            }, 120000);
        });
    }

    async startInstanceProcess(userId, port) {
        console.log(`Starting user instance: ${userId} on port ${port}`);
        
        return new Promise((resolve, reject) => {
            const instancePath = path.join(__dirname, 'user_instances', userId);
            
            // สร้าง comprehensive environment variables สำหรับ instance
            const env = {
                ...process.env,
                PORT: port,
                USER_ID: userId,
                USER_DATA_DIR: instancePath,
                NODE_ENV: 'development'
            };

            // Explicitly add shared environment variables
            for (const envVar of this.sharedEnvVars) {
                if (process.env[envVar]) {
                    env[envVar] = process.env[envVar];
                    console.log(`Passing ${envVar} to instance ${userId}`);
                } else {
                    console.warn(`${envVar} not found in main environment for instance ${userId}`);
                }
            }

            console.log(`Starting process for ${userId} with ${Object.keys(env).length} environment variables`);

            // เริ่ม child process ในไดเรกทอรี instance
            const childProcess = spawn('node', ['index.js'], {
                cwd: instancePath,
                env,
                stdio: ['ignore', 'pipe', 'pipe']
            });

            let startupTimer = null;
            let hasResolved = false;

            // Handle process output
            childProcess.stdout.on('data', (data) => {
                const output = data.toString().trim();
                console.log(`[USER${userId}:${port}] ${output}`);
                
                // ตรวจสอบว่า server เริ่มต้นแล้ว
                if ((output.includes('listening') || 
                     output.includes('Server running') || 
                     output.includes('started') ||
                     output.includes('running on port') ||
                     output.includes('running on http://localhost')) && !hasResolved) {
                    if (startupTimer) {
                        clearTimeout(startupTimer);
                        startupTimer = null;
                    }
                    hasResolved = true;
                    console.log(`Instance ${userId} started successfully on port ${port}`);
                    resolve(childProcess);
                }
            });

            childProcess.stderr.on('data', (data) => {
                const error = data.toString().trim();
                console.error(`[ERROR${userId}:${port}] ${error}`);
                
                // Check for critical errors that should cause rejection
                if ((error.includes('Cannot find module') || 
                     error.includes('EADDRINUSE')) && !hasResolved) {
                    
                    if (error.includes('EADDRINUSE')) {
                        hasResolved = true;
                        reject(new Error(`Port ${port} is already in use`));
                    } else if (error.includes('Cannot find module')) {
                        hasResolved = true;
                        reject(new Error(`Missing dependencies: ${error}`));
                    }
                } else if (error.includes('PineconeArgumentError')) {
                    console.warn(`Pinecone error for ${userId}, but continuing startup...`);
                }
            });

            childProcess.on('error', (error) => {
                console.error(`[PROCESS_ERROR${userId}:${port}] Process error:`, error);
                if (!hasResolved) {
                    hasResolved = true;
                    reject(error);
                }
            });

            childProcess.on('exit', (code, signal) => {
                console.log(`[EXIT${userId}:${port}] Process exited: code=${code}, signal=${signal}`);
                if (this.instances.has(userId)) {
                    this.instances.get(userId).status = 'stopped';
                }
                
                if (!hasResolved && code !== 0) {
                    hasResolved = true;
                    reject(new Error(`Process exited with code ${code} during startup`));
                }
            });

            // รอให้ server เริ่มต้น (timeout 30 วินาที)
            startupTimer = setTimeout(() => {
                if (!hasResolved) {
                    console.log(`Instance startup timeout for ${userId}, assuming ready`);
                    hasResolved = true;
                    resolve(childProcess);
                }
            }, 30000);
        });
    }

    async removeInstance(userId) {
        const instance = this.instances.get(userId);
        
        if (!instance) {
            throw new Error(`Instance not found for user ${userId}`);
        }

        try {
            console.log(`Removing instance for ${userId}`);
            
            if (instance.process && !instance.process.killed) {
                instance.process.kill('SIGTERM');
                
                setTimeout(() => {
                    if (!instance.process.killed) {
                        instance.process.kill('SIGKILL');
                    }
                }, 5000);
            }

            this.instances.delete(userId);
            console.log(`Instance removed for user ${userId}`);
            
        } catch (error) {
            console.error(`Failed to remove instance for ${userId}:`, error);
            throw error;
        }
    }

    async removeCompleteInstance(userId) {
        console.log(`Removing complete instance for ${userId}`);
        
        const instance = this.instances.get(userId);
        
        if (instance) {
            // Kill process
            if (instance.process && !instance.process.killed) {
                instance.process.kill('SIGTERM');
                
                setTimeout(() => {
                    if (!instance.process.killed) {
                        instance.process.kill('SIGKILL');
                    }
                }, 3000);
            }
        }

        // ลบ instance directory
        const instancePath = path.join(__dirname, 'user_instances', userId);
        try {
            await fs.rm(instancePath, { recursive: true, force: true });
            console.log(`Instance directory removed: ${instancePath}`);
        } catch (error) {
            console.warn(`Could not remove directory: ${error.message}`);
        }

        // ลบจาก map
        this.instances.delete(userId);
        
        console.log(`Complete instance removed for ${userId}`);
    }

    async restartInstance(userId) {
        console.log(`Restarting instance for ${userId}`);
        
        const instance = this.instances.get(userId);
        if (!instance) {
            throw new Error(`Instance not found for user ${userId}`);
        }

        // Kill existing process
        if (instance.process && !instance.process.killed) {
            instance.process.kill('SIGTERM');
        }

        // รอสักครู่
        await new Promise(resolve => setTimeout(resolve, 2000));

        try {
            // เริ่มใหม่
            const newProcess = await this.startInstanceProcess(userId, instance.port);
            
            // Update instance data
            instance.process = newProcess;
            instance.status = 'running';
            instance.lastRestart = new Date();
            
            console.log(`Instance restarted for ${userId}`);
        } catch (error) {
            instance.status = 'failed';
            throw error;
        }
    }

    async checkInstanceHealth(userId) {
        const instance = this.instances.get(userId);
        
        if (!instance) {
            return {
                userId,
                status: 'not_found',
                healthy: false
            };
        }

        const isProcessAlive = instance.process && !instance.process.killed;
        
        return {
            userId,
            status: instance.status,
            healthy: isProcessAlive && instance.status === 'running',
            port: instance.port,
            startTime: instance.startTime,
            uptime: Date.now() - instance.startTime.getTime(),
            processAlive: isProcessAlive
        };
    }

    getInstancePort(userId) {
        const instance = this.instances.get(userId);
        return instance && instance.status === 'running' ? instance.port : null;
    }

    getInstanceInfo(userId) {
        const instance = this.instances.get(userId);
        if (!instance) return null;

        return {
            userId,
            port: instance.port,
            status: instance.status,
            startTime: instance.startTime,
            instancePath: instance.instancePath || path.join(__dirname, 'user_instances', userId),
            uptime: Date.now() - instance.startTime.getTime(),
            processAlive: instance.process && !instance.process.killed
        };
    }

    getActiveInstances() {
        const active = {};
        this.instances.forEach((instance, userId) => {
            active[userId] = {
                port: instance.port,
                status: instance.status,
                startTime: instance.startTime,
                uptime: Date.now() - instance.startTime.getTime()
            };
        });
        return active;
    }

    getTotalInstances() {
        return this.instances.size;
    }

    getRunningInstancesCount() {
        return Array.from(this.instances.values())
            .filter(instance => instance.status === 'running').length;
    }

    getStoppedInstancesCount() {
        return Array.from(this.instances.values())
            .filter(instance => instance.status === 'stopped').length;
    }

    async createUserInstancesDir() {
        const dir = path.join(__dirname, 'user_instances');
        try {
            await fs.mkdir(dir, { recursive: true });
            console.log(`Instances directory ready: ${dir}`);
        } catch (error) {
            console.error('Could not create user_instances directory:', error);
        }
    }

    setupGracefulShutdown() {
        const shutdown = () => {
            console.log('\nShutting down all instances...');
            
            const shutdownPromises = Array.from(this.instances.keys()).map(userId => 
                this.removeInstance(userId).catch(console.error)
            );
            
            Promise.all(shutdownPromises).then(() => {
                console.log('All instances shut down');
                process.exit(0);
            });
        };

        process.on('SIGINT', shutdown);
        process.on('SIGTERM', shutdown);
        process.on('SIGUSR2', shutdown);
    }
}

module.exports = EnhancedInstanceManager;