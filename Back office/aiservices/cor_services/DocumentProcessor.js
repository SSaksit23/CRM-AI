'use strict';

const fs = require('fs-extra');
const mammoth = require('mammoth');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const path = require('path');

class DocumentProcessor {
    constructor(logger) {
        this.logger = logger;
        
        // Gemini API configuration
        this.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'AIzaSyCZD53uMs_V6mgptHIRRPP1g9kG6kOWYB8';
        
        try {
            this.genAI = new GoogleGenerativeAI(this.GEMINI_API_KEY);
            this.model = this.genAI.getGenerativeModel({ 
                model: "gemini-2.5-pro",
                generationConfig: {
                    temperature: 0.3, 
                    topP: 0.8,
                    topK: 40,
                    maxOutputTokens: 65000
                }
            });
            this.logger.info('DocumentProcessor initialized with Gemini 2.5 Pro');
        } catch (initError) {
            this.logger.error('Failed to initialize Gemini API:', initError);
            this.genAI = null;
            this.model = null;
        }
    }

    // ทดสอบ Gemini API
    async testGeminiAPI() {
        try {
            if (!this.model) {
                throw new Error('Gemini model not initialized');
            }

            const testPrompt = 'กรุณาตอบ "ระบบพร้อมใช้งาน" หากคุณสามารถอ่านข้อความนี้ได้';
            const result = await this.model.generateContent(testPrompt);
            const response = await result.response;
            const text = response.text();

            this.logger.info('Gemini API test successful');
            return { success: true, response: text };
        } catch (error) {
            this.logger.error('Gemini API test failed:', error);
            return { success: false, error: error.message };
        }
    }

    // สกัดเนื้อหาจาก PDF ด้วย Gemini 2.5 Pro
    async extractPDFContentWithGemini(filePath, customName, category, description) {
        try {
            this.logger.info('Extracting PDF content with Gemini 2.5 Pro...');

            if (!this.model) {
                throw new Error('Gemini model not initialized');
            }

            // อ่าน PDF file
            const pdfBuffer = await fs.readFile(filePath);
            const pdfSizeMB = pdfBuffer.length / (1024 * 1024);

            this.logger.info('PDF file details:', {
                pdfSizeMB: pdfSizeMB.toFixed(2),
                pdfPath: filePath,
                customName,
                category
            });

            if (pdfSizeMB > 20) {
                throw new Error(`PDF size ${pdfSizeMB.toFixed(2)}MB exceeds Gemini limit of 20MB`);
            }

            // เตรียมข้อมูลสำหรับ Gemini
            const fileBase64 = pdfBuffer.toString('base64');
            const filePart = {
                inlineData: {
                    data: fileBase64,
                    mimeType: 'application/pdf'
                }
            };

            // สร้าง prompt ที่เฉพาะเจาะจงสำหรับการแยกข้อความภาษาไทย
            const prompt = `กรุณาอ่านและแยกข้อความทั้งหมดจากไฟล์ PDF นี้อย่างละเอียดและแม่นยำ:

เอกสาร: ${customName}
หมวดหมู่: ${category}
${description ? `คำอธิบาย: ${description}` : ''}

คำแนะนำ:
1. แยกข้อความทั้งหมดออกมาตามลำดับที่ปรากฏในเอกสาร
2. รักษาโครงสร้างและการจัดรูปแบบของเอกสาร (หัวข้อ, หัวข้อย่อย, ย่อหน้า)
3. ให้ความสำคัญกับข้อความภาษาไทยและอังกฤษ
4. รวมตารางและรายการต่างๆ ด้วย
5. ระบุหัวข้อหลักและหัวข้อย่อยให้ชัดเจน
6. อย่าสรุปหรือตีความ แค่แยกข้อความตามที่มีในเอกสาร
7. หากมีข้อความที่อ่านไม่ออก ให้ระบุว่า [ข้อความไม่ชัดเจน]

กรุณาเริ่มต้นด้วย "=== เนื้อหาเอกสาร ===" และจบด้วย "=== จบเอกสาร ==="`;

            this.logger.info('Sending PDF to Gemini 2.5 Pro for content extraction...');

            const startTime = Date.now();
            const result = await this.model.generateContent([prompt, filePart]);
            const response = await result.response;
            const extractedText = response.text();
            const processingTime = Date.now() - startTime;

            this.logger.info('Gemini PDF extraction successful:', {
                processingTime: processingTime,
                extractedTextLength: extractedText ? extractedText.length : 0,
                textPreview: extractedText ? extractedText.substring(0, 300) + '...' : 'no text',
                wordCount: extractedText ? extractedText.split(/\s+/).length : 0
            });

            if (!extractedText || extractedText.length < 100) {
                throw new Error('Gemini returned insufficient content from PDF');
            }

            // ตรวจสอบและปรับปรุงเนื้อหา
            let cleanedText = extractedText;
            
            // ลบข้อความที่ไม่จำเป็น
            cleanedText = cleanedText.replace(/^=== เนื้อหาเอกสาร ===\s*/i, '');
            cleanedText = cleanedText.replace(/\s*=== จบเอกสาร ===$/i, '');
            
            // ปรับปรุงการจัดรูปแบบ
            cleanedText = cleanedText
                .replace(/\n\s*\n\s*\n/g, '\n\n') // ลด newlines ที่มากเกินไป
                .replace(/^\s+|\s+$/g, '') // ลบช่องว่างต้นและท้าย
                .trim();

            return {
                success: true,
                text: cleanedText,
                processingTime: processingTime,
                method: 'gemini_2.5_pro_pdf_extraction',
                structure: {
                    title: customName,
                    pages: 'Auto-detected from PDF',
                    document_type: 'PDF Document',
                    language: 'Thai/English',
                    word_count: cleanedText.split(/\s+/).length,
                    char_count: cleanedText.length
                }
            };

        } catch (error) {
            this.logger.error('Gemini PDF extraction failed:', error);
            throw error;
        }
    }

    // สร้าง fallback text สำหรับ PDF ที่ประมวลผลไม่ได้
    async createPDFFallbackText(filePath, customName, category, description) {
        try {
            this.logger.info('Creating PDF fallback text...');

            const fileName = path.basename(filePath);
            const stats = await fs.stat(filePath);
            const fileSizeMB = (stats.size / (1024 * 1024)).toFixed(2);

            const fallbackText = `เอกสาร PDF: ${customName}

หมวดหมู่: ${category}
${description ? `คำอธิบาย: ${description}` : ''}

รายละเอียดไฟล์:
- ชื่อไฟล์: ${fileName}
- ขนาดไฟล์: ${fileSizeMB} MB
- วันที่สร้าง: ${new Date(stats.birthtime).toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
})}
- วันที่แก้ไขล่าสุด: ${new Date(stats.mtime).toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
})}

เนื้อหาเอกสาร:
ไฟล์นี้เป็นเอกสาร PDF ประเภท "${category}" ที่มีชื่อเรื่อง "${customName}"

ข้อมูลเบื้องต้น:
- ขนาดไฟล์ ${fileSizeMB} MB แสดงว่าน่าจะมีเนื้อหาที่ค่อนข้างครบถ้วน
- อาจประกอบด้วยข้อความ รูปภาพ ตาราง หรือแผนภูมิ
- เนื้อหาเกี่ยวข้องกับหมวดหมู่ ${category}
- ${description ? `มีคำอธิบายเพิ่มเติมว่า: ${description}` : 'ไม่มีคำอธิบายเพิ่มเติม'}

หมายเหตุ: 
ไฟล์นี้ไม่สามารถประมวลผลด้วย Gemini AI ได้ในขณะนี้ 
เนื้อหาข้างต้นสร้างจากข้อมูลพื้นฐานของไฟล์เท่านั้น
หากต้องการเนื้อหาที่แท้จริง กรุณาลองอัปโหลดไฟล์ใหม่หรือแปลงเป็นรูปแบบอื่น`;

            return {
                success: true,
                text: fallbackText,
                method: 'pdf_fallback_metadata',
                structure: {
                    title: customName,
                    document_type: 'PDF Metadata Only',
                    language: 'Thai',
                    file_size: fileSizeMB + ' MB'
                }
            };

        } catch (error) {
            this.logger.error('PDF fallback text creation failed:', error);
            throw error;
        }
    }

    // ประมวลผลไฟล์ PDF หลัก
    async processPDF(filePath, options = {}) {
        const { customName, category, description = '' } = options;
        
        try {
            this.logger.info(`=== เริ่มประมวลผล PDF ด้วย Gemini 2.5 Pro ===`, {
                filePath: filePath,
                customName: customName,
                category: category
            });
            
            let processedResult;
            let processingMethod;

            // ลองใช้ Gemini 2.5 Pro สำหรับ OCR ก่อน
            if (this.model) {
                try {
                    this.logger.info('Testing Gemini API connection...');
                    const apiTest = await this.testGeminiAPI();
                    
                    if (apiTest.success) {
                        this.logger.info('Gemini API ready, processing PDF with OCR...');
                        
                        const extractionResult = await this.extractPDFContentWithGemini(
                            filePath, 
                            customName, 
                            category, 
                            description
                        );
                        
                        if (extractionResult.success && extractionResult.text.length > 200) {
                            processedResult = extractionResult;
                            processingMethod = 'gemini_2.5_pro_ocr';
                            
                            this.logger.info('PDF OCR with Gemini 2.5 Pro successful', {
                                textLength: extractionResult.text.length,
                                wordCount: extractionResult.structure.word_count
                            });
                        } else {
                            this.logger.warn('Gemini extraction returned insufficient content');
                        }
                    } else {
                        this.logger.warn('Gemini API test failed:', apiTest.error);
                    }
                } catch (geminiError) {
                    this.logger.warn('Gemini PDF processing failed:', geminiError.message);
                }
            }

            // Fallback หาก Gemini ไม่สามารถประมวลผลได้
            if (!processedResult) {
                this.logger.info('Using PDF fallback method...');
                processedResult = await this.createPDFFallbackText(filePath, customName, category, description);
                processingMethod = 'pdf_metadata_fallback';
            }

            // สร้างเนื้อหาสำหรับเก็บใน Knowledge Base
            const annotatedContent = `=== เอกสาร PDF ===
ชื่อเอกสาร: ${customName}
หมวดหมู่: ${category}
${description ? `คำอธิบาย: ${description}` : ''}
ประเภทไฟล์: Adobe PDF Document
วิธีการประมวลผล: ${processingMethod === 'gemini_2.5_pro_ocr' ? 'Gemini 2.5 Pro OCR' : 'PDF Metadata Analysis'}
วันที่ประมวลผล: ${new Date().toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'long', 
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
})}
ขนาดเนื้อหา: ${processedResult.text.length} ตัวอักษร
จำนวนคำ: ${processedResult.text.split(/\s+/).length} คำ

=== โครงสร้างเอกสาร ===
หัวข้อ: ${processedResult.structure?.title || customName}
ประเภท: ${processedResult.structure?.document_type || 'เอกสารทั่วไป'}
ภาษา: ${processedResult.structure?.language || 'ไทย/อังกฤษ'}
${processedResult.structure?.pages ? `หน้า: ${processedResult.structure.pages}` : ''}

=== เนื้อหาเอกสาร ===

${processedResult.text}

=== จบเอกสาร PDF ===`;

            // แบ่งข้อมูลเป็น chunks เพื่อการจัดเก็บ
            const chunks = this.chunkText(annotatedContent, 8000);
            
            const dataItems = chunks.map((chunk, index) => ({
                id: `pdf_${Date.now()}_${index}`,
                text: chunk,
                source: 'pdf_document',
                metadata: {
                    customName: customName,
                    category: category,
                    description: description,
                    chunkIndex: index,
                    totalChunks: chunks.length,
                    structure: processedResult.structure,
                    contentType: 'pdf_document',
                    processingMethod: processingMethod,
                    hasOCR: processingMethod === 'gemini_2.5_pro_ocr',
                    language: 'th',
                    documentTitle: processedResult.structure?.title || customName,
                    wordCount: processedResult.structure?.word_count,
                    charCount: processedResult.structure?.char_count
                }
            }));

            this.logger.info('=== PDF ประมวลผลเสร็จสิ้น ===', {
                customName: customName,
                totalChunks: chunks.length,
                processingMethod: processingMethod,
                hasOCR: processingMethod === 'gemini_2.5_pro_ocr',
                contentLength: processedResult.text.length
            });

            return {
                type: 'pdf',
                content: processedResult.text,
                data: dataItems,
                metadata: {
                    customName: customName,
                    category: category,
                    description: description,
                    structure: processedResult.structure,
                    processingMethod: processingMethod,
                    hasOCR: processingMethod === 'gemini_2.5_pro_ocr',
                    totalLength: processedResult.text.length,
                    totalChunks: chunks.length,
                    processingTime: processedResult.processingTime || 0,
                    language: 'th'
                }
            };

        } catch (error) {
            this.logger.error('Error processing PDF:', error);
            throw new Error(`PDF processing failed: ${error.message}`);
        }
    }

    // ประมวลผลไฟล์ Word
    async processWord(filePath, options = {}) {
        const { customName, category, description = '' } = options;
        
        try {
            this.logger.info(`Processing Word file: ${filePath} as "${customName}" in category "${category}"`);
            
            const result = await mammoth.extractRawText({ path: filePath });
            const text = result.value;
            
            if (!text || text.trim().length < 10) {
                throw new Error('ไม่สามารถแยกข้อความจากไฟล์ Word ได้หรือไฟล์ว่างเปล่า');
            }
            
            // ปรับปรุงข้อความ
            const cleanedText = text
                .replace(/\r\n/g, '\n')
                .replace(/\n\s*\n\s*\n/g, '\n\n')
                .trim();
            
            const annotatedContent = `=== เอกสาร Word ===
ชื่อเอกสาร: ${customName}
หมวดหมู่: ${category}
${description ? `คำอธิบาย: ${description}` : ''}
ประเภทไฟล์: Microsoft Word Document
วิธีการประมวลผล: Mammoth Text Extraction
วันที่ประมวลผล: ${new Date().toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
})}
ขนาดเนื้อหา: ${cleanedText.length} ตัวอักษร
จำนวนคำ: ${cleanedText.split(/\s+/).length} คำ
จำนวนบรรทัด: ${cleanedText.split('\n').length} บรรทัด

=== เนื้อหาเอกสาร ===

${cleanedText}

=== จบเอกสาร Word ===`;
            
            const chunks = this.chunkText(annotatedContent, 8000);
            
            const dataItems = chunks.map((chunk, index) => ({
                id: `word_${Date.now()}_${index}`,
                text: chunk,
                source: 'word_document',
                metadata: {
                    customName: customName,
                    category: category,
                    description: description,
                    chunkIndex: index,
                    totalChunks: chunks.length,
                    contentType: 'word_document',
                    language: 'th',
                    wordCount: cleanedText.split(/\s+/).length,
                    lineCount: cleanedText.split('\n').length,
                    warnings: result.messages || []
                }
            }));
            
            return {
                type: 'word',
                content: cleanedText,
                data: dataItems,
                metadata: {
                    customName: customName,
                    category: category,
                    description: description,
                    warnings: result.messages || [],
                    processingMethod: 'mammoth_extraction',
                    totalLength: cleanedText.length,
                    wordCount: cleanedText.split(/\s+/).length,
                    totalChunks: chunks.length,
                    language: 'th'
                }
            };
        } catch (error) {
            this.logger.error('Error processing Word:', error);
            throw new Error(`Word processing failed: ${error.message}`);
        }
    }

    // ประมวลผลไฟล์ Text
    async processText(filePath, options = {}) {
        const { customName, category, description = '' } = options;
        
        try {
            this.logger.info(`Processing Text file: ${filePath} as "${customName}" in category "${category}"`);
            
            const content = await fs.readFile(filePath, 'utf8');
            
            if (!content || content.trim().length < 10) {
                throw new Error('ไฟล์ Text ว่างเปล่าหรือสั้นเกินไป');
            }
            
            const cleanedText = content
                .replace(/\r\n/g, '\n')
                .replace(/\n\s*\n\s*\n/g, '\n\n')
                .trim();
            
            const annotatedContent = `=== ไฟล์ข้อความ ===
ชื่อเอกสาร: ${customName}
หมวดหมู่: ${category}
${description ? `คำอธิบาย: ${description}` : ''}
ประเภทไฟล์: Plain Text Document
วิธีการประมวลผล: Direct Text Reading
วันที่ประมวลผล: ${new Date().toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
})}
ขนาดเนื้อหา: ${cleanedText.length} ตัวอักษร
จำนวนคำ: ${cleanedText.split(/\s+/).length} คำ
จำนวนบรรทัด: ${cleanedText.split('\n').length} บรรทัด

=== เนื้อหาเอกสาร ===

${cleanedText}

=== จบไฟล์ข้อความ ===`;
            
            const chunks = this.chunkText(annotatedContent, 8000);
            
            const dataItems = chunks.map((chunk, index) => ({
                id: `text_${Date.now()}_${index}`,
                text: chunk,
                source: 'text_document',
                metadata: {
                    customName: customName,
                    category: category,
                    description: description,
                    chunkIndex: index,
                    totalChunks: chunks.length,
                    contentType: 'text_document',
                    language: 'th',
                    wordCount: cleanedText.split(/\s+/).length,
                    lineCount: cleanedText.split('\n').length
                }
            }));
            
            return {
                type: 'text',
                content: cleanedText,
                data: dataItems,
                metadata: {
                    customName: customName,
                    category: category,
                    description: description,
                    processingMethod: 'direct_text_reading',
                    totalLength: cleanedText.length,
                    wordCount: cleanedText.split(/\s+/).length,
                    totalChunks: chunks.length,
                    language: 'th'
                }
            };
        } catch (error) {
            this.logger.error('Error processing Text:', error);
            throw new Error(`Text processing failed: ${error.message}`);
        }
    }

    // แยกข้อความเป็น chunks
    chunkText(text, maxChunkSize = 8000) {
        const chunks = [];
        
        if (text.length <= maxChunkSize) {
            return [text];
        }
        
        // แยกตาม paragraph ก่อน
        const paragraphs = text.split('\n\n');
        let currentChunk = '';
        
        for (const paragraph of paragraphs) {
            const potentialChunk = currentChunk + (currentChunk ? '\n\n' : '') + paragraph;
            
            if (potentialChunk.length > maxChunkSize && currentChunk.length > 0) {
                chunks.push(currentChunk.trim());
                currentChunk = paragraph;
            } else {
                currentChunk = potentialChunk;
            }
        }
        
        if (currentChunk.trim()) {
            chunks.push(currentChunk.trim());
        }
        
        // แยก chunks ที่ยังใหญ่เกินไป
        const finalChunks = [];
        for (const chunk of chunks) {
            if (chunk.length > maxChunkSize) {
                // แยกตามประโยค
                const sentences = chunk.split(/[.!?]\s+/);
                let sentenceChunk = '';
                
                for (const sentence of sentences) {
                    const potentialSentenceChunk = sentenceChunk + (sentenceChunk ? '. ' : '') + sentence;
                    
                    if (potentialSentenceChunk.length > maxChunkSize && sentenceChunk.length > 0) {
                        finalChunks.push(sentenceChunk.trim());
                        sentenceChunk = sentence;
                    } else {
                        sentenceChunk = potentialSentenceChunk;
                    }
                }
                
                if (sentenceChunk.trim()) {
                    finalChunks.push(sentenceChunk.trim());
                }
            } else {
                finalChunks.push(chunk);
            }
        }
        
        return finalChunks.filter(chunk => chunk.length > 50); // ลบ chunk ที่สั้นเกินไป
    }

    // ประมวลผลไฟล์ตามประเภท
    async processFile(filePath, fileType, options = {}) {
        try {
            this.logger.info(`Processing file: ${filePath}, type: ${fileType}`);
            
            switch (fileType.toLowerCase()) {
                case 'pdf':
                    return await this.processPDF(filePath, options);
                case 'docx':
                case 'doc':
                    return await this.processWord(filePath, options);
                case 'txt':
                    return await this.processText(filePath, options);
                default:
                    throw new Error(`Unsupported file type: ${fileType}`);
            }
        } catch (error) {
            this.logger.error(`Error processing ${fileType} file:`, error);
            throw error;
        }
    }
}

module.exports = DocumentProcessor;