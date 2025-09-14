// src/App.tsx
import React, { useEffect, useState, useCallback } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import '@fortawesome/fontawesome-free/css/all.min.css';

// Components
import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import LoadingSpinner from './components/LoadingSpinner';
import Login from './components/Login';
import ErrorBoundary from './components/ErrorBoundary';

// Pages
import ChatPage from './pages/ChatPage';
import UsersPage from './pages/UsersPage';
import ProductsPage from './pages/ProductsPage';
import ProductManagementPage from './pages/ProductManagementPage'; // เพิ่มนี้
import AIConfigPage from './pages/AIConfigPage';
import DashboardPage from './pages/DashboardPage';
import ImageConfigPage from './pages/ImageConfigPage';
import SyncUploadPage from './pages/SyncUploadPage';
import FlexMessagePage from './pages/flexMessagePage';
import ModelConfigurationPage from './pages/ModelConfigurationPage';
import EmailPage from './pages/EmailPage';

// Import new configuration pages
import ProductSearchConfig from './pages/ProductSearchConfig';
import MultiLanguageConfig from './pages/MultiLanguageConfig';
import IntentDetectionConfig from './pages/IntentDetectionConfig';  
import KnowledgeScoreConfig from './pages/KnowledgeScoreConfig';
import LanguageDetectionConfig from './pages/LanguageDetectionConfig';
import KnowledgeRAGConfig from './pages/KnowledgeRAGConfig';
import SearchSettingsConfig from './pages/SearchSettingsConfig';
import UnifiedFormatterConfig from './pages/UnifiedFormatterConfig';

// Import Knowledge Management pages
import KnowledgeHomePage from './pages/KnowledgeHomePage';
import KnowledgeUploadPage from './pages/KnowledgeUploadPage';
import KnowledgeSearchPage from './pages/KnowledgeSearchPage';
import KnowledgeStatsPage from './pages/KnowledgeStatsPage';
import KnowledgeNamespacePage from './pages/KnowledgeNamespacePage';

// Services
import { socketService } from './services/socket';
import { aiApi, authApi } from './services/api';

// Utils
import { isDevelopment } from './utils/env';

// Styles
import './App.css';

interface User {
  id: string;
  username: string;
  employeeId?: string;
  role: string;
  createdAt?: number;
  updatedAt?: number;
}

interface AppState {
  isLoading: boolean;
  error: string | null;
  aiStatus: any;
  apiConnected: boolean;
  isAuthenticated: boolean;
  user: User | null;
  authChecked: boolean;
}

const App: React.FC = () => {
  const [state, setState] = useState<AppState>({
    isLoading: true,
    error: null,
    aiStatus: null,
    apiConnected: false,
    isAuthenticated: false,
    user: null,
    authChecked: false
  });

  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = useCallback(() => {
    socketService.disconnect();
    localStorage.removeItem('auth_token');
    localStorage.removeItem('user_data');
    
    setState(prev => ({
      ...prev,
      isAuthenticated: false,
      user: null,
      authChecked: true,
      isLoading: false,
      error: null,
      aiStatus: null,
      apiConnected: false
    }));
    
    console.log('✅ Logged out successfully');
  }, []);

  const initializeAuthenticatedApp = useCallback(async () => {
    try {
      console.log('🚀 Initializing authenticated app...');

      const aiResponse = await aiApi.getStatus();
      if (aiResponse.success) {
        console.log('✅ API connection successful');
        setState(prev => ({
          ...prev,
          aiStatus: aiResponse.data,
          apiConnected: true,
          isLoading: false
        }));
        
        socketService.connect();
      }
    } catch (apiError: any) {
      console.error('❌ API connection failed:', apiError.message);
      
      if (apiError.message === 'Session expired') {
        handleLogout();
        return;
      }
      
      if (apiError.message.includes('ECONNREFUSED') || 
          apiError.message.includes('Network')) {
        setState(prev => ({
          ...prev,
          error: 'ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ API ได้ (localhost:3001)\nกรุณาตรวจสอบว่าเซิร์ฟเวอร์ API กำลังทำงานอยู่',
          apiConnected: false,
          isLoading: false
        }));
      } else {
        setState(prev => ({
          ...prev,
          error: `เกิดข้อผิดพลาดในการเชื่อมต่อ API: ${apiError.message}`,
          apiConnected: false,
          isLoading: false
        }));
      }
    }
  }, [handleLogout]);

  const checkAuthentication = useCallback(async () => {
    try {
      const token = localStorage.getItem('auth_token');
      const savedUser = localStorage.getItem('user_data');

      if (!token || !savedUser) {
        setState(prev => ({
          ...prev,
          isAuthenticated: false,
          authChecked: true,
          isLoading: false
        }));
        return false;
      }

      const response = await authApi.getProfile();
      
      if (response.success) {
        const userData = JSON.parse(savedUser);
        setState(prev => ({
          ...prev,
          isAuthenticated: true,
          user: userData,
          authChecked: true
        }));
        return true;
      } else {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('user_data');
        setState(prev => ({
          ...prev,
          isAuthenticated: false,
          authChecked: true,
          isLoading: false
        }));
        return false;
      }
    } catch (error: any) {
      console.error('Authentication check failed:', error);
      
      if (error.message === 'Session expired' || 
          error.message.includes('401') || 
          error.message.includes('Invalid token')) {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('user_data');
      }
      
      setState(prev => ({
        ...prev,
        isAuthenticated: false,
        authChecked: true,
        isLoading: false
      }));
      return false;
    }
  }, []);

  useEffect(() => {
    const initializeApp = async () => {
      try {
        console.log('🚀 Initializing Hong Thai Management System...');
        
        const isAuth = await checkAuthentication();
        
        if (isAuth) {
          await initializeAuthenticatedApp();
        }
      } catch (error: any) {
        console.error('💥 App initialization error:', error);
        setState(prev => ({
          ...prev,
          error: error.message || 'เกิดข้อผิดพลาดในการเริ่มต้นระบบ',
          isLoading: false,
          authChecked: true
        }));
      }
    };

    initializeApp();

    return () => {
      socketService.disconnect();
    };
  }, [checkAuthentication, initializeAuthenticatedApp]);

  const handleLogin = async (token: string, user: User) => {
    try {
      localStorage.setItem('auth_token', token);
      localStorage.setItem('user_data', JSON.stringify(user));
      
      setState(prev => ({
        ...prev,
        isAuthenticated: true,
        user: user,
        authChecked: true,
        isLoading: true,
        error: null
      }));
      
      await initializeAuthenticatedApp();
    } catch (error: any) {
      console.error('Post-login initialization error:', error);
      setState(prev => ({
        ...prev,
        error: 'เกิดข้อผิดพลาดหลังจากเข้าสู่ระบบ',
        isLoading: false
      }));
    }
  };

  const toggleSidebar = () => {
    setSidebarOpen(!sidebarOpen);
  };

  const retryConnection = async () => {
    setState(prev => ({
      ...prev,
      isLoading: true,
      error: null
    }));
    
    try {
      if (state.isAuthenticated) {
        await initializeAuthenticatedApp();
      } else {
        setTimeout(() => {
          window.location.reload();
        }, 1000);
      }
    } catch (error) {
      console.error('Retry connection failed:', error);
      setState(prev => ({
        ...prev,
        isLoading: false,
        error: 'การเชื่อมต่อใหม่ล้มเหลว'
      }));
    }
  };

  if (state.isLoading || !state.authChecked) {
    return (
      <div className="d-flex justify-content-center align-items-center min-vh-100 bg-light">
        <div className="text-center">
          <LoadingSpinner size="lg" />
          <h4 className="mt-3 text-primary">
            {!state.authChecked ? 'กำลังตรวจสอบการเข้าสู่ระบบ...' : 'กำลังเริ่มต้นระบบ...'}
          </h4>
          <p className="text-muted">Hong Thai Food Packaging Management</p>
          <div className="mt-3">
            <small className="text-muted">
              🌐 Frontend: http://localhost:3002<br/>
              🔗 API Server: localhost:3001
            </small>
          </div>
        </div>
      </div>
    );
  }

  if (!state.isAuthenticated) {
    return <Login onLoginSuccess={handleLogin} />;
  }

  if (state.error) {
    return (
      <div className="d-flex justify-content-center align-items-center min-vh-100 bg-light">
        <div className="text-center" style={{ maxWidth: '500px' }}>
          <div className="card shadow-lg">
            <div className="card-body p-5">
              <div className="text-danger mb-4">
                <i className="fas fa-exclamation-triangle fa-3x"></i>
              </div>
              <h4 className="text-danger mb-3">เกิดข้อผิดพลาด</h4>
              <div className="alert alert-danger text-start">
                <pre style={{ whiteSpace: 'pre-wrap', fontSize: '0.9rem', margin: 0 }}>
                  {state.error}
                </pre>
              </div>
              
              <div className="d-grid gap-2 mt-4">
                <button 
                  className="btn btn-primary"
                  onClick={retryConnection}
                  disabled={state.isLoading}
                >
                  {state.isLoading ? (
                    <>
                      <LoadingSpinner size="sm" />
                      <span className="ms-2">กำลังลองใหม่...</span>
                    </>
                  ) : (
                    <>
                      <i className="fas fa-sync-alt me-2"></i>
                      ลองเชื่อมต่อใหม่
                    </>
                  )}
                </button>
                
                <button 
                  className="btn btn-outline-secondary"
                  onClick={() => window.location.reload()}
                >
                  <i className="fas fa-redo me-2"></i>
                  รีโหลดหน้า
                </button>
                
                <button 
                  className="btn btn-outline-danger"
                  onClick={handleLogout}
                >
                  <i className="fas fa-sign-out-alt me-2"></i>
                  ออกจากระบบ
                </button>
              </div>
              
              <div className="mt-4">
                <small className="text-muted">
                  <strong>คำแนะนำการแก้ไข:</strong><br/>
                  1. ตรวจสอบว่าเซิร์ฟเวอร์ API ทำงานอยู่ที่ localhost:3001<br/>
                  2. ตรวจสอบการตั้งค่า network และ firewall<br/>
                  3. รีสตาร์ทเซิร์ฟเวอร์ API และลองใหม่<br/>
                  4. ตรวจสอบ console ของเบราว์เซอร์สำหรับข้อมูลเพิ่มเติม
                </small>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <Router>
        <div className="app">
          <Navbar 
            onToggleSidebar={toggleSidebar} 
            aiStatus={state.aiStatus}
            user={state.user}
            onLogout={handleLogout}
          />
          
          <div className="app-content">
            <Sidebar 
              isOpen={sidebarOpen} 
              onClose={() => setSidebarOpen(false)} 
            />
            
            <main className={`main-content ${sidebarOpen ? 'shifted' : ''}`}>
              <div className="container-fluid p-4">
                {!state.apiConnected && (
                  <div className="alert alert-warning mb-4">
                    <i className="fas fa-exclamation-triangle me-2"></i>
                    <strong>เตือน:</strong> ระบบทำงานในโหมดออฟไลน์ ข้อมูลบางส่วนอาจไม่อัปเดต
                    <button 
                      className="btn btn-sm btn-outline-warning ms-3"
                      onClick={retryConnection}
                      disabled={state.isLoading}
                    >
                      <i className="fas fa-sync-alt me-1"></i>
                      ลองเชื่อมต่อใหม่
                    </button>
                  </div>
                )}
                
                {isDevelopment() && state.user && (
                  <div className="alert alert-info mb-4">
                    <i className="fas fa-info-circle me-2"></i>
                    <strong>Development Mode:</strong> ล็อกอินเป็น {state.user.username} 
                    ({state.user.role}) | API: {state.apiConnected ? 'เชื่อมต่อ' : 'ไม่เชื่อมต่อ'}
                  </div>
                )}
                
                <ErrorBoundary>
                  <Routes>
                    <Route path="/" element={<DashboardPage />} />
                    <Route path="/dashboard" element={<Navigate to="/" replace />} />
                    <Route path="/chat" element={<ChatPage />} />
                    <Route path="/chat/:userId" element={<ChatPage />} />
                    <Route path="/users" element={<UsersPage />} />
                    <Route path="/products" element={<ProductsPage />} />
                    <Route path="/products/manage" element={<ProductManagementPage />} /> {/* เพิ่มนี้ */}
                    <Route path="/ai-config" element={<AIConfigPage />} />
                    <Route path="/image-config" element={<ImageConfigPage />} />
                    <Route path="/sync-upload" element={<SyncUploadPage />} />
                    <Route path="/flex-message" element={<FlexMessagePage />} />
                    <Route path="/model-config" element={<ModelConfigurationPage />} />
                    <Route path="/email" element={<EmailPage />} />

                    {/* New Configuration Routes */}
                    <Route path="/config/product-search" element={<ProductSearchConfig />} />
                    <Route path="/config/multi-language" element={<MultiLanguageConfig />} />
                    <Route path="/config/intent-detection" element={<IntentDetectionConfig />} />
                    <Route path="/config/knowledge-score" element={<KnowledgeScoreConfig />} />
                    <Route path="/config/language-detection" element={<LanguageDetectionConfig />} />
                    <Route path="/config/knowledge-rag" element={<KnowledgeRAGConfig />} />
                    <Route path="/config/search-settings" element={<SearchSettingsConfig />} />
                    <Route path="/config/unified-formatter" element={<UnifiedFormatterConfig />} />

                    {/* Knowledge Management Routes */}
                    <Route path="/knowledge" element={<KnowledgeHomePage />} />
                    <Route path="/knowledge/upload" element={<KnowledgeUploadPage />} />
                    <Route path="/knowledge/search" element={<KnowledgeSearchPage />} />
                    <Route path="/knowledge/stats" element={<KnowledgeStatsPage />} />
                    <Route path="/knowledge/namespace" element={<KnowledgeNamespacePage />} />

                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </ErrorBoundary>
              </div>
            </main>
          </div>
        </div>
      </Router>
    </ErrorBoundary>
  );
};

export default App;