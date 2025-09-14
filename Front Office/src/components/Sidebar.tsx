// src/components/Sidebar.tsx
import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const location = useLocation();
  const [isConfigOpen, setConfigOpen] = useState(false);
  const [isKnowledgeOpen, setKnowledgeOpen] = useState(false);
  const [isProductsOpen, setProductsOpen] = useState(false); // เพิ่มนี้

  useEffect(() => {
    // Keep the menu open if the user is on one of its pages
    if (location.pathname.startsWith('/knowledge')) {
      setKnowledgeOpen(true);
    }
    if (location.pathname.startsWith('/config')) {
      setConfigOpen(true);
    }
    if (location.pathname.startsWith('/products')) { // เพิ่มนี้
      setProductsOpen(true);
    }
  }, [location.pathname]);

  const menuItems = [
    { path: '/', icon: 'fas fa-tachometer-alt', label: 'แดชบอร์ด' },
    { path: '/users', icon: 'fas fa-users', label: 'ผู้ใช้งาน' },
    { path: '/chat', icon: 'fas fa-comments', label: 'แชท' },
    { path: '/flex-message', icon: 'fas fa-comment-dots', label: 'LINE Flex Message' },
    { path: '/sync-upload', icon: 'fas fa-sync', label: 'Sync & Upload' },
    { path: '/image-config', icon: 'fas fa-images', label: 'จัดการรูปภาพ' },
    { path: '/email', icon: 'fas fa-envelope', label: 'ระบบอีเมล' },
    { path: '/ai-config', icon: 'fas fa-cog', label: 'ตั้งค่า AI' },
    { path: '/ai-test', icon: 'fas fa-robot', label: 'AI Testing' }
  ];

  // เพิ่ม Products menu items
  const productsMenuItems = [
    { path: '/products', icon: 'fas fa-list', label: 'รายการสินค้า' },
    { path: '/products/manage', icon: 'fas fa-plus-circle', label: 'เพิ่ม/จัดการสินค้า' }
  ];

  const knowledgeMenuItems = [
    { path: '/knowledge', icon: 'fas fa-home', label: 'Dashboard' },
    { path: '/knowledge/upload', icon: 'fas fa-upload', label: 'Upload & Add' },
    { path: '/knowledge/search', icon: 'fas fa-search', label: 'Test Search' },
    { path: '/knowledge/namespace', icon: 'fas fa-folder-tree', label: 'Namespace Manager' },
    { path: '/knowledge/stats', icon: 'fas fa-chart-line', label: 'Statistics' },
  ];

  const configMenuItems = [
    { path: '/config/product-search', icon: 'fas fa-search-plus', label: 'Product Search' },
    { path: '/config/multi-language', icon: 'fas fa-language', label: 'Multi-Language' },
    { path: '/config/intent-detection', icon: 'fas fa-brain', label: 'Intent Detection' },
    { path: '/config/knowledge-score', icon: 'fas fa-star', label: 'Knowledge Score' },
    { path: '/config/language-detection', icon: 'fas fa-globe', label: 'Language Detection' },
    { path: '/config/knowledge-rag', icon: 'fas fa-database', label: 'Knowledge RAG' },
    { path: '/config/search-settings', icon: 'fas fa-sliders-h', label: 'Search Settings' },
    { path: '/config/unified-formatter', icon: 'fas fa-code', label: 'Unified Formatter' },
  ];

  const isActive = (path: string) => {
    if (path === '/') {
      return location.pathname === '/';
    }
    return location.pathname.startsWith(path);
  };

  const isConfigParentActive = location.pathname.startsWith('/config');
  const isKnowledgeParentActive = location.pathname.startsWith('/knowledge');
  const isProductsParentActive = location.pathname.startsWith('/products'); // เพิ่มนี้

  const toggleConfigMenu = () => {
    setConfigOpen(!isConfigOpen);
  };
  
  const toggleKnowledgeMenu = () => {
    setKnowledgeOpen(!isKnowledgeOpen);
  };

  // เพิ่มนี้
  const toggleProductsMenu = () => {
    setProductsOpen(!isProductsOpen);
  };

  // Custom styles with theme colors
  const sidebarStyles = {
    sidebar: {
      backgroundColor: '#323376',
    },
    activeItem: {
      backgroundColor: '#EF7D00',
      color: '#ffffff',
    },
    hoverItem: {
      backgroundColor: 'rgba(239, 125, 0, 0.1)',
    }
  };

  return (
    <>
      {/* Overlay for mobile */}
      <div 
        className={`sidebar-overlay ${isOpen ? 'show' : ''}`}
        onClick={onClose}
      ></div>
      
      {/* Sidebar */}
      <aside 
        className={`sidebar ${isOpen ? 'open' : ''}`}
        style={sidebarStyles.sidebar}
      >
        <div className="sidebar-header" style={{ borderBottom: '1px solid rgba(239, 125, 0, 0.3)' }}>
          <h5 className="mb-0" style={{ color: '#ffffff' }}>
            <i className="fas fa-boxes me-2" style={{ color: '#EF7D00' }}></i>
            ระบบจัดการ
          </h5>
        </div>
        
        <nav className="sidebar-nav">
          {menuItems.map((item) => (
            <Link
              key={item.path}
              to={item.path}
              className={`sidebar-nav-item ${isActive(item.path) ? 'active' : ''}`}
              onClick={onClose}
              style={isActive(item.path) ? sidebarStyles.activeItem : { color: '#ffffff' }}
            >
              <i className={item.icon} style={{ marginRight: '10px' }}></i>
              {item.label}
            </Link>
          ))}

          {/* Products Management Parent Menu - เพิ่มส่วนนี้ */}
          <div 
            className={`sidebar-nav-item ${isProductsParentActive ? 'active' : ''}`} 
            onClick={toggleProductsMenu} 
            style={{
              cursor: 'pointer',
              color: isProductsParentActive ? '#ffffff' : '#ffffff',
              backgroundColor: isProductsParentActive ? '#EF7D00' : 'transparent'
            }}
          >
            <i className="fas fa-box" style={{ marginRight: '10px' }}></i>
            สินค้า
            <i className={`fas fa-chevron-right float-end transition-transform ${isProductsOpen ? 'rotate-90' : ''}`}></i>
          </div>

          <div className={`sidebar-submenu ${isProductsOpen ? 'open' : ''}`}>
              {productsMenuItems.map(item => (
                   <Link 
                     key={item.path} 
                     to={item.path} 
                     className={`sidebar-nav-item sub-item ${location.pathname === item.path ? 'active' : ''}`} 
                     onClick={onClose}
                     style={{
                       color: location.pathname === item.path ? '#ffffff' : 'rgba(255, 255, 255, 0.8)',
                       backgroundColor: location.pathname === item.path ? 'rgba(239, 125, 0, 0.8)' : 'transparent',
                       paddingLeft: '40px'
                     }}
                   >
                       <i className={item.icon} style={{ marginRight: '10px', fontSize: '0.9em' }}></i>
                       {item.label}
                   </Link>
              ))}
          </div>

          {/* Knowledge Management Parent Menu */}
          <div 
            className={`sidebar-nav-item ${isKnowledgeParentActive ? 'active' : ''}`} 
            onClick={toggleKnowledgeMenu} 
            style={{
              cursor: 'pointer',
              color: isKnowledgeParentActive ? '#ffffff' : '#ffffff',
              backgroundColor: isKnowledgeParentActive ? '#EF7D00' : 'transparent'
            }}
          >
            <i className="fas fa-book-open" style={{ marginRight: '10px' }}></i>
            Knowledge Mgmt
            <i className={`fas fa-chevron-right float-end transition-transform ${isKnowledgeOpen ? 'rotate-90' : ''}`}></i>
          </div>

          <div className={`sidebar-submenu ${isKnowledgeOpen ? 'open' : ''}`}>
              {knowledgeMenuItems.map(item => (
                   <Link 
                     key={item.path} 
                     to={item.path} 
                     className={`sidebar-nav-item sub-item ${location.pathname === item.path ? 'active' : ''}`} 
                     onClick={onClose}
                     style={{
                       color: location.pathname === item.path ? '#ffffff' : 'rgba(255, 255, 255, 0.8)',
                       backgroundColor: location.pathname === item.path ? 'rgba(239, 125, 0, 0.8)' : 'transparent',
                       paddingLeft: '40px'
                     }}
                   >
                       <i className={item.icon} style={{ marginRight: '10px', fontSize: '0.9em' }}></i>
                       {item.label}
                   </Link>
              ))}
          </div>

          {/* System Configuration Parent Menu */}
          <div 
            className={`sidebar-nav-item ${isConfigParentActive ? 'active' : ''}`} 
            onClick={toggleConfigMenu} 
            style={{
              cursor: 'pointer',
              color: isConfigParentActive ? '#ffffff' : '#ffffff',
              backgroundColor: isConfigParentActive ? '#EF7D00' : 'transparent'
            }}
          >
            <i className="fas fa-cogs" style={{ marginRight: '10px' }}></i>
            System Configuration
            <i className={`fas fa-chevron-right float-end transition-transform ${isConfigOpen ? 'rotate-90' : ''}`}></i>
          </div>

          {/* Submenu */}
          <div className={`sidebar-submenu ${isConfigOpen ? 'open' : ''}`}>
              {configMenuItems.map(item => (
                   <Link 
                     key={item.path} 
                     to={item.path} 
                     className={`sidebar-nav-item sub-item ${location.pathname === item.path ? 'active' : ''}`} 
                     onClick={onClose}
                     style={{
                       color: location.pathname === item.path ? '#ffffff' : 'rgba(255, 255, 255, 0.8)',
                       backgroundColor: location.pathname === item.path ? 'rgba(239, 125, 0, 0.8)' : 'transparent',
                       paddingLeft: '40px'
                     }}
                   >
                       <i className={item.icon} style={{ marginRight: '10px', fontSize: '0.9em' }}></i>
                       {item.label}
                   </Link>
              ))}
          </div>
        </nav>
      </aside>

      {/* Additional CSS for hover effects and transitions */}
      <style>{`
        .sidebar-nav-item:hover {
          background-color: rgba(239, 125, 0, 0.2) !important;
        }
        
        .sidebar-nav-item.active {
          background-color: #EF7D00 !important;
        }
        
        .sidebar-nav-item {
          transition: all 0.3s ease;
        }
        
        .rotate-90 {
          transform: rotate(90deg);
        }
        
        .transition-transform {
          transition: transform 0.3s ease;
        }
        
        .sidebar-submenu {
          background-color: rgba(0, 0, 0, 0.2);
        }
        
        .sidebar-submenu .sub-item:hover {
          background-color: rgba(239, 125, 0, 0.3) !important;
        }
      `}</style>
    </>
  );
};

export default Sidebar;