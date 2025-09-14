const fs = require('fs').promises;
const path = require('path');
const nodemailer = require('nodemailer');
const schedule = require('node-schedule');
const axios = require('axios');
require('dotenv').config();
const EmailTemplateGenerator = require('./emailtemplate');

class EmailService {
    constructor(dependencies) {
        const {
            logger,
            messageTracker,
            aiAssistant,
            genAI
        } = dependencies;

        this.logger = logger;
        this.messageTracker = messageTracker;
        this.aiAssistant = aiAssistant;
        this.genAI = genAI;

        this.dataDir = path.join(__dirname, 'data');
        this.userConfigDir = path.join(this.dataDir, 'user_configs');
        this.defaultSettingsPath = path.join(this.dataDir, 'default_settings.json');
        this.summaryConfigPath = path.join(this.dataDir, 'summary_config.json');
        this.historySummaryDir = path.join(this.dataDir, 'summary_history');
        this.promptTemplatesPath = path.join(this.dataDir, 'prompt_templates.json');
        this.chatHistoryDir = path.join(__dirname, 'data/chat_histories_api');
        this.productHistoryDir = path.join(this.dataDir, 'product_histories');


        this.scheduledJobs = new Map();
        this.transporter = null;
        this.defaultSettings = null;
        this.summaryConfig = null;
        this.promptTemplates = null;
        this.templateGenerator = new EmailTemplateGenerator();

        this.initializeService();
    }

    async initializeService() {
        await this.ensureDirectories();
        await this.loadConfiguration();
        await this.loadPromptTemplates();
        this.initializeTransporter();
        this.setupScheduler();
        this.logger.info('Email service initialized successfully');
    }

    async ensureDirectories() {
        const directories = [
            this.dataDir,
            this.userConfigDir,
            this.historySummaryDir,
            this.chatHistoryDir,
            this.productHistoryDir
        ];

        for (const dir of directories) {
            try {
                await fs.mkdir(dir, { recursive: true });
            } catch (error) {
                this.logger.error(`Directory creation error: ${dir}`, error);
            }
        }
    }

    async loadProductHistory(userId) {
        const historyFilePath = path.join(this.productHistoryDir, `${userId}_products.json`);
        try {
            const fileContent = await fs.readFile(historyFilePath, 'utf8');
            const data = JSON.parse(fileContent);
            return data.products ? Object.values(data.products) : [];
        } catch (error) {
            if (error.code === 'ENOENT') {
                this.logger.info(`No product history file found for user ${userId}.`);
            } else {
                this.logger.error(`Error loading product history for user ${userId}:`, error);
            }
            return [];
        }
    }

    async generateIndividualSummary(user, chatHistory) {
        try {
            if (!user.displayName || user.displayName === user.userId || !user.pictureUrl) {
                this.logger.info(`Fetching more complete profile for ${user.userId}`);
                const userProfile = await this.fetchUserProfile(user.userId);
                user = {
                    ...user,
                    displayName: userProfile.displayName || user.displayName || "LINE User",
                    pictureUrl: userProfile.pictureUrl || user.pictureUrl
                };
                this.logger.info(`Enhanced user profile`, {
                    userId: user.userId,
                    displayName: user.displayName,
                    hasPictureUrl: !!user.pictureUrl
                });
            }

            const model = this.genAI.getGenerativeModel({ model: 'gemini-2.5-pro' });
            const messages = chatHistory.messages || [];
            const previousSummaries = await this.loadPreviousSummaries(user.userId);
            const productHistory = await this.loadProductHistory(user.userId);

            const avgResponseTime = this.calculateAverageResponseTime(messages);
            const engagement = this.calculateEngagement(messages);
            const recentMessages = this.getRecentMessages(messages);
            const userStatus = this.getUserStatus(messages);
            const userType = this.determineUserType(messages);

            const conversation = messages.length > 0
                ? messages
                    .map(msg => `[${new Date(msg.timestamp).toLocaleString('th-TH')}] ${msg.role}: ${msg.content}`)
                    .join('\n\n')
                : 'ไม่มีข้อความในประวัติการสนทนา';

            const previousSummariesText = previousSummaries.length > 0
                ? `4. ประวัติการสรุปก่อนหน้า:\n${previousSummaries.map(ps =>
                    `วันที่: ${new Date(ps.timestamp).toLocaleString('th-TH')}\n${ps.summary.summary}`
                ).join('\n\n')}`
                : '';

            const prompt = this.promptTemplates.individualSummaryPrompt
                .replace('{displayName}', user.displayName || "LINE User")
                .replace('{messageCount}', messages.length)
                .replace('{responseTime}', avgResponseTime ? `${avgResponseTime} นาที` : 'ไม่มีข้อมูล')
                .replace('{engagement}', engagement)
                .replace('{userStatus}', userStatus)
                .replace('{userType}', userType)
                .replace('{conversationTimeRange}', messages.length > 0
                    ? `${new Date(messages[0].timestamp).toLocaleString('th-TH')} - ${new Date(messages[messages.length-1].timestamp).toLocaleString('th-TH')}`
                    : 'ไม่มีข้อความ')
                .replace('{conversation}', conversation)
                .replace('{previousSummaries}', previousSummariesText);

            const result = await model.generateContent(prompt);

            this.logger.info(`Generated summary for ${user.displayName}`, {
                userId: user.userId,
                displayName: user.displayName,
                hasPictureUrl: !!user.pictureUrl,
                messageCount: messages.length
            });

            return {
                userId: user.userId,
                displayName: user.displayName || "LINE User",
                pictureUrl: user.pictureUrl,
                status: userStatus,
                userType: userType,
                summary: result.response.text(),
                messageCount: messages.length,
                responseTime: avgResponseTime ? `${avgResponseTime} นาที` : null,
                engagement,
                recentMessages,
                previousSummaries: previousSummaries.map(ps => ({
                    timestamp: ps.timestamp,
                    summary: ps.summary.summary
                })),
                productHistory: productHistory,
                timestamp: new Date().toISOString()
            };
        } catch (error) {
            this.logger.error(`Individual summary generation error: ${user.displayName || user.userId}`, {
                message: error.message,
                stack: error.stack
            });
            return null;
        }
    }

    async loadConfiguration() {
        try {
            this.defaultSettings = await this.loadDefaultSettings();
            this.summaryConfig = await this.loadSummaryConfig();
        } catch (error) {
            this.logger.error('Configuration loading error', error);
            this.initializeDefaultConfigs();
        }
    }

    async loadDefaultSettings() {
        try {
            const settingsContent = await fs.readFile(this.defaultSettingsPath, 'utf8');
            return JSON.parse(settingsContent);
        } catch (error) {
            return {
                senderEmail: '',
                defaultRecipients: [],
                defaultCcRecipients: [],
                scheduleTimes: [],
                enableSchedule: false
            };
        }
    }

    async loadSummaryConfig() {
        try {
            const configContent = await fs.readFile(this.summaryConfigPath, 'utf8');
            return JSON.parse(configContent);
        } catch (error) {
            return {
                individualSummaryEnabled: true,
                aggregateSummaryEnabled: true,
                individualUserSettings: {},
                lastRunTimestamp: null
            };
        }
    }

    async loadPromptTemplates() {
        try {
            const content = await fs.readFile(this.promptTemplatesPath, 'utf8');
            this.promptTemplates = JSON.parse(content);
        } catch (error) {
            this.promptTemplates = {
                individualSummaryPrompt: `การวิเคราะห์การสนทนาสำหรับผู้ใช้ {displayName}

1. ข้อมูลการสนทนา:
   - จำนวนข้อความทั้งหมด: {messageCount}
   - ระยะเวลาตอบกลับเฉลี่ย: {responseTime}
   - ระดับการมีส่วนร่วม: {engagement}
   - สถานะผู้ใช้: {userStatus}
   - ประเภทผู้ใช้: {userType}
   - ช่วงเวลาสนทนา: {conversationTimeRange}

2. ประวัติการสนทนา:
{conversation}

3. การวิเคราะห์และข้อเสนอแนะ:
   - วิเคราะห์รูปแบบการสนทนา
   - ประเด็นสำคัญที่พบ
   - การเปลี่ยนแปลงจากครั้งก่อน (ถ้ามี)
   - ข้อเสนอแนะในการปรับปรุง

{previousSummaries}

โปรดวิเคราะห์:
1. แนวโน้มและรูปแบบการสนทนาปัจจุบัน
2. เปรียบเทียบกับการสนทนาครั้งก่อนๆ และระบุการเปลี่ยนแปลงที่สำคัญ
3. ให้ข้อเสนอแนะเพื่อปรับปรุงการสนทนาต่อไป`,
                aggregateSummaryPrompt: `สรุปภาพรวมการเปลี่ยนแปลงและการสนทนาของผู้ใช้ทั้งหมด

1. แนวโน้มหลักร่วมกัน:
  - หัวข้อหรือประเด็นที่เกิดขึ้นซ้ำๆ
  - การเปลี่ยนแปลงที่สำคัญในภาพรวม

2. การวิเคราะห์เชิงเปรียบเทียบ:
  - ความแตกต่างระหว่างผู้ใช้
  - แนวโน้มหรือทิศทางที่น่าสังเกต

3. ข้อสรุปและข้อเสนอแนะ:
  - ความเชื่อมโยงระหว่างการสนทนาของผู้ใช้
  - ข้อสังเกตหรือข้อเสนอแนะเชิงกลยุทธ์

รายละเอียดการสนทนา:
{summariesText}`
            };
            await this.savePromptTemplates();
        }
    }

    async getPromptTemplates() {
        return this.promptTemplates;
    }

    async savePromptTemplates() {
        await fs.writeFile(
            this.promptTemplatesPath,
            JSON.stringify(this.promptTemplates, null, 2)
        );
    }

    async updateIndividualSummaryPrompt(template) {
        this.promptTemplates.individualSummaryPrompt = template;
        await this.savePromptTemplates();
        return template;
    }

    async updateAggregateSummaryPrompt(template) {
        this.promptTemplates.aggregateSummaryPrompt = template;
        await this.savePromptTemplates();
        return template;
    }

    initializeDefaultConfigs() {
        this.defaultSettings = {
            senderEmail: '',
            defaultRecipients: [],
            scheduleTimes: [],
            enableSchedule: false
        };

        this.summaryConfig = {
            individualSummaryEnabled: true,
            aggregateSummaryEnabled: true,
            individualUserSettings: {}
        };
    }

    initializeTransporter() {
        try {
            // --- START: ส่วนที่แก้ไข ---
            // กำหนดค่าอีเมลและรหัสผ่านสำหรับส่งอีเมลโดยตรงที่นี่
            const senderEmail = 'hongthaigemini@gmail.com'; // 📧 **<-- ใส่อีเมล Gmail ของคุณที่นี่**
            const senderPassword = 'mrof mdta yfxl mpiq'; // 🔒 **<-- ใส่ App Password ของคุณที่นี่**

            // ตรวจสอบว่าได้ใส่ข้อมูลครบถ้วนหรือไม่
            if (!senderEmail || !senderPassword) {
                this.logger.warn('Email credentials not configured in the code.');
                this.transporter = null;
                return;
            }

            this.transporter = nodemailer.createTransport({
                service: 'gmail',
                auth: {
                    user: senderEmail,
                    pass: senderPassword
                }
            });

            this.logger.info(`Email transporter initialized successfully for ${senderEmail}`);
            // --- END: ส่วนที่แก้ไข ---

        } catch (error) {
            this.logger.error('Transporter initialization error', error);
            this.transporter = null;
        }
    }

    setupScheduler() {
        this.clearScheduledJobs();

        if (!this.defaultSettings.enableSchedule) return;

        (this.defaultSettings.scheduleTimes || []).forEach(time => {
            const [hours, minutes] = time.split(':').map(Number);
            const rule = new schedule.RecurrenceRule();
            rule.hour = hours;
            rule.minute = minutes;
            rule.tz = 'Asia/Bangkok';

            const job = schedule.scheduleJob(rule, async () => {
                try {
                    await this.generateComprehensiveSummary();
                } catch (error) {
                    this.logger.error('Scheduled summary generation error', error);
                }
            });

            this.scheduledJobs.set(time, job);
        });
    }

    clearScheduledJobs() {
        this.scheduledJobs.forEach(job => job.cancel());
        this.scheduledJobs.clear();
    }

    async fetchUsers() {
        try {
            try {
                const response = await axios.get('https://hongthai-chatbot.vrtunnel.net/api/users');
                if (response.data && response.data.success && Array.isArray(response.data.users)) {
                    this.logger.info(`Fetched ${response.data.users.length} users from API`);
                    response.data.users.forEach(user => {
                        this.logger.info(`User API data: ID=${user.userId}, Name=${user.displayName}, HasPicture=${!!user.pictureUrl}`);
                    });
                    return response.data.users;
                }
                this.logger.warn('API response did not match expected format', {
                    success: response.data?.success,
                    hasUsers: !!response.data?.users,
                    isArray: Array.isArray(response.data?.users)
                });
                return [];
            } catch (apiError) {
                this.logger.warn('Failed to fetch users from API, falling back to file system', {
                    message: apiError.message,
                    code: apiError.code,
                    status: apiError.response?.status
                });
            }
            
            const files = await fs.readdir(this.chatHistoryDir);
            const users = [];

            for (const file of files.filter(f => f.endsWith('.json'))) {
                const userId = file.replace('.json', '');
                try {
                    const chatHistoryPath = path.join(this.chatHistoryDir, file);
                    const chatData = JSON.parse(await fs.readFile(chatHistoryPath, 'utf8'));
                    const userProfile = chatData.userProfile || await this.fetchUserProfile(userId);
                    this.logger.info(`File-based user data: ID=${userId}, ProfileName=${userProfile?.displayName || 'missing'}, HasPicture=${!!userProfile?.pictureUrl}`);
                    users.push({
                        userId,
                        displayName: userProfile?.displayName || userId,
                        pictureUrl: userProfile?.pictureUrl || null,
                        statusMessage: userProfile?.statusMessage || null,
                        lastActive: chatData.lastUpdated || null,
                        aiEnabled: chatData.aiEnabled || false,
                        stats: {
                            totalMessages: chatData.messages?.length || 0,
                            aiMessages: chatData.messages?.filter(msg => msg.role === 'assistant')?.length || 0
                        }
                    });
                } catch (error) {
                    this.logger.error(`Error processing chat history for ${userId}:`, {
                        message: error.message
                    });
                    users.push({
                        userId,
                        displayName: await this.getDisplayNameFromAnySource(userId),
                        pictureUrl: null,
                        lastActive: null,
                        aiEnabled: false,
                        stats: {
                            totalMessages: 0,
                            aiMessages: 0
                        }
                    });
                }
            }

            this.logger.info(`Fetched ${users.length} users from file system`);
            return users;
        } catch (error) {
            this.logger.error('Users fetch error', {
                message: error.message,
                stack: error.stack,
                code: error.code
            });
            return [];
        }
    }

    async getDisplayNameFromAnySource(userId) {
        try {
            try {
                const response = await axios.get(`https://hongthai-chatbot.vrtunnel.net/api/users/${userId}`);
                if (response.data?.success && response.data?.user?.displayName) {
                    this.logger.info(`Found displayName via API for ${userId}: ${response.data.user.displayName}`);
                    return response.data.user.displayName;
                }
            } catch (apiErr) { /* Silently continue */ }
            
            try {
                const response = await axios.get(`https://hongthai-chatbot.vrtunnel.net/api/chat/profile/${userId}`);
                if (response.data?.displayName) {
                    this.logger.info(`Found displayName via chat profile API for ${userId}: ${response.data.displayName}`);
                    return response.data.displayName;
                }
            } catch (apiErr) { /* Silently continue */ }
            
            const possiblePaths = [
                path.join(this.chatHistoryDir, `${userId}.json`),
                path.join(__dirname, 'data', 'chat_histories', `${userId}.json`),
                path.join(__dirname, 'data', 'user_profiles', `${userId}.json`)
            ];
            
            for (const filePath of possiblePaths) {
                try {
                    if (await fs.access(filePath).then(() => true).catch(() => false)) {
                        const data = JSON.parse(await fs.readFile(filePath, 'utf8'));
                        if (data.userProfile?.displayName) {
                            this.logger.info(`Found displayName in file ${filePath} for ${userId}: ${data.userProfile.displayName}`);
                            return data.userProfile.displayName;
                        }
                    }
                } catch (fileErr) { /* Continue to next file */ }
            }
            
            this.logger.warn(`Could not find displayName for ${userId}, using default`);
            return "LINE User";
        } catch (error) {
            this.logger.error(`Error in getDisplayNameFromAnySource for ${userId}`, {
                message: error.message
            });
            return "LINE User";
        }
    }

    async fetchUserProfile(userId) {
        try {
            try {
                const response = await axios.get(`https://hongthai-chatbot.vrtunnel.net/api/users/${userId}`);
                if (response.data && response.data.success && response.data.user) {
                    this.logger.info(`Successfully fetched user profile from API for ${userId}`, {
                        displayName: response.data.user.displayName,
                        hasPicture: !!response.data.user.pictureUrl
                    });
                    return response.data.user;
                }
            } catch (apiError) {
                this.logger.warn(`Failed to fetch user profile from API for ${userId}`, {
                    message: apiError.message,
                    code: apiError.code
                });
            }
            
            const chatHistoryPath = path.join(this.chatHistoryDir, `${userId}.json`);
            if (await fs.access(chatHistoryPath).then(() => true).catch(() => false)) {
                const chatData = JSON.parse(await fs.readFile(chatHistoryPath, 'utf8'));
                if (chatData.userProfile) {
                    this.logger.info(`Found user profile in chat history for ${userId}`, {
                        displayName: chatData.userProfile.displayName,
                        hasPicture: !!chatData.userProfile.pictureUrl
                    });
                    return chatData.userProfile;
                }
            }
            
            const additionalPath = path.join(__dirname, 'data', 'user_profiles', `${userId}.json`);
            if (await fs.access(additionalPath).then(() => true).catch(() => false)) {
                const userData = JSON.parse(await fs.readFile(additionalPath, 'utf8'));
                if (userData.displayName) {
                    this.logger.info(`Found user profile in user_profiles for ${userId}`, {
                        displayName: userData.displayName,
                        hasPicture: !!userData.pictureUrl
                    });
                    return userData;
                }
            }
            
            const defaultProfile = {
                userId,
                displayName: "LINE User",
                pictureUrl: null
            };
            this.logger.warn(`No profile found for ${userId}, using default values`);
            return defaultProfile;
        } catch (error) {
            this.logger.error(`Error fetching user profile for ${userId}:`, {
                message: error.message,
                stack: error.stack
            });
            return {
                userId,
                displayName: "LINE User",
                pictureUrl: null
            };
        }
    }

    calculateAverageResponseTime(messages) {
        let totalResponseTime = 0;
        let responseCount = 0;
        for (let i = 1; i < messages.length; i++) {
            if (messages[i].role !== messages[i - 1].role) {
                const responseTime = new Date(messages[i].timestamp) - new Date(messages[i - 1].timestamp);
                totalResponseTime += responseTime;
                responseCount++;
            }
        }
        return responseCount > 0
            ? Math.floor(totalResponseTime / responseCount / 1000 / 60)
            : null;
    }

    calculateEngagement(messages) {
        const messagesPerDay = messages.length / (
            (new Date() - new Date(messages[0]?.timestamp || Date.now())) / (1000 * 60 * 60 * 24) || 1
        );
        if (messagesPerDay > 10) return 'สูง';
        if (messagesPerDay > 5) return 'ปานกลาง';
        return 'ต่ำ';
    }

    getRecentMessages(messages, limit = 5) {
        return messages?.slice(-limit).map(msg => ({
            content: msg.content,
            timestamp: msg.timestamp,
            role: msg.role
        })) || [];
    }

    getUserStatus(messages) {
        if (!messages?.length) return 'ไม่มีการสนทนา';
        const lastMessage = messages[messages.length - 1];
        const timeSinceLastMessage = Date.now() - new Date(lastMessage.timestamp);
        const daysSinceLastMessage = timeSinceLastMessage / (1000 * 60 * 60 * 24);
        if (daysSinceLastMessage < 1) return 'มีการสนทนาล่าสุด';
        if (daysSinceLastMessage < 7) return 'มีการสนทนาในสัปดาห์นี้';
        if (daysSinceLastMessage < 30) return 'ไม่มีการสนทนาในรอบสัปดาห์';
        return 'ไม่มีการสนทนาในรอบเดือน';
    }

    determineUserType(messages) {
        if (!messages?.length) return 'ผู้ใช้ใหม่';
        const messageCount = messages.length;
        const daysSinceFirstMessage = (Date.now() - new Date(messages[0].timestamp)) / (1000 * 60 * 60 * 24);
        if (messageCount > 100 && daysSinceFirstMessage > 30) return 'ผู้ใช้ประจำ';
        if (messageCount > 50) return 'ผู้ใช้ทั่วไป';
        if (messageCount > 10) return 'ผู้ใช้เริ่มต้น';
        return 'ผู้ใช้ใหม่';
    }

    async loadPreviousSummaries(userId) {
        try {
            const summaryFiles = await fs.readdir(this.historySummaryDir);
            const sortedFiles = summaryFiles
                .filter(file => file.startsWith('summary_') && file.endsWith('.json'))
                .sort((a, b) => b.localeCompare(a))
                .slice(0, 5);

            const summaries = [];
            for (const file of sortedFiles) {
                const filePath = path.join(this.historySummaryDir, file);
                const content = await fs.readFile(filePath, 'utf8');
                const summaryData = JSON.parse(content);
                const userSummary = summaryData.individual.find(s => s.userId === userId);
                if (userSummary) {
                    summaries.push({
                        timestamp: summaryData.timestamp,
                        summary: userSummary
                    });
                }
            }
            return summaries;
        } catch (error) {
            this.logger.error(`Error loading previous summaries for user ${userId}:`, {
                message: error.message,
                stack: error.stack
            });
            return [];
        }
    }

    async generateAggregateSummary(individualSummaries) {
        try {
            const model = this.genAI.getGenerativeModel({ model: 'gemini-2.5-pro' });
            const totalMessages = individualSummaries.reduce((sum, s) => sum + s.messageCount, 0);
            const activeUsers = individualSummaries.filter(s => s.messageCount > 0).length;
            const avgMessagesPerUser = Math.round(totalMessages / individualSummaries.length);
            const engagementLevels = {
                สูง: individualSummaries.filter(s => s.engagement === 'สูง').length,
                ปานกลาง: individualSummaries.filter(s => s.engagement === 'ปานกลาง').length,
                ต่ำ: individualSummaries.filter(s => s.engagement === 'ต่ำ').length
            };

            const summariesText = individualSummaries
                .map(summary =>
                    `ผู้ใช้: ${summary.displayName}\nสถานะ: ${summary.status}\nจำนวนข้อความ: ${summary.messageCount}\nการมีส่วนร่วม: ${summary.engagement}\n\n${summary.summary}`
                )
                .join('\n\n---\n\n');

            const prompt = this.promptTemplates.aggregateSummaryPrompt
                .replace('{summariesText}', summariesText);

            const result = await model.generateContent(prompt);
            return {
                summary: result.response.text(),
                timestamp: new Date().toISOString(),
                stats: {
                    'ผู้ใช้ทั้งหมด': individualSummaries.length,
                    'ผู้ใช้ที่มีการสนทนา': activeUsers,
                    'จำนวนข้อความรวม': totalMessages,
                    'ค่าเฉลี่ยข้อความ/ผู้ใช้': avgMessagesPerUser,
                    'การมีส่วนร่วมระดับสูง': engagementLevels.สูง,
                    'การมีส่วนร่วมระดับกลาง': engagementLevels.ปานกลาง,
                    'การมีส่วนร่วมระดับต่ำ': engagementLevels.ต่ำ
                }
            };
        } catch (error) {
            this.logger.error('Aggregate summary generation error', {
                message: error.message,
                stack: error.stack
            });
            return null;
        }
    }

    async generateComprehensiveSummary() {
        try {
            const users = await this.fetchUsers();
            this.logger.info(`Found ${users.length} users for summary processing`);
            this.logger.info('User data for summary:', {
                usersInfo: users.map(u => ({
                    userId: u.userId,
                    displayName: u.displayName || 'undefined',
                    hasPictureUrl: !!u.pictureUrl
                }))
            });

            if (global.io) {
                global.io.emit('summary_log', {
                    type: 'info',
                    message: `เริ่มการสรุปการสนทนาสำหรับผู้ใช้ ${users.length} คน`,
                    timestamp: new Date().toISOString()
                });
            }

            const individualSummaries = [];
            const summaryResults = {
                individual: [],
                aggregate: null
            };

            let processedCount = 0;
            const totalUsers = users.length;

            for (const user of users) {
                const userSummaryStatus = this.messageTracker.getUserSummaryStatus(user.userId);
                this.logger.info(`กำลังประมวลผลข้อมูลผู้ใช้ ${user.displayName || user.userId} - ${processedCount + 1}/${totalUsers}`, {
                    userId: user.userId,
                    unprocessedMessages: userSummaryStatus.unprocessedMessages
                });

                if (global.io) {
                    global.io.emit('summary_log', {
                        type: 'progress',
                        message: `กำลังประมวลผลข้อมูลผู้ใช้ ${user.displayName || user.userId} (${processedCount + 1}/${totalUsers})`,
                        details: {
                            userId: user.userId,
                            displayName: user.displayName || user.userId,
                            unprocessedMessages: userSummaryStatus.unprocessedMessages
                        },
                        progress: {
                            current: processedCount + 1,
                            total: totalUsers
                        },
                        timestamp: new Date().toISOString()
                    });
                }

                if (userSummaryStatus.unprocessedMessages === 0) {
                    this.logger.info(`ข้ามผู้ใช้ ${user.userId} - ไม่มีข้อความที่ยังไม่ได้ประมวลผล`);
                    processedCount++;
                    continue;
                }

                try {
                    const chatHistory = this.messageTracker.loadChatHistory(user.userId);
                    const unprocessedMessages = this.messageTracker.getUnprocessedMessages(
                        user.userId,
                        chatHistory?.messages || []
                    );

                    if (unprocessedMessages.length === 0) {
                        processedCount++;
                        continue;
                    }

                    this.logger.info(`กำลังสรุปการสนทนาสำหรับ ${user.displayName || user.userId}`, {
                        messageCount: unprocessedMessages.length
                    });
                    if (global.io) {
                        global.io.emit('summary_log', {
                            type: 'info',
                            message: `กำลังสรุปการสนทนาสำหรับ ${user.displayName || user.userId} (${unprocessedMessages.length} ข้อความ)`,
                            details: {
                                userId: user.userId,
                                messageCount: unprocessedMessages.length
                            },
                            timestamp: new Date().toISOString()
                        });
                    }

                    const individualSummary = await this.generateIndividualSummary(
                        user,
                        { messages: unprocessedMessages }
                    );

                    if (individualSummary) {
                        this.messageTracker.markMessagesAsSummarized(user.userId, unprocessedMessages);
                        individualSummaries.push(individualSummary);
                        summaryResults.individual.push(individualSummary);
                        this.logger.info(`สรุปการสนทนาเสร็จสิ้นสำหรับ ${user.displayName || user.userId}`, {
                            summaryLength: individualSummary.summary.length
                        });
                        if (global.io) {
                            global.io.emit('summary_log', {
                                type: 'success',
                                message: `สรุปการสนทนาเสร็จสิ้นสำหรับ ${user.displayName || user.userId}`,
                                details: {
                                    userId: user.userId,
                                    messageCount: unprocessedMessages.length,
                                    summaryLength: individualSummary.summary.length
                                },
                                timestamp: new Date().toISOString()
                            });
                        }
                    }
                } catch (userError) {
                    this.logger.error(`เกิดข้อผิดพลาดในการสรุปข้อมูลผู้ใช้: ${user.userId}`, {
                        message: userError.message,
                        stack: userError.stack
                    });
                    if (global.io) {
                        global.io.emit('summary_log', {
                            type: 'error',
                            message: `เกิดข้อผิดพลาดในการสรุปข้อมูลสำหรับ ${user.displayName || user.userId}: ${userError.message}`,
                            details: {
                                userId: user.userId,
                                error: userError.message
                            },
                            timestamp: new Date().toISOString()
                        });
                    }
                } finally {
                    processedCount++;
                }
            }

            if (individualSummaries.length > 0) {
                this.logger.info(`กำลังสร้างสรุปภาพรวมสำหรับผู้ใช้ ${individualSummaries.length} คน`);
                if (global.io) {
                    global.io.emit('summary_log', {
                        type: 'info',
                        message: `กำลังสร้างสรุปภาพรวมสำหรับผู้ใช้ ${individualSummaries.length} คน`,
                        timestamp: new Date().toISOString()
                    });
                }
                const aggregateSummary = await this.generateAggregateSummary(individualSummaries);
                if (aggregateSummary) {
                    summaryResults.aggregate = aggregateSummary;
                    this.logger.info('การสร้างสรุปภาพรวมเสร็จสิ้น');
                    if (global.io) {
                        global.io.emit('summary_log', {
                            type: 'success',
                            message: 'การสร้างสรุปภาพรวมเสร็จสิ้น',
                            timestamp: new Date().toISOString()
                        });
                    }
                }
            }

            this.logger.info(`กำลังส่งอีเมลสรุปถึง ${this.defaultSettings.defaultRecipients.join(', ') || 'ไม่มีผู้รับ'}`);
            if (global.io) {
                global.io.emit('summary_log', {
                    type: 'info',
                    message: `กำลังส่งอีเมลสรุปถึงผู้รับ ${this.defaultSettings.defaultRecipients.length} คน`,
                    timestamp: new Date().toISOString()
                });
            }

            await this.sendComprehensiveSummaryEmail(summaryResults);
            await this.saveSummaryToHistory(summaryResults);
            this.logger.info('ส่งอีเมลสรุปเรียบร้อยแล้ว');
            if (global.io) {
                global.io.emit('summary_log', {
                    type: 'success',
                    message: 'ส่งอีเมลสรุปเรียบร้อยแล้ว',
                    details: {
                        individualCount: summaryResults.individual.length,
                        hasAggregate: !!summaryResults.aggregate
                    },
                    timestamp: new Date().toISOString()
                });
            }

            return summaryResults;
        } catch (error) {
            this.logger.error('เกิดข้อผิดพลาดในการสร้างสรุปภาพรวม', {
                message: error.message,
                stack: error.stack
            });
            if (global.io) {
                global.io.emit('summary_log', {
                    type: 'error',
                    message: `เกิดข้อผิดพลาดในการสร้างสรุป: ${error.message}`,
                    timestamp: new Date().toISOString()
                });
            }
            throw error;
        }
    }

    async sendComprehensiveSummaryEmail(summaryResults) {
        try {
            const recipientEmails = this.defaultSettings.defaultRecipients || [];
            if (recipientEmails.length === 0) {
                this.logger.warn('ไม่ได้กำหนดอีเมลผู้รับ');
                return;
            }

            this.logger.info('Summary results for email', {
                individualCount: summaryResults.individual.length,
                hasAggregate: !!summaryResults.aggregate,
                userInfo: summaryResults.individual.map(u => ({
                    userId: u.userId,
                    displayName: u.displayName,
                    hasPictureUrl: !!u.pictureUrl
                }))
            });

            const { subject, html } = summaryResults.individual.length === 0 && !summaryResults.aggregate
                ? this.templateGenerator.generateNoActivityTemplate()
                : this.templateGenerator.generateComprehensiveEmailTemplate(summaryResults);

            const mailOptions = {
                from: this.defaultSettings.senderEmail,
                to: recipientEmails.join(', '),
                subject,
                html
            };

            await this.transporter.sendMail(mailOptions);

            this.logger.info('ส่งอีเมลสรุปภาพรวมเรียบร้อยแล้ว', {
                recipients: recipientEmails,
                individualSummaries: summaryResults.individual.length,
                aggregateSummary: !!summaryResults.aggregate
            });
        } catch (error) {
            this.logger.error('เกิดข้อผิดพลาดในการส่งอีเมล', {
                message: error.message,
                stack: error.stack
            });
            throw error;
        }
    }

    async saveSummaryToHistory(summaryResults) {
        try {
            const historyFilePath = path.join(
                this.historySummaryDir,
                `summary_${new Date().toISOString().replace(/:/g, '-')}.json`
            );

            await fs.writeFile(
                historyFilePath,
                JSON.stringify(summaryResults, null, 2)
            );

            this.logger.info('บันทึกประวัติการสรุปเรียบร้อยแล้ว', {
                path: historyFilePath,
                size: JSON.stringify(summaryResults).length / 1024,
                summaries: summaryResults.individual.length
            });
        } catch (error) {
            this.logger.error('เกิดข้อผิดพลาดในการบันทึกประวัติการสรุป', {
                message: error.message,
                stack: error.stack
            });
            throw error;
        }
    }

    async updateDefaultSettings(settings) {
        try {
            this.defaultSettings = {
                ...this.defaultSettings,
                ...settings
            };

            await fs.writeFile(
                this.defaultSettingsPath,
                JSON.stringify(this.defaultSettings, null, 2)
            );

            this.initializeTransporter();
            this.setupScheduler();

            this.logger.info('อัพเดตการตั้งค่าเริ่มต้นเรียบร้อยแล้ว', {
                enableSchedule: this.defaultSettings.enableSchedule,
                scheduleTimes: this.defaultSettings.scheduleTimes,
                recipientsCount: this.defaultSettings.defaultRecipients.length
            });

            return this.defaultSettings;
        } catch (error) {
            this.logger.error('เกิดข้อผิดพลาดในการอัพเดตการตั้งค่าเริ่มต้น', {
                message: error.message,
                stack: error.stack
            });
            throw error;
        }
    }

    async updateSummaryConfig(newConfig) {
        try {
            this.summaryConfig = {
                ...this.summaryConfig,
                ...newConfig
            };

            await fs.writeFile(
                this.summaryConfigPath,
                JSON.stringify(this.summaryConfig, null, 2)
            );

            this.logger.info('อัพเดตการตั้งค่าการสรุปเรียบร้อยแล้ว', {
                individualEnabled: this.summaryConfig.individualSummaryEnabled,
                aggregateEnabled: this.summaryConfig.aggregateSummaryEnabled,
                userSettingsCount: Object.keys(this.summaryConfig.individualUserSettings || {}).length
            });

            return this.summaryConfig;
        } catch (error) {
            this.logger.error('เกิดข้อผิดพลาดในการอัพเดตการตั้งค่าการสรุป', {
                message: error.message,
                stack: error.stack
            });
            throw error;
        }
    }

    getSchedulerStatus() {
        return {
            scheduledJobs: Array.from(this.scheduledJobs.entries()).map(([time, job]) => ({
                time,
                nextInvocation: job.nextInvocation()
            })),
            timestamp: new Date().toISOString()
        };
    }

    async checkEmailConfiguration() {
        try {
            if (!this.transporter) {
                return {
                    configured: false,
                    error: 'ยังไม่ได้ตั้งค่า Email Transporter'
                };
            }

            const testMailOptions = {
                from: this.defaultSettings.senderEmail,
                to: this.defaultSettings.senderEmail,
                subject: 'ทดสอบการตั้งค่าอีเมล',
                text: 'นี่เป็นอีเมลทดสอบเพื่อตรวจสอบการตั้งค่าบริการอีเมล'
            };

            await this.transporter.sendMail(testMailOptions);

            return {
                configured: true,
                email: this.defaultSettings.senderEmail,
                recipientsConfigured: this.defaultSettings.defaultRecipients.length > 0
            };
        } catch (error) {
            this.logger.error('เกิดข้อผิดพลาดในการตรวจสอบการตั้งค่าอีเมล', {
                message: error.message,
                stack: error.stack
            });
            return {
                configured: false,
                error: error.message || 'เกิดข้อผิดพลาดที่ไม่ทราบสาเหตุในการตั้งค่าอีเมล'
            };
        }
    }

    async generateManualSummary(userIds = []) {
        try {
            const users = userIds.length > 0
                ? await this.fetchUsers().then(allUsers =>
                    allUsers.filter(user => userIds.includes(user.userId))
                )
                : await this.fetchUsers();

            this.logger.info(`เริ่มการสร้างสรุปสำหรับผู้ใช้ที่เลือก ${userIds.length > 0 ? userIds.length : 'ทั้งหมด'}`, {
                selectedUsers: userIds.length > 0 ? userIds : 'all'
            });

            return await this.generateComprehensiveSummary();
        } catch (error) {
            this.logger.error('เกิดข้อผิดพลาดในการสร้างสรุปด้วยตนเอง', {
                message: error.message,
                stack: error.stack
            });
            throw error;
        }
    }

    async getEmailSummaryHistory(options = {}) {
        try {
            const {
                limit = 10,
                startDate,
                endDate
            } = options;

            const summaryFiles = await fs.readdir(this.historySummaryDir);
            const filteredFiles = summaryFiles
                .filter(file => file.startsWith('summary_') && file.endsWith('.json'))
                .sort((a, b) => b.localeCompare(a))
                .slice(0, limit);

            const summaryHistory = [];
            for (const file of filteredFiles) {
                const filePath = path.join(this.historySummaryDir, file);
                const fileContent = await fs.readFile(filePath, 'utf8');
                const summaryData = JSON.parse(fileContent);

                if (startDate && new Date(summaryData.timestamp) < new Date(startDate)) continue;
                if (endDate && new Date(summaryData.timestamp) > new Date(endDate)) continue;

                summaryHistory.push({
                    filename: file,
                    timestamp: summaryData.timestamp,
                    individualSummariesCount: summaryData.individual?.length || 0,
                    hasAggregateSummary: !!summaryData.aggregate
                });
            }
            return summaryHistory;
        } catch (error) {
            this.logger.error('เกิดข้อผิดพลาดในการดึงประวัติการสรุปอีเมล', {
                message: error.message,
                stack: error.stack
            });
            throw error;
        }
    }

    async getSummaryCounts() {
        try {
            const summaryFiles = await fs.readdir(this.historySummaryDir);
            const totalSummaries = summaryFiles.filter(file =>
                file.startsWith('summary_') && file.endsWith('.json')
            ).length;

            const users = await this.fetchUsers();
            const usersWithMessages = users.filter(user => {
                const summaryStatus = this.messageTracker.getUserSummaryStatus(user.userId);
                return summaryStatus.unprocessedMessages > 0;
            });

            return {
                totalSummaryReports: totalSummaries,
                totalUsers: users.length,
                usersWithUnprocessedMessages: usersWithMessages.length,
                timestamp: new Date().toISOString()
            };
        } catch (error) {
            this.logger.error('เกิดข้อผิดพลาดในการดึงจำนวนสรุป', {
                message: error.message,
                stack: error.stack
            });
            throw error;
        }
    }

    async clearOldSummaryHistory(daysToKeep = 30) {
        try {
            const cutoffDate = new Date();
            cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);
            const summaryFiles = await fs.readdir(this.historySummaryDir);
            let deletedCount = 0;
            for (const file of summaryFiles) {
                if (file.startsWith('summary_') && file.endsWith('.json')) {
                    const filePath = path.join(this.historySummaryDir, file);
                    const fileStats = await fs.stat(filePath);
                    if (fileStats.mtime < cutoffDate) {
                        await fs.unlink(filePath);
                        deletedCount++;
                    }
                }
            }
            this.logger.info('ล้างประวัติการสรุปเก่าเรียบร้อยแล้ว', {
                daysToKeep,
                deletedFiles: deletedCount
            });
            return { deletedFiles: deletedCount };
        } catch (error) {
            this.logger.error('เกิดข้อผิดพลาดในการล้างประวัติการสรุป', {
                message: error.message,
                stack: error.stack
            });
            throw error;
        }
    }

    async backupSummaryHistory(backupDir) {
        try {
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
            const backupPath = path.join(backupDir, `summary_history_backup_${timestamp}`);
            await fs.mkdir(backupPath, { recursive: true });
            const files = await fs.readdir(this.historySummaryDir);
            let backedUpCount = 0;
            for (const file of files) {
                if (file.endsWith('.json')) {
                    const sourcePath = path.join(this.historySummaryDir, file);
                    const destPath = path.join(backupPath, file);
                    await fs.copyFile(sourcePath, destPath);
                    backedUpCount++;
                }
            }
            const manifestPath = path.join(backupPath, 'manifest.json');
            await fs.writeFile(manifestPath, JSON.stringify({
                timestamp,
                fileCount: backedUpCount,
                backupType: 'summary_history',
                version: '1.0'
            }, null, 2));
            this.logger.info('สำรองข้อมูลประวัติการสรุปเรียบร้อยแล้ว', {
                backupPath,
                fileCount: backedUpCount
            });
            return {
                backupPath,
                fileCount: backedUpCount,
                timestamp
            };
        } catch (error) {
            this.logger.error('เกิดข้อผิดพลาดในการสำรองข้อมูลประวัติการสรุป', {
                message: error.message,
                stack: error.stack
            });
            throw error;
        }
    }

    async restoreSummaryHistory(backupPath) {
        try {
            const manifestPath = path.join(backupPath, 'manifest.json');
            const manifestExists = await fs.access(manifestPath)
                .then(() => true)
                .catch(() => false);
            if (!manifestExists) {
                throw new Error('การสำรองข้อมูลไม่ถูกต้อง: ไม่พบไฟล์ manifest.json');
            }
            const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
            const files = await fs.readdir(backupPath);
            let restoredCount = 0;
            for (const file of files) {
                if (file.endsWith('.json') && file !== 'manifest.json') {
                    const sourcePath = path.join(backupPath, file);
                    const destPath = path.join(this.historySummaryDir, file);
                    await fs.copyFile(sourcePath, destPath);
                    restoredCount++;
                }
            }
            this.logger.info('กู้คืนประวัติการสรุปเรียบร้อยแล้ว', {
                restoredFiles: restoredCount,
                manifest
            });
            return {
                restoredFiles: restoredCount,
                manifest
            };
        } catch (error) {
            this.logger.error('เกิดข้อผิดพลาดในการกู้คืนประวัติการสรุป', {
                message: error.message,
                stack: error.stack
            });
            throw error;
        }
    }

    async validateEmailSettings() {
        try {
            const required = ['senderEmail', 'senderPassword', 'defaultRecipients'];
            const missing = required.filter(
                field => !this.defaultSettings[field] ||
                (Array.isArray(this.defaultSettings[field]) && this.defaultSettings[field].length === 0)
            );

            if (missing.length > 0) {
                return {
                    valid: false,
                    missing,
                    message: `ข้อมูลที่จำเป็นไม่ครบถ้วน: ${missing.join(', ')}`
                };
            }

            const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            const invalidEmails = this.defaultSettings.defaultRecipients.filter(
                email => !emailRegex.test(email)
            );
            if (invalidEmails.length > 0) {
                return {
                    valid: false,
                    invalidEmails,
                    message: 'พบรูปแบบอีเมลไม่ถูกต้อง'
                };
            }
            if (this.defaultSettings.enableSchedule &&
                (!Array.isArray(this.defaultSettings.scheduleTimes) || this.defaultSettings.scheduleTimes.length === 0)) {
                return {
                    valid: false,
                    message: 'เปิดใช้งานตารางเวลาแล้วแต่ไม่ได้กำหนดเวลา'
                };
            }
            return {
                valid: true,
                message: 'การตั้งค่าอีเมลถูกต้อง'
            };
        } catch (error) {
            this.logger.error('เกิดข้อผิดพลาดในการตรวจสอบการตั้งค่าอีเมล', {
                message: error.message,
                stack: error.stack
            });
            throw error;
        }
    }

    async exportServiceDiagnostics() {
        try {
            const timestamp = new Date().toISOString();
            const diagnostics = {
                timestamp,
                version: '1.0',
                serviceStatus: {
                    emailTransporter: !!this.transporter,
                    scheduledJobs: this.scheduledJobs.size,
                    summaryConfig: !!this.summaryConfig,
                    promptTemplates: !!this.promptTemplates
                },
                configuration: {
                    defaultSettings: {
                        ...this.defaultSettings,
                        senderPassword: undefined
                    },
                    summaryConfig: this.summaryConfig,
                    promptTemplates: this.promptTemplates
                },
                metrics: await this.getSummaryCounts(),
                scheduler: this.getSchedulerStatus(),
                emailConfig: await this.checkEmailConfiguration()
            };

            const exportPath = path.join(
                this.dataDir,
                `service_diagnostics_${timestamp.replace(/[:.]/g, '-')}.json`
            );
            await fs.writeFile(exportPath, JSON.stringify(diagnostics, null, 2));
            this.logger.info('ส่งออกข้อมูลการวินิจฉัยบริการเรียบร้อยแล้ว', {
                exportPath,
                timestamp
            });
            return {
                exportPath,
                timestamp,
                diagnostics
            };
        } catch (error) {
            this.logger.error('เกิดข้อผิดพลาดในการส่งออกการวินิจฉัยบริการ', {
                message: error.message,
                stack: error.stack
            });
            throw error;
        }
    }

    async streamUserSummaryLogs(userId) {
        try {
            const userSummaryStatus = this.messageTracker.getUserSummaryStatus(userId);
            const user = await this.fetchUserProfile(userId);
            return {
                userId,
                displayName: user.displayName || userId,
                status: userSummaryStatus,
                lastSummary: userSummaryStatus.lastSummaryTimestamp ?
                    new Date(userSummaryStatus.lastSummaryTimestamp).toISOString() : null,
                unprocessedCount: userSummaryStatus.unprocessedMessages,
                totalMessages: userSummaryStatus.totalMessages
            };
        } catch (error) {
            this.logger.error(`เกิดข้อผิดพลาดในการส่งข้อมูลล็อกสำหรับผู้ใช้ ${userId}`, {
                message: error.message,
                stack: error.stack
            });
            throw error;
        }
    }

    async getSummaryLogs(limit = 100) {
        try {
            const logFiles = ['info.log', 'error.log'];
            let logs = [];
            for (const logFile of logFiles) {
                try {
                    const logPath = path.join(__dirname, 'logs', logFile);
                    const logContent = await fs.readFile(logPath, 'utf8');
                    const summaryLines = logContent.split('\n')
                        .filter(line =>
                            line.includes('summary') ||
                            line.includes('Summary') ||
                            line.includes('สรุป') ||
                            line.includes('อีเมล')
                        );
                    logs.push(...summaryLines);
                } catch (err) { /* Silently skip */ }
            }
            
            logs.sort((a, b) => {
                const timestampA = a.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
                const timestampB = b.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
                if (!timestampA || !timestampB) return 0;
                return new Date(timestampB[0]) - new Date(timestampA[0]);
            });
            
            const formattedLogs = logs.slice(0, limit).map(log => {
                const timestampMatch = log.match(/(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})/);
                const timestamp = timestampMatch ? timestampMatch[1] : null;
                let type = 'info';
                if (log.toLowerCase().includes('error') || log.toLowerCase().includes('ผิดพลาด')) {
                    type = 'error';
                } else if (log.toLowerCase().includes('warn') || log.toLowerCase().includes('เตือน')) {
                    type = 'warning';
                } else if (log.toLowerCase().includes('success') || log.toLowerCase().includes('สำเร็จ') || log.toLowerCase().includes('เรียบร้อย')) {
                    type = 'success';
                }
                return {
                    timestamp: timestamp || new Date().toISOString(),
                    type,
                    message: log.replace(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[\s\w]+:/, '').trim()
                };
            });
            return formattedLogs;
        } catch (error) {
            this.logger.error('เกิดข้อผิดพลาดในการดึงล็อกการสรุป', {
                message: error.message,
                stack: error.stack
            });
            return [];
        }
    }
    
    emitLog(type, message, details = {}) {
        this.logger.info(message, details);
        if (global.io) {
            global.io.emit('summary_log', {
                type,
                message,
                details,
                timestamp: new Date().toISOString()
            });
        }
    }
    
    sanitizeDisplayName(displayName, userId) {
        if (!displayName ||
            (displayName === userId) ||
            (displayName.startsWith('U') && displayName.length > 30)) {
            return "LINE User";
        }
        return displayName;
    }
    
    ensureValidProfilePicture(pictureUrl) {
        if (!pictureUrl) {
            return null;
        }
        try {
            new URL(pictureUrl);
            return pictureUrl;
        } catch (error) {
            return null;
        }
    }
}

module.exports = EmailService;