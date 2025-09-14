// test-gemini.js
require('dotenv').config(); // เพิ่มบรรทัดนี้

const { GoogleGenerativeAI } = require('@google/generative-ai');

async function testGemini() {
    try {
        console.log('API Key:', process.env.GEMINI_API_KEY ? 'Found' : 'Not found');
        
        if (!process.env.GEMINI_API_KEY) {
            throw new Error('GEMINI_API_KEY not found in environment variables');
        }

        const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
        
        const model = genAI.getGenerativeModel({
            model: 'gemini-2.5-pro',
            generationConfig: {
                temperature: 0.7,
                topK: 40,
                topP: 0.9,
                maxOutputTokens: 100
            }
        });

        console.log('Testing Gemini API v1...');
        const result = await model.generateContent('Hello, please say "Test successful"');
        const response = result.response.text();
        
        console.log('✅ Test successful:', response);
        return true;
    } catch (error) {
        console.error('❌ Test failed:', error.message);
        return false;
    }
}

testGemini();