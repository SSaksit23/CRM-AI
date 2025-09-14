'use strict';

const { encode } = require('gpt-3-encoder'); // For token estimation

class UtilityService {
    constructor(logger, caches = {}) { // Pass cache instances: { main, conversation, productContext }
        this.logger = logger;
        this.caches = caches;
    }

    clearAllCaches() {
        try {
            let clearedCount = 0;
            if (this.caches.main && typeof this.caches.main.flushAll === 'function') {
                this.caches.main.flushAll();
                this.logger.info('Main cache cleared by UtilityService.');
                clearedCount++;
            }
            if (this.caches.conversation && typeof this.caches.conversation.flushAll === 'function') {
                this.caches.conversation.flushAll();
                this.logger.info('Conversation cache cleared by UtilityService.');
                clearedCount++;
            }
            if (this.caches.productContext && typeof this.caches.productContext.flushAll === 'function') {
                this.caches.productContext.flushAll();
                this.logger.info('Product context cache cleared by UtilityService.');
                clearedCount++;
            }
            if (clearedCount > 0) {
                 this.logger.info(`Total ${clearedCount} caches cleared successfully.`);
            } else {
                this.logger.warn('No cache instances provided or flushAll method not found for UtilityService.clearAllCaches.');
            }
            return true;
        } catch (error) {
            this.logger.error('Error clearing caches in UtilityService:', error);
            return false;
        }
    }

    estimateTokenCount(text) {
        try {
            if (!text) return 0;
            // Using gpt-3-encoder, which is a common library for this.
            // Note: This is an estimation and might not perfectly match Gemini's tokenization.
            const tokens = encode(text);
            return tokens.length;
        } catch (error) {
            this.logger.warn('Falling back to simple character-based token estimation due to encoder error:', error.message);
            // Fallback simple estimation (very rough)
            return Math.ceil(text.length / 4);
        }
    }

    // Health check related methods might need access to more components (model, API status)
    // For simplicity, this service might provide basic cache stats.
    // A more comprehensive health check would likely reside in the main EnhancedAIAssistant class.
    getCacheStats() {
        const stats = {};
        if (this.caches.main && typeof this.caches.main.getStats === 'function') {
            stats.main = this.caches.main.getStats();
        }
        if (this.caches.conversation && typeof this.caches.conversation.getStats === 'function') {
            stats.conversation = this.caches.conversation.getStats();
        }
        if (this.caches.productContext && typeof this.caches.productContext.getStats === 'function') {
            stats.productContext = this.caches.productContext.getStats();
        }
        return stats;
    }
}

module.exports = UtilityService;
