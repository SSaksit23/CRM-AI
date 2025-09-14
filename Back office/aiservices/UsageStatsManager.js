'use strict';

const fs = require('fs').promises;
const path = require('path');

class UsageStatsManager {
    constructor(logger, costConfig) {
        this.logger = logger;
        this.costConfig = costConfig; // Passed from ConfigManager or main class
        this.statsFilePath = path.join(__dirname, 'data', 'usage_stats.json'); // Adjusted path
        this.usageStats = {
            totalRequests: 0,
            totalInputTokens: 0,
            totalOutputTokens: 0,
            totalCachedTokens: 0, // If you implement response caching
            costs: { input: 0, output: 0, caching: 0 }
        };
        this._loadUsageStats().catch(err => this.logger.error("Failed to load usage stats on init:", err));
    }

    async _loadUsageStats() {
        try {
            await fs.access(this.statsFilePath);
            const data = await fs.readFile(this.statsFilePath, 'utf8');
            this.usageStats = JSON.parse(data);
            this.logger.info('Usage stats loaded successfully by UsageStatsManager.');
        } catch (error) {
            if (error.code === 'ENOENT') {
                this.logger.warn(`Usage stats file not found at ${this.statsFilePath}. Creating a new one.`);
                await this._saveUsageStats(); // Create if not exists
            } else {
                this.logger.error('Error loading usage stats in UsageStatsManager:', error);
                // Potentially reset to default if file is corrupt
                this.usageStats = { totalRequests: 0, totalInputTokens: 0, totalOutputTokens: 0, totalCachedTokens: 0, costs: { input: 0, output: 0, caching: 0 } };
            }
        }
    }

    async _saveUsageStats() {
        try {
            await fs.mkdir(path.dirname(this.statsFilePath), { recursive: true }); // Ensure directory exists
            await fs.writeFile(this.statsFilePath, JSON.stringify(this.usageStats, null, 2), 'utf8');
            this.logger.info('Usage stats saved successfully by UsageStatsManager.');
        } catch (error) {
            this.logger.error('Error saving usage stats in UsageStatsManager:', error);
            throw error; // Re-throw
        }
    }

    async updateUsageStats({ input = 0, output = 0, cached = 0 }) {
        try {
            this.usageStats.totalRequests++;
            this.usageStats.totalInputTokens += input;
            this.usageStats.totalOutputTokens += output;
            this.usageStats.totalCachedTokens += cached; // For future use

            const costs = this.calculateResponseCosts({ input, output }); // Calculate costs for current request
            this.usageStats.costs.input += costs.input;
            this.usageStats.costs.output += costs.output;
            // this.usageStats.costs.caching += costs.caching; // If you implement caching cost

            await this._saveUsageStats();
            return this.usageStats;
        } catch (error) {
            this.logger.error('Error updating usage stats in UsageStatsManager:', error);
            return this.usageStats; // Return current (possibly outdated) stats
        }
    }
    
    calculateCosts(tokens, type) { // type can be 'input', 'output', 'caching'
        try {
            if (!this.costConfig || !this.costConfig.rates || !this.costConfig.rates[type]) {
                this.logger.warn(`Cost configuration or rate for type '${type}' is missing.`);
                return 0;
            }
            const isLongPrompt = tokens > (this.costConfig.longPromptThreshold || Infinity);
            const rate = this.costConfig.rates[type][isLongPrompt ? 'long' : 'normal'];
            if (typeof rate !== 'number') {
                 this.logger.warn(`Rate for type '${type}' (long: ${isLongPrompt}) is not a number: ${rate}`);
                 return 0;
            }
            return (tokens * rate) / 1000000; // Cost per million tokens
        } catch (error) {
            this.logger.error(`Error calculating costs for type ${type}:`, error);
            return 0;
        }
    }

    calculateResponseCosts({ input = 0, output = 0 }) {
        return {
            input: this.calculateCosts(input, 'input'),
            output: this.calculateCosts(output, 'output'),
            // caching: this.calculateCosts(input + output, 'caching') // Example for caching
        };
    }

    getUsageStats(cacheStats = {}) { // Optionally pass cache stats from main class
        return {
            ...this.usageStats,
            timestamp: Date.now(),
            cacheStats: cacheStats // Include stats from NodeCache instances
        };
    }

    async _getLastStatsUpdate() {
        try {
            const stats = await fs.stat(this.statsFilePath);
            return stats.mtime; // Modification time
        } catch (error) {
            // If file doesn't exist or other error
            return null;
        }
    }
}

module.exports = UsageStatsManager;
