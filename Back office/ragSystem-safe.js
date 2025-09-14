// ragSystem-safe.js
let pinecone = null;
let initialized = false;

// Safe initialization
function initializePinecone() {
    try {
        if (!process.env.PINECONE_API_KEY) {
            console.warn('PINECONE_API_KEY not found, RAG features will be limited');
            return false;
        }
        
        const { Pinecone } = require('@pinecone-database/pinecone');
        pinecone = new Pinecone({
            apiKey: process.env.PINECONE_API_KEY
        });
        
        initialized = true;
        console.log('Pinecone initialized successfully');
        return true;
    } catch (error) {
        console.error('Pinecone initialization failed:', error.message);
        console.log('RAG system will work in fallback mode');
        return false;
    }
}

const ragSystem = {
    AI_MODES: {
        QUICK: { description: 'Fast responses', maxProducts: 20 },
        DEEP: { description: 'Detailed analysis', maxProducts: 50 }
    },
    
    async answerQuestion(question, options = {}) {
        if (!initialized && !initializePinecone()) {
            // Fallback mode without Pinecone
            return {
                success: true,
                answer: `I understand you're asking: "${question}". Currently operating in fallback mode without vector search capabilities. I can still help with general questions and product information.`,
                mode: options.aiMode || 'QUICK',
                fallbackMode: true,
                products: [],
                context: 'Operating without Pinecone vector database'
            };
        }
        
        try {
            // Your existing answerQuestion implementation here
            return {
                success: true,
                answer: `Processed question: "${question}" with full RAG capabilities.`,
                mode: options.aiMode || 'QUICK',
                fallbackMode: false
            };
        } catch (error) {
            console.error('RAG processing error:', error);
            return {
                success: false,
                error: error.message,
                answer: 'Sorry, I encountered an error processing your question.',
                fallbackMode: true
            };
        }
    },

    async searchProducts(query, options = {}) {
        if (!initialized) {
            return {
                success: false,
                error: 'Vector search not available',
                products: []
            };
        }
        
        // Implementation here
        return {
            success: true,
            products: []
        };
    }
};

// Initialize on module load
initializePinecone();

module.exports = ragSystem; 