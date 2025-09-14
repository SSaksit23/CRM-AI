// main-server.js
require('dotenv').config();

const express = require('express');
const { createProxyMiddleware } = require('http-proxy-middleware');
const EnhancedInstanceManager = require('./EnhancedInstanceManager');
const path = require('path');

console.log('Environment check:');
console.log('PINECONE_API_KEY:', process.env.PINECONE_API_KEY ? 'SET' : 'NOT SET');
console.log('GEMINI_API_KEY:', process.env.GEMINI_API_KEY ? 'SET' : 'NOT SET');
console.log('OPENAI_API_KEY:', process.env.OPENAI_API_KEY ? 'SET' : 'NOT SET');

class MainServer {
   constructor() {
       this.app = express();
       this.instanceManager = new EnhancedInstanceManager();
       this.setupMiddleware();
       this.setupRoutes();
       this.checkProjectStructure();
   }

   async checkProjectStructure() {
       console.log('Checking project structure...');
       console.log(`Project root: ${__dirname}`);
       
       // ตรวจสอบไฟล์สำคัญ
       const fs = require('fs');
       const importantFiles = ['package.json', 'index.js', 'emailtemplate.js'];
       
       for (const file of importantFiles) {
           if (fs.existsSync(path.join(__dirname, file))) {
               console.log(`Found: ${file}`);
           } else {
               console.log(`Missing: ${file}`);
           }
       }
   }

   setupMiddleware() {
       this.app.use(express.json({ limit: '50mb' }));
       this.app.use(express.urlencoded({ extended: true, limit: '50mb' }));
       
       // CORS middleware
       this.app.use((req, res, next) => {
           res.header('Access-Control-Allow-Origin', '*');
           res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
           res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
           if (req.method === 'OPTIONS') {
               res.sendStatus(200);
           } else {
               next();
           }
       });

       // Logging middleware
       this.app.use((req, res, next) => {
           console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
           next();
       });
   }

   setupRoutes() {
       // Route หน้าแรก - แสดงข้อมูลระบบ
       this.app.get('/', (req, res) => {
           res.json({
               message: 'Multi-User AI Assistant System',
               version: '2.0.0',
               system: 'Complete File Copy per User',
               endpoints: {
                   'POST /create-instance/:userId': 'Create complete instance for user',
                   'GET /instances': 'List all active instances',
                   'GET /instance-info/:userId': 'Get specific instance info',
                   'DELETE /remove-instance/:userId': 'Remove instance and files',
                   'POST /restart-instance/:userId': 'Restart specific instance',
                   'GET /:userId/*': 'Access user instance (proxy)'
               },
               activeInstances: this.instanceManager.getActiveInstances(),
               usage: {
                   step1: 'Create instance: POST /create-instance/myuser',
                   step2: 'Access instance: GET /myuser/',
                   step3: 'Use services: GET /myuser/ai/chat'
               },
               stats: {
                   totalInstances: this.instanceManager.getTotalInstances(),
                   runningInstances: this.instanceManager.getRunningInstancesCount()
               }
           });
       });

       // สร้าง instance ใหม่
       this.app.post('/create-instance/:userId', async (req, res) => {
           try {
               const { userId } = req.params;
               const options = req.body || {};
               
               console.log(`Creating complete instance for user: ${userId}`);
               
               const result = await this.instanceManager.createInstance(userId, options);
               
               res.json({
                   success: true,
                   message: `Complete instance created for user ${userId}`,
                   data: result,
                   accessUrl: `http://localhost:3001/${userId}/`,
                   instancePath: result.instancePath,
                   port: result.port
               });
               
           } catch (error) {
               console.error('Error creating instance:', error);
               res.status(500).json({
                   success: false,
                   message: error.message,
                   stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
               });
           }
       });

       // ข้อมูล instance
       this.app.get('/instance-info/:userId', (req, res) => {
           const { userId } = req.params;
           const info = this.instanceManager.getInstanceInfo(userId);
           
           if (!info) {
               return res.status(404).json({
                   success: false,
                   message: `Instance not found for user ${userId}`
               });
           }
           
           res.json({
               success: true,
               data: info
           });
       });

       // รายการ instances
       this.app.get('/instances', (req, res) => {
           res.json({
               success: true,
               instances: this.instanceManager.getActiveInstances(),
               stats: {
                   total: this.instanceManager.getTotalInstances(),
                   running: this.instanceManager.getRunningInstancesCount(),
                   stopped: this.instanceManager.getStoppedInstancesCount()
               }
           });
       });

       // Restart instance
       this.app.post('/restart-instance/:userId', async (req, res) => {
           try {
               const { userId } = req.params;
               await this.instanceManager.restartInstance(userId);
               
               res.json({
                   success: true,
                   message: `Instance restarted for user ${userId}`
               });
           } catch (error) {
               res.status(500).json({
                   success: false,
                   message: error.message
               });
           }
       });

       // ลบ instance
       this.app.delete('/remove-instance/:userId', async (req, res) => {
           try {
               const { userId } = req.params;
               await this.instanceManager.removeCompleteInstance(userId);
               
               res.json({
                   success: true,
                   message: `Instance and all files removed for user ${userId}`
               });
           } catch (error) {
               res.status(500).json({
                   success: false,
                   message: error.message
               });
           }
       });

       // Health check สำหรับ instance
       this.app.get('/health/:userId', async (req, res) => {
           const { userId } = req.params;
           const health = await this.instanceManager.checkInstanceHealth(userId);
           
           res.json(health);
       });

       // Environment validation route
       this.app.get('/check-environment', async (req, res) => {
           try {
               const validation = await this.instanceManager.validateEnvironmentVariables();
               
               res.json({
                   success: true,
                   environment: validation,
                   recommendation: validation.missing.length > 0 
                       ? 'Some environment variables are missing. Instances may not work properly.'
                       : 'All environment variables are present.'
               });
           } catch (error) {
               res.status(500).json({
                   success: false,
                   error: error.message
               });
           }
       });

       // Proxy middleware สำหรับ user instances
       this.app.use('/:userId', (req, res, next) => {
           const { userId } = req.params;
           const instancePort = this.instanceManager.getInstancePort(userId);
           
           if (!instancePort) {
               return res.status(404).json({
                   error: `Instance not found for user ${userId}`,
                   suggestion: `Create instance first: POST /create-instance/${userId}`,
                   createUrl: `http://localhost:3001/create-instance/${userId}`
               });
           }

           // สร้าง proxy
           const proxy = createProxyMiddleware({
               target: `http://localhost:${instancePort}`,
               changeOrigin: true,
               timeout: 30000,
               proxyTimeout: 30000,
               onError: (err, req, res) => {
                   console.error(`Proxy error for user ${userId}:`, err.message);
                   if (!res.headersSent) {
                       res.status(503).json({
                           error: 'Service unavailable',
                           message: `Instance for user ${userId} is not responding`,
                           userId: userId,
                           targetPort: instancePort,
                           suggestion: 'Try restarting the instance'
                       });
                   }
               },
               onProxyReq: (proxyReq, req, res) => {
                   // เพิ่ม user context header
                   proxyReq.setHeader('X-User-ID', userId);
               }
           });

           proxy(req, res, next);
       });
   }

   start(port = 3001) {
       this.app.listen(port, () => {
           console.log('\n=======================================');
           console.log('   Multi-User AI Assistant System');
           console.log('   Complete File Copy Architecture');
           console.log('=======================================');
           console.log(`Main Server: http://localhost:${port}`);
           console.log(`Dashboard: http://localhost:${port}/instances`);
           console.log(`Create User: POST /create-instance/:userId`);
           console.log(`Access User: GET /:userId/`);
           console.log('========================================\n');
       });
   }
}

// เริ่ม server
if (require.main === module) {
   const server = new MainServer();
   server.start();
}

module.exports = MainServer;