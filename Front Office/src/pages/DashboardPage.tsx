// DashboardPage.tsx

import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { tomorrow, prism } from 'react-syntax-highlighter/dist/esm/styles/prism';
import {
 Row, Col, Alert, Card, Table, Badge, Button, Tab, Container, Tabs, Accordion, ProgressBar, Form, Spinner, Dropdown
} from 'react-bootstrap';

// Import modularized components and functions
import { apiService } from './DashboardModels/apiService';
import { SyncResult, SearchFilters } from './DashboardModels/types';
import { InterestChart, MovementStatusChart, StockLevelChart, StockMovementChart } from './DashboardModels/ChartComponents';
import { ProductTable, SearchForm, SyncProgress, LoadingSpinner } from './DashboardModels/UIComponents';
import { formatHotScore, formatSlowMoveCategory } from './DashboardModels/formatters';

// AI Chat Sidebar Component with AI Mode Selection
const AIChatSidebar: React.FC<{
  show: boolean;
  onHide: () => void;
  initialQuestion?: string;
  productContext?: any;
}> = ({ show, onHide, initialQuestion = '', productContext }) => {
  const [messages, setMessages] = useState<Array<{sender: string, message: string, timestamp: Date}>>([]);
  const [currentMessage, setCurrentMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  
  // AI Mode states
  const [currentAIMode, setCurrentAIMode] = useState('QUICK');
  const [availableModes, setAvailableModes] = useState<any>({});
  const [loadingModes, setLoadingModes] = useState(false);

  // AI Mode configurations
  const modeConfig = {
    QUICK: { 
      name: 'โหมดตอบเร็ว', 
      icon: '⚡', 
      color: '#28a745', 
      description: 'เหมาะสำหรับคำถามทั่วไป ตอบเร็วและกระชับ',
      maxProducts: 20
    },
    DEEP: { 
      name: 'โหมดคิดลึก', 
      icon: '🧠', 
      color: '#007bff', 
      description: 'เหมาะสำหรับคำถามซับซ้อน วิเคราะห์รอบด้าน',
      maxProducts: 50
    },
    CREATIVE: { 
      name: 'โหมดสร้างสรรค์', 
      icon: '🎨', 
      color: '#6f42c1', 
      description: 'เหมาะสำหรับงานสร้างสรรค์ เสนอไอเดียใหม่',
      maxProducts: 30
    }
  };

  // Load current AI mode on component mount
  useEffect(() => {
    if (show) {
      loadCurrentAIMode();
    }
  }, [show]);

  const loadCurrentAIMode = async () => {
    setLoadingModes(true);
    try {
      const response = await fetch('https://ai-tessw.onrender.com/api/rag/ai-mode');
      const data = await response.json();
      
      if (data.success) {
        setCurrentAIMode(data.currentMode);
        setAvailableModes(data.availableModes);
      }
    } catch (error) {
      console.error('Error loading AI mode:', error);
    } finally {
      setLoadingModes(false);
    }
  };

  const changeAIMode = async (newMode: string) => {
    setLoadingModes(true);
    try {
      const response = await fetch('https://ai-tessw.onrender.com/api/rag/ai-mode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: newMode })
      });
      
      const data = await response.json();
      
      if (data.success) {
        setCurrentAIMode(newMode);
        
        // Add system message about mode change
        setMessages(prev => [...prev, {
          sender: '🤖 AI',
          message: `## 🔄 เปลี่ยนโหมด AI เป็น **${modeConfig[newMode as keyof typeof modeConfig]?.name}**

${modeConfig[newMode as keyof typeof modeConfig]?.description}

📊 **การตั้งค่า:**
- สินค้าสูงสุด: ${modeConfig[newMode as keyof typeof modeConfig]?.maxProducts} รายการ
- โมเดล: ${data.modeDetails?.model || 'ไม่ระบุ'}

---`,
          timestamp: new Date()
        }]);
      } else {
        console.error('Failed to change AI mode:', data.error);
        alert('ไม่สามารถเปลี่ยนโหมดได้: ' + data.error);
      }
    } catch (error) {
      console.error('Error changing AI mode:', error);
      alert('เกิดข้อผิดพลาดในการเปลี่ยนโหมด');
    } finally {
      setLoadingModes(false);
    }
  };

  // Initialize with welcome message and product context
  useEffect(() => {
    if (show && productContext) {
      const welcomeMsg = `🤖 **สวัสดีครับ!** ผมพร้อมตอบคำถามเกี่ยวกับสินค้า **"${productContext.name || productContext.product_name}"** แล้ว

## 📦 ข้อมูลสินค้า
- **SKU:** \`${productContext.sku}\`
- **หมวดหมู่:** ${productContext.category}
- **สต็อก:** ${productContext.stock || productContext.stock_quantity} ชิ้น${productContext.averageRelevance ? `
- **ความสนใจ:** ${(productContext.averageRelevance * 100).toFixed(1)}%` : ''}${productContext.totalInteractions ? `
- **การโต้ตอบ:** ${productContext.totalInteractions} ครั้ง` : ''}

---

💡 **คุณสามารถถามได้เกี่ยวกับ:**
- การจัดการสต็อก
- คำแนะนำการขาย
- การวิเคราะห์ความต้องการ
- กลยุทธ์การตลาด`;
      
      setMessages([{
        sender: '🤖 AI',
        message: welcomeMsg,
        timestamp: new Date()
      }]);

      if (initialQuestion) {
        setCurrentMessage(initialQuestion);
      }
    } else if (show && !productContext) {
      setMessages([{
        sender: '🤖 AI',
        message: `# 👋 สวัสดีครับ! 

ผมพร้อมตอบคำถามเกี่ยวกับสินค้าและสต็อกแล้ว

## 💡 คำแนะนำการใช้งาน:
- **ข้อมูลสินค้า** - ถามเกี่ยวกับรายละเอียดสินค้า
- **สต็อกและการจัดการคลัง** - วิเคราะห์สต็อกและการเคลื่อนไหว  
- **คำแนะนำสินค้า** - แนะนำสินค้าตามความต้องการ
- **การวิเคราะห์ยอดขาย** - วิเคราะห์และพยากรณ์

---

🚀 **เริ่มต้นด้วยการถามคำถาม หรือคลิกปุ่มแนะนำด้านล่าง**

🎯 **โหมดปัจจุบัน:** ${modeConfig[currentAIMode as keyof typeof modeConfig]?.icon} ${modeConfig[currentAIMode as keyof typeof modeConfig]?.name}`,
        timestamp: new Date()
      }]);
    }
  }, [show, productContext, initialQuestion, currentAIMode]);

  const sendMessage = async () => {
    if (!currentMessage.trim() || isLoading) return;

    const userMessage = currentMessage.trim();
    setCurrentMessage('');
    
    // Add user message
    setMessages(prev => [...prev, {
      sender: '👤 คุณ',
      message: userMessage,
      timestamp: new Date()
    }]);

    // Add loading message with current mode
    setMessages(prev => [...prev, {
      sender: '🤖 AI',
      message: `${modeConfig[currentAIMode as keyof typeof modeConfig]?.icon} กำลังคิดในโหมด **${modeConfig[currentAIMode as keyof typeof modeConfig]?.name}**...`,
      timestamp: new Date()
    }]);

    setIsLoading(true);

    try {
      // Add product context to question if available
      let contextualQuestion = userMessage;
      if (productContext) {
        contextualQuestion = `เกี่ยวกับสินค้า "${productContext.name || productContext.product_name}" (SKU: ${productContext.sku}): ${userMessage}`;
      }

      console.log('Sending request with AI mode:', currentAIMode);
      console.log('Question:', contextualQuestion);

      const baseUrl = 'https://ai-tessw.onrender.com/api';
      const endpoint = '/rag/question'; // ใช้ endpoint ใหม่ที่รองรับโหมด

      const response = await fetch(`${baseUrl}${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          question: contextualQuestion,
          aiMode: currentAIMode,
          maxProducts: modeConfig[currentAIMode as keyof typeof modeConfig]?.maxProducts,
          includeContext: true,
          useEnhancedRanking: true,
          filters: {}
        })
      });

      console.log('Response status:', response.status);

      if (!response.ok) {
        const errorText = await response.text();
        console.error('API Error:', errorText);
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      const data = await response.json();
      console.log('Response data:', data);

      // Remove loading message
      setMessages(prev => prev.slice(0, -1));

      if (data.success) {
        // Add AI response with mode information
        let aiResponse = data.answer;
        
        // Add mode badge to response
        const modeBadge = `

---
*${modeConfig[data.aiMode as keyof typeof modeConfig]?.icon} ตอบโดย: ${modeConfig[data.aiMode as keyof typeof modeConfig]?.name} | โมเดล: ${data.modelUsed || 'Unknown'} | เวลา: ${new Date().toLocaleTimeString('th-TH')}*`;
        
        setMessages(prev => [...prev, {
          sender: '🤖 AI',
          message: aiResponse + modeBadge,
          timestamp: new Date()
        }]);

        // Add relevant products if any
        if (data.relevantProducts && data.relevantProducts.length > 0) {
          let productInfo = `## 📦 สินค้าที่เกี่ยวข้อง (${data.relevantProducts.length} รายการ)

`;
          
          data.relevantProducts.slice(0, currentAIMode === 'QUICK' ? 3 : 5).forEach((product: any, index: number) => {
            productInfo += `### ${index + 1}. ${product.name}
- **SKU:** \`${product.sku || 'ไม่ระบุ'}\`
- **หมวดหมู่:** ${product.category || '-'}
- **สต็อก:** ${product.stock} ชิ้น
- **ความเกี่ยวข้อง:** ${product.relevanceScore}`;
            
            if (product.status) {
              const status = [];
              if (product.status.isHotProduct) status.push('🔥 สินค้าฮิต');
              if (product.status.isLowStock) status.push('⚠️ สต็อกต่ำ');
              if (product.status.isDeadStock) status.push('💀 Dead Stock');
              if (product.status.hasQualityInteractions) status.push('⭐ คุณภาพสูง');
              if (product.status.isFastMoving) status.push('🚀 เคลื่อนไหวเร็ว');
              
              if (status.length > 0) {
                productInfo += `
- **สถานะ:** ${status.join(', ')}`;
              }
            }
            
            productInfo += '\n\n';
          });

          setMessages(prev => [...prev, {
            sender: '🤖 AI',
            message: productInfo,
            timestamp: new Date()
          }]);
        }

        // Add statistics if available
        if (data.statistics) {
          const stats = data.statistics;
          const statsInfo = `## 📊 สถิติการค้นหา

- **หมวดหมู่ที่พบ:** ${stats.byCategory || 'ไม่ระบุ'}
- **สินค้าฮิต:** ${stats.hotProducts || 0} รายการ
- **สต็อกต่ำ:** ${stats.lowStock || 0} รายการ
- **เคลื่อนไหวเร็ว:** ${stats.fastMoving || 0} รายการ
- **คุณภาพโต้ตอบ:** ${stats.qualityInteractions || 0} รายการ
- **คะแนนเฉลี่ย:** ${stats.averageScore || 0}%`;

          setMessages(prev => [...prev, {
            sender: '🤖 AI',
            message: statsInfo,
            timestamp: new Date()
          }]);
        }
      } else {
        const errorMsg = data.answer || data.message || '❌ ขอโทษ ไม่สามารถตอบคำถามได้ในขณะนี้';
        setMessages(prev => [...prev, {
          sender: '🤖 AI',
          message: errorMsg,
          timestamp: new Date()
        }]);

        if (data.suggestion) {
          setMessages(prev => [...prev, {
            sender: '🤖 AI',
            message: `💡 **คำแนะนำ:** ${data.suggestion}`,
            timestamp: new Date()
          }]);
        }
      }

    } catch (error) {
      console.error('Chat error:', error);
      
      // Remove loading message
      setMessages(prev => prev.slice(0, -1));
      
      let errorMessage = `## ⚠️ เกิดข้อผิดพลาด

ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ AI ได้

### 🔧 วิธีแก้ไข:
1. ตรวจสอบการเชื่อมต่ออินเทอร์เน็ต
2. ตรวจสอบว่าเซิร์ฟเวอร์ทำงานที่ \`https://ai-tessw.onrender.com\`
3. รีเฟรชหน้าเพจและลองใหม่อีกครั้ง

### 📋 รายละเอียดข้อผิดพลาด:`;

      if (error instanceof TypeError && error.message.includes('fetch')) {
        errorMessage += `

- **ปัญหา:** ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้
- **แนะนำ:** ตรวจสอบว่า API Server ทำงานที่ \`localhost:3001\`
- **CORS:** ตรวจสอบการตั้งค่า Cross-Origin Resource Sharing`;
      } else if (error instanceof Error) {
        errorMessage += `
- **Error:** ${error.message}`;
      }

      setMessages(prev => [...prev, {
        sender: '🤖 AI',
        message: errorMessage,
        timestamp: new Date()
      }]);
    }

    setIsLoading(false);
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const suggestedQuestions = productContext ? [
    'สินค้านี้เหมาะสำหรับอะไร?',
    'มีสินค้าทดแทนไหม?',
    'ควรเติมสต็อกเมื่อไหร่?',
    'ลูกค้าให้ความสนใจมากแค่ไหน?',
    'แนะนำการจัดการสต็อก'
  ] : [
    'มีกล่องเบอร์ G อยู่กี่ชิ้น?',
    'สินค้าไหนที่สต็อกต่ำแต่ขายดี?',
    'แนะนำกล่องสำหรับส่งของเปราะบาง',
    'สินค้าฮิตในเดือนนี้คืออะไร?',
    'มีสินค้า dead stock อะไรบ้าง?'
  ];

  if (!show) return null;

  return (
    <>
      {/* Backdrop */}
      <div 
        className="position-fixed top-0 start-0 w-100 h-100" 
        style={{ 
          backgroundColor: 'rgba(0,0,0,0.5)', 
          zIndex: 1040,
          opacity: show ? 1 : 0,
          transition: 'opacity 0.3s ease'
        }}
        onClick={onHide}
      />
      
      {/* Sidebar */}
      <div 
        className="ai-chat-sidebar position-fixed top-0 end-0 h-100 d-flex flex-column bg-white shadow-lg"
        style={{ 
          width: '65%',
          minWidth: '600px',
          maxWidth: '900px',
          zIndex: 1050,
          transform: show ? 'translateX(0)' : 'translateX(100%)',
          transition: 'transform 0.3s ease-in-out'
        }}
      >
        {/* Header with AI Mode Selector */}
        <div 
          className="p-3 border-bottom d-flex flex-column"
          style={{ backgroundColor: '#312783', color: '#FFFFFF' }}
        >
          <div className="d-flex justify-content-between align-items-center mb-2">
            <div>
              <h5 className="mb-0 d-flex align-items-center">
                <span className="me-2">🤖</span>
                ผู้ช่วย AI Assistant
              </h5>
              {productContext && (
                <small className="opacity-75 d-flex align-items-center mt-1">
                  <span className="me-2">💬</span>
                  พูดคุยเกี่ยวกับ: {productContext.name || productContext.product_name}
                </small>
              )}
            </div>
            <Button 
              variant="outline-light" 
              size="sm" 
              onClick={onHide}
              className="ms-2 rounded-circle"
              style={{ width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              ✕
            </Button>
          </div>
          
          {/* AI Mode Selector */}
          <div className="d-flex align-items-center gap-2">
            <small className="text-white-50">โหมด AI:</small>
            <Dropdown>
              <Dropdown.Toggle 
                variant="outline-light" 
                size="sm" 
                disabled={loadingModes || isLoading}
                className="ai-mode-selector"
                style={{ 
                  backgroundColor: modeConfig[currentAIMode as keyof typeof modeConfig]?.color,
                  borderColor: 'rgba(255,255,255,0.3)',
                  color: 'white',
                  minWidth: '160px'
                }}
              >
                {loadingModes ? (
                  <Spinner size="sm" />
                ) : (
                  <>
                    <span className="me-2">{modeConfig[currentAIMode as keyof typeof modeConfig]?.icon}</span>
                    {modeConfig[currentAIMode as keyof typeof modeConfig]?.name}
                  </>
                )}
              </Dropdown.Toggle>

              <Dropdown.Menu className="shadow-lg border-0">
                {Object.entries(modeConfig).map(([key, config]) => (
                  <Dropdown.Item 
                    key={key}
                    active={currentAIMode === key}
                    onClick={() => changeAIMode(key)}
                    disabled={loadingModes || isLoading}
                    className="ai-mode-item"
                  >
                    <div className="d-flex align-items-start">
                      <span className="me-3" style={{ color: config.color, fontSize: '1.2em' }}>{config.icon}</span>
                      <div>
                        <div className="fw-bold">{config.name}</div>
                        <small className="text-muted">{config.description}</small>
                        <div className="mt-1">
                          <Badge 
                            bg="light" 
                            text="dark" 
                            style={{ fontSize: '0.7em' }}
                          >
                            สูงสุด {config.maxProducts} สินค้า
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </Dropdown.Item>
                ))}
              </Dropdown.Menu>
            </Dropdown>
            
            {/* Mode Status Indicator */}
            <div className="ms-2 d-flex align-items-center">
              <div 
                className="rounded-circle me-1"
                style={{
                  width: '8px',
                  height: '8px',
                  backgroundColor: modeConfig[currentAIMode as keyof typeof modeConfig]?.color,
                  animation: isLoading ? 'pulse 1s infinite' : 'none'
                }}
              />
              <small className="text-white-50">
                {isLoading ? 'กำลังประมวลผล...' : 'พร้อมใช้งาน'}
              </small>
            </div>
          </div>
        </div>

        {/* Messages */}
        <div 
          className="flex-grow-1 overflow-auto p-3"
          style={{ backgroundColor: '#f8f9fa' }}
        >
          {messages.map((msg, index) => (
            <div 
              key={index} 
              className={`mb-3 d-flex ${msg.sender.includes('👤') ? 'justify-content-end' : 'justify-content-start'}`}
            >
              <div 
                className={`p-3 rounded-3 shadow-sm position-relative ${
                  msg.sender.includes('👤') 
                    ? 'bg-primary-subtle text-dark ms-5' 
                    : 'bg-white me-5 border'
                }`}
                style={{ maxWidth: '85%' }}
              >
                {/* Message Header */}
                <div className="fw-bold mb-2 d-flex justify-content-between align-items-center">
                  <span className="d-flex align-items-center">
                    {msg.sender}
                  </span>
                  <small className="opacity-75 text-muted">
                    {msg.timestamp.toLocaleTimeString('th-TH')}
                  </small>
                </div>

                {/* Message Content */}
                <div className="message-content">
                  {msg.message.includes('กำลังคิดในโหมด') ? (
                    <div className="d-flex align-items-center">
                      <Spinner size="sm" className="me-2" />
                      <ReactMarkdown>{msg.message}</ReactMarkdown>
                    </div>
                  ) : (
                    <div>
                      <ReactMarkdown 
                        remarkPlugins={[remarkGfm]}
                        components={{
                          code: ({ node, children, className, ...props }) => {
                            const match = /language-(\w+)/.exec(className || '');
                            const language = match ? match[1] : '';
                            
                            return match ? (
                              <div className="my-3">
                                <SyntaxHighlighter
                                  style={(msg.sender.includes('👤') ? tomorrow : prism) as any}
                                  language={language || 'text'}
                                  PreTag="div"
                                  customStyle={{
                                    margin: 0,
                                    borderRadius: '0.375rem',
                                    fontSize: '0.875rem'
                                  }}
                                >
                                  {String(children).replace(/\n$/, '')}
                                </SyntaxHighlighter>
                              </div>
                            ) : (
                              <code 
                                className={`px-2 py-1 rounded ${
                                  msg.sender.includes('👤') 
                                    ? 'bg-primary bg-opacity-25' 
                                    : 'bg-light text-dark'
                                }`} 
                                style={{ fontSize: '0.875em' }}
                                {...props}
                              >
                                {children}
                              </code>
                            );
                          },
                          h1: ({ children }) => (
                            <h1 className="h4 mb-3 mt-3 pb-2 border-bottom">{children}</h1>
                          ),
                          h2: ({ children }) => (
                            <h2 className="h5 mb-3 mt-3 text-primary">{children}</h2>
                          ),
                          h3: ({ children }) => (
                            <h3 className="h6 mb-2 mt-2 fw-bold">{children}</h3>
                          ),
                          ul: ({ children }) => (
                            <ul className="mb-3 ps-4">{children}</ul>
                          ),
                          ol: ({ children }) => (
                            <ol className="mb-3 ps-4">{children}</ol>
                          ),
                          li: ({ children }) => (
                            <li className="mb-1 lh-base">{children}</li>
                          ),
                          p: ({ children }) => (
                            <p className="mb-2 lh-base">{children}</p>
                          ),
                          blockquote: ({ children }) => (
                            <blockquote className={`border-start border-4 ps-3 py-2 my-3 fst-italic ${
                              msg.sender.includes('👤') 
                                ? 'border-primary bg-primary bg-opacity-10' 
                                : 'border-primary bg-light'
                            }`}>
                              {children}
                            </blockquote>
                          ),
                          table: ({ children }) => (
                            <div className="table-responsive my-3">
                              <table className="table table-sm table-striped table-bordered">
                                {children}
                              </table>
                            </div>
                          ),
                          strong: ({ children }) => (
                            <strong className="fw-bold">{children}</strong>
                          ),
                          em: ({ children }) => (
                            <em className="fst-italic">{children}</em>
                          ),
                          hr: () => (
                            <hr className="my-3" />
                          ),
                          a: ({ children, href }) => (
                            <a 
                              href={href} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="text-primary"
                            >
                              {children}
                            </a>
                          )
                        }}
                      >
                        {msg.message}
                      </ReactMarkdown>
                    </div>
                  )}
                </div>

                {/* Message Tail */}
                <div 
                  className={`position-absolute ${
                    msg.sender.includes('👤') 
                      ? 'end-0 me-n1' 
                      : 'start-0 ms-n1'
                  }`}
                  style={{ 
                    bottom: '10px',
                    width: '0',
                    height: '0',
                    borderLeft: msg.sender.includes('👤') ? 'none' : '8px solid transparent',
                    borderRight: msg.sender.includes('👤') ? '8px solid transparent' : 'none',
                    borderTop: msg.sender.includes('👤') 
                      ? '8px solid var(--bs-primary-bg-subtle)' 
                      : '8px solid white',
                  }}
                />
              </div>
            </div>
          ))}
        </div>

        {/* Suggested Questions */}
        <div className="p-3 border-top bg-white">
          <small className="text-muted mb-2 d-block fw-bold">
            💡 คำถามแนะนำ:
          </small>
          <div className="d-flex flex-wrap gap-2 mb-3">
            {suggestedQuestions.map((question, index) => (
              <Button
                key={index}
                variant="outline-secondary"
                size="sm"
                onClick={() => setCurrentMessage(question)}
                disabled={isLoading}
                className="text-nowrap btn-suggestion"
                style={{ fontSize: '0.8rem' }}
              >
                {question}
              </Button>
            ))}
          </div>
        </div>

        {/* Input Section */}
        <div className="p-3 border-top bg-white">
          <div className="d-flex gap-2 align-items-end">
            <div className="flex-grow-1">
              <Form.Control
                as="textarea"
                rows={2}
                placeholder={`พิมพ์คำถามของคุณที่นี่... (โหมด: ${modeConfig[currentAIMode as keyof typeof modeConfig]?.name})`}
                value={currentMessage}
                onChange={(e) => setCurrentMessage(e.target.value)}
                onKeyPress={handleKeyPress}
                disabled={isLoading}
                className="resize-none"
                style={{ minHeight: '60px' }}
              />
            </div>
            <div className="d-flex flex-column gap-2">
              <Button 
                onClick={sendMessage}
                disabled={!currentMessage.trim() || isLoading}
                style={{ 
                  backgroundColor: modeConfig[currentAIMode as keyof typeof modeConfig]?.color, 
                  borderColor: modeConfig[currentAIMode as keyof typeof modeConfig]?.color,
                  width: '48px',
                  height: '48px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}
                className="text-white rounded-circle"
                title={`ส่งใน${modeConfig[currentAIMode as keyof typeof modeConfig]?.name}`}
              >
                {isLoading ? <Spinner size="sm" /> : <span style={{ fontSize: '1.2em' }}>📤</span>}
              </Button>
            </div>
          </div>
          <div className="mt-2 d-flex justify-content-between align-items-center">
            <div>
              <small className="text-muted">
                💡 เคล็ดลับ: กด <kbd>Enter</kbd> เพื่อส่ง, <kbd>Shift</kbd>+<kbd>Enter</kbd> เพื่อขึ้นบรรทัดใหม่
              </small>
              <div className="mt-1">
                <Badge 
                  style={{ backgroundColor: modeConfig[currentAIMode as keyof typeof modeConfig]?.color }}
                  className="me-2"
                >
                  {modeConfig[currentAIMode as keyof typeof modeConfig]?.icon} {modeConfig[currentAIMode as keyof typeof modeConfig]?.name}
                </Badge>
                <small className="text-muted">
                  สูงสุด {modeConfig[currentAIMode as keyof typeof modeConfig]?.maxProducts} สินค้า
                </small>
              </div>
            </div>
            {currentMessage.length > 0 && (
              <small className="text-muted">
                {currentMessage.length}/1000
              </small>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

const DashboardPage: React.FC = () => {
 const [activeTab, setActiveTab] = useState('dashboard');
 const [loading, setLoading] = useState(false);
 const [data, setData] = useState<any>(null);
 const [error, setError] = useState<string | null>(null);
 
 // Sync states
 const [syncProgress, setSyncProgress] = useState(0);
 const [syncStatus, setSyncStatus] = useState('');
 const [syncLogs, setSyncLogs] = useState<string[]>([]);
 const [showSyncProgress, setShowSyncProgress] = useState(false);
 
 // Search states
 const [searchResults, setSearchResults] = useState<any>(null);
 const [showSearch, setShowSearch] = useState(false);

 // AI Chat states
 const [showAIChat, setShowAIChat] = useState(false);
 const [chatProductContext, setChatProductContext] = useState<any>(null);
 const [chatInitialQuestion, setChatInitialQuestion] = useState('');

 // AI Chat functions
 const openAIChat = (product?: any, initialQuestion?: string) => {
   setChatProductContext(product || null);
   setChatInitialQuestion(initialQuestion || '');
   setShowAIChat(true);
 };

 const closeAIChat = () => {
   setShowAIChat(false);
   setChatProductContext(null);
   setChatInitialQuestion('');
 };

 const loadData = async (endpoint: string, tabKey: string) => {
   setLoading(true);
   setError(null);

   const controller = new AbortController();
   const timeoutId = setTimeout(() => controller.abort(), 120000); // 2 นาที
   try {
     let result;
     switch (tabKey) {
       case 'dashboard':
         const [dashboardData, slowMoveData] = await Promise.all([
           apiService.getDashboard(),
           apiService.getSlowMoveAnalysis()
         ]);
         result = { ...dashboardData, slowMoveAnalysisData: slowMoveData };
         break;
       case 'products': 
         result = await apiService.getFullAnalysis(); 
         break;
       case 'quality': result = await apiService.getQualityInteractions(); break;
       case 'hot': result = await apiService.getHotProducts(); break;
       case 'slow-move': result = await apiService.getSlowMoveAnalysis(); break;
       case 'movement': result = await apiService.getMovementAnalysis(); break;
       case 'stock-status': result = await apiService.getStockStatus(); break;
       case 'interactions': result = await apiService.getInteractions(); break;
       case 'debug': result = await apiService.getDebugMapping(); break;
       default: result = await apiService.getDashboard();
     }
     setData(result);
     setActiveTab(tabKey);
   } catch (err) {
     setError((err as Error).message);
   } finally {
     setLoading(false);
     clearTimeout(timeoutId);
   }
 };

 const handleSync = async (skus?: string[]) => {
   setShowSyncProgress(true);
   setSyncProgress(0);
   setSyncStatus('กำลังเริ่มต้นการซิงค์...');
   setSyncLogs(['🚀 กำลังเริ่มต้นการซิงโครไนซ์สต็อก...']);
   
   try {
     let result: SyncResult;
     if (skus && skus.length > 0) {
       result = await apiService.syncStock(skus);
     } else {
       result = await apiService.syncAllStock();
     }
     
     setSyncProgress(100);
     setSyncStatus('การซิงค์เสร็จสมบูรณ์!');
     setSyncLogs(prev => [...prev, `✅ ${result.message || 'การซิงค์เสร็จสมบูรณ์'}`]);
     
     if (activeTab) {
       setTimeout(() => loadData('', activeTab), 2000);
     }
   } catch (err) {
     setSyncProgress(0);
     setSyncStatus('การซิงค์ล้มเหลว!');
     setSyncLogs(prev => [...prev, `❌ ข้อผิดพลาด: ${(err as Error).message}`]);
   }
 };

 const handleSearch = async (filters: SearchFilters) => {
   setLoading(true);
   try {
     const result = await apiService.searchProducts(filters);
     setSearchResults(result);
     setActiveTab('search');
   } catch (err) {
     setError((err as Error).message);
   } finally {
     setLoading(false);
   }
 };

 const handleClearSearch = () => {
   setSearchResults(null);
   setShowSearch(false);
   setActiveTab('dashboard');
 };

 useEffect(() => {
   loadData('', 'dashboard');
 }, []);

 // --- RENDER FUNCTIONS FOR EACH TAB ---

 const renderDashboardSummary = () => {
   if (!data || !data.summary) return null;
   
   const { summary, slowMoveAnalysisData } = data;
   const slowMoveProducts = slowMoveAnalysisData?.categories?.slowMove || [];
   const deadStockProducts = slowMoveAnalysisData?.categories?.deadStock || [];
   const slowMoveAlert = (summary.verySlowMove3Count || 0) + (summary.deadStockCount || 0);
   
   return (
     <div>
       {slowMoveAlert > 0 && (
         <Alert variant="light" style={{ borderColor: '#EF7D00', color: '#EF7D00' }} className="mb-4">
           <div className="d-flex align-items-start">
             <div className="me-3" style={{ fontSize: '1.5em' }}>⚠️</div>
             <div>
               <h5 style={{ color: '#EF7D00' }}>แจ้งเตือนสินค้าเคลื่อนไหวช้า</h5>
               <p className="mb-3">มีสินค้า <strong>{slowMoveAlert}</strong> รายการ ที่ไม่มีการขายมาเป็นเวลานาน โปรดตรวจสอบ</p>
               <div className="d-flex gap-2">
                 <Button 
                   style={{ backgroundColor: '#EF7D00', color: '#FFFFFF', borderColor: '#EF7D00' }} 
                   onClick={() => loadData('', 'slow-move')}
                   size="sm"
                 >
                   🌀 ดูการวิเคราะห์สินค้าเคลื่อนไหวช้า
                 </Button>
                 <Button 
                   variant="outline-warning" 
                   onClick={() => openAIChat(null, 'ช่วยวิเคราะห์และแนะนำการจัดการสินค้าเคลื่อนไหวช้า')}
                   size="sm"
                 >
                   🤖 ถาม AI
                 </Button>
               </div>
             </div>
           </div>
         </Alert>
       )}

       {/* Enhanced Statistics Cards */}
       <Row className="mb-4">
         <Col md={3}>
           <Card className="text-center h-100 hover-card" style={{ borderLeft: '4px solid #312783' }}>
             <Card.Body>
               <div style={{ fontSize: '2em', marginBottom: '0.5rem' }}>📦</div>
               <h4 style={{ color: '#312783' }}>{summary.totalProducts?.toLocaleString() || 'N/A'}</h4>
               <div className="text-muted mb-3">สินค้าทั้งหมด</div>
               <div className="mt-2">
                 <small className="d-block text-success">✅ มีสต็อก: {summary.productsWithStoredStock || 0}</small>
                 <small className="d-block text-warning">⚠️ ไม่มีสต็อก: {summary.productsWithoutStoredStock || 0}</small>
               </div>
             </Card.Body>
           </Card>
         </Col>
         <Col md={3}>
           <Card className="text-center h-100 hover-card" style={{ borderLeft: '4px solid #312783' }}>
             <Card.Body>
               <div style={{ fontSize: '2em', marginBottom: '0.5rem' }}>👥</div>
               <h4 style={{ color: '#312783' }}>{summary.totalUsers?.toLocaleString() || 'N/A'}</h4>
               <div className="text-muted mb-3">ผู้ใช้งานทั้งหมด</div>
               <div className="mt-2">
                 <small className="d-block" style={{ color: '#312783' }}>ผู้ใช้ที่มีการโต้ตอบ</small>
                 <small className="d-block text-muted">ระบบติดตาม {summary.totalUsers} ผู้ใช้</small>
               </div>
             </Card.Body>
           </Card>
         </Col>
         <Col md={3}>
           <Card className="text-center h-100 hover-card" style={{ borderLeft: '4px solid #EF7D00' }}>
             <Card.Body>
               <div style={{ fontSize: '2em', marginBottom: '0.5rem' }}>💬</div>
               <h4 style={{ color: '#EF7D00' }}>{summary.totalInteractions?.toLocaleString() || 'N/A'}</h4>
               <div className="text-muted mb-3">การโต้ตอบทั้งหมด</div>
               <div className="mt-2">
                 <small className="d-block" style={{ color: '#312783' }}>🎯 คุณภาพ: {summary.totalQualityInteractions || 0}</small>
                 <small className="d-block text-muted">เฉลี่ย: {summary.averageInteractionsPerProduct?.toFixed(1) || 0} ต่อสินค้า</small>
               </div>
             </Card.Body>
           </Card>
         </Col>
         <Col md={3}>
           <Card className="text-center h-100 hover-card" style={{ borderLeft: '4px solid #EF7D00' }}>
             <Card.Body>
               <div style={{ fontSize: '2em', marginBottom: '0.5rem' }}>📈</div>
               <h4 style={{ color: '#EF7D00' }}>{summary.totalSalesVolume?.toLocaleString() || 'N/A'}</h4>
               <div className="text-muted mb-3">ปริมาณการขายทั้งหมด</div>
               <div className="mt-2">
                 <small className="d-block" style={{ color: '#312783' }}>ความเร็ว: {summary.averageSalesVelocity?.toFixed(2) || 0}/วัน</small>
                 <small className="d-block text-muted">การเคลื่อนไหวเฉลี่ย</small>
               </div>
             </Card.Body>
           </Card>
         </Col>
       </Row>

       {/* Enhanced Secondary Stats */}
       <Row className="mb-4">
         <Col md={2}>
           <Card className="text-center bg-light hover-card">
             <Card.Body className="py-2">
               <h6 style={{ color: '#312783' }} className="mb-1">{summary.productsWithInteractions || 0}</h6>
               <small className="text-muted">มีการโต้ตอบ</small>
             </Card.Body>
           </Card>
         </Col>
         <Col md={2}>
           <Card className="text-center bg-light hover-card">
             <Card.Body className="py-2">
               <h6 style={{ color: '#312783' }} className="mb-1">{summary.productsWithQualityInteractions || 0}</h6>
               <small className="text-muted">โต้ตอบคุณภาพ</small>
             </Card.Body>
           </Card>
         </Col>
         <Col md={2}>
           <Card className="text-center bg-light hover-card">
             <Card.Body className="py-2">
               <h6 style={{ color: '#312783' }} className="mb-1">{summary.productsWithMovementHistory || 0}</h6>
               <small className="text-muted">มีประวัติการขาย</small>
             </Card.Body>
           </Card>
         </Col>
         <Col md={2}>
           <Card className="text-center bg-light hover-card">
             <Card.Body className="py-2">
               <h6 style={{ color: '#EF7D00' }} className="mb-1">{summary.hotProductsCount || 0}</h6>
               <small className="text-muted">สินค้าฮิต</small>
             </Card.Body>
           </Card>
         </Col>
         <Col md={2}>
           <Card className="text-center bg-light hover-card">
             <Card.Body className="py-2">
               <h6 style={{ color: '#EF7D00' }} className="mb-1">{summary.criticalSlowMoveCount || 0}</h6>
               <small className="text-muted">ต้องดูแลเร่งด่วน</small>
             </Card.Body>
           </Card>
         </Col>
         <Col md={2}>
           <Card className="text-center bg-light hover-card">
             <Card.Body className="py-2">
               <h6 className="text-secondary mb-1">{summary.storedStockRate || '0%'}</h6>
               <small className="text-muted">อัตราซิงค์สต็อก</small>
             </Card.Body>
           </Card>
         </Col>
       </Row>
       
       {/* Enhanced Charts */}
       <Row className="mb-4">
         <Col md={6}>
           <Card className="shadow-sm hover-card">
             <Card.Header className="d-flex justify-content-between align-items-center bg-primary text-white">
               <span>📊 การกระจายความสนใจในสินค้า</span>
               <Badge bg="light" text="primary">{summary.totalProducts} สินค้า</Badge>
             </Card.Header>
             <Card.Body style={{ height: '350px' }}>
               <InterestChart data={summary} />
             </Card.Body>
             <Card.Footer className="text-center bg-light">
               <Row>
                 <Col><small className="text-success fw-bold">สูง: {summary.highInterestCount || 0}</small></Col>
                 <Col><small className="text-info fw-bold">กลาง: {summary.mediumInterestCount || 0}</small></Col>
                 <Col><small className="text-warning fw-bold">ต่ำ: {summary.lowInterestCount || 0}</small></Col>
                 <Col><small className="text-muted fw-bold">ไม่มี: {summary.noInterestCount || 0}</small></Col>
               </Row>
             </Card.Footer>
           </Card>
         </Col>
         <Col md={6}>
           <Card className="shadow-sm hover-card">
             <Card.Header className="d-flex justify-content-between align-items-center bg-success text-white">
               <span>📈 สถานะการเคลื่อนไหวของสินค้า</span>
               <Badge bg="light" text="success">{summary.productsWithMovementHistory || 0} มีการเคลื่อนไหว</Badge>
             </Card.Header>
             <Card.Body style={{ height: '350px' }}>
               <MovementStatusChart data={summary} />
             </Card.Body>
             <Card.Footer className="text-center bg-light">
               <Row>
                 <Col><small className="text-success fw-bold">สูง: {summary.highMovementCount || 0}</small></Col>
                 <Col><small className="text-info fw-bold">กลาง: {summary.mediumMovementCount || 0}</small></Col>
                 <Col><small className="text-warning fw-bold">ต่ำ: {summary.lowMovementCount || 0}</small></Col>
                 <Col><small className="text-danger fw-bold">ไม่มี: {summary.noMovementCount || 0}</small></Col>
               </Row>
             </Card.Footer>
           </Card>
         </Col>
       </Row>

       {/* Additional Analysis Charts */}
       <Row className="mb-4">
         <Col md={6}>
           <Card className="shadow-sm hover-card">
             <Card.Header className="d-flex justify-content-between align-items-center bg-info text-white">
               <span>📦 การกระจายระดับสต็อก</span>
               <Badge bg="light" text="info">{(summary.lowStockCount || 0) + (summary.mediumStockCount || 0) + (summary.highStockCount || 0)} สินค้า</Badge>
             </Card.Header>
             <Card.Body style={{ height: '300px' }}>
               <StockLevelChart data={summary} />
             </Card.Body>
             <Card.Footer className="text-center bg-light">
               <Row>
                 <Col><small className="text-success fw-bold">ปกติ: {summary.normalCount || 0}</small></Col>
                 <Col><small className="text-warning fw-bold">สต็อกต่ำ: {summary.lowStockCount || 0}</small></Col>
                 <Col><small className="text-secondary fw-bold">Dead Stock: {summary.deadStockCount || 0}</small></Col>
               </Row>
             </Card.Footer>
           </Card>
         </Col>
         <Col md={6}>
           <Card className="shadow-sm hover-card">
             <Card.Header className="d-flex justify-content-between align-items-center bg-warning text-dark">
               <span>🌀 การวิเคราะห์สินค้าเคลื่อนไหวช้า</span>
               <Badge bg="dark" text="warning">{(summary.slowMoveCount || 0) + (summary.verySlowMove1Count || 0) + (summary.verySlowMove2Count || 0) + (summary.verySlowMove3Count || 0)} ต้องดูแล</Badge>
             </Card.Header>
             <Card.Body style={{ height: '300px' }}>
               <StockMovementChart data={summary} />
             </Card.Body>
             <Card.Footer className="text-center bg-light">
               <Row>
                 <Col><small className="text-success fw-bold">ปกติ: {summary.normalCount || 0}</small></Col>
                 <Col><small className="text-warning fw-bold">ช้า: {summary.slowMoveCount || 0}</small></Col>
                 <Col><small className="text-danger fw-bold">ช้ามาก: {(summary.verySlowMove1Count || 0) + (summary.verySlowMove2Count || 0) + (summary.verySlowMove3Count || 0)}</small></Col>
                 <Col><small className="text-dark fw-bold">ไม่เคลื่อนไหว: {summary.deadStockCount || 0}</small></Col>
               </Row>
             </Card.Footer>
           </Card>
         </Col>
       </Row>
       
       <Row>
           <Col md={6}>
               {slowMoveProducts.length > 0 && (
                 <Card className="mb-4 shadow-sm hover-card">
                   <Card.Header className="d-flex justify-content-between align-items-center bg-warning text-dark">
                     <span>🌀 สินค้าเคลื่อนไหวช้า (5 อันดับแรก)</span>
                     <Badge bg="dark" text="warning">{slowMoveProducts.length} รายการ</Badge>
                  </Card.Header>
                  <Card.Body>
                    <ProductTable 
                      data={slowMoveProducts.slice(0, 5)} 
                      loading={false} 
                      showSyncButton={true} 
                      onSync={(sku: string) => handleSync([sku])}
                      showAIButton={true}
                      onAIChat={(product: any) => openAIChat(product, 'ช่วยวิเคราะห์และแนะนำการจัดการสินค้านี้')}
                    />
                  </Card.Body>
                </Card>
              )}
          </Col>
          <Col md={6}>
              {deadStockProducts.length > 0 && (
                <Card className="mb-4 shadow-sm hover-card">
                  <Card.Header className="d-flex justify-content-between align-items-center bg-danger text-white">
                    <span>💀 สินค้าคงคลังตาย (5 อันดับแรก)</span>
                    <Badge bg="light" text="danger">{deadStockProducts.length} รายการ</Badge>
                  </Card.Header>
                  <Card.Body>
                    <ProductTable 
                      data={deadStockProducts.slice(0, 5)} 
                      loading={false} 
                      showSyncButton={true} 
                      onSync={(sku: string) => handleSync([sku])}
                      showAIButton={true}
                      onAIChat={(product: any) => openAIChat(product, 'สินค้านี้เป็น Dead Stock ช่วยแนะนำวิธีการจัดการ')}
                    />
                  </Card.Body>
                </Card>
              )}
          </Col>
      </Row>

      {data.hotProducts?.length > 0 && (
        <Card className="mb-4 shadow-sm hover-card">
          <Card.Header className="d-flex justify-content-between align-items-center bg-gradient" style={{ background: 'linear-gradient(45deg, #EF7D00, #ff6b35)' }}>
            <span className="text-white">🔥 สินค้าขายดี (10 อันดับแรก)</span>
            <Badge bg="light" text="dark">{Array.isArray(data.hotProducts) ? data.hotProducts.length : 0} รายการ</Badge>
          </Card.Header>
          <Card.Body>
            <ProductTable 
              data={Array.isArray(data.hotProducts) ? data.hotProducts.slice(0, 10) : []} 
              loading={false} 
              showSyncButton={true} 
              onSync={(sku: string) => handleSync([sku])}
              showAIButton={true}
              onAIChat={(product: any) => openAIChat(product, 'สินค้านี้เป็นสินค้าฮิต ช่วยแนะนำการจัดการสต็อก')}
            />
          </Card.Body>
        </Card>
      )}
    </div>
  );
};

// เหลือ render functions อื่นๆ จะใช้เดิม (เพื่อประหยัดความยาว)
const renderAllProductsDetailed = () => {
  if (!data || !data.combinedProducts) {
      return <LoadingSpinner message="กำลังประมวลผลข้อมูลการวิเคราะห์... (อาจใช้เวลาสักครู่)" />;
  }

  const { combinedProducts, ...summary } = data;

  return (
      <div>
          <Card className="mb-4 shadow-sm">
              <Card.Header className="bg-primary text-white">
                <h6 className="mb-0">📊 สรุปผลการวิเคราะห์</h6>
              </Card.Header>
              <Card.Body>
                  <Row>
                      <Col><p><strong>สินค้าทั้งหมด:</strong> {summary.totalProducts?.toLocaleString()}</p></Col>
                      <Col><p><strong>การโต้ตอบทั้งหมด:</strong> {summary.totalInteractions?.toLocaleString()}</p></Col>
                      <Col><p><strong>ปริมาณการขายทั้งหมด:</strong> {summary.totalSalesVolume?.toLocaleString()}</p></Col>
                  </Row>
              </Card.Body>
          </Card>

          <Accordion>
              {combinedProducts.map((product: any) => (
                  <Accordion.Item eventKey={product.id} key={product.id}>
                      <Accordion.Header>
                           <div className="d-flex w-100 justify-content-between align-items-center pe-2">
                              <span><strong>{product.product_name}</strong><br/><small className="text-muted">SKU: {product.sku}</small></span>
                              <div>
                                  {formatSlowMoveCategory(product.movementAnalysis)}
                                  <Badge style={{ backgroundColor: '#312783', color: '#FFFFFF' }} className="ms-2 me-2">สต็อก: {product.stock_quantity}</Badge>
                                  <Badge style={{ backgroundColor: '#EF7D00', color: '#FFFFFF' }} className="me-2">โต้ตอบ: {product.totalInteractions}</Badge>
                                  {formatHotScore(product.hotScore)}
                                  <Button 
                                    size="sm" 
                                    variant="outline-primary" 
                                    style={{ color: '#312783', borderColor: '#312783' }}
                                    className="ms-2"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openAIChat(product, 'ช่วยวิเคราะห์สินค้านี้และให้คำแนะนำ');
                                    }}
                                  >
                                    🤖 ถาม AI
                                  </Button>
                              </div>
                          </div>
                      </Accordion.Header>
                      <Accordion.Body>
                          <Tabs defaultActiveKey="movement" className="mb-3">
                              <Tab eventKey="movement" title="ประวัติการเคลื่อนไหว">
                                  {product.stock_data?.movement_history?.length > 0 ? (
                                      <Table striped bordered hover size="sm">
                                          <thead><tr><th>วันที่</th><th>ประเภท</th><th>เปลี่ยนแปลง</th><th>สต็อกเดิม → ใหม่</th><th>เหตุผล</th></tr></thead>
                                          <tbody>
                                              {product.stock_data.movement_history.slice(0, 10).map((h: any) => (
                                                  <tr key={h.id}>
                                                      <td>{new Date(h.created_at).toLocaleString()}</td>
                                                      <td><Badge bg={h.change_type === 'increase' ? 'success' : 'danger'}>{h.change_type}</Badge></td>
                                                      <td>{h.change_amount}</td>
                                                      <td>{h.old_stock} → {h.new_stock}</td>
                                                      <td>{h.reason}</td>
                                                  </tr>
                                              ))}
                                          </tbody>
                                      </Table>
                                  ) : <p>ไม่มีประวัติการเคลื่อนไหว</p>}
                              </Tab>
                              <Tab eventKey="users" title={`การโต้ตอบของผู้ใช้ (${product.userCount})`}>
                                   {product.userInteractions?.length > 0 ? (
                                      <Table striped bordered hover size="sm">
                                          <thead><tr><th>รหัสผู้ใช้</th><th>การโต้ตอบทั้งหมด</th><th>ความเกี่ยวข้องเฉลี่ย</th></tr></thead>
                                          <tbody>
                                              {product.userInteractions.map((u: any) => (
                                                  <tr key={u.userId}>
                                                      <td>{u.userId}</td>
                                                      <td>{u.totalInteractions}</td>
                                                      <td>{u.averageRelevance.toFixed(3)}</td>
                                                  </tr>
                                              ))}
                                          </tbody>
                                      </Table>
                                   ) : <p>ไม่มีการโต้ตอบจากผู้ใช้</p>}
                              </Tab>
                              <Tab eventKey="stats" title="สถิติการวิเคราะห์">
                                  {product.movementAnalysis ? (
                                      <ul>
                                          <li><strong>ความเร็วการขาย:</strong> {product.movementAnalysis.salesVelocity} หน่วย/วัน</li>
                                          <li><strong>ยอดขายทั้งหมด:</strong> {product.movementAnalysis.totalSold} หน่วย</li>
                                          <li><strong>จำนวนวันตั้งแต่เคลื่อนไหวล่าสุด:</strong> {product.movementAnalysis.daysSinceLastMovement}</li>
                                          <li><strong>สถานะการเคลื่อนไหว:</strong> {formatSlowMoveCategory(product.movementAnalysis)}</li>
                                      </ul>
                                  ) : <p>ไม่มีข้อมูลการวิเคราะห์</p>}
                              </Tab>
                          </Tabs>
                      </Accordion.Body>
                  </Accordion.Item>
              ))}
          </Accordion>
      </div>
  );
};

const renderSlowMoveAnalysis = () => {
  if (!data) return null;
  
  const { summary, categories } = data;
  const criticalCount = (summary.categoryCounts.verySlowMove3 || 0) + (summary.categoryCounts.deadStock || 0);
  
  return (
    <div>
      {criticalCount > 0 && (
        <Alert variant="light" style={{ borderColor: '#EF7D00', color: '#EF7D00' }} className="mb-4 shadow-sm">
          <div className="d-flex align-items-start">
            <div className="me-3" style={{ fontSize: '1.5em' }}>⚠️</div>
            <div>
              <h5 style={{ color: '#EF7D00' }}>ต้องการการดูแลอย่างเร่งด่วน</h5>
              <p className="mb-3">มี <strong>{criticalCount}</strong> ผลิตภัณฑ์ที่ต้องการการดูแลอย่างเร่งด่วน</p>
              <ul className="mb-3">
                <li>สินค้าเคลื่อนไหวช้ามาก #3 (151-180 วัน): {summary.categoryCounts.verySlowMove3 || 0} รายการ</li>
                <li>สินค้าคงคลังตาย (&gt;180 วัน): {summary.categoryCounts.deadStock || 0} รายการ</li>
              </ul>
              <Button 
                variant="outline-warning" 
                onClick={() => openAIChat(null, 'มีสินค้าเคลื่อนไหวช้าจำนวนมาก ช่วยแนะนำกลยุทธ์การจัดการ')}
                size="sm"
              >
                🤖 ถาม AI เกี่ยวกับการจัดการ
              </Button>
            </div>
          </div>
        </Alert>
      )}
      <Row className="mb-4">
        <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4>{summary.totalProducts}</h4><small className="text-muted">สินค้าทั้งหมด</small></Card.Body></Card></Col>
        <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4>{summary.averageDaysSinceRestock}</h4><small className="text-muted">วันเฉลี่ยตั้งแต่เติมสต็อก</small></Card.Body></Card></Col>
        <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4 style={{ color: '#EF7D00' }}>{summary.categoryCounts.slowMove || 0}</h4><small className="text-muted">เคลื่อนไหวช้า</small></Card.Body></Card></Col>
        <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4 style={{ color: '#EF7D00' }}>{summary.categoryCounts.deadStock || 0}</h4><small className="text-muted">สินค้าคงคลังตาย</small></Card.Body></Card></Col>
      </Row>
      {Object.entries(categories).map(([categoryKey, products]: [string, any]) => {
        if (!products || products.length === 0) return null;
        const labels: Record<string, string> = { 
          'normal': '✅ ปกติ (≤60 วัน)', 
          'slowMove': '⚠️ สินค้าเคลื่อนไหวช้า (61-90 วัน)', 
          'verySlowMove1': '🔶 ช้ามาก #1 (91-120 วัน)', 
          'verySlowMove2': '🔸 ช้ามาก #2 (121-150 วัน)', 
          'verySlowMove3': '🔺 ช้ามาก #3 (151-180 วัน)', 
          'deadStock': '💀 สินค้าคงคลังตาย (&gt;180 วัน)' 
        };
        return (
          <Card key={categoryKey} className="mb-3 shadow-sm">
            <Card.Header><h6 className="mb-0">{labels[categoryKey] || categoryKey}<Badge bg="secondary" className="ms-2">{products.length} รายการ</Badge></h6></Card.Header>
            <Card.Body>
              <ProductTable 
                data={products.slice(0, 20)} 
                loading={false} 
                showSyncButton={true} 
                onSync={(sku: string) => handleSync([sku])}
                showAIButton={true}
                onAIChat={(product: any) => openAIChat(product, `สินค้านี้อยู่ในกลุ่ม ${labels[categoryKey]} ช่วยแนะนำวิธีการจัดการ`)}
              />
              {products.length > 20 && <p className="text-muted">แสดง 20 รายการแรกจากทั้งหมด {products.length} รายการ</p>}
            </Card.Body>
          </Card>
        );
      })}
    </div>
  );
};

// เหลือ render functions อื่นๆ ยังคงเดิม (เพื่อประหยัดพื้นที่)
const renderSearchResults = () => {
  if (!searchResults) return null;
  const products = searchResults.data || searchResults;
  const filters = searchResults.filters || {};
  return (
    <div>
      <h4>🔍 ผลการค้นหา ({Array.isArray(products) ? products.length : 0} รายการ)</h4>
      {Object.keys(filters).length > 0 && (
        <Card className="mb-3 shadow-sm"><Card.Header className="bg-info text-white">📊 สรุปผลการกรอง</Card.Header><Card.Body><Table size="sm"><tbody>
          {filters.qualityInteractions !== undefined && (<tr><td>การโต้ตอบคุณภาพ (&gt;0.25)</td><td>{filters.qualityInteractions}</td></tr>)}
          {filters.highInterest !== undefined && (<><tr><td>ความสนใจสูง</td><td>{filters.highInterest}</td></tr><tr><td>ความสนใจปานกลาง</td><td>{filters.mediumInterest}</td></tr><tr><td>ความสนใจต่ำ</td><td>{filters.lowInterest}</td></tr><tr><td>ไม่มีความสนใจ</td><td>{filters.noInterest}</td></tr></>)}
        </tbody></Table></Card.Body></Card>
      )}
      <ProductTable 
        data={Array.isArray(products) ? products : []} 
        loading={false} 
        showSyncButton={true} 
        onSync={(sku: string) => handleSync([sku])}
        showAIButton={true}
        onAIChat={(product: any) => openAIChat(product, 'ช่วยวิเคราะห์สินค้านี้และให้คำแนะนำ')}
      />
    </div>
  );
};

const renderInteractions = () => {
  if (!data || !data.users) {
    return <Alert variant="info">ไม่มีข้อมูลการโต้ตอบ</Alert>;
  }
  
  const users = Object.values(data.users);
  const summary = data.summary;

  return (
    <div>
      {summary && (
        <Row className="mb-4">
          <Col md={4}><Card className="text-center shadow-sm"><Card.Body><h4>{summary.totalUsers}</h4><small className="text-muted">ผู้ใช้ทั้งหมด</small></Card.Body></Card></Col>
          <Col md={4}><Card className="text-center shadow-sm"><Card.Body><h4>{summary.totalInteractions}</h4><small className="text-muted">การโต้ตอบทั้งหมด</small></Card.Body></Card></Col>
          <Col md={4}><Card className="text-center shadow-sm"><Card.Body><h4>{summary.uniqueProducts}</h4><small className="text-muted">จำนวนสินค้าที่มีการโต้ตอบ</small></Card.Body></Card></Col>
        </Row>
      )}

      <Accordion>
        {users.map((user: any, index: number) => (
          <Accordion.Item eventKey={String(index)} key={user.userId}>
            <Accordion.Header>
              <div className="d-flex w-100 justify-content-between align-items-center pe-2">
                <span className="text-monospace">ผู้ใช้: {user.userId}</span>
                <div>
                  <Badge pill style={{ backgroundColor: '#312783', color: '#FFFFFF' }} className="me-2">
                    {user.totalProducts} สินค้า
                  </Badge>
                  <Badge pill style={{ backgroundColor: '#EF7D00', color: '#FFFFFF' }}>
                    {user.stats?.totalInteractions || 0} การโต้ตอบ
                  </Badge>
                </div>
              </div>
            </Accordion.Header>
            <Accordion.Body>
              <h6>รายละเอียดการโต้ตอบ</h6>
              <Table striped bordered hover responsive size="sm">
                <thead>
                  <tr>
                    <th>ชื่อสินค้า</th>
                    <th>หมวดหมู่</th>
                    <th>การโต้ตอบ</th>
                    <th>ความเกี่ยวข้องเฉลี่ย</th>
                    <th>เห็นล่าสุด</th>
                    <th>จัดการ</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.values(user.products).map((product: any) => (
                    <tr key={product.id}>
                      <td>{product.product_name}</td>
                      <td>{product.category}</td>
                      <td>{product.total_interactions}</td>
                      <td>{product.average_relevance.toFixed(3)}</td>
                      <td>{new Date(product.last_seen).toLocaleString()}</td>
                      <td>
                        <Button 
                          size="sm" 
                          variant="outline-primary"
                          style={{ color: '#312783', borderColor: '#312783' }} 
                          onClick={() => openAIChat(product, `ช่วยวิเคราะห์การโต้ตอบของผู้ใช้ ${user.userId} กับสินค้านี้`)}
                        >
                          🤖 ถาม AI
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Accordion.Body>
          </Accordion.Item>
        ))}
      </Accordion>
    </div>
  );
};

const renderStockStatus = () => {
    if (!data) {
        return <LoadingSpinner message="กำลังโหลดสถานะสต็อก..." />;
    }
    
    const { totalProducts, storedStockFiles, missingStockData, outdatedStockData, recentlyUpdated } = data;
    const syncPercentage = totalProducts > 0 ? (storedStockFiles / totalProducts) * 100 : 0;

    return (
        <div>
            <Card className="mb-4 shadow-sm">
                <Card.Header className="bg-primary text-white"><h4 className="mb-0">📊 ภาพรวมการซิงค์สต็อก</h4></Card.Header>
                <Card.Body>
                    <Row className="text-center mb-3">
                        <Col><h5>{totalProducts}</h5><p className="text-muted">สินค้าทั้งหมด</p></Col>
                        <Col><h5 className="text-success">{storedStockFiles}</h5><p className="text-muted">สินค้าที่ซิงค์แล้ว</p></Col>
                        <Col><h5 className="text-warning">{missingStockData?.length || 0}</h5><p className="text-muted">ไม่มีข้อมูล</p></Col>
                        <Col><h5 className="text-info">{outdatedStockData?.length || 0}</h5><p className="text-muted">ข้อมูลล้าสมัย</p></Col>
                    </Row>
                    <ProgressBar 
                      now={syncPercentage} 
                      label={`${syncPercentage.toFixed(1)}% ซิงค์แล้ว`}
                      className="mb-3" 
                      style={{ height: '25px' }}
                    />
                    <div className="text-center">
                      <Button 
                        variant="outline-primary" 
                        onClick={() => openAIChat(null, 'ช่วยวิเคราะห์สถานะการซิงค์สต็อกและให้คำแนะนำ')}
                        size="sm"
                      >
                        🤖 ถาม AI เกี่ยวกับการซิงค์
                      </Button>
                    </div>
                </Card.Body>
            </Card>

            <Row>
                <Col md={6}>
                    <Card className="mb-3 shadow-sm">
                        <Card.Header className="bg-warning text-dark">⚠️ ไม่มีข้อมูลสต็อก ({missingStockData?.length || 0})</Card.Header>
                        <Card.Body>
                            {missingStockData?.length > 0 ? (
                                <Table striped hover size="sm">
                                    <thead><tr><th>SKU</th><th>ชื่อสินค้า</th><th>จัดการ</th></tr></thead>
                                    <tbody>
                                        {missingStockData.map((p: any) => (
                                            <tr key={p.sku}>
                                                <td><code>{p.sku}</code></td>
                                                <td>{p.productName}</td>
                                                <td>
                                                    <div className="d-flex gap-1">
                                                        <Button size="sm" variant="outline-primary" onClick={() => handleSync([p.sku])}>
                                                            🔄 ซิงค์
                                                        </Button>
                                                        <Button 
                                                          size="sm" 
                                                          variant="outline-success" 
                                                          onClick={() => openAIChat(p, 'สินค้านี้ยังไม่มีข้อมูลสต็อก ช่วยแนะนำวิธีการจัดการ')}
                                                        >
                                                          🤖 AI
                                                        </Button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </Table>
                            ) : <Alert variant="success">✅ สินค้าทั้งหมดมีข้อมูลสต็อกที่ซิงค์แล้ว!</Alert>}
                        </Card.Body>
                    </Card>
                </Col>
                <Col md={6}>
                     <Card className="mb-3 shadow-sm">
                        <Card.Header className="bg-info text-white">🔄 อัปเดตล่าสุด ({recentlyUpdated?.length || 0})</Card.Header>
                        <Card.Body>
                            {recentlyUpdated?.length > 0 ? (
                                <Table striped hover size="sm">
                                    <thead><tr><th>SKU</th><th>ชื่อสินค้า</th><th>อัปเดตล่าสุด</th></tr></thead>
                                    <tbody>
                                        {recentlyUpdated.map((p: any) => (
                                            <tr key={p.sku}>
                                                <td><code>{p.sku}</code></td>
                                                <td>{p.productName}</td>
                                                <td><Badge bg="success">{p.hoursAgo} ชั่วโมงที่แล้ว</Badge></td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </Table>
                            ) : <p>ไม่มีการอัปเดตล่าสุด</p>}
                        </Card.Body>
                    </Card>
                </Col>
            </Row>
        </div>
    );
};

const renderContent = () => {
  if (loading && activeTab !== 'products') return <LoadingSpinner message="กำลังโหลดข้อมูล..." />;
  if (error) return <Alert variant="danger">❌ ข้อผิดพลาด: {error}</Alert>;
  
  const productListData = Array.isArray(data) ? data : (Array.isArray(data?.data) ? data.data : []);

  switch (activeTab) {
    case 'dashboard': return renderDashboardSummary();
    case 'products': return renderAllProductsDetailed();
    case 'quality': return (
      <div>
        <div className="d-flex justify-content-between align-items-center mb-4">
          <h4>🎯 สินค้าที่มีการโต้ตอบคุณภาพสูง</h4>
          <Button 
            variant="outline-primary" 
            onClick={() => openAIChat(null, 'ช่วยวิเคราะห์สินค้าที่มีการโต้ตอบคุณภาพสูงและให้คำแนะนำ')}
          >
            🤖 ถาม AI
          </Button>
        </div>
        {data?.summary && <Row className="mb-3">
            <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4>{data.summary.totalQualityProducts}</h4><small className="text-muted">สินค้าคุณภาพสูง</small></Card.Body></Card></Col>
            <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4>{data.summary.averageRelevance}</h4><small className="text-muted">ความเกี่ยวข้องโดยเฉลี่ย</small></Card.Body></Card></Col>
            <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4>{data.summary.totalInteractions}</h4><small className="text-muted">การโต้ตอบทั้งหมด</small></Card.Body></Card></Col>
            <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4>{data.summary.averageSalesVelocity}</h4><small className="text-muted">ความเร็วในการขายเฉลี่ย</small></Card.Body></Card></Col>
          </Row>}
        <ProductTable 
          data={productListData} 
          loading={false} 
          showSyncButton={true} 
          onSync={(sku: string) => handleSync([sku])}
          showAIButton={true}
          onAIChat={(product: any) => openAIChat(product, 'สินค้านี้มีการโต้ตอบคุณภาพสูง ช่วยวิเคราะห์และแนะนำ')}
        />
      </div>
    );
    case 'hot': return (
      <div>
        <div className="d-flex justify-content-between align-items-center mb-4">
          <h4>🔥 สินค้าขายดี</h4>
          <Button 
            variant="outline-primary" 
            onClick={() => openAIChat(null, 'ช่วยวิเคราะห์สินค้าฮิตและแนะนำกลยุทธ์การจัดการ')}
          >
            🤖 ถาม AI
          </Button>
        </div>
        {data?.summary && <Row className="mb-3">
            <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4>{data.summary.totalHotProducts}</h4><small className="text-muted">สินค้าขายดีทั้งหมด</small></Card.Body></Card></Col>
            <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4>{data.summary.averageHotScore}</h4><small className="text-muted">คะแนนเฉลี่ย</small></Card.Body></Card></Col>
            <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4>{data.summary.totalSalesVolume}</h4><small className="text-muted">ยอดขายรวม</small></Card.Body></Card></Col>
            <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4>{data.summary.recentActivityCount}</h4><small className="text-muted">กิจกรรมล่าสุด</small></Card.Body></Card></Col>
          </Row>}
        <ProductTable 
          data={productListData} 
          loading={false} 
          showSyncButton={true} 
          onSync={(sku: string) => handleSync([sku])}
          showAIButton={true}
          onAIChat={(product: any) => openAIChat(product, 'สินค้านี้เป็นสินค้าฮิต ช่วยแนะนำการจัดการสต็อกและการขาย')}
        />
      </div>
    );
    case 'slow-move': return renderSlowMoveAnalysis();
    case 'interactions': return renderInteractions();
    case 'stock-status': return renderStockStatus();
    case 'search': return renderSearchResults();
    case 'movement': return (
      <div>
        <div className="d-flex justify-content-between align-items-center mb-4">
          <h4>📈 การวิเคราะห์การเคลื่อนไหว</h4>
          <Button 
            variant="outline-primary" 
            onClick={() => openAIChat(null, 'ช่วยวิเคราะห์การเคลื่อนไหวของสินค้าและให้คำแนะนำ')}
          >
            🤖 ถาม AI
          </Button>
        </div>
        {data?.totalProducts && <Row className="mb-3">
            <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4>{data.totalProducts}</h4><small className="text-muted">สินค้าทั้งหมด</small></Card.Body></Card></Col>
            <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4>{data.productsWithMovement}</h4><small className="text-muted">มีการเคลื่อนไหว</small></Card.Body></Card></Col>
            <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4>{data.totalSalesVolume}</h4><small className="text-muted">ยอดขายรวม</small></Card.Body></Card></Col>
            <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4>{data.averageSalesVelocity}</h4><small className="text-muted">ความเร็วเฉลี่ย</small></Card.Body></Card></Col>
          </Row>}
        {data?.movementLevels && (
          <Row className="mb-4">
            {Object.entries(data.movementLevels).map(([level, stats]: [string, any]) => (
              <Col md={3} key={level}>
                <Card className="text-center shadow-sm">
                  <Card.Body>
                    <h5>{stats.count}</h5>
                    <small className="text-muted">{level} เคลื่อนไหว</small>
                    <div><small>ความเร็วเฉลี่ย: {stats.avgVelocity}</small></div>
                  </Card.Body>
                </Card>
              </Col>
            ))}
          </Row>
        )}
        {data?.topMovers && (
          <Card className="shadow-sm">
            <Card.Header className="bg-success text-white">🏆 สินค้าที่เคลื่อนไหวเร็วที่สุด</Card.Header>
            <Card.Body>
              <ProductTable 
                data={data.topMovers} 
                loading={false} 
                showSyncButton={true} 
                onSync={(sku: string) => handleSync([sku])}
                showAIButton={true}
                onAIChat={(product: any) => openAIChat(product, 'สินค้านี้มีการเคลื่อนไหวสูง ช่วยวิเคราะห์แนวโน้ม')}
              />
            </Card.Body>
          </Card>
        )}
      </div>
    );
    case 'debug': return (
      <div>
        <div className="d-flex justify-content-between align-items-center mb-4">
          <h4>🔍 ข้อมูลการดีบักการแมปข้อมูล</h4>
          <Button 
            variant="outline-primary" 
            onClick={() => openAIChat(null, 'ช่วยวิเคราะห์ปัญหาการแมปข้อมูลและให้คำแนะนำ')}
          >
            🤖 ถาม AI
          </Button>
        </div>
        {data?.stats && (
          <Row className="mb-4">
            <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4>{data.stats.totalProducts}</h4><small className="text-muted">สินค้าทั้งหมด</small></Card.Body></Card></Col>
            <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4>{data.stats.productsWithUrl}</h4><small className="text-muted">มี URL</small></Card.Body></Card></Col>
            <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4>{data.stats.matchedUrls}</h4><small className="text-muted">URL ตรงกัน</small></Card.Body></Card></Col>
            <Col md={3}><Card className="text-center shadow-sm"><Card.Body><h4>{data.stats.matchRate}</h4><small className="text-muted">อัตราการตรงกัน</small></Card.Body></Card></Col>
          </Row>
        )}
        {data?.sampleProducts && (
          <Card className="mb-3 shadow-sm">
            <Card.Header className="bg-info text-white">📦 ตัวอย่างสินค้า</Card.Header>
            <Card.Body>
              <Table striped hover size="sm">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>ชื่อ</th>
                    <th>SKU</th>
                    <th>สต็อก</th>
                    <th>มีข้อมูลสต็อก</th>
                    <th>URL</th>
                    <th>จัดการ</th>
                  </tr>
                </thead>
                <tbody>
                  {data.sampleProducts.map((product: any) => (
                    <tr key={product.id}>
                      <td>{product.id}</td>
                      <td>{product.name}</td>
                      <td><code>{product.sku}</code></td>
                      <td>{product.stock}</td>
                      <td>{product.hasStoredStock ? '✅' : '❌'}</td>
                      <td><small>{product.url}</small></td>
                      <td>
                        <Button 
                          size="sm" 
                          variant="outline-success"
                          onClick={() => openAIChat(product, 'ช่วยวิเคราะห์การแมปข้อมูลของสินค้านี้')}
                        >
                          🤖 ถาม AI
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </Card.Body>
          </Card>
        )}
      </div>
    );
    default: return <div>เนื้อหาสำหรับ {activeTab}</div>;
  }
};

return (
  <Container fluid>
    <div className="mb-4">
      <h1 className="mb-2">📊 แดชบอร์ดวิเคราะห์ข้อมูลสินค้า</h1>
      <p className="text-muted">ระบบวิเคราะห์และจัดการข้อมูลสินค้าพร้อม AI Assistant</p>
    </div>
    
    {/* Header Controls */}
    <Card className="mb-4 shadow-sm" style={{ borderLeft: '4px solid #312783' }}>
      <Card.Header style={{ backgroundColor: '#312783', color: '#FFFFFF' }}>
        <h5 className="mb-0 d-flex align-items-center">
          <span className="me-2">🔄</span>
          การซิงโครไนซ์สต็อกสินค้า
        </h5>
      </Card.Header>
      <Card.Body>
        <p className="mb-3">จัดการข้อมูลสต็อกและบันทึกลงในไฟล์เพื่อลดการเรียก API</p>
        <div className="d-flex gap-2 mb-3 flex-wrap">
          <Button style={{ backgroundColor: '#312783', color: '#FFFFFF' }} onClick={() => handleSync()}>
            🔄 ซิงค์สินค้าทั้งหมด
          </Button>
          <Button style={{ backgroundColor: '#EF7D00', color: '#FFFFFF' }} onClick={() => loadData('', 'stock-status')}>
            📋 ตรวจสอบสถานะสต็อก
          </Button>
          <Button 
            style={{ backgroundColor: '#28a745', color: '#FFFFFF' }} 
            onClick={() => openAIChat()}
          >
            🤖 เปิดแชท AI (ทั่วไป)
          </Button>
        </div>
        <SyncProgress show={showSyncProgress} progress={syncProgress} status={syncStatus} logs={syncLogs} />
      </Card.Body>
    </Card>

    {showSearch && <SearchForm onSearch={handleSearch} onClear={handleClearSearch} />}

    <Tabs activeKey={activeTab} onSelect={(k) => k && loadData('', k)} className="mb-3">
      <Tab eventKey="dashboard" title="📊 แดชบอร์ด" />
      <Tab eventKey="products" title="📦 สินค้าทั้งหมด" />
      <Tab eventKey="quality" title="🎯 โต้ตอบคุณภาพสูง" />
      <Tab eventKey="hot" title="🔥 สินค้าขายดี" />
      <Tab eventKey="slow-move" title="🌀 วิเคราะห์เคลื่อนไหวช้า" />
      <Tab eventKey="movement" title="📈 วิเคราะห์การเคลื่อนไหว" />
      <Tab eventKey="interactions" title="👥 โต้ตอบผู้ใช้" />
      <Tab eventKey="stock-status" title="📋 สถานะสต็อก" />
      <Tab eventKey="debug" title="🔍 ดีบักข้อมูล" />
    </Tabs>

    <div className="mb-3 d-flex gap-2 flex-wrap">
      <Button 
        variant={showSearch ? "primary" : "outline-primary"} 
        onClick={() => setShowSearch(!showSearch)}
      >
        🔍 ค้นหาขั้นสูง
      </Button>
      <Button variant="outline-secondary" onClick={() => loadData('', activeTab)}>
        🔄 รีเฟรช
      </Button>
      <Button 
        variant="outline-success" 
        onClick={() => openAIChat()}
      >
        🤖 เปิดแชท AI
      </Button>
    </div>

    <div>
      {renderContent()}
    </div>

    {/* AI Chat Sidebar with AI Mode Selection */}
    <AIChatSidebar 
      show={showAIChat} 
      onHide={closeAIChat}
      initialQuestion={chatInitialQuestion}
      productContext={chatProductContext}
    />
  </Container>
);
};

export default DashboardPage;