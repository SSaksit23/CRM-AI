// src/components/Login.tsx
import React, { useState } from 'react';
import { Card, Form, Button, Alert } from 'react-bootstrap';
import LoadingSpinner from './LoadingSpinner';
import { authApi } from '../services/api';
import './Login.css';

interface LoginProps {
  onLoginSuccess: (token: string, user: any) => void;
}

const Login: React.FC<LoginProps> = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const response = await authApi.login(username, password);

      if (response.token && response.user) {
        localStorage.setItem('auth_token', response.token);
        localStorage.setItem('user_data', JSON.stringify(response.user));
        onLoginSuccess(response.token, response.user);
      } else {
        throw new Error('Invalid response from server');
      }
    } catch (err: any) {
      console.error('Login error:', err);
      
      let errorMessage = 'เกิดข้อผิดพลาดในการเชื่อมต่อกับเซิร์ฟเวอร์';
      
      if (err.message.includes('Invalid credentials')) {
        errorMessage = 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง';
      } else if (err.message.includes('Network')) {
        errorMessage = 'ไม่สามารถเชื่อมต่อกับเซิร์ฟเวอร์ได้';
      } else if (err.message) {
        errorMessage = err.message;
      }
      
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-background">
        <div className="animated-bg"></div>
        <div className="floating-shapes">
          <div className="shape shape-1"></div>
          <div className="shape shape-2"></div>
          <div className="shape shape-3"></div>
        </div>
      </div>

      <div className="d-flex justify-content-center align-items-center min-vh-100">
        <div className="login-wrapper">
          <Card className="login-card shadow-lg">
            <Card.Body className="p-5">
              <div className="text-center mb-4">
                <div className="logo-container">
                  <img 
                    src="https://thaifoodpackaging.com/wp-content/uploads/2021/07/Green-Dee_Logo-350px.png" 
                    alt="Logo" 
                    className="logo-image"
                  />
                </div>
                <h3 className="login-title mt-3">
                  <i className="fas fa-robot me-2 text-primary"></i>
                  ระบบจัดการ LINE AI
                </h3>
              </div>  
              
              {error && (
                <Alert variant="danger" className="mb-4 animated-alert">
                  <i className="fas fa-exclamation-circle me-2"></i>
                  {error}
                </Alert>  
              )}
              
              <Form onSubmit={handleSubmit}>
                <Form.Group className="mb-3">
                  <Form.Label className="form-label-custom">
                    <i className="fas fa-user me-2"></i>
                    ชื่อผู้ใช้งาน
                  </Form.Label>
                  <Form.Control
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="กรุณากรอกชื่อผู้ใช้งาน"
                    required
                    disabled={loading}
                    className="form-input-custom"
                  />
                </Form.Group>
                
                <Form.Group className="mb-4">
                  <Form.Label className="form-label-custom">
                    <i className="fas fa-lock me-2"></i>
                    รหัสผ่าน
                  </Form.Label>
                  <Form.Control
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="กรุณากรอกรหัสผ่าน"
                    required
                    disabled={loading}
                    className="form-input-custom"
                  />
                </Form.Group>
                
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={loading}
                  className="w-100 login-button"
                >
                  {loading ? (
                    <>
                      <LoadingSpinner size="sm" />
                      <span className="ms-2">กำลังเข้าสู่ระบบ...</span>
                    </>
                  ) : (
                    <>
                      <i className="fas fa-sign-in-alt me-2"></i>
                      เข้าสู่ระบบ
                    </>
                  )}
                </Button>
              </Form>
            </Card.Body>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Login;