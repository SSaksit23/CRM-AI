'use strict';

class KnowledgeFormatter {
    constructor(logger) {
        this.logger = logger;
        
        // Configuration for knowledge formatting
        this.formatConfig = {
            sections: {
                basicInfo: {
                    enabled: true,
                    order: 1,
                    title: "ข้อมูลพื้นฐาน",
                    fields: [
                        { key: "category", label: "หมวดหมู่" },
                        { key: "file_name", label: "ชื่อไฟล์" },
                        { key: "created_at", label: "วันที่สร้าง" },
                        { key: "updated_at", label: "วันที่อัปเดต" },
                        { key: "source", label: "แหล่งที่มา" }
                    ]
                },
                content: {
                    enabled: true,
                    order: 2,
                    title: "เนื้อหา",
                    customFormatter: function(knowledge) {
                        try {
                            if (!knowledge.text) {
                                return null;
                            }
                            
                            const text = knowledge.text;
                            const maxLength = 500; // จำกัดความยาวสำหรับการแสดงผล
                            
                            if (text.length <= maxLength) {
                                return text;
                            }
                            
                            // ตัดข้อความและเพิ่ม ... ท้ายข้อความ
                            const truncated = text.substring(0, maxLength).trim();
                            const lastSpaceIndex = truncated.lastIndexOf(' ');
                            
                            if (lastSpaceIndex > 0) {
                                return truncated.substring(0, lastSpaceIndex) + '...';
                            }
                            
                            return truncated + '...';
                        } catch (error) {
                            this.logger.error('Error formatting knowledge content:', error);
                            return knowledge.text || '';
                        }
                    }
                },
                metadata: {
                    enabled: true,
                    order: 3,
                    title: "ข้อมูลเพิ่มเติม",
                    customFormatter: function(knowledge) {
                        try {
                            const lines = [];
                            
                            if (knowledge.tags && Array.isArray(knowledge.tags)) {
                                lines.push(`แท็ก: ${knowledge.tags.join(', ')}`);
                            }
                            
                            if (knowledge.word_count) {
                                lines.push(`จำนวนคำ: ${knowledge.word_count} คำ`);
                            }
                            
                            if (knowledge.language) {
                                lines.push(`ภาษา: ${knowledge.language}`);
                            }
                            
                            if (knowledge.confidence_score) {
                                lines.push(`คะแนนความเชื่อมั่น: ${(knowledge.confidence_score * 100).toFixed(1)}%`);
                            }
                            
                            if (knowledge.relevance_score) {
                                lines.push(`คะแนนความเกี่ยวข้อง: ${(knowledge.relevance_score * 100).toFixed(1)}%`);
                            }
                            
                            return lines.length > 0 ? lines.join('\n') : null;
                        } catch (error) {
                            this.logger.error('Error formatting knowledge metadata:', error);
                            return null;
                        }
                    }
                },
                relatedKnowledge: {
                    enabled: true,
                    order: 4,
                    title: "ความรู้ที่เกี่ยวข้อง",
                    iterateOver: "related_knowledge",
                    format: (related) => {
                        const lines = [];
                        if (related.title) lines.push(`${related.title}`);
                        if (related.category) lines.push(`หมวดหมู่: ${related.category}`);
                        if (related.similarity_score) {
                            lines.push(`ความคล้ายคลึง: ${(related.similarity_score * 100).toFixed(1)}%`);
                        }
                        return lines;
                    }
                }
            },
            indentation: {
                section: "",
                field: "  • ",
                subfield: "    ◦ "
            },
            maxContentLength: 100000,
            summaryLength: 200
        };
    }

    // Format single knowledge entry
    formatKnowledge(knowledge, index = 0, options = {}) {
        try {
            if (!knowledge) {
                this.logger.warn(`Cannot format undefined knowledge at index ${index}`);
                return `ความรู้อันดับที่ ${index + 1}: ไม่มีข้อมูล`;
            }

            const sections = [`ความรู้อันดับที่ ${index + 1}:`];
            
            this.logger.debug(`Formatting knowledge at index ${index}`, {
                category: knowledge.category || 'unknown',
                fileName: knowledge.file_name || 'unknown',
                textLength: knowledge.text ? knowledge.text.length : 0
            });
            
            const enabledSections = Object.entries(this.formatConfig.sections)
                .filter(([, config]) => config.enabled)
                .sort(([, a], [, b]) => a.order - b.order);

            let sectionsAdded = 0;
            for (const [sectionKey, sectionConfig] of enabledSections) {
                try {
                    const formattedSection = this.formatSection(knowledge, sectionConfig);
                    if (formattedSection) {
                        sections.push(formattedSection);
                        sectionsAdded++;
                    }
                } catch (sectionError) {
                    this.logger.warn(`Error formatting section ${sectionKey} for knowledge ${index}`, {
                        error: sectionError.message,
                        category: knowledge.category || 'unknown'
                    });
                }
            }

            // If no sections were added, create a fallback format
            if (sectionsAdded === 0) {
                this.logger.warn(`No sections could be formatted for knowledge ${index}, using fallback`);
                return this.generateFallbackKnowledgeFormat(knowledge, index);
            }

            const result = sections.filter(Boolean).join('\n');
            this.logger.debug(`Formatted knowledge ${index} successfully`, {
                category: knowledge.category || 'unknown',
                sectionCount: sectionsAdded,
                resultLength: result.length
            });
            
            return result;
        } catch (error) {
            this.logger.error(`Error formatting knowledge at index ${index}:`, {
                error: error.message,
                stack: error.stack
            });
            
            return this.generateFallbackKnowledgeFormat(knowledge, index);
        }
    }

    // Format multiple knowledge entries
    formatKnowledgeList(knowledgeList, options = {}) {
        if (!knowledgeList) {
            this.logger.warn('Null knowledge list received');
            return 'ขออภัย ไม่พบข้อมูลความรู้ในระบบ';
        }
        
        if (!Array.isArray(knowledgeList)) {
            this.logger.warn('Invalid knowledge list data type', { 
                type: typeof knowledgeList
            });
            return 'ขออภัย ข้อมูลความรู้ไม่อยู่ในรูปแบบที่ถูกต้อง';
        }
        
        if (knowledgeList.length === 0) {
            this.logger.warn('Empty knowledge list received');
            return 'ขออภัย ไม่พบความรู้ที่ตรงกับคำค้นหาของคุณ กรุณาลองใช้คำค้นหาอื่น';
        }

        this.logger.info('Starting knowledge list formatting', {
            knowledgeCount: knowledgeList.length,
            formatConfig: Object.keys(this.formatConfig.sections)
        });
        
        const formattedKnowledge = knowledgeList.map((knowledge, index) => {
            return this.formatKnowledge(knowledge, index, options);
        }).join('\n\n---\n\n');
        
        this.logger.info('Knowledge list formatting completed', {
            inputCount: knowledgeList.length,
            outputLength: formattedKnowledge.length
        });
        
        return formattedKnowledge;
    }

    // Format section of knowledge information
    formatSection(knowledge, sectionConfig) {
        try {
            const lines = [];
            if (sectionConfig.title) {
                lines.push(`${this.formatConfig.indentation.section}• ${sectionConfig.title}:`);
            }

            // Use custom formatter if provided
            if (typeof sectionConfig.customFormatter === 'function') {
                try {
                    const formattedContent = sectionConfig.customFormatter.call(this, knowledge);
                    if (formattedContent) {
                        formattedContent.split('\n').forEach(line => {
                            lines.push(`${this.formatConfig.indentation.field}${line}`);
                        });
                    }
                } catch (customFormatterError) {
                    this.logger.warn(`Error in custom formatter for ${sectionConfig.title}:`, {
                        error: customFormatterError.message
                    });
                }
            }

            // Process regular fields
            if (sectionConfig.fields) {
                for (const field of sectionConfig.fields) {
                    try {
                        const value = this.getNestedValue(knowledge, field.key);
                        if (value !== undefined && value !== null && value !== '') {
                            const suffix = field.suffix ? ` ${field.suffix}` : '';
                            lines.push(`${this.formatConfig.indentation.field}${field.label}: ${value}${suffix}`);
                        }
                    } catch (fieldError) {
                        this.logger.warn(`Error formatting field ${field.label}:`, fieldError);
                    }
                }
            }

            // Process iterable fields
            if (sectionConfig.iterateOver) {
                try {
                    const items = this.getNestedValue(knowledge, sectionConfig.iterateOver);
                    
                    if (Array.isArray(items) && items.length > 0) {
                        items.forEach(item => {
                            try {
                                const formattedLines = sectionConfig.format(item);
                                if (Array.isArray(formattedLines)) {
                                    formattedLines.forEach(line => 
                                        lines.push(`${this.formatConfig.indentation.field}${line}`));
                                } else if (formattedLines) {
                                    lines.push(`${this.formatConfig.indentation.field}${formattedLines}`);
                                }
                            } catch (itemError) {
                                this.logger.warn(`Error formatting iterable item:`, {
                                    error: itemError.message
                                });
                            }
                        });
                    }
                } catch (iterableError) {
                    this.logger.warn(`Error processing iterable field:`, {
                        error: iterableError.message,
                        section: sectionConfig.title
                    });
                }
            }

            return lines.length > 1 ? lines.join('\n') : '';
        } catch (error) {
            this.logger.error(`Error formatting section ${sectionConfig.title}:`, {
                error: error.message
            });
            return '';
        }
    }

    // Generate fallback format for knowledge when normal formatting fails
    generateFallbackKnowledgeFormat(knowledge, index) {
        try {
            const lines = [`ความรู้อันดับที่ ${index + 1}:`];
            
            if (knowledge.category) {
                lines.push(`• หมวดหมู่: ${knowledge.category}`);
            }
            
            if (knowledge.file_name) {
                lines.push(`• ชื่อไฟล์: ${knowledge.file_name}`);
            }
            
            if (knowledge.text) {
                const maxLength = 300;
                const text = knowledge.text.length > maxLength 
                    ? knowledge.text.substring(0, maxLength) + '...'
                    : knowledge.text;
                lines.push(`• เนื้อหา: ${text}`);
            }
            
            if (knowledge.created_at) {
                lines.push(`• วันที่สร้าง: ${knowledge.created_at}`);
            }
            
            this.logger.info(`Created fallback format for knowledge ${index}`, {
                lineCount: lines.length,
                category: knowledge.category || 'unknown'
            });
            
            return lines.join('\n');
        } catch (fallbackError) {
            this.logger.error(`Error creating fallback format for knowledge ${index}:`, fallbackError);
            return `ความรู้อันดับที่ ${index + 1}: ข้อมูลไม่สมบูรณ์`;
        }
    }

    // Extract nested values safely
    getNestedValue(obj, path) {
        try {
            if (typeof path === 'string') return obj[path];
            
            return path.reduce((current, key) => {
                if (current === undefined || current === null) return undefined;
                return current[key];
            }, obj);
        } catch (error) {
            this.logger.warn(`Error getting nested value for path: ${Array.isArray(path) ? path.join('.') : path}`);
            return undefined;
        }
    }

    // Create knowledge summary
    createSummary(knowledgeList, maxItems = 5) {
        try {
            if (!Array.isArray(knowledgeList) || knowledgeList.length === 0) {
                return 'ไม่พบข้อมูลความรู้';
            }

            const summary = {
                totalCount: knowledgeList.length,
                categories: {},
                topResults: knowledgeList.slice(0, maxItems).map(knowledge => ({
                    category: knowledge.category,
                    file_name: knowledge.file_name,
                    preview: knowledge.text ? knowledge.text.substring(0, 100) + '...' : 'ไม่มีเนื้อหา'
                }))
            };

            // Count by categories
            knowledgeList.forEach(knowledge => {
                const category = knowledge.category || 'ไม่ระบุหมวดหมู่';
                summary.categories[category] = (summary.categories[category] || 0) + 1;
            });

            return summary;
        } catch (error) {
            this.logger.error('Error creating knowledge summary:', error);
            return { error: 'ไม่สามารถสร้างสรุปข้อมูลได้' };
        }
    }

    // Format summary for display
    formatSummary(summary) {
        try {
            if (summary.error) {
                return summary.error;
            }

            const lines = [];
            lines.push(`สรุปผลการค้นหา: พบ ${summary.totalCount} รายการ`);
            lines.push('');
            
            if (Object.keys(summary.categories).length > 0) {
                lines.push('การจำแนกตามหมวดหมู่:');
                Object.entries(summary.categories).forEach(([category, count]) => {
                    lines.push(`  • ${category}: ${count} รายการ`);
                });
                lines.push('');
            }

            if (summary.topResults && summary.topResults.length > 0) {
                lines.push('ตัวอย่างผลลัพธ์:');
                summary.topResults.forEach((result, index) => {
                    lines.push(`  ${index + 1}. [${result.category}] ${result.file_name}`);
                    lines.push(`     ${result.preview}`);
                });
            }

            return lines.join('\n');
        } catch (error) {
            this.logger.error('Error formatting summary:', error);
            return 'ไม่สามารถจัดรูปแบบสรุปข้อมูลได้';
        }
    }

    // Update formatter configuration
    updateConfig(newConfig) {
        try {
            this.logger.info('Updating knowledge formatter configuration');
            this.formatConfig = this.deepMerge(this.formatConfig, newConfig);
            this.logger.info('Knowledge formatter configuration updated successfully');
            return true;
        } catch (error) {
            this.logger.error('Error updating format configuration:', error);
            return false;
        }
    }

    // Get current configuration
    getConfig() {
        return JSON.parse(JSON.stringify(this.formatConfig));
    }

    // Reset to default configuration
    resetConfig() {
        try {
            this.formatConfig = this.getDefaultConfig();
            this.logger.info('Knowledge formatter configuration reset to defaults');
            return true;
        } catch (error) {
            this.logger.error('Error resetting configuration:', error);
            return false;
        }
    }

    // Helper method for deep merge
    deepMerge(target, source) {
        const isObject = (obj) => obj && typeof obj === 'object' && !Array.isArray(obj);
        
        if (!isObject(target) || !isObject(source)) {
            return source;
        }

        Object.keys(source).forEach(key => {
            const targetValue = target[key];
            const sourceValue = source[key];

            if (Array.isArray(targetValue) && Array.isArray(sourceValue)) {
                target[key] = sourceValue;
            } else if (isObject(targetValue) && isObject(sourceValue)) {
                target[key] = this.deepMerge(Object.assign({}, targetValue), sourceValue);
            } else {
                target[key] = sourceValue;
            }
        });

        return target;
    }

    // Get default configuration
    getDefaultConfig() {
        return {
            sections: {
                basicInfo: {
                    enabled: true,
                    order: 1,
                    title: "ข้อมูลพื้นฐาน",
                    fields: [
                        { key: "category", label: "หมวดหมู่" },
                        { key: "file_name", label: "ชื่อไฟล์" },
                        { key: "created_at", label: "วันที่สร้าง" },
                        { key: "updated_at", label: "วันที่อัปเดต" }
                    ]
                }
            },
            indentation: {
                section: "",
                field: "  • ",
                subfield: "    ◦ "
            },
            maxContentLength: 1000000,
            summaryLength: 20000
        };
    }
}

module.exports = KnowledgeFormatter;