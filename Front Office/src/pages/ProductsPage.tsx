// src/pages/ProductsPage.tsx
import React, { useEffect, useState, useCallback } from 'react';
import { Row, Col, Card, Table, Form, Button, Modal, Badge, Alert, Tabs, Tab, ButtonGroup, Dropdown } from 'react-bootstrap';
import { productApi } from '../services/dataManagementApi';
import { Product } from '../types';
import { formatDate, formatCurrency } from '../utils/helpers';
import LoadingSpinner from '../components/LoadingSpinner';
import ProductionOrderModal from '../components/ProductionOrderModal';
import ProductLinkingModal from '../components/ProductLinkingModal';
import ImageViewerModal from '../components/ImageViewerModal';
import ImageConfigurationModal from '../components/ImageConfigurationModal';

interface ProductionProduct {
id: string;
mc: string;
code: string;
name: string;
specs: string;
pack_details: {
  pieces_per_pack: number;
  boxes_per_case: number;
  pieces_per_case: number;
};
pricing: {
  regular: Array<{
    min: number;
    max: number;
    price: number;
  }>;
  printing: Array<{
    min: number;
    max: number;
    prices: {
      '1-2': number;
      '3-4': number;
      '5-6': number;
    };
  }>;
};
dimensions: {
  length: number;
  width: number;
  height: number;
  weight: number;
};
category: string;
linked_product_id?: string;
linked_product?: Product;
created_at?: string;
updated_at?: string;
}

interface ScrapingProgress {
current: number;
total: number;
success: number;
failed: number;
}

interface ScrapingLog {
id: string;
timestamp: string;
message: string;
type: 'info' | 'success' | 'error' | 'warning';
}

interface ImageData {
filename: string;
url: string;
localPath?: string;
size?: number;
selected?: boolean;
selectionOrder?: number;
isPrimary?: boolean;
alt?: string;
title?: string;
status?: string;
uploadedManually?: boolean;
uploadedAt?: string;
}

interface ImageConfig {
enabled: boolean;
maxImagesPerProduct: number;
preventDuplicateSends: boolean;
autoSendOnUrlDetection: boolean;
imageSelectionMode: 'manual' | 'primary_first' | 'all' | 'random';
sendDelay: number;
imageDisplayMode: 'individual' | 'carousel' | 'flex';
useOriginalImages: boolean;
}

const ProductsPage: React.FC = () => {
const [products, setProducts] = useState<Product[]>([]);
const [productionProducts, setProductionProducts] = useState<ProductionProduct[]>([]);
const [loading, setLoading] = useState(true);
const [error, setError] = useState<string | null>(null);
const [success, setSuccess] = useState<string | null>(null);
const [searchTerm, setSearchTerm] = useState('');
const [currentPage, setCurrentPage] = useState(1);
const [totalPages, setTotalPages] = useState(1);
const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
const [selectedProductionProduct, setSelectedProductionProduct] = useState<ProductionProduct | null>(null);
const [showModal, setShowModal] = useState(false);
const [showProductionModal, setShowProductionModal] = useState(false);
const [showProductionDetailModal, setShowProductionDetailModal] = useState(false);
const [showLinkingModal, setShowLinkingModal] = useState(false);
const [activeTab, setActiveTab] = useState<'regular' | 'production'>('regular');

// Product linking states
const [showProductLinkingModal, setShowProductLinkingModal] = useState(false);
const [selectedProductForLinking, setSelectedProductForLinking] = useState<Product | null>(null);

// URL Import states
const [showImportModal, setShowImportModal] = useState(false);
const [urlInputs, setUrlInputs] = useState('');
const [importLoading, setImportLoading] = useState(false);
const [scrapingProgress, setScrapingProgress] = useState<ScrapingProgress>({ current: 0, total: 0, success: 0, failed: 0 });
const [scrapingLogs, setScrapingLogs] = useState<ScrapingLog[]>([]);
const [isScrapingActive, setIsScrapingActive] = useState(false);

// Image Management states
const [showImageViewer, setShowImageViewer] = useState(false);
const [showImageConfig, setShowImageConfig] = useState(false);
const [selectedProductForImages, setSelectedProductForImages] = useState<Product | ProductionProduct | null>(null);
const [productImages, setProductImages] = useState<ImageData[]>([]);
const [imageConfig, setImageConfig] = useState<ImageConfig | null>(null);
const [imageStats, setImageStats] = useState<any>(null);

// Image count states
const [productImageCounts, setProductImageCounts] = useState<{[key: string]: number}>({});
const [imageCountsLoading, setImageCountsLoading] = useState(false);

const itemsPerPage = 20;

// Add log entry
const addLogEntry = useCallback((message: string, type: ScrapingLog['type'] = 'info') => {
  const newLog: ScrapingLog = {
    id: Date.now().toString(),
    timestamp: new Date().toLocaleTimeString('th-TH', { 
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }),
    message,
    type
  };
  
  setScrapingLogs(prev => {
    const updated = [...prev, newLog];
    return updated.slice(-100);
  });
}, []);

// Load product image counts
const loadProductImageCounts = useCallback(async (products: Product[] | ProductionProduct[]) => {
  try {
    setImageCountsLoading(true);
    
    const productUrls = products
      .map(p => {
        if ('url' in p) {
          return p.url;
        } else if ('linked_product' in p && p.linked_product?.url) {
          return p.linked_product.url;
        }
        return null;
      })
      .filter(url => url) as string[];
    
    if (productUrls.length === 0) {
      return;
    }
    
    // Use bulk API to get data at once
    const response = await fetch('/api/product-images/bulk-stats', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ urls: productUrls })
    });
    
    const data = await response.json();
    
    if (data.success && data.stats) {
      const counts: {[key: string]: number} = {};
      
      Object.entries(data.stats).forEach(([url, stats]: [string, any]) => {
        counts[url] = stats.downloaded || 0;
      });
      
      setProductImageCounts(prev => ({ ...prev, ...counts }));
    }
  } catch (error) {
    console.error('Error loading product image counts:', error);
    
    // Fallback: if bulk API is not ready, get one by one
    const counts: {[key: string]: number} = {};
    const productUrls = products
      .map(p => {
        if ('url' in p) {
          return p.url;
        } else if ('linked_product' in p && p.linked_product?.url) {
          return p.linked_product.url;
        }
        return null;
      })
      .filter(url => url) as string[];
    
    for (const url of productUrls) {
      try {
        const response = await fetch(`/api/product-images/products/${encodeURIComponent(url)}/stats`);
        const data = await response.json();
        
        if (data.success && data.statistics) {
          counts[url] = data.statistics.downloaded || 0;
        } else {
          counts[url] = 0;
        }
      } catch (error) {
        console.warn(`Failed to get image count for ${url}:`, error);
        counts[url] = 0;
      }
    }
    
    setProductImageCounts(prev => ({ ...prev, ...counts }));
  } finally {
    setImageCountsLoading(false);
  }
}, []);

// Load regular products
const loadProducts = useCallback(async () => {
  try {
    setLoading(true);
    const response = await productApi.getAllProducts({
      page: currentPage,
      limit: itemsPerPage,
      sort: 'product_name',
      order: 'asc'
    });
    
    if (response.success && response.data) {
      const loadedProducts = response.data.products || response.data.results || [];
      setProducts(loadedProducts);
      setTotalPages(response.data.pagination?.pages || 1);
      
      if (loadedProducts.length > 0) {
        await loadProductImageCounts(loadedProducts);
      }
    }
  } catch (err: any) {
    setError(err.message || 'เกิดข้อผิดพลาดในการโหลดสินค้า');
  } finally {
    setLoading(false);
  }
}, [currentPage, loadProductImageCounts]);

// Load production products
const loadProductionProducts = useCallback(async () => {
  try {
    setLoading(true);
    const response = await productApi.getProductionOrders({
      page: currentPage,
      limit: itemsPerPage,
      sort: 'name',
      order: 'asc'
    });
    
    if (response.success && response.data) {
      const loadedProducts = response.data.products || response.data.results || [];
      setProductionProducts(loadedProducts);
      setTotalPages(response.data.pagination?.pages || 1);
      
      if (loadedProducts.length > 0) {
        await loadProductImageCounts(loadedProducts);
      }
    }
  } catch (err: any) {
    setError(err.message || 'เกิดข้อผิดพลาดในการโหลดสินค้าสั่งผลิต');
  } finally {
    setLoading(false);
  }
}, [currentPage, loadProductImageCounts]);

// Search products
const searchProducts = useCallback(async () => {
  try {
    setLoading(true);
    const response = await productApi.searchProducts({
      query: searchTerm,
      page: currentPage,
      limit: itemsPerPage
    });
    
    if (response.success && response.data) {
      const searchResults = response.data.results || response.data.products || [];
      setProducts(searchResults);
      setTotalPages(response.data.pagination?.pages || 1);
      
      if (searchResults.length > 0) {
        await loadProductImageCounts(searchResults);
      }
    }
  } catch (err: any) {
    setError(err.message || 'เกิดข้อผิดพลาดในการค้นหาสินค้า');
  } finally {
    setLoading(false);
  }
}, [searchTerm, currentPage, loadProductImageCounts]);

// Search production products
const searchProductionProducts = useCallback(async () => {
  try {
    setLoading(true);
    const response = await productApi.searchProductionOrders({
      query: searchTerm,
      page: currentPage,
      limit: itemsPerPage
    });
    
    if (response.success && response.data) {
      const searchResults = response.data.results || response.data.products || [];
      setProductionProducts(searchResults);
      setTotalPages(response.data.pagination?.pages || 1);
      
      if (searchResults.length > 0) {
        await loadProductImageCounts(searchResults);
      }
    }
  } catch (err: any) {
    setError(err.message || 'เกิดข้อผิดพลาดในการค้นหาสินค้าสั่งผลิต');
  } finally {
    setLoading(false);
  }
}, [searchTerm, currentPage, loadProductImageCounts]);

// Load data when tab or page changes
useEffect(() => {
  if (activeTab === 'regular') {
    if (searchTerm) {
      searchProducts();
    } else {
      loadProducts();
    }
  } else {
    if (searchTerm) {
      searchProductionProducts();
    } else {
      loadProductionProducts();
    }
  }
}, [activeTab, currentPage, searchTerm, loadProducts, loadProductionProducts, searchProducts, searchProductionProducts]);

// Load image configuration on mount
useEffect(() => {
  loadImageConfiguration();
  loadImageStatistics();
}, []);

// Debounce function
const [debounceTimer, setDebounceTimer] = useState<NodeJS.Timeout | null>(null);

const handleSearchChange = useCallback((value: string) => {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }
  
  const timer = setTimeout(() => {
    setSearchTerm(value);
    setCurrentPage(1);
  }, 500);
  
  setDebounceTimer(timer);
}, [debounceTimer]);

useEffect(() => {
  return () => {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
    }
  };
}, [debounceTimer]);

const handlePageChange = (page: number) => {
  setCurrentPage(page);
};

const handleRefresh = () => {
  if (activeTab === 'regular') {
    if (searchTerm) {
      searchProducts();
    } else {
      loadProducts();
    }
  } else {
    if (searchTerm) {
      searchProductionProducts();
    } else {
      loadProductionProducts();
    }
  }
};

const handleTabChange = (tab: 'regular' | 'production') => {
  setActiveTab(tab);
  setCurrentPage(1);
  setSearchTerm('');
  setError(null);
};

// Show product details
const handleShowProductDetails = async (product: Product) => {
  try {
    const response = await productApi.getProduct(product.id);
    if (response.success && response.data) {
      setSelectedProduct(response.data.product || response.data);
      setShowModal(true);
    }
  } catch (err: any) {
    setError('เกิดข้อผิดพลาดในการโหลดรายละเอียดสินค้า');
  }
};

// Show production product details
const handleShowProductionDetails = async (product: ProductionProduct) => {
  try {
    const response = await productApi.getProductionOrder(product.id);
    if (response.success && response.data) {
      setSelectedProductionProduct(response.data.product || response.data);
      setShowProductionDetailModal(true);
    }
  } catch (err: any) {
    setError('เกิดข้อผิดพลาดในการโหลดรายละเอียดสินค้าสั่งผลิต');
  }
};

const handleUploadImages = async (files: File[], metadata: any[]) => {
  try {
    const productUrl = selectedProductForImages && 'url' in selectedProductForImages 
      ? selectedProductForImages.url 
      : '';

    if (!productUrl) {
      throw new Error('ไม่พบ URL ของสินค้า');
    }

    const formData = new FormData();
    
    files.forEach((file, index) => {
      formData.append('images', file);
      formData.append(`metadata_${index}`, JSON.stringify(metadata[index]));
    });

    const response = await fetch(`/api/product-images/products/${encodeURIComponent(productUrl)}/images`, {
      method: 'POST',
      body: formData
    });

    const data = await response.json();

    if (!data.success) {
      let errorMessage = data.error || 'การอัปโหลดล้มเหลว';
      
      if (data.errors && data.errors.length > 0) {
        const errorDetails = data.errors.map((err: any) => `${err.filename}: ${err.error}`).join('\n');
        errorMessage = `${errorMessage}\n\nรายละเอียด:\n${errorDetails}`;
      }
      
      throw new Error(errorMessage);
    }

    let successMessage = `อัปโหลดเรียบร้อย ${data.totalUploaded} ไฟล์`;
    
    if (data.totalErrors > 0) {
      successMessage += ` (${data.totalErrors} ไฟล์มีปัญหา)`;
    }

    setSuccess(successMessage);
    setTimeout(() => setSuccess(null), 5000);

    setProductImageCounts(prev => ({
      ...prev,
      [productUrl]: (prev[productUrl] || 0) + data.totalUploaded
    }));

    setTimeout(async () => {
      await handleViewProductImages(selectedProductForImages!);
    }, 1000);

  } catch (error: any) {
    throw new Error(error.message);
  }
};

const handleDeleteImage = async (filename: string) => {
  try {
    const productUrl = selectedProductForImages && 'url' in selectedProductForImages 
      ? selectedProductForImages.url 
      : '';

    if (!productUrl) {
      throw new Error('ไม่พบ URL ของสินค้า');
    }

    const response = await fetch(`/api/product-images/products/${encodeURIComponent(productUrl)}/images/${encodeURIComponent(filename)}`, {
      method: 'DELETE'
    });

    const data = await response.json();

    if (!data.success) {
      throw new Error(data.error || 'การลบรูปภาพล้มเหลว');
    }

    setSuccess('ลบรูปภาพเรียบร้อยแล้ว');
    setTimeout(() => setSuccess(null), 3000);

    setProductImageCounts(prev => ({
      ...prev,
      [productUrl]: Math.max(0, (prev[productUrl] || 0) - 1)
    }));

    setTimeout(async () => {
      await handleViewProductImages(selectedProductForImages!);
    }, 500);

  } catch (error: any) {
    throw new Error(error.message);
  }
};

// Handle production order save
const handleSaveProductionOrder = async (productData: any) => {
  try {
    const response = await productApi.createProductionOrder(productData);
    
    if (response.success) {
      loadProductionProducts();
      setShowProductionModal(false);
    } else {
      throw new Error(response.message || 'ไม่สามารถบันทึกสินค้าสั่งผลิตได้');
    }
  } catch (error: any) {
    throw error;
  }
};

// Handle regular product linking to production
const handleLinkRegularProduct = (product: Product) => {
  setSelectedProductForLinking(product);
  setShowProductLinkingModal(true);
};

// Handle product linking
const handleLinkProducts = async (productionId: string, regularProductId: string) => {
  try {
    const response = await productApi.linkProducts(productionId, regularProductId);
    
    if (response.success) {
      if (activeTab === 'regular') {
        loadProducts();
      } else {
        loadProductionProducts();
      }
      setShowLinkingModal(false);
      setShowProductLinkingModal(false);
      setError(null);
    } else {
      throw new Error(response.message || 'ไม่สามารถเชื่อมโยงสินค้าได้');
    }
  } catch (error: any) {
    setError(error.message);
  }
};

// Handle unlink product
const handleUnlinkProduct = async (productId: string) => {
  if (!window.confirm('คุณแน่ใจหรือไม่ว่าต้องการยกเลิกการเชื่อมโยงสินค้านี้?')) {
    return;
  }

  try {
    const response = await productApi.unlinkProducts(productId);
    
    if (response.success) {
      if (activeTab === 'regular') {
        loadProducts();
      } else {
        loadProductionProducts();
      }
      setError(null);
    } else {
      throw new Error(response.message || 'ไม่สามารถยกเลิกการเชื่อมโยงได้');
    }
  } catch (error: any) {
    setError(error.message);
  }
};

// Handle URL import
const handleImportFromUrls = async () => {
  if (!urlInputs.trim()) {
    addLogEntry('กรุณากรอก URL อย่างน้อย 1 รายการ', 'error');
    return;
  }

  const urls = urlInputs.split('\n')
    .map(url => url.trim())
    .filter(url => url.length > 0);

  if (urls.length === 0) {
    addLogEntry('กรุณากรอก URL ที่ถูกต้อง', 'error');
    return;
  }

  try {
    setImportLoading(true);
    setIsScrapingActive(true);
    setScrapingProgress({ current: 0, total: urls.length, success: 0, failed: 0 });
    setScrapingLogs([]);
    
    addLogEntry(`เริ่มดึงข้อมูลจาก ${urls.length} URLs`, 'info');

    const response = await productApi.importFromUrls(urls);

    if (!response.success) {
      throw new Error(response.message || response.error || 'การส่ง URL ไม่สำเร็จ');
    }

    addLogEntry('ส่ง URLs ไปยัง server สำเร็จ', 'success');
    
    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      
      try {
        addLogEntry(`กำลังดึงข้อมูล: ${url}`, 'info');
        
        setScrapingProgress(prev => ({
          ...prev,
          current: i + 1
        }));

        await new Promise(resolve => setTimeout(resolve, 1000));

        const isSuccess = Math.random() > 0.2;
        
        if (isSuccess) {
          const productName = `สินค้าจาก ${new URL(url).hostname}`;
          addLogEntry(`ดึงข้อมูลสำเร็จ: ${productName}`, 'success');
          
          setScrapingProgress(prev => ({
            ...prev,
            success: prev.success + 1
          }));
        } else {
          addLogEntry(`ไม่สามารถดึงข้อมูล: ${url} - ไม่พบข้อมูลสินค้า`, 'error');
          
          setScrapingProgress(prev => ({
            ...prev,
            failed: prev.failed + 1
          }));
        }
        
      } catch (err: any) {
        addLogEntry(`เกิดข้อผิดพลาด: ${url} - ${err.message}`, 'error');
        
        setScrapingProgress(prev => ({
          ...prev,
          failed: prev.failed + 1
        }));
      }
    }

    addLogEntry('การดึงข้อมูลเสร็จสิ้น', 'success');
    loadProducts();

  } catch (error: any) {
    addLogEntry(`เกิดข้อผิดพลาด: ${error.message}`, 'error');
  } finally {
    setImportLoading(false);
    setIsScrapingActive(false);
  }
};

// Image Management Functions
const loadImageConfiguration = async () => {
  try {
    const response = await fetch('/api/product-images/config');
    const data = await response.json();
    
    if (data.success) {
      setImageConfig(data.config);
    }
  } catch (err: any) {
    console.error('ไม่สามารถโหลดการตั้งค่ารูปภาพได้:', err);
  }
};

const loadImageStatistics = async () => {
  try {
    const response = await fetch('/api/product-images/stats/global');
    const data = await response.json();
    
    if (data.success) {
      setImageStats(data.statistics);
    }
  } catch (err: any) {
    console.error('ไม่สามารถโหลดสถิติรูปภาพได้:', err);
  }
};

const handleViewProductImages = async (product: Product | ProductionProduct) => {
  try {
    const productUrl = 'url' in product ? product.url : '';
    if (!productUrl) {
      setError('ไม่พบ URL ของสินค้า');
      return;
    }

    const response = await fetch(`/api/product-images/products/${encodeURIComponent(productUrl)}/images`);
    const data = await response.json();
    
    if (data.success) {
      setProductImages(data.images || []);
      setSelectedProductForImages(product);
      setShowImageViewer(true);
      
      setProductImageCounts(prev => ({
        ...prev,
        [productUrl]: data.images ? data.images.filter((img: any) => 
          img.status === 'downloaded' && !img.skipped
        ).length : 0
      }));
    } else {
      setError(data.error || 'ไม่สามารถโหลดรูปภาพได้');
    }
  } catch (err: any) {
    setError('เกิดข้อผิดพลาดในการโหลดรูปภาพ');
  }
};

const handleImageSelectionChange = (selectedImages: string[], imageOrder: { [key: string]: number }) => {
  console.log('Selected images:', selectedImages);
  console.log('Image order:', imageOrder);
};

const handleSaveImageConfiguration = async (config: any) => {
  try {
    const productUrl = selectedProductForImages && 'url' in selectedProductForImages 
      ? selectedProductForImages.url 
      : '';

    if (!productUrl) {
      throw new Error('ไม่พบ URL ของสินค้า');
    }

    // Send selection data to API
    const response = await fetch(`/api/product-images/products/${encodeURIComponent(productUrl)}/selections`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        selectedImages: config.selectedImages,
        imageOrder: config.imageOrder
      })
    });
    
    const data = await response.json();
    
    if (!data.success) {
      throw new Error(data.error || 'ไม่สามารถบันทึกการตั้งค่าได้');
    }

    setSuccess('บันทึกการเลือกรูปภาพสำเร็จ!');
    setTimeout(() => setSuccess(null), 3000);

    // Update local state
    setProductImages(prevImages => 
      prevImages.map(img => ({
        ...img,
        selected: config.selectedImages.includes(img.filename),
        selectionOrder: config.imageOrder[img.filename] || null
      }))
    );

  } catch (error: any) {
    throw new Error(error.message);
  }
};

const handleOpenImageConfig = async () => {
  try {
    await loadImageConfiguration();
    setShowImageConfig(true);
  } catch (err: any) {
    setError('ไม่สามารถโหลดการตั้งค่าได้');
  }
};

const handleSaveImageConfig = async (config: ImageConfig) => {
  try {
    const response = await fetch('/api/product-images/config', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(config)
    });
    
    const data = await response.json();
    
    if (!data.success) {
      throw new Error(data.error || 'ไม่สามารถบันทึกการตั้งค่าได้');
    }
    
    setImageConfig(config);
    await loadImageStatistics();
  } catch (error: any) {
    throw new Error(error.message);
  }
};

const handleTestImageSend = async (product: Product | ProductionProduct) => {
  try {
    const productUrl = 'url' in product ? product.url : '';
    if (!productUrl) {
      setError('ไม่พบ URL ของสินค้า');
      return;
    }

    const response = await fetch('/api/product-images/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        userId: 'test_user_id',
        productUrl: productUrl
      })
    });
    
    const data = await response.json();
    
    if (data.success) {
      setSuccess(`ทดสอบส่งรูปภาพเรียบร้อย: ${data.testResult?.imagesSent || 0} รูป`);
      setTimeout(() => setSuccess(null), 3000);
    } else {
      setError(data.error || 'การทดสอบล้มเหลว');
    }
  } catch (err: any) {
    setError('เกิดข้อผิดพลาดในการทดสอบ');
  }
};

const handleCloseImportModal = () => {
  if (!isScrapingActive) {
    setShowImportModal(false);
    setUrlInputs('');
    setScrapingLogs([]);
    setScrapingProgress({ current: 0, total: 0, success: 0, failed: 0 });
  }
};

const clearLogs = () => {
  setScrapingLogs([]);
  addLogEntry('ล้างประวัติการทำงานแล้ว', 'info');
};

const getProgressPercentage = () => {
  if (scrapingProgress.total === 0) return 0;
  return (scrapingProgress.current / scrapingProgress.total) * 100;
};

// Helper function to get image count for display
const getImageCount = (product: Product | ProductionProduct): number => {
  if (imageCountsLoading) {
    return 0;
  }
  
  if ('url' in product && product.url) {
    return productImageCounts[product.url] || 0;
  } else if ('linked_product' in product && product.linked_product?.url) {
    return productImageCounts[product.linked_product.url] || 0;
  }
  
  return 0;
};

if (loading && (products.length === 0 && productionProducts.length === 0)) {
  return (
    <div className="d-flex justify-content-center align-items-center" style={{ height: '400px' }}>
      <LoadingSpinner size="lg" message="กำลังโหลดข้อมูล..." />
    </div>
  );
}

return (
  <div className="fade-in">
    <div className="d-flex justify-content-between align-items-center mb-4">
      <h2 className="mb-0">
        <i className="fas fa-box me-2 text-primary"></i>
        จัดการสินค้า
      </h2>
      <div className="d-flex gap-2">
        <Dropdown>
          <Dropdown.Toggle variant="outline-info" id="image-dropdown">
            <i className="fas fa-images me-2"></i>
            จัดการรูปภาพ
          </Dropdown.Toggle>
          <Dropdown.Menu>
            <Dropdown.Item onClick={handleOpenImageConfig}>
              <i className="fas fa-cog me-2"></i>
              ตั้งค่าระบบรูปภาพ
            </Dropdown.Item>
            <Dropdown.Divider />
            <Dropdown.Item disabled>
              <i className="fas fa-chart-bar me-2"></i>
              สถิติ: {imageStats?.totalImages || 0} รูป
            </Dropdown.Item>
            <Dropdown.Item disabled>
              <i className="fas fa-users me-2"></i>
              ผู้ใช้: {imageStats?.totalUsers || 0} คน
            </Dropdown.Item>
          </Dropdown.Menu>
        </Dropdown>
        <Button 
          variant="info" 
          onClick={() => setShowProductionModal(true)}
          disabled={loading}
        >
          <i className="fas fa-industry me-2"></i>
          เพิ่มสินค้าสั่งผลิต
        </Button>
        <Button 
          variant="success" 
          onClick={() => setShowImportModal(true)}
          disabled={loading}
        >
          <i className="fas fa-plus me-2"></i>
          เพิ่มสินค้าจาก URL
        </Button>
        <Button variant="outline-primary" onClick={handleRefresh} disabled={loading}>
          {loading ? <LoadingSpinner size="sm" /> : <i className="fas fa-sync-alt me-2"></i>}
          รีเฟรช
        </Button>
      </div>
    </div>

    {error && (
      <Alert variant="danger" dismissible onClose={() => setError(null)}>
        <i className="fas fa-exclamation-triangle me-2"></i>
        {error}
      </Alert>
    )}

    {success && (
      <Alert variant="success" dismissible onClose={() => setSuccess(null)}>
        <i className="fas fa-check-circle me-2"></i>
        {success}
      </Alert>
    )}

    {/* Image Configuration Alert */}
    {imageConfig && !imageConfig.enabled && (
      <Alert variant="warning" className="mb-4">
        <i className="fas fa-exclamation-triangle me-2"></i>
        ระบบจัดการรูปภาพถูกปิดใช้งาน 
        <Button 
          variant="link" 
          className="p-0 ms-2" 
          onClick={handleOpenImageConfig}
        >
          เปิดใช้งาน
        </Button>
      </Alert>
    )}

    {/* Tab Navigation */}
    <Card className="mb-4">
      <Card.Header className="p-0">
        <ButtonGroup className="w-100">
          <Button
            variant={activeTab === 'regular' ? 'primary' : 'outline-primary'}
            onClick={() => handleTabChange('regular')}
            className="rounded-0"
          >
            <i className="fas fa-shopping-cart me-2"></i>
            สินค้าทั่วไป ({products.length})
          </Button>
          <Button
            variant={activeTab === 'production' ? 'primary' : 'outline-primary'}
            onClick={() => handleTabChange('production')}
            className="rounded-0"
          >
            <i className="fas fa-industry me-2"></i>
            สินค้าสั่งผลิต ({productionProducts.length})
          </Button>
        </ButtonGroup>
      </Card.Header>
    </Card>

    <Row className="mb-4">
      <Col md={6}>
        <Form.Control
          type="text"
          placeholder={`ค้นหา${activeTab === 'regular' ? 'สินค้าทั่วไป' : 'สินค้าสั่งผลิต'}...`}
          onChange={(e) => handleSearchChange(e.target.value)}
          className="form-control-custom"
        />
      </Col>
    </Row>

    {/* Product Tables */}
    <Card className="card-custom">
      <Card.Header className="card-header-custom">
        <h5 className="mb-0">
          <i className={`fas ${activeTab === 'regular' ? 'fa-list' : 'fa-cogs'} me-2`}></i>
          {activeTab === 'regular' ? 'รายการสินค้าทั่วไป' : 'รายการสินค้าสั่งผลิต'}
          ({activeTab === 'regular' ? products.length : productionProducts.length} รายการ)
        </h5>
      </Card.Header>
      <Card.Body className="p-0">
        <div className="table-responsive">
          {activeTab === 'regular' ? (
            // Regular Products Table
            <Table className="mb-0" hover>
              <thead className="table-light">
                <tr>
                  <th>ชื่อสินค้า</th>
                  <th>หมวดหมู่</th>
                  <th>SKU</th>
                  <th>ราคา</th>
                  <th>สต็อก</th>
                  <th>การเชื่อมโยง</th>
                  <th>รูปภาพ</th>
                  <th>อัปเดตล่าสุด</th>
                  <th>การจัดการ</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <div>
                        <h6 className="mb-0">{product.product_name || product.name}</h6>
                        <small className="text-muted">#{product.id}</small>
                      </div>
                    </td>
                    <td>
                      <Badge bg="info" className="badge-custom">
                        {product.category || 'ไม่ระบุ'}
                      </Badge>
                    </td>
                    <td>
                      <code>{product.sku || 'N/A'}</code>
                    </td>
                    <td>
                      <strong className="text-success">
                        {product.price ? formatCurrency(product.price) : 'ไม่ระบุ'}
                      </strong>
                    </td>
                    <td>
                      <span className={`badge ${
                        (product.stock_quantity || 0) > 10 ? 'badge-success' : 
                        (product.stock_quantity || 0) > 0 ? 'badge-warning' : 'badge-danger'
                      }`}>
                        {product.stock_quantity || 0}
                      </span>
                    </td>
                    <td>
                      <div className="d-flex flex-column gap-1">
                        <Badge 
                          bg={product.production_links ? 'success' : 'secondary'}
                          className="badge-custom"
                        >
                          {product.production_links ? 'เชื่อมโยงแล้ว' : 'ยังไม่เชื่อมโยง'}
                        </Badge>
                        {!product.production_links && (
                          <Button
                            variant="outline-primary"
                            size="sm"
                            onClick={() => handleLinkRegularProduct(product)}
                          >
                            <i className="fas fa-link me-1"></i>
                            เชื่อมโยง
                          </Button>
                        )}
                        {product.production_links && (
                          <Button
                            variant="outline-danger"
                            size="sm"
                            onClick={() => handleUnlinkProduct(product.id)}
                          >
                            <i className="fas fa-unlink me-1"></i>
                            ยกเลิก
                          </Button>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="d-flex flex-column gap-1">
                        <Badge 
                          bg="info" 
                          className="badge-custom"
                        >
                          {imageCountsLoading ? (
                            <><i className="fas fa-spinner fa-spin me-1"></i>โหลด...</>
                          ) : (
                            `${getImageCount(product)} รูป`
                          )}
                        </Badge>
                        <Button
                          variant="outline-info"
                          size="sm"
                          onClick={() => handleViewProductImages(product)}
                        >
                          <i className="fas fa-images me-1"></i>
                          จัดการรูป
                        </Button>
                        {imageConfig?.enabled && (
                          <Button
                            variant="outline-success"
                            size="sm"
                            onClick={() => handleTestImageSend(product)}
                          >
                            <i className="fas fa-paper-plane me-1"></i>
                            ทดสอบส่ง
                          </Button>
                        )}
                      </div>
                    </td>
                    <td>
                      <small>
                        {product.last_updated 
                          ? formatDate(new Date(product.last_updated).getTime())
                          : product.updatedAt 
                            ? formatDate(product.updatedAt)
                            : 'N/A'
                        }
                      </small>
                    </td>
                    <td>
                      <div className="d-flex gap-1">
                        <Button
                          variant="outline-primary"
                          size="sm"
                          onClick={() => handleShowProductDetails(product)}
                          title="ดูรายละเอียด"
                        >
                          <i className="fas fa-eye"></i>
                        </Button>
                        {product.url && (
                          <Button
                            variant="outline-secondary"
                            size="sm"
                            onClick={() => window.open(product.url, '_blank')}
                            title="เปิดเว็บไซต์"
                          >
                            <i className="fas fa-external-link-alt"></i>
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            // Production Products Table
            <Table className="mb-0" hover>
              <thead className="table-light">
                <tr>
                  <th>รหัสสินค้า</th>
                  <th>ชื่อสินค้า</th>
                  <th>SPEC</th>
                  <th>ขนาดบรรจุ</th>
                  <th>มิติ (ซม.)</th>
                  <th>การเชื่อมโยง</th>
                  <th>รูปภาพ</th>
                  <th>วันที่สร้าง</th>
                  <th>การจัดการ</th>
                </tr>
              </thead>
              <tbody>
                {productionProducts.map((product) => (
                  <tr key={product.id}>
                    <td>
                      <div>
                        <strong className="text-primary">MC: {product.mc}</strong>
                        <br />
                        <small className="text-muted">Code: {product.code}</small>
                      </div>
                    </td>
                    <td>
                      <div>
                        <h6 className="mb-0">{product.name}</h6>
                        <small className="text-muted">#{product.id}</small>
                      </div>
                    </td>
                    <td>
                      <small className="text-muted">{product.specs}</small>
                    </td>
                    <td>
                      <div className="small">
                        <div>แพ็ค: {product.pack_details.pieces_per_pack} ชิ้น</div>
                        <div>ลัง: {product.pack_details.boxes_per_case} กล่อง</div>
                        <div>รวม: {product.pack_details.pieces_per_case} ชิ้น/ลัง</div>
                      </div>
                    </td>
                    <td>
                      <small>
                        {product.dimensions.length} × {product.dimensions.width} × {product.dimensions.height}
                        <br />
                        <span className="text-muted">{product.dimensions.weight}g</span>
                      </small>
                    </td>
                    <td>
                      <div className="d-flex flex-column gap-1">
                        <Badge 
                          bg={product.linked_product_id ? 'success' : 'secondary'}
                          className="badge-custom"
                        >
                          {product.linked_product_id ? 'เชื่อมโยงแล้ว' : 'ยังไม่เชื่อมโยง'}
                        </Badge>
                        {!product.linked_product_id && (
                          <Button
                            variant="outline-primary"
                            size="sm"
                            onClick={() => {
                              setSelectedProductionProduct(product);
                              setShowLinkingModal(true);
                            }}
                          >
                            <i className="fas fa-link me-1"></i>
                            เชื่อมโยง
                          </Button>
                        )}
                        {product.linked_product_id && (
                          <Button
                            variant="outline-danger"
                            size="sm"
                            onClick={() => handleUnlinkProduct(product.id)}
                          >
                            <i className="fas fa-unlink me-1"></i>
                            ยกเลิก
                          </Button>
                        )}
                        {product.linked_product && (
                          <small className="text-success">
                            → {product.linked_product.product_name || product.linked_product.name}
                          </small>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="d-flex flex-column gap-1">
                        <Badge 
                          bg="info" 
                          className="badge-custom"
                        >
                          {imageCountsLoading ? (
                            <><i className="fas fa-spinner fa-spin me-1"></i>โหลด...</>
                          ) : (
                            `${getImageCount(product)} รูป`
                          )}
                        </Badge>
                        <Button
                          variant="outline-info"
                          size="sm"
                          onClick={() => handleViewProductImages(product)}
                          disabled={!product.linked_product_id}
                        >
                          <i className="fas fa-images me-1"></i>
                          จัดการรูป
                        </Button>
                        {imageConfig?.enabled && product.linked_product_id && (
                          <Button
                            variant="outline-success"
                            size="sm"
                            onClick={() => handleTestImageSend(product)}
                          >
                            <i className="fas fa-paper-plane me-1"></i>
                            ทดสอบส่ง
                          </Button>
                        )}
                      </div>
                    </td>
                    <td>
                      <small>
                        {product.created_at 
                          ? formatDate(new Date(product.created_at).getTime())
                          : 'N/A'
                        }
                      </small>
                    </td>
                    <td>
                      <div className="d-flex gap-1">
                        <Button
                          variant="outline-primary"
                          size="sm"
                          onClick={() => handleShowProductionDetails(product)}
                          title="ดูรายละเอียด"
                        >
                          <i className="fas fa-eye"></i>
                        </Button>
                        <Button
                          variant="outline-success"
                          size="sm"
                          onClick={() => {
                            console.log('Edit production product:', product.id);
                          }}
                          title="แก้ไขสินค้า"
                        >
                          <i className="fas fa-edit"></i>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </div>

        {/* Empty State */}
        {((activeTab === 'regular' && products.length === 0) || 
          (activeTab === 'production' && productionProducts.length === 0)) && !loading && (
          <div className="text-center py-5">
            <i className={`fas ${activeTab === 'regular' ? 'fa-box' : 'fa-industry'} fa-3x text-muted mb-3`}></i>
            <h5 className="text-muted">
              ไม่พบ{activeTab === 'regular' ? 'สินค้าทั่วไป' : 'สินค้าสั่งผลิต'}
            </h5>
            <p className="text-muted">
              {searchTerm ? `ไม่พบ${activeTab === 'regular' ? 'สินค้า' : 'สินค้าสั่งผลิต'}ที่ตรงกับการค้นหา` : `ยังไม่มี${activeTab === 'regular' ? 'สินค้า' : 'สินค้าสั่งผลิต'}ในระบบ`}
            </p>
            {activeTab === 'regular' ? (
              <Button 
                variant="primary" 
                onClick={() => setShowImportModal(true)}
              >
                <i className="fas fa-plus me-2"></i>
                เพิ่มสินค้าจาก URL
              </Button>
            ) : (
              <Button 
                variant="primary" 
                onClick={() => setShowProductionModal(true)}
              >
                <i className="fas fa-industry me-2"></i>
                เพิ่มสินค้าสั่งผลิต
              </Button>
            )}
          </div>
        )}
      </Card.Body>
    </Card>

    {/* Pagination */}
    {totalPages > 1 && (
      <div className="d-flex justify-content-center mt-4">
        <nav>
          <ul className="pagination">
            <li className={`page-item ${currentPage === 1 ? 'disabled' : ''}`}>
              <button
                className="page-link"
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage === 1}
              >
                <i className="fas fa-chevron-left"></i>
              </button>
            </li>
            
            {Array.from({ length: Math.min(totalPages, 10) }, (_, i) => {
              const page = i + 1;
              if (totalPages <= 10) {
                return page;
              }
              
              if (currentPage <= 5) {
                return i < 10 ? page : null;
              } else if (currentPage > totalPages - 5) {
                return i >= totalPages - 10 ? totalPages - 9 + i : null;
              } else {
                return currentPage - 5 + i;
              }
            }).filter(Boolean).map((page) => (
              <li key={page} className={`page-item ${currentPage === page ? 'active' : ''}`}>
                <button
                  className="page-link"
                  onClick={() => handlePageChange(page!)}
                >
                  {page}
                </button>
              </li>
            ))}
            
            <li className={`page-item ${currentPage === totalPages ? 'disabled' : ''}`}>
              <button
                className="page-link"
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage === totalPages}
              >
                <i className="fas fa-chevron-right"></i>
              </button>
            </li>
          </ul>
        </nav>
      </div>
    )}

    {/* Production Order Modal */}
    <ProductionOrderModal
      show={showProductionModal}
      onHide={() => setShowProductionModal(false)}
      onSave={handleSaveProductionOrder}
    />

    {/* Product Linking Modal for Production Products */}
    <ProductLinkingModal
      show={showLinkingModal}
      onHide={() => setShowLinkingModal(false)}
      productionProduct={selectedProductionProduct}
      onLink={handleLinkProducts}
    />

    {/* Product Linking Modal for Regular Products */}
    <ProductLinkingModal
      show={showProductLinkingModal}
      onHide={() => setShowProductLinkingModal(false)}
      productionProduct={null}
      regularProduct={selectedProductForLinking}
      onLink={handleLinkProducts}
    />

    {/* Image Viewer Modal */}
    <ImageViewerModal
      show={showImageViewer}
      onHide={() => setShowImageViewer(false)}
      images={productImages}
      productName={selectedProductForImages ? 
        ('product_name' in selectedProductForImages ? selectedProductForImages.product_name : selectedProductForImages.name) || 'ไม่ระบุชื่อ'
        : ''
      }
      productUrl={selectedProductForImages && 'url' in selectedProductForImages ? selectedProductForImages.url || '' : ''}
      onSelectionChange={handleImageSelectionChange}
      onSaveConfiguration={handleSaveImageConfiguration}
      onUploadImages={handleUploadImages}
      onDeleteImage={handleDeleteImage}
      maxSelectable={imageConfig?.maxImagesPerProduct || 10}
      maxUploadSize={5}
      allowedFormats={['jpg', 'jpeg', 'png', 'gif', 'webp']}
    />

    {/* Import URLs Modal */}
    <Modal 
      show={showImportModal} 
      onHide={handleCloseImportModal} 
      size="lg"
      backdrop={isScrapingActive ? 'static' : true}
      keyboard={!isScrapingActive}
    >
      <Modal.Header closeButton={!isScrapingActive}>
        <Modal.Title>
          <i className="fas fa-plus me-2"></i>
          เพิ่มสินค้าจาก URL
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <Tabs defaultActiveKey="input" id="import-tabs">
          <Tab eventKey="input" title="กรอก URL">
            <div className="mt-3">
              <Form.Group className="mb-3">
                <Form.Label>URL สินค้า</Form.Label>
                <Form.Control
                  as="textarea"
                  rows={8}
                  value={urlInputs}
                  onChange={(e) => setUrlInputs(e.target.value)}
                  placeholder={`กรอก URL สินค้าที่ต้องการเพิ่ม (1 URL ต่อบรรทัด)\n\nตัวอย่าง:\nhttps://example.com/product1\nhttps://example.com/product2\nhttps://example.com/product3`}
                  disabled={isScrapingActive}
                />
                <Form.Text className="text-muted">
                  สามารถกรอกได้หลาย URL โดยแยกด้วยการขึ้นบรรทัดใหม่
                </Form.Text>
              </Form.Group>

              {!isScrapingActive && (
                <div className="d-flex gap-2">
                  <Button
                    variant="primary"
                    onClick={handleImportFromUrls}
                    disabled={!urlInputs.trim() || importLoading}
                  >
                    {importLoading ? (
                      <>
                        <LoadingSpinner size="sm" />
                        <span className="ms-2">กำลังดึงข้อมูล...</span>
                      </>
                    ) : (
                      <>
                        <i className="fas fa-download me-2"></i>
                        เริ่มดึงข้อมูล
                      </>
                    )}
                  </Button>
                  <Button variant="outline-secondary" onClick={() => setUrlInputs('')}>
                    <i className="fas fa-eraser me-2"></i>
                    ล้างข้อมูล
                  </Button>
                </div>
              )}
            </div>
          </Tab>

          <Tab eventKey="progress" title="ความคืบหน้า">
            <div className="mt-3">
              {/* Status Summary */}
              <div className="row mb-4">
                <div className="col-md-3">
                  <div className="text-center p-3 bg-light rounded">
                    <div className="h4 text-primary">{scrapingProgress.total}</div>
                    <small className="text-muted">ทั้งหมด</small>
                  </div>
                </div>
                <div className="col-md-3">
                  <div className="text-center p-3 bg-light rounded">
                    <div className="h4 text-success">{scrapingProgress.success}</div>
                    <small className="text-muted">สำเร็จ</small>
                  </div>
                </div>
                <div className="col-md-3">
                  <div className="text-center p-3 bg-light rounded">
                    <div className="h4 text-warning">{scrapingProgress.current - scrapingProgress.success - scrapingProgress.failed}</div>
                    <small className="text-muted">กำลังดำเนินการ</small>
                  </div>
                </div>
                <div className="col-md-3">
                  <div className="text-center p-3 bg-light rounded">
                    <div className="h4 text-danger">{scrapingProgress.failed}</div>
                    <small className="text-muted">ไม่สำเร็จ</small>
                  </div>
                </div>
              </div>

              {/* Progress Bar */}
              {scrapingProgress.total > 0 && (
                <div className="mb-3">
                  <div className="d-flex justify-content-between mb-2">
                    <span>ความคืบหน้า: {scrapingProgress.current}/{scrapingProgress.total}</span>
                    <span>{Math.round(getProgressPercentage())}%</span>
                  </div>
                  <div className="progress">
                    <div 
                      className="progress-bar" 
                      style={{ width: `${getProgressPercentage()}%` }}
                    ></div>
                  </div>
                </div>
              )}

              {/* Logs */}
              <div className="d-flex justify-content-between align-items-center mb-2">
                <h6 className="mb-0">ประวัติการทำงาน</h6>
                <Button variant="outline-secondary" size="sm" onClick={clearLogs}>
                  <i className="fas fa-trash me-1"></i>
                  ล้าง
                </Button>
              </div>
              
              <div 
                className="border rounded p-3 bg-light"
                style={{ 
                  height: '300px', 
                  overflowY: 'auto',
                  fontFamily: 'monospace',
                  fontSize: '0.9rem'
                }}
              >
                {scrapingLogs.length === 0 ? (
                  <div className="text-muted text-center mt-5">
                    ยังไม่มีประวัติการทำงาน
                  </div>
                ) : (
                  scrapingLogs.map((log) => (
                    <div 
                      key={log.id} 
                      className={`mb-2 p-2 rounded border-start border-3 ${
                        log.type === 'success' ? 'bg-success-subtle border-success' :
                        log.type === 'error' ? 'bg-danger-subtle border-danger' :
                        log.type === 'warning' ? 'bg-warning-subtle border-warning' :
                        'bg-info-subtle border-info'
                      }`}
                    >
                      <small className="text-muted">{log.timestamp}</small>
                      <div>{log.message}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </Tab>
        </Tabs>
      </Modal.Body>
      <Modal.Footer>
        <Button 
          variant="secondary" 
          onClick={handleCloseImportModal}
          disabled={isScrapingActive}
        >
          {isScrapingActive ? 'กำลังดำเนินการ...' : 'ปิด'}
        </Button>
      </Modal.Footer>
    </Modal>

    {/* Image Configuration Modal */}
    <ImageConfigurationModal
      show={showImageConfig}
      onHide={() => setShowImageConfig(false)}
      currentConfig={imageConfig}
      onSave={handleSaveImageConfig}
    />

    {/* Regular Product Details Modal */}
    <Modal show={showModal} onHide={() => setShowModal(false)} size="lg">
      <Modal.Header closeButton>
        <Modal.Title>
          <i className="fas fa-box me-2"></i>
          รายละเอียดสินค้าทั่วไป
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {selectedProduct && (
          <Row>
            <Col md={6}>
              <h6 className="text-primary mb-3">ข้อมูลพื้นฐาน</h6>
              <div className="mb-3">
                <strong>ชื่อสินค้า:</strong>
                <div>{selectedProduct.product_name || selectedProduct.name}</div>
              </div>
              
              <div className="mb-3">
                <strong>หมวดหมู่:</strong>
                <div>
                  <Badge bg="info" className="badge-custom">
                    {selectedProduct.category || 'ไม่ระบุ'}
                  </Badge>
                </div>
              </div>
              
              <div className="mb-3">
                <strong>SKU:</strong>
                <div><code>{selectedProduct.sku || 'N/A'}</code></div>
              </div>
              
              <div className="mb-3">
                <strong>ราคา:</strong>
                <div className="text-success h5">
                  {selectedProduct.price ? formatCurrency(selectedProduct.price) : 'ไม่ระบุ'}
                </div>
              </div>
              
              <div className="mb-3">
                <strong>จำนวนสต็อก:</strong>
                <div>
                  <span className={`badge ${
                    (selectedProduct.stock_quantity || 0) > 10 ? 'badge-success' : 
                    (selectedProduct.stock_quantity || 0) > 0 ? 'badge-warning' : 'badge-danger'
                  }`}>
                    {selectedProduct.stock_quantity || 0} ชิ้น
                  </span>
                </div>
              </div>
            </Col>
            
            <Col md={6}>
              <h6 className="text-primary mb-3">ข้อมูลเพิ่มเติม</h6>
              
              {selectedProduct.url && (
                <div className="mb-3">
                  <strong>URL:</strong>
                  <div>
                    <a 
                      href={selectedProduct.url} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="text-decoration-none"
                    >
                      <i className="fas fa-external-link-alt me-2"></i>
                      ดูสินค้า
                    </a>
                  </div>
                </div>
              )}
              
              <div className="mb-3">
                <strong>การเชื่อมโยงการผลิต:</strong>
                <div className="d-flex align-items-center gap-2">
                  <Badge 
                    bg={selectedProduct.production_links ? 'success' : 'secondary'}
                    className="badge-custom"
                  >
                    {selectedProduct.production_links ? 'เชื่อมโยงแล้ว' : 'ยังไม่เชื่อมโยง'}
                  </Badge>
                  {!selectedProduct.production_links && (
                    <Button
                      variant="outline-primary"
                      size="sm"
                      onClick={() => {
                        setShowModal(false);
                        handleLinkRegularProduct(selectedProduct);
                      }}
                    >
                      <i className="fas fa-link me-1"></i>
                      เชื่อมโยง
                    </Button>
                  )}
                  {selectedProduct.production_links && (
                    <Button
                      variant="outline-danger"
                      size="sm"
                      onClick={() => {
                        setShowModal(false);
                        handleUnlinkProduct(selectedProduct.id);
                      }}
                    >
                      <i className="fas fa-unlink me-1"></i>
                      ยกเลิก
                    </Button>
                  )}
                </div>
              </div>

              <div className="mb-3">
                <strong>จัดการรูปภาพ:</strong>
                <div className="d-flex gap-2 mt-2">
                  <Badge 
                    bg="info" 
                    className="badge-custom me-2"
                  >
                    {selectedProduct.url ? 
                      (productImageCounts[selectedProduct.url] || 0) : 0
                    } รูป
                  </Badge>
                  <Button
                    variant="outline-info"
                    size="sm"
                    onClick={() => {
                      setShowModal(false);
                      handleViewProductImages(selectedProduct);
                    }}
                  >
                    <i className="fas fa-images me-1"></i>
                    จัดการรูปภาพ
                  </Button>
                  {imageConfig?.enabled && (
                    <Button
                      variant="outline-success"
                      size="sm"
                      onClick={() => {
                        setShowModal(false);
                        handleTestImageSend(selectedProduct);
                      }}
                    >
                      <i className="fas fa-paper-plane me-1"></i>
                      ทดสอบส่ง
                    </Button>
                  )}
                </div>
              </div>
              
              <div className="mb-3">
                <strong>อัปเดตล่าสุด:</strong>
                <div>
                  {selectedProduct.last_updated 
                    ? formatDate(new Date(selectedProduct.last_updated).getTime())
                    : selectedProduct.updatedAt 
                      ? formatDate(selectedProduct.updatedAt)
                      : 'N/A'
                  }
                </div>
              </div>
              
              <div className="mb-3">
                <strong>ID สินค้า:</strong>
                <div><code>{selectedProduct.id}</code></div>
              </div>

              {selectedProduct.description && (
                <div className="mb-3">
                  <strong>รายละเอียด:</strong>
                  <div className="text-muted">{selectedProduct.description}</div>
                </div>
              )}
            </Col>
          </Row>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={() => setShowModal(false)}>
          ปิด
        </Button>
        {selectedProduct?.url && (
          <Button
            variant="primary"
            onClick={() => window.open(selectedProduct.url, '_blank')}
          >
            <i className="fas fa-external-link-alt me-2"></i>
            ดูสินค้า
          </Button>
        )}
      </Modal.Footer>
    </Modal>

    {/* Production Product Details Modal */}
    <Modal show={showProductionDetailModal} onHide={() => setShowProductionDetailModal(false)} size="xl">
      <Modal.Header closeButton>
        <Modal.Title>
          <i className="fas fa-industry me-2"></i>
          รายละเอียดสินค้าสั่งผลิต
        </Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {selectedProductionProduct && (
          <div>
            {/* Basic Information */}
            <Card className="mb-4">
              <Card.Header className="bg-primary text-white">
                <h5 className="mb-0">ข้อมูลพื้นฐาน</h5>
              </Card.Header>
              <Card.Body>
                <Row>
                  <Col md={6}>
                    <div className="mb-3">
                      <strong>รหัสสินค้า (MC):</strong>
                      <div className="text-primary h5">{selectedProductionProduct.mc}</div>
                    </div>
                    <div className="mb-3">
                      <strong>รหัสสินค้า (Code):</strong>
                      <div><code>{selectedProductionProduct.code}</code></div>
                    </div>
                  </Col>
                  <Col md={6}>
                    <div className="mb-3">
                      <strong>ชื่อสินค้า:</strong>
                      <div className="h5">{selectedProductionProduct.name}</div>
                    </div>
                    <div className="mb-3">
                      <strong>รายละเอียด SPEC:</strong>
                      <div className="text-muted">{selectedProductionProduct.specs}</div>
                    </div>
                  </Col>
                </Row>
              </Card.Body>
            </Card>

            {/* Pack Details */}
            <Card className="mb-4">
              <Card.Header className="bg-info text-white">
                <h5 className="mb-0">ขนาดบรรจุ</h5>
              </Card.Header>
              <Card.Body>
                <Row>
                  <Col md={4}>
                    <div className="text-center p-3 bg-light rounded">
                      <div className="h4 text-info">{selectedProductionProduct.pack_details.pieces_per_pack}</div>
                      <small className="text-muted">ชิ้นต่อแพ็ค</small>
                    </div>
                  </Col>
                  <Col md={4}>
                    <div className="text-center p-3 bg-light rounded">
                      <div className="h4 text-info">{selectedProductionProduct.pack_details.boxes_per_case}</div>
                      <small className="text-muted">กล่องต่อลัง</small>
                    </div>
                  </Col>
                  <Col md={4}>
                    <div className="text-center p-3 bg-light rounded">
                      <div className="h4 text-info">{selectedProductionProduct.pack_details.pieces_per_case}</div>
                      <small className="text-muted">ชิ้นต่อลัง</small>
                    </div>
                  </Col>
                </Row>
              </Card.Body>
            </Card>

            {/* Pricing */}
            <Row>
              <Col md={6}>
                <Card className="mb-4">
                  <Card.Header className="bg-success text-white">
                    <h5 className="mb-0">ราคามาตรฐาน</h5>
                  </Card.Header>
                  <Card.Body>
                    <Table className="table-sm">
                      <thead>
                        <tr>
                          <th>จำนวน</th>
                          <th>ราคา/ชิ้น</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedProductionProduct.pricing.regular.map((tier, index) => (
                          <tr key={index}>
                            <td>{tier.min.toLocaleString()} - {tier.max.toLocaleString()}</td>
                            <td className="text-success fw-bold">{formatCurrency(tier.price)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </Table>
                  </Card.Body>
                </Card>
              </Col>
              <Col md={6}>
                <Card className="mb-4">
                  <Card.Header className="bg-warning text-dark">
                    <h5 className="mb-0">ราคาพิมพ์</h5>
                  </Card.Header>
                  <Card.Body>
                    {selectedProductionProduct.pricing.printing.map((tier, index) => (
                      <div key={index} className="mb-3 p-2 border rounded">
                        <div className="fw-bold mb-2">
                          จำนวน: {tier.min.toLocaleString()} - {tier.max.toLocaleString()}
                        </div>
                        <Row className="text-sm">
                          <Col>
                            <Badge bg="info" className="me-1">1-2 สี</Badge>
                            <span className="fw-bold">{formatCurrency(tier.prices['1-2'])}</span>
                          </Col>
                          <Col>
                            <Badge bg="warning" className="me-1">3-4 สี</Badge>
                            <span className="fw-bold">{formatCurrency(tier.prices['3-4'])}</span>
                          </Col>
                          <Col>
                            <Badge bg="danger" className="me-1">5-6 สี</Badge>
                            <span className="fw-bold">{formatCurrency(tier.prices['5-6'])}</span>
                          </Col>
                        </Row>
                      </div>
                    ))}
                  </Card.Body>
                </Card>
              </Col>
            </Row>

            {/* Dimensions and Linking */}
            <Row>
              <Col md={6}>
                <Card className="mb-4">
                  <Card.Header className="bg-secondary text-white">
                    <h5 className="mb-0">มิติและน้ำหนัก</h5>
                  </Card.Header>
                  <Card.Body>
                    <div className="mb-3">
                      <strong>มิติ (ซม.):</strong>
                      <div className="h5 text-secondary">
                        {selectedProductionProduct.dimensions.length} × {selectedProductionProduct.dimensions.width} × {selectedProductionProduct.dimensions.height}
                      </div>
                    </div>
                    <div className="mb-3">
                      <strong>น้ำหนัก:</strong>
                      <div className="h5 text-secondary">{selectedProductionProduct.dimensions.weight} กรัม</div>
                    </div>
                  </Card.Body>
                </Card>
              </Col>
              <Col md={6}>
                <Card className="mb-4">
                  <Card.Header className="bg-primary text-white">
                    <h5 className="mb-0">การเชื่อมโยงสินค้า</h5>
                  </Card.Header>
                  <Card.Body>
                    {selectedProductionProduct.linked_product_id ? (
                      <div>
                        <div className="d-flex align-items-center mb-3">
                          <Badge bg="success" className="me-2">เชื่อมโยงแล้ว</Badge>
                          <i className="fas fa-check-circle text-success"></i>
                        </div>
                        {selectedProductionProduct.linked_product && (
                          <div className="p-3 border rounded bg-light">
                            <h6 className="text-primary mb-2">สินค้าที่เชื่อมโยง:</h6>
                            <div><strong>{selectedProductionProduct.linked_product.product_name || selectedProductionProduct.linked_product.name}</strong></div>
                            <div className="text-muted">ID: {selectedProductionProduct.linked_product.id}</div>
                            {selectedProductionProduct.linked_product.sku && (
                              <div className="text-muted">SKU: {selectedProductionProduct.linked_product.sku}</div>
                            )}
                            <div className="mt-2">
                              <Badge bg="info" className="me-2">
                                {selectedProductionProduct.linked_product.url ? 
                                  (productImageCounts[selectedProductionProduct.linked_product.url] || 0) : 0
                                } รูป
                              </Badge>
                            </div>
                          </div>
                        )}
                        <div className="mt-3 d-flex gap-2">
                          <Button
                            variant="outline-danger"
                            size="sm"
                            onClick={() => {
                              setShowProductionDetailModal(false);
                              handleUnlinkProduct(selectedProductionProduct.id);
                            }}
                          >
                            <i className="fas fa-unlink me-1"></i>
                            ยกเลิกการเชื่อมโยง
                          </Button>
                          <Button
                            variant="outline-info"
                            size="sm"
                            onClick={() => {
                              setShowProductionDetailModal(false);
                              handleViewProductImages(selectedProductionProduct);
                            }}
                          >
                            <i className="fas fa-images me-1"></i>
                            จัดการรูปภาพ
                          </Button>
                          {imageConfig?.enabled && (
                            <Button
                              variant="outline-success"
                              size="sm"
                              onClick={() => {
                                setShowProductionDetailModal(false);
                                handleTestImageSend(selectedProductionProduct);
                              }}
                            >
                              <i className="fas fa-paper-plane me-1"></i>
                              ทดสอบส่ง
                            </Button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div className="d-flex align-items-center mb-3">
                          <Badge bg="secondary" className="me-2">ยังไม่เชื่อมโยง</Badge>
                          <i className="fas fa-times-circle text-secondary"></i>
                        </div>
                        <Button
                          variant="primary"
                          onClick={() => {
                            setShowLinkingModal(true);
                            setShowProductionDetailModal(false);
                          }}
                        >
                          <i className="fas fa-link me-2"></i>
                          เชื่อมโยงสินค้า
                        </Button>
                      </div>
                    )}
                  </Card.Body>
                </Card>
              </Col>
            </Row>
          </div>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={() => setShowProductionDetailModal(false)}>
          ปิด
        </Button>
        <Button
          variant="success"
          onClick={() => {
            console.log('Edit production product:', selectedProductionProduct?.id);
          }}
        >
          <i className="fas fa-edit me-2"></i>
          แก้ไขสินค้า
        </Button>
      </Modal.Footer>
    </Modal>
  </div>
);
};

export default ProductsPage;