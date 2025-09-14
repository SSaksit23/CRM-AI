const winston = require('winston');

// Create a logger for content cleaning
const cleanerLogger = winston.createLogger({
    level: 'info',
    format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.printf(({ timestamp, level, message, ...rest }) => {
            const extras = Object.keys(rest).length ? JSON.stringify(rest) : '';
            return `${timestamp} ${level.toUpperCase()}: ${message} ${extras}`;
        })
    ),
    transports: [
        new winston.transports.File({ 
            filename: 'logs/content-cleaner.log', 
            level: 'info'
        })
    ]
});

class MessageContentCleaner {
    /**
     * Convert markdown links to simple URLs
     * @param {string} text - The input text to process
     * @returns {string} Processed text with simplified URLs
     */
    static processUrls(text) {
        // Log the initial input
        cleanerLogger.info('Starting URL processing', { 
            inputLength: text ? text.length : 0 
        });

        if (!text) {
            cleanerLogger.warn('Empty text provided');
            return text;
        }

        // Regex to match markdown-style links and extract the URL
        const urlRegex = /\[([^\]]*?)\]\(([^)]+)\)/g;
        
        // Replace markdown links with just the URL
        const result = text.replace(urlRegex, '$2');

        // Log final result
        cleanerLogger.info('Final URL Processing', {
            inputLength: text.length,
            outputLength: result.length
        });

        return result;
    }

    // Alias for backwards compatibility
    static deduplicateContent(text) {
        return this.processUrls(text);
    }
}

module.exports = MessageContentCleaner;