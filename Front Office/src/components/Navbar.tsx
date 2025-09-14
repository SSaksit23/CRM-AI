// src/components/Navbar.tsx - เวอร์ชันไม่ใช้ systemApi.getHealth
import React, { useState, useEffect } from 'react';
import { Navbar as BootstrapNavbar, Nav, Badge, Dropdown } from 'react-bootstrap';

interface NavbarProps {
  onToggleSidebar: () => void;
  aiStatus?: any;
  user?: any;
  onLogout: () => void;
}

// Styled components as objects
const styles = {
  statusIndicator: {
    width: '20px',
    height: '20px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: '50%',
    background: 'rgba(255, 255, 255, 0.1)'
  },
  digitalClock: {
    fontFamily: '"Courier New", monospace',
    letterSpacing: '1px'
  },
  userAvatar: {
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: 'white',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '32px',
    height: '32px',
    fontSize: '14px'
  },
  userAvatarLarge: {
    background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    color: 'white',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    width: '48px',
    height: '48px',
    fontSize: '18px'
  },
  badgeCustom: {
    fontSize: '0.75rem',
    padding: '0.25rem 0.5rem',
    borderRadius: '12px',
    fontWeight: '500'
  }
};

const Navbar: React.FC<NavbarProps> = ({ onToggleSidebar, aiStatus, user, onLogout }) => {
  const [currentTime, setCurrentTime] = useState(new Date());

  // Mock system data (แทนที่การเรียก API)
  const mockSystemData = {
    uptime: Math.floor(Math.random() * 86400) + 3600, // 1-24 hours
    connections: Math.floor(Math.random() * 50) + 10, // 10-60 connections
    memoryUsed: Math.floor(Math.random() * 500) + 200, // 200-700 MB
    memoryTotal: 1024, // 1GB
    status: 'healthy'
  };

  // Update time every second
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Format time in Thai locale
  const formatTime = (date: Date) => {
    return date.toLocaleTimeString('th-TH', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  // Format date in Thai locale
  const formatDate = (date: Date) => {
    return date.toLocaleDateString('th-TH', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  // Format uptime
  const formatUptime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${hours}ช ${minutes}น`;
  };

  // Format memory usage
  const formatMemory = (mb: number) => {
    return `${mb}MB`;
  };

  // Get AI status badge variant
  const getAIStatusVariant = () => {
    if (!aiStatus) return 'secondary';
    if (aiStatus.global) return 'success';
    return 'warning';
  };

  // Get AI status text
  const getAIStatusText = () => {
    if (!aiStatus) return 'ไม่ทราบสถานะ';
    if (aiStatus.global) return 'เปิดใช้งาน';
    return 'ปิดใช้งาน';
  };

  return (
    <>
      <BootstrapNavbar className="navbar-custom fixed-top" expand="lg">
        <div className="container-fluid">
          {/* Sidebar Toggle Button */}
          <button
            className="navbar-toggler me-3"
            type="button"
            onClick={onToggleSidebar}
            aria-label="Toggle navigation"
          >
            <i className="fas fa-bars"></i>
          </button>
          
          {/* Brand */}
          <BootstrapNavbar.Brand href="/" className="d-flex align-items-center">
            <div className="d-none d-md-block">
              <div className="fw-bold text-white"></div>
              <small className="text-white-75">AI Management System</small>
            </div>
          </BootstrapNavbar.Brand>

          {/* Center Status Information */}
          <div className="d-none d-lg-flex align-items-center mx-4 flex-grow-1 justify-content-center">
            {/* System Health */}
            <div className="d-flex align-items-center me-4">
              <div style={styles.statusIndicator} className="me-2">
                <i className="fas fa-server"></i>
              </div>
              <div>
                <div className="d-flex align-items-center">
                  <span className="text-white small me-2">ระบบ:</span>
                  <Badge 
                    bg="success"
                    style={styles.badgeCustom}
                    title="สถานะระบบโดยรวม"
                  >
                    ปกติ
                  </Badge>
                </div>
                <small className="text-white-50" style={{ fontSize: '0.7rem' }}>
                  Uptime: {formatUptime(mockSystemData.uptime)}
                </small>
              </div>
            </div>

            {/* WebSocket Connections */}
            <div className="d-flex align-items-center me-4">
              <i className="fas fa-plug me-2 text-white"></i>
              <div>
                <div className="d-flex align-items-center">
                  <span className="text-white small me-2">เชื่อมต่อ:</span>
                  <Badge 
                    bg="success"
                    style={styles.badgeCustom}
                  >
                    {mockSystemData.connections}
                  </Badge>
                </div>
                <small className="text-white-50" style={{ fontSize: '0.7rem' }}>
                  WebSocket
                </small>
              </div>
            </div>

            {/* Memory Usage */}
            <div className="d-flex align-items-center me-4">
              <i className="fas fa-memory me-2 text-white"></i>
              <div>
                <div className="d-flex align-items-center">
                  <span className="text-white small me-2">หน่วยความจำ:</span>
                  <Badge 
                    bg="info"
                    style={styles.badgeCustom}
                  >
                    {formatMemory(mockSystemData.memoryUsed)}
                  </Badge>
                </div>
                <small className="text-white-50" style={{ fontSize: '0.7rem' }}>
                  /{formatMemory(mockSystemData.memoryTotal)}
                </small>
              </div>
            </div>
          </div>

          {/* Right side navigation */}
          <Nav className="ms-auto d-flex align-items-center">
            {/* AI Status */}
            <div className="d-flex align-items-center text-white me-3">
              <div style={styles.statusIndicator} className="me-2">
                <i className="fas fa-robot"></i>
              </div>
              <div>
                <div className="d-flex align-items-center">
                  <span className="me-2 small">AI:</span>
                  <Badge 
                    bg={getAIStatusVariant()}
                    style={styles.badgeCustom}
                    title="สถานะของระบบ AI"
                  >
                    {getAIStatusText()}
                  </Badge>
                </div>
                <small className="text-white-50" style={{ fontSize: '0.7rem' }}>
                  Gemini 2.5 Pro
                </small>
              </div>
            </div>
            
            {/* Date & Time */}
            <div className="d-flex align-items-center text-white me-3">
              <div className="d-flex flex-column align-items-end">
                <div className="d-flex align-items-center">
                  <i className="fas fa-clock me-2"></i>
                  <span className="fw-bold" style={styles.digitalClock}>
                    {formatTime(currentTime)}
                  </span>
                </div>
                <small className="text-white-50" style={{ fontSize: '0.7rem' }}>
                  {formatDate(currentTime)}
                </small>
              </div>
            </div>

            {/* User Menu */}
            <Dropdown align="end">
              <Dropdown.Toggle 
                variant="outline-light" 
                id="user-dropdown" 
                className="d-flex align-items-center border-0 user-dropdown-toggle"
                style={{ 
                  backgroundColor: 'rgba(255,255,255,0.1)',
                  transition: 'all 0.3s ease'
                }}
              >
                <div className="d-flex align-items-center">
                  <div style={styles.userAvatar} className="me-2">
                    <i className="fas fa-user"></i>
                  </div>
                  <div className="d-none d-md-block text-start">
                    <div className="fw-semibold" style={{ fontSize: '0.9rem' }}>
                      {user?.name || user?.username || 'ผู้ใช้งาน'}
                    </div>
                    {user?.role && (
                      <small className="text-white-75" style={{ fontSize: '0.75rem' }}>
                        {user.role}
                      </small>
                    )}
                  </div>
                  <i className="fas fa-chevron-down ms-2" style={{ fontSize: '0.8rem' }}></i>
                </div>
              </Dropdown.Toggle>

              <Dropdown.Menu 
                className="shadow"
                style={{
                 border: 'none',
                 borderRadius: '8px',
                 minWidth: '280px',
                 boxShadow: '0 8px 25px rgba(0, 0, 0, 0.15)'
               }}
             >
               {/* User Info */}
               <Dropdown.Item 
                 disabled 
                 className="py-3"
                 style={{
                   background: 'linear-gradient(135deg, #f8f9fa 0%, #e9ecef 100%)',
                   borderRadius: '6px',
                   margin: '4px'
                 }}
               >
                 <div className="d-flex align-items-center">
                   <div style={styles.userAvatarLarge} className="me-3">
                     <i className="fas fa-user"></i>
                   </div>
                   <div>
                     <div className="fw-bold text-dark">
                       {user?.name || user?.username || 'ผู้ใช้งาน'}
                     </div>
                     <small className="text-muted">
                       {user?.email || 'ไม่มีอีเมล'}
                     </small>
                     {user?.role && (
                       <div>
                         <Badge bg="secondary" className="mt-1">
                           {user.role}
                         </Badge>
                       </div>
                     )}
                   </div>
                 </div>
               </Dropdown.Item>
               
               <Dropdown.Divider />
               
               {/* Quick Stats */}
               <Dropdown.Item disabled className="py-2">
                 <div className="d-flex justify-content-between text-muted small">
                   <span>เข้าสู่ระบบเมื่อ:</span>
                   <span>{new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' })}</span>
                 </div>
               </Dropdown.Item>
               
               <Dropdown.Divider />
               
               {/* Profile */}
               <Dropdown.Item 
                 href="/profile" 
                 className="dropdown-item-hover"
               >
                 <i className="fas fa-user-edit me-2 text-primary"></i>
                 จัดการโปรไฟล์
               </Dropdown.Item>
               
               {/* Settings */}
               <Dropdown.Item 
                 href="/settings" 
                 className="dropdown-item-hover"
               >
                 <i className="fas fa-cog me-2 text-secondary"></i>
                 การตั้งค่าระบบ
               </Dropdown.Item>
               
               <Dropdown.Divider />
               
               {/* System Status */}
               <Dropdown.Item disabled>
                 <div className="d-flex justify-content-between align-items-center">
                   <span>
                     <i className="fas fa-server me-2 text-info"></i>
                     สถานะระบบ
                   </span>
                   <Badge bg="success">ปกติ</Badge>
                 </div>
               </Dropdown.Item>
               
               <Dropdown.Divider />
               
               {/* Logout */}
               <Dropdown.Item 
                 onClick={onLogout} 
                 className="text-danger dropdown-item-hover"
               >
                 <i className="fas fa-sign-out-alt me-2"></i>
                 ออกจากระบบ
               </Dropdown.Item>
             </Dropdown.Menu>
           </Dropdown>
         </Nav>
       </div>
     </BootstrapNavbar>

     {/* CSS Styles */}
     <style>{`
       .user-dropdown-toggle:hover {
         background-color: rgba(255, 255, 255, 0.2) !important;
         transform: translateY(-1px);
         box-shadow: 0 4px 8px rgba(0, 0, 0, 0.2);
       }

       .dropdown-item-hover:hover {
         background-color: #f8f9fa;
         transform: translateX(4px);
         transition: all 0.2s ease;
       }

       @media (max-width: 768px) {
         .user-dropdown-menu {
           min-width: 240px !important;
         }
       }

       .navbar-custom {
         background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
         backdrop-filter: blur(10px);
         border-bottom: 1px solid rgba(255, 255, 255, 0.1);
       }

       .text-white-75 {
         color: rgba(255, 255, 255, 0.75) !important;
       }

       .text-white-50 {
         color: rgba(255, 255, 255, 0.5) !important;
       }
     `}</style>
   </>
 );
};

export default Navbar;