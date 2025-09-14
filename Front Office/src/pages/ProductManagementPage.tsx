// src/pages/ProductManagementPage.tsx
import React, { useEffect, useState, useCallback } from 'react';
import { Row, Col, Card, Table, Form, Button, Modal, Badge, Alert } from 'react-bootstrap';
import { productApi, fileApi } from '../services/dataManagementApi';
import { formatDate, formatCurrency } from '../utils/helpers';
import ImageViewerModal from '../components/ImageViewerModal';

// --- Self-contained Loading Spinner Component ---
interface LoadingSpinnerProps {
  size?: 'sm' | 'lg';
  message?: string;
}

const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({ size, message }) => {
  const spinnerStyle: React.CSSProperties = {
    display: 'inline-block',
    border: `0.2em solid currentColor`,
    borderRightColor: 'transparent',
    borderRadius: '50%',
    animation: 'spinner-border .75s linear infinite',
    verticalAlign: 'text-bottom',
  };

  if (size === 'lg') {
    spinnerStyle.width = '3rem';
    spinnerStyle.height = '3rem';
  } else if (size === 'sm') {
    spinnerStyle.width = '1rem';
    spinnerStyle.height = '1rem';
    spinnerStyle.borderWidth = '0.15em';
  } else {
    spinnerStyle.width = '2rem';
    spinnerStyle.height = '2rem';
  }

  return (
    <div className="text-center">
      <div style={spinnerStyle} role="status">
        <span className="visually-hidden">Loading...</span>
      </div>
      {message && <div className="mt-2">{message}</div>}
      <style>
        {`
          @keyframes spinner-border {
            to { transform: rotate(360deg); }
          }
        `}
      </style>
    </div>
  );
};
// --- End of Loading Spinner Component ---


interface Product {
  id?: string;
  sku: string;
  product_name: string;
  category?: string;
  price?: string;
  stock_quantity?: number;
  status: 'active' | 'inactive' | 'draft';
  url?: string;
  short_description?: string;
  tags?: string[];
  details?: { [key: string]: string };
  images?: ImageData[];
  created_manually?: boolean;
  last_updated?: string | number;
  createdAt?: string;
  updatedAt?: string;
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

interface ProductStats {
  totalProducts: number;
  totalCategories: number;
  productsWithImages: number;
  productsWithStock: number;
  productsWithPrices: number;
  manuallyCreated: number;
  scraped: number;
  lowStockProducts: number;
  outOfStockProducts: number;
  totalStockValue: string;
}

const ProductManagementPage: React.FC = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  
  // Filters and search
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [categories, setCategories] = useState<string[]>([]);
  
  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalProducts, setTotalProducts] = useState(0);
  const itemsPerPage = 20;
  
  // Modal states
  const [showProductModal, setShowProductModal] = useState(false);
  const [showImageViewer, setShowImageViewer] = useState(false);
  const [showStatsModal, setShowStatsModal] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  
  // Product management
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [productForm, setProductForm] = useState<Partial<Product>>({
    sku: '',
    product_name: '',
    category: '',
    status: 'active',
    price: '',
    stock_quantity: 0,
    url: '',
    short_description: '',
    tags: [],
    details: {}
  });
  const [productDetails, setProductDetails] = useState<{ key: string; value: string }[]>([{ key: '', value: '' }]);
  
  // Bulk operations
  const [selectedProducts, setSelectedProducts] = useState<Set<string>>(new Set());
  
  // Image management
  const [selectedProductForImages, setSelectedProductForImages] = useState<Product | null>(null);
  const [productImages, setProductImages] = useState<ImageData[]>([]);
  
  // Statistics
  const [stats, setStats] = useState<ProductStats | null>(null);
  
  // Vector search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);

  // Load products
  const loadProducts = useCallback(async (page = 1) => {
    try {
      setLoading(true);
      const params: any = {
        page,
        limit: itemsPerPage,
        sort: 'product_name',
        order: 'asc'
      };
      
      if (categoryFilter !== 'all') params.category = categoryFilter;
      if (statusFilter !== 'all') params.status = statusFilter;
      if (stockFilter !== 'all') params.stockFilter = stockFilter;
      if (searchTerm) params.search = searchTerm;

      const response = await fetch(`https://ai-tessw.onrender.com/api/manual-products?${new URLSearchParams(params)}`);
      const data = await response.json();
      
      if (data.success) {
        setProducts(data.products || []);
        setTotalPages(data.pagination?.totalPages || 1);
        setTotalProducts(data.pagination?.total || 0);
      } else {
        throw new Error(data.error || 'Failed to load products');
      }
    } catch (err: any) {
      setError(err.message || 'เกิดข้อผิดพลาดในการโหลดสินค้า');
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, statusFilter, stockFilter, searchTerm]);

  // Load categories
  const loadCategories = useCallback(async () => {
    try {
      const response = await fetch('https://ai-tessw.onrender.com/api/manual-products/meta/categories');
      const data = await response.json();
      
      if (data.success) {
        setCategories(data.categories || []);
      }
    } catch (err: any) {
      console.error('Error loading categories:', err);
    }
  }, []);

  // Load statistics
  const loadStats = useCallback(async () => {
    try {
      const response = await fetch('https://ai-tessw.onrender.com/api/manual-products/meta/stats');
      const data = await response.json();
      
      if (data.success) {
        setStats(data.statistics);
      }
    } catch (err: any) {
      console.error('Error loading stats:', err);
    }
  }, []);

  // Initial load
  useEffect(() => {
    loadProducts(currentPage);
    loadCategories();
  }, [loadProducts, loadCategories, currentPage]);

  // Handle search with debounce
  const [searchTimeout, setSearchTimeout] = useState<NodeJS.Timeout | null>(null);
  const handleSearchChange = (value: string) => {
    if (searchTimeout) clearTimeout(searchTimeout);
    
    const timeout = setTimeout(() => {
      setSearchTerm(value);
      setCurrentPage(1);
    }, 500);
    
    setSearchTimeout(timeout);
  };

  // Product CRUD operations
  const handleSaveProduct = async () => {
    try {
      setLoading(true);
      
      const productData = {
        ...productForm,
        details: Object.fromEntries(
          productDetails
            .filter(detail => detail.key && detail.value)
            .map(detail => [detail.key, detail.value])
        ),
        tags: typeof productForm.tags === 'string' 
          ? (productForm.tags as string).split(',').map(tag => tag.trim()).filter(Boolean)
          : productForm.tags || []
      };

      const isEdit = !!editingProduct;
      const url = isEdit 
        ? `https://ai-tessw.onrender.com/api/manual-products/${editingProduct!.id || editingProduct!.sku}`
        : 'https://ai-tessw.onrender.com/api/manual-products';
      const method = isEdit ? 'PUT' : 'POST';

      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(productData)
      });

      const data = await response.json();

      if (data.success) {
        setSuccess(`${isEdit ? 'อัปเดต' : 'เพิ่ม'}สินค้าเรียบร้อยแล้ว และได้ทำการ Index ไปยัง Vector Database แล้ว`);
        setShowProductModal(false);
        resetProductForm();
        loadProducts(currentPage);
        
        setTimeout(() => {
          setSuccess(`Index สินค้า ${data.product?.id || data.product?.sku} ไปยัง Vector Database เรียบร้อยแล้ว`);
        }, 2000);
      } else {
        throw new Error(data.error || 'Failed to save product');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    if (!window.confirm('คุณแน่ใจหรือไม่ที่จะลบสินค้านี้? การลบจะส่งผลต่อ Vector Database ด้วย')) {
      return;
    }

    try {
      setLoading(true);
      
      const response = await fetch(`https://ai-tessw.onrender.com/api/manual-products/${productId}`, {
        method: 'DELETE'
      });

      const data = await response.json();

      if (data.success) {
        setSuccess('ลบสินค้าเรียบร้อยแล้ว และได้ลบออกจาก Vector Database แล้ว');
        loadProducts(currentPage);
      } else {
        throw new Error(data.error || 'Failed to delete product');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDuplicateProduct = async (productId: string) => {
    try {
      setLoading(true);
      
      const response = await fetch(`https://ai-tessw.onrender.com/api/manual-products/${productId}/duplicate`, {
        method: 'POST'
      });

      const data = await response.json();

      if (data.success) {
        setSuccess('คัดลอกสินค้าเรียบร้อยแล้ว และได้ทำการ Index ไปยัง Vector Database แล้ว');
        loadProducts(currentPage);
      } else {
        throw new Error(data.error || 'Failed to duplicate product');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleReindexProduct = async (productId: string) => {
    try {
      setLoading(true);
      
      const response = await fetch(`https://ai-tessw.onrender.com/api/manual-products/${productId}/reindex`, {
        method: 'POST'
      });

      const data = await response.json();

      if (data.success) {
        setSuccess(`Re-index สินค้า ${productId} เรียบร้อยแล้ว`);
      } else {
        throw new Error(data.error || 'Failed to reindex product');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleReindexAll = async () => {
    if (!window.confirm('คุณแน่ใจหรือไม่ที่จะ Re-index สินค้าทั้งหมด? กระบวนการนี้อาจใช้เวลานาน')) {
      return;
    }

    try {
      setLoading(true);
      
      const response = await fetch('https://ai-tessw.onrender.com/api/manual-products/reindex-all', {
        method: 'POST'
      });

      const data = await response.json();

      if (data.success) {
        setSuccess(`Re-index เรียบร้อยแล้ว: ${data.summary?.succeeded || 0}/${data.summary?.total || 0} สินค้า`);
      } else {
        throw new Error(data.error || 'Failed to reindex all products');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Vector search
  const handleVectorSearch = async () => {
    if (!searchQuery.trim()) {
      setError('กรุณาใส่คำค้นหา');
      return;
    }

    try {
      setLoading(true);
      
      const response = await fetch('https://ai-tessw.onrender.com/api/manual-products/search', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ 
          query: searchQuery, 
          userId: 'test-user' 
        })
      });

      const data = await response.json();

      if (data.success) {
        setSearchResults(data.results || []);
        setShowSearchResults(true);
        setShowSearchModal(false);
      } else {
        throw new Error(data.error || 'Search failed');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Image management
  const handleViewProductImages = async (product: Product) => {
    try {
      const productUrl = product.url;
      if (!productUrl) {
        setError('ไม่พบ URL ของสินค้า');
        return;
      }

      const response = await fetch(`https://ai-tessw.onrender.com/api/product-images/products/${encodeURIComponent(productUrl)}/images`);
      const data = await response.json();
      
      if (data.success) {
        setProductImages(data.images || []);
        setSelectedProductForImages(product);
        setShowImageViewer(true);
      } else {
        setError(data.error || 'ไม่สามารถโหลดรูปภาพได้');
      }
    } catch (err: any) {
      setError('เกิดข้อผิดพลาดในการโหลดรูปภาพ');
    }
  };

  const handleUploadImages = async (files: File[], metadata: any[]) => {
    try {
      const productUrl = selectedProductForImages?.url;
      if (!productUrl) {
        throw new Error('ไม่พบ URL ของสินค้า');
      }

      const formData = new FormData();
      
      files.forEach((file, index) => {
        formData.append('images', file);
        formData.append(`metadata_${index}`, JSON.stringify(metadata[index]));
      });

      const response = await fetch(`https://ai-tessw.onrender.com/api/product-images/products/${encodeURIComponent(productUrl)}/images`, {
        method: 'POST',
        body: formData
      });

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error || 'การอัปโหลดล้มเหลว');
      }

      setSuccess(`อัปโหลดเรียบร้อย ${data.totalUploaded} ไฟล์`);
      
      setTimeout(() => {
        handleViewProductImages(selectedProductForImages!);
      }, 1000);

    } catch (error: any) {
      throw new Error(error.message);
    }
  };

  const handleDeleteImage = async (filename: string) => {
    try {
      const productUrl = selectedProductForImages?.url;
      if (!productUrl) {
        throw new Error('ไม่พบ URL ของสินค้า');
      }

      const response = await fetch(`https://ai-tessw.onrender.com/api/product-images/products/${encodeURIComponent(productUrl)}/images/${encodeURIComponent(filename)}`, {
        method: 'DELETE'
      });

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error || 'การลบรูปภาพล้มเหลว');
      }

      setSuccess('ลบรูปภาพเรียบร้อยแล้ว');
      
      setTimeout(() => {
        handleViewProductImages(selectedProductForImages!);
      }, 500);

    } catch (error: any) {
      throw new Error(error.message);
    }
  };

  // Bulk operations
  const handleBulkDelete = async () => {
    if (selectedProducts.size === 0) {
      setError('กรุณาเลือกสินค้าที่ต้องการลบ');
      return;
    }

    if (!window.confirm(`คุณแน่ใจหรือไม่ที่จะลบสินค้า ${selectedProducts.size} รายการ? การลบจะส่งผลต่อ Vector Database ด้วย`)) {
      return;
    }

    try {
      setLoading(true);
      
      const response = await fetch('https://ai-tessw.onrender.com/api/manual-products/bulk-delete', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          productIds: Array.from(selectedProducts)
        })
      });

      const data = await response.json();

      if (data.success) {
        setSuccess(data.message);
        setSelectedProducts(new Set());
        loadProducts(currentPage);
      } else {
        throw new Error(data.error || 'Bulk delete failed');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleBulkUpdateStatus = async (status: string) => {
    if (selectedProducts.size === 0) {
      setError('กรุณาเลือกสินค้าที่ต้องการอัปเดต');
      return;
    }

    try {
      setLoading(true);
      
      const updates = Array.from(selectedProducts).map(id => ({
        id: id,
        data: { status: status }
      }));

      const response = await fetch('https://ai-tessw.onrender.com/api/manual-products/bulk-update', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ updates })
      });

      const data = await response.json();

      if (data.success) {
        setSuccess(data.message + ' และได้อัปเดต Vector Index แล้ว');
        setSelectedProducts(new Set());
        loadProducts(currentPage);
      } else {
        throw new Error(data.error || 'Bulk update failed');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Form helpers
  const openCreateModal = () => {
    setEditingProduct(null);
    resetProductForm();
    setShowProductModal(true);
  };

  const openEditModal = async (product: Product) => {
    try {
      setLoading(true);
      
      const response = await fetch(`https://ai-tessw.onrender.com/api/manual-products/${product.id || product.sku}`);
      const data = await response.json();

      if (data.success) {
        const productData = data.product;
        setEditingProduct(productData);
        setProductForm({
          ...productData,
          tags: Array.isArray(productData.tags) ? productData.tags : []
        });
        setProductDetails(
          Object.entries(productData.details || {}).map(([key, value]) => ({ key, value: value as string }))
        );
        if (Object.keys(productData.details || {}).length === 0) {
          setProductDetails([{ key: '', value: '' }]);
        }
        setShowProductModal(true);
      } else {
        throw new Error(data.error || 'Failed to load product details');
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const resetProductForm = () => {
    setProductForm({
      sku: '',
      product_name: '',
      category: '',
      status: 'active',
      price: '',
      stock_quantity: 0,
      url: '',
      short_description: '',
      tags: [],
      details: {}
    });
    setProductDetails([{ key: '', value: '' }]);
  };

  // Helper functions
  const getStockClass = (stockQuantity?: number) => {
    if (stockQuantity === undefined || stockQuantity === null) return 'text-muted';
    if (stockQuantity === 0) return 'text-danger';
    if (stockQuantity <= 10) return 'text-warning';
    return 'text-success';
  };

  const getStatusVariant = (status: string) => {
    switch (status) {
      case 'active': return 'success';
      case 'inactive': return 'danger';
      case 'draft': return 'warning';
      default: return 'secondary';
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'active': return 'เปิดใช้งาน';
      case 'inactive': return 'ปิดใช้งาน';
      case 'draft': return 'แบบร่าง';
      default: return status;
    }
  };

  // Helper function to format date safely
  const safeFormatDate = (dateValue: string | number | undefined): string => {
    if (!dateValue) return '-';
    
    try {
      if (typeof dateValue === 'string') {
        return formatDate(new Date(dateValue).getTime());
      } else {
        return formatDate(dateValue);
      }
    } catch (error) {
      return '-';
    }
  };

  if (loading && products.length === 0) {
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
          <i className="fas fa-cogs me-2 text-primary"></i>
          จัดการสินค้า
        </h2>
        <div className="d-flex gap-2">
          <Button variant="info" onClick={() => {setShowStatsModal(true); loadStats();}}>
            <i className="fas fa-chart-bar me-2"></i>
            สถิติ
          </Button>
          <Button variant="warning" onClick={() => setShowSearchModal(true)}>
            <i className="fas fa-search me-2"></i>
            Vector Search
          </Button>
          <Button variant="secondary" onClick={handleReindexAll} disabled={loading}>
            <i className="fas fa-sync me-2"></i>
            Re-index ทั้งหมด
          </Button>
          <Button variant="success" onClick={openCreateModal} disabled={loading}>
            <i className="fas fa-plus me-2"></i>
            เพิ่มสินค้าใหม่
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

      {/* Search Results */}
      {showSearchResults && searchResults.length > 0 && (
        <Card className="mb-4">
          <Card.Header className="d-flex justify-content-between align-items-center">
            <h5 className="mb-0">ผลลัพธ์การค้นหา Vector ({searchResults.length} รายการ)</h5>
            <Button variant="outline-secondary" size="sm" onClick={() => setShowSearchResults(false)}>
              ซ่อน
            </Button>
          </Card.Header>
          <Card.Body>
            <Row>
              {searchResults.map((result) => (
                <Col md={6} lg={4} key={result.id || result.sku} className="mb-3">
                  <Card className="h-100">
                    <Card.Body>
                      <h6>{result.product_name}</h6>
                      <p className="text-muted small">{result.short_description}</p>
                      <div className="d-flex justify-content-between align-items-center">
                        <small>
                          SKU: {result.sku || '-'} | หมวดหมู่: {result.category || '-'}
                        </small>
                        <Button size="sm" onClick={() => openEditModal(result)}>
                          แก้ไข
                        </Button>
                      </div>
                    </Card.Body>
                  </Card>
                </Col>
              ))}
            </Row>
          </Card.Body>
        </Card>
      )}

      {/* Filters */}
      <Card className="mb-4">
        <Card.Body>
          <Row className="g-3">
            <Col md={2}>
              <Form.Label>หมวดหมู่:</Form.Label>
              <Form.Select 
                value={categoryFilter} 
                onChange={(e) => {setCategoryFilter(e.target.value); setCurrentPage(1);}}
              >
                <option value="all">ทั้งหมด</option>
                {categories.map(category => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </Form.Select>
            </Col>
            <Col md={2}>
              <Form.Label>สถานะ:</Form.Label>
              <Form.Select 
                value={statusFilter} 
                onChange={(e) => {setStatusFilter(e.target.value); setCurrentPage(1);}}
              >
                <option value="all">ทั้งหมด</option>
                <option value="active">เปิดใช้งาน</option>
                <option value="inactive">ปิดใช้งาน</option>
                <option value="draft">แบบร่าง</option>
              </Form.Select>
            </Col>
            <Col md={2}>
              <Form.Label>สต็อก:</Form.Label>
              <Form.Select 
                value={stockFilter} 
                onChange={(e) => {setStockFilter(e.target.value); setCurrentPage(1);}}
              >
                <option value="all">ทั้งหมด</option>
                <option value="in_stock">มีสต็อก</option>
                <option value="out_of_stock">หมดสต็อก</option>
                <option value="low_stock">สต็อกต่ำ</option>
              </Form.Select>
            </Col>
            <Col md={4}>
              <Form.Label>ค้นหา:</Form.Label>
              <Form.Control
                type="text"
                placeholder="ค้นหาชื่อสินค้า, SKU, หรือรายละเอียด..."
                onChange={(e) => handleSearchChange(e.target.value)}
              />
            </Col>
            <Col md={2} className="d-flex align-items-end">
              <Button 
                variant="outline-secondary" 
                onClick={() => {
                  setCategoryFilter('all');
                  setStatusFilter('all');
                  setStockFilter('all');
                  setSearchTerm('');
                  setCurrentPage(1);
                }}
              >
                ล้าง
              </Button>
            </Col>
          </Row>
        </Card.Body>
      </Card>

      {/* Bulk Actions */}
      {selectedProducts.size > 0 && (
        <Card className="mb-4">
          <Card.Header>
            <h6 className="mb-0">การดำเนินการแบบกลุ่ม ({selectedProducts.size} รายการ)</h6>
          </Card.Header>
          <Card.Body>
            <div className="d-flex gap-2 flex-wrap">
              <Button variant="danger" size="sm" onClick={handleBulkDelete}>
                ลบที่เลือก
              </Button>
              <Button variant="success" size="sm" onClick={() => handleBulkUpdateStatus('active')}>
                เปิดใช้งานที่เลือก
              </Button>
              <Button variant="secondary" size="sm" onClick={() => handleBulkUpdateStatus('inactive')}>
                ปิดใช้งานที่เลือก
              </Button>
            </div>
          </Card.Body>
        </Card>
      )}

      {/* Products Table */}
      <Card>
        <Card.Header className="d-flex justify-content-between align-items-center">
          <h5 className="mb-0">
            รายการสินค้า ({totalProducts} รายการ)
          </h5>
          <Form.Check
            type="checkbox"
            label="เลือกทั้งหมด"
            onChange={(e) => {
              if (e.target.checked) {
                setSelectedProducts(new Set(products.map(p => p.id || p.sku)));
              } else {
                setSelectedProducts(new Set());
              }
            }}
            checked={selectedProducts.size === products.length && products.length > 0}
          />
        </Card.Header>
        <Card.Body className="p-0">
          <div className="table-responsive">
            <Table className="mb-0" hover>
              <thead className="table-light">
                <tr>
                  <th style={{ width: '40px' }}>
                    <Form.Check
                      type="checkbox"
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedProducts(new Set(products.map(p => p.id || p.sku)));
                        } else {
                          setSelectedProducts(new Set());
                        }
                      }}
                      checked={selectedProducts.size === products.length && products.length > 0}
                    />
                  </th>
                  <th style={{ width: '80px' }}>รูปภาพ</th>
                  <th>ชื่อสินค้า</th>
                  <th style={{ width: '120px' }}>SKU</th>
                  <th style={{ width: '120px' }}>หมวดหมู่</th>
                  <th style={{ width: '100px' }}>ราคา</th>
                  <th style={{ width: '80px' }}>สต็อก</th>
                  <th style={{ width: '80px' }}>สถานะ</th>
                  <th style={{ width: '120px' }}>อัปเดต</th>
                  <th style={{ width: '200px' }}>จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {products.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="text-center py-5 text-muted">
                      <i className="fas fa-box fa-3x mb-3 d-block"></i>
                      ไม่พบข้อมูลสินค้า
                    </td>
                  </tr>
                ) : (
                  products.map((product) => (
                    <tr key={product.id || product.sku}>
                      <td>
                        <Form.Check
                          type="checkbox"
                          checked={selectedProducts.has(product.id || product.sku)}
                          onChange={(e) => {
                            const id = product.id || product.sku;
                            const newSelected = new Set(selectedProducts);
                            if (e.target.checked) {
                              newSelected.add(id);
                            } else {
                              newSelected.delete(id);
                            }
                            setSelectedProducts(newSelected);
                          }}
                        />
                      </td>
                      <td>
                        {product.images && product.images.length > 0 ? (
                          <img 
                            src={`https://ai-tessw.onrender.com/api/product-images/images/${product.images[0].filename}`}
                            style={{ 
                              width: '50px', 
                              height: '50px', 
                              objectFit: 'cover', 
                              borderRadius: '4px',
                              border: '1px solid #ddd'
                            }}
                            alt={product.product_name}
                            onError={(e) => {e.currentTarget.style.display = 'none';}}
                          />
                        ) : (
                          <div 
                            style={{
                              width: '50px',
                              height: '50px',
                              background: '#f0f0f0',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              borderRadius: '4px',
                              fontSize: '10px',
                              color: '#999',
                              border: '1px solid #ddd'
                            }}
                          >
                            ไม่มีรูป
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="fw-bold mb-1">{product.product_name}</div>
                        {product.short_description && (
                          <div className="text-muted small" style={{ lineHeight: 1.3 }}>
                            {product.short_description.substring(0, 80)}
                            {product.short_description.length > 80 ? '...' : ''}
                          </div>
                        )}
                        {product.tags && product.tags.length > 0 && (
                          <div className="mt-1">
                            {product.tags.map(tag => (
                              <Badge key={tag} bg="light" text="dark" className="me-1" style={{ fontSize: '10px' }}>
                                {tag}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </td>
                      <td>
                        <code>{product.sku || '-'}</code>
                      </td>
                      <td>
                        {product.category || '-'}
                      </td>
                      <td className="fw-bold">
                        {product.price || '-'}
                      </td>
                      <td>
                        <span className={getStockClass(product.stock_quantity)}>
                          {product.stock_quantity ?? '-'}
                        </span>
                      </td>
                      <td>
                        <Badge bg={getStatusVariant(product.status)}>
                          {getStatusText(product.status)}
                        </Badge>
                      </td>
                      <td className="small text-muted">
                        {safeFormatDate(product.last_updated)}
                        {product.created_manually && (
                          <div className="text-success fw-bold">สร้างเอง</div>
                        )}
                      </td>
                      <td>
                        <div className="d-flex gap-1 flex-wrap">
                          <Button
                            variant="outline-primary"
                            size="sm"
                            onClick={() => openEditModal(product)}
                          >
                            <i className="fas fa-edit"></i>
                          </Button>
                          <Button
                            variant="outline-success"
                            size="sm"
                            onClick={() => handleDuplicateProduct(product.id || product.sku)}
                          >
                            <i className="fas fa-copy"></i>
                          </Button>
                          <Button
                            variant="outline-info"
                            size="sm"
                            onClick={() => handleViewProductImages(product)}
                            disabled={!product.url}
                          >
                            <i className="fas fa-images"></i>
                          </Button>
                          <Button
                            variant="outline-warning"
                            size="sm"
                            onClick={() => handleReindexProduct(product.id || product.sku)}
                          >
                            <i className="fas fa-sync"></i>
                          </Button>
                          <Button
                            variant="outline-danger"
                            size="sm"
                            onClick={() => handleDeleteProduct(product.id || product.sku)}
                          >
                            <i className="fas fa-trash"></i>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </Table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="d-flex justify-content-center mt-4 mb-3">
              <nav>
                <ul className="pagination">
                  <li className={`page-item ${currentPage === 1 ? 'disabled' : ''}`}>
                    <button
                      className="page-link"
                      onClick={() => setCurrentPage(currentPage - 1)}
                      disabled={currentPage === 1}
                    >
                      <i className="fas fa-chevron-left"></i>
                    </button>
                  </li>
                  
                  {Array.from({ length: Math.min(totalPages, 10) }, (_, i) => {
                    let page: number;
                    if (totalPages <= 10) {
                      page = i + 1;
                    } else if (currentPage <= 5) {
                      page = i + 1;
                    } else if (currentPage > totalPages - 5) {
                      page = totalPages - 9 + i;
                    } else {
                      page = currentPage - 5 + i;
                    }
                    
                    return (
                      <li key={page} className={`page-item ${currentPage === page ? 'active' : ''}`}>
                        <button
                          className="page-link"
                          onClick={() => setCurrentPage(page)}
                        >
                          {page}
                        </button>
                      </li>
                    );
                  })}
                  
                  <li className={`page-item ${currentPage === totalPages ? 'disabled' : ''}`}>
                    <button
                      className="page-link"
                      onClick={() => setCurrentPage(currentPage + 1)}
                      disabled={currentPage === totalPages}
                    >
                      <i className="fas fa-chevron-right"></i>
                    </button>
                  </li>
                </ul>
              </nav>
            </div>
          )}
        </Card.Body>
      </Card>

      {/* Product Modal */}
      <Modal show={showProductModal} onHide={() => setShowProductModal(false)} size="lg">
        <Modal.Header closeButton>
          <Modal.Title>
            <i className="fas fa-box me-2"></i>
            {editingProduct ? 'แก้ไขสินค้า' : 'เพิ่มสินค้าใหม่'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Row>
            <Col md={6}>
              <fieldset className="border p-3 mb-3 rounded">
                <legend className="fw-bold fs-6 px-2">ข้อมูลพื้นฐาน</legend>
                
                <Form.Group className="mb-3">
                  <Form.Label>ชื่อสินค้า *</Form.Label>
                  <Form.Control
                    type="text"
                    value={productForm.product_name || ''}
                    onChange={(e) => setProductForm({...productForm, product_name: e.target.value})}
                    required
                  />
                </Form.Group>

                <Row>
                  <Col md={6}>
                    <Form.Group className="mb-3">
                      <Form.Label>SKU</Form.Label>
                      <Form.Control
                        type="text"
                        value={productForm.sku || ''}
                        onChange={(e) => setProductForm({...productForm, sku: e.target.value})}
                      />
                    </Form.Group>
                  </Col>
                  <Col md={6}>
                    <Form.Group className="mb-3">
                      <Form.Label>หมวดหมู่</Form.Label>
                      <Form.Control
                        type="text"
                        value={productForm.category || ''}
                        onChange={(e) => setProductForm({...productForm, category: e.target.value})}
                        list="categoryList"
                      />
                      <datalist id="categoryList">
                        {categories.map(category => (
                          <option key={category} value={category} />
                        ))}
                      </datalist>
                    </Form.Group>
                  </Col>
                </Row>

                <Row>
                  <Col md={4}>
                    <Form.Group className="mb-3">
                      <Form.Label>สถานะ</Form.Label>
                      <Form.Select
                        value={productForm.status || 'active'}
                        onChange={(e) => setProductForm({...productForm, status: e.target.value as 'active' | 'inactive' | 'draft'})}
                      >
                        <option value="active">เปิดใช้งาน</option>
                        <option value="inactive">ปิดใช้งาน</option>
                        <option value="draft">แบบร่าง</option>
                      </Form.Select>
                    </Form.Group>
                  </Col>
                  <Col md={8}>
                    <Form.Group className="mb-3">
                      <Form.Label>URL สินค้า</Form.Label>
                      <Form.Control
                        type="url"
                        value={productForm.url || ''}
                        onChange={(e) => setProductForm({...productForm, url: e.target.value})}
                      />
                    </Form.Group>
                  </Col>
                </Row>

                <Form.Group className="mb-3">
                  <Form.Label>รายละเอียดสั้น</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={3}
                    value={productForm.short_description || ''}
                    onChange={(e) => setProductForm({...productForm, short_description: e.target.value})}
                    placeholder="รายละเอียดสั้นๆ เกี่ยวกับสินค้า"
                  />
                </Form.Group>
              </fieldset>
            </Col>

            <Col md={6}>
              <fieldset className="border p-3 mb-3 rounded">
                <legend className="fw-bold fs-6 px-2">ราคาและสต็อก</legend>
                
                <Row>
                  <Col md={6}>
                    <Form.Group className="mb-3">
                      <Form.Label>ราคา</Form.Label>
                      <Form.Control
                        type="text"
                        value={productForm.price || ''}
                        onChange={(e) => setProductForm({...productForm, price: e.target.value})}
                        placeholder="เช่น ฿100.00"
                      />
                    </Form.Group>
                  </Col>
                  <Col md={6}>
                    <Form.Group className="mb-3">
                      <Form.Label>จำนวนสต็อก</Form.Label>
                      <Form.Control
                        type="number"
                        min={0}
                        value={productForm.stock_quantity || ''}
                        onChange={(e) => setProductForm({...productForm, stock_quantity: parseInt(e.target.value) || 0})}
                      />
                    </Form.Group>
                  </Col>
                </Row>
              </fieldset>

              <fieldset className="border p-3 mb-3 rounded">
                <legend className="fw-bold fs-6 px-2">แท็ก</legend>
                <Form.Group className="mb-3">
                  <Form.Control
                    type="text"
                    value={Array.isArray(productForm.tags) ? productForm.tags.join(', ') : productForm.tags || ''}
                    onChange={(e) => setProductForm({...productForm, tags: e.target.value.split(',').map(tag => tag.trim()).filter(Boolean)})}
                    placeholder="แยกแท็กด้วยเครื่องหมายจุลภาค เช่น ถ้วย,กระดาษ,ร้อน"
                  />
                  <Form.Text className="text-muted">
                    แยกแท็กด้วยเครื่องหมายจุลภาค
                  </Form.Text>
                </Form.Group>
              </fieldset>

              <fieldset className="border p-3 rounded">
                <legend className="fw-bold fs-6 px-2">รายละเอียดเพิ่มเติม</legend>
                {productDetails.map((detail, index) => (
                  <Row key={index} className="mb-2">
                    <Col md={4}>
                      <Form.Control
                        type="text"
                        placeholder="หัวข้อ"
                        value={detail.key}
                        onChange={(e) => {
                          const newDetails = [...productDetails];
                          newDetails[index].key = e.target.value;
                          setProductDetails(newDetails);
                        }}
                      />
                    </Col>
                    <Col md={6}>
                      <Form.Control
                        type="text"
                        placeholder="รายละเอียด"
                        value={detail.value}
                        onChange={(e) => {
                          const newDetails = [...productDetails];
                          newDetails[index].value = e.target.value;
                          setProductDetails(newDetails);
                        }}
                      />
                    </Col>
                    <Col md={2}>
                      <Button
                        variant="outline-danger"
                        size="sm"
                        onClick={() => {
                          if (productDetails.length > 1) {
                            setProductDetails(productDetails.filter((_, i) => i !== index));
                          } else {
                            const newDetails = [...productDetails];
                            newDetails[index] = { key: '', value: '' };
                            setProductDetails(newDetails);
                          }
                        }}
                      >
                        ลบ
                      </Button>
                    </Col>
                  </Row>
                ))}
                <Button
                  variant="outline-success"
                  size="sm"
                  onClick={() => setProductDetails([...productDetails, { key: '', value: '' }])}
                >
                  เพิ่มรายละเอียด
                </Button>
              </fieldset>
            </Col>
          </Row>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowProductModal(false)}>
            ยกเลิก
          </Button>
          <Button variant="primary" onClick={handleSaveProduct} disabled={loading}>
            {loading ? <LoadingSpinner size="sm" /> : <i className="fas fa-save me-2"></i>}
            บันทึกและ Index
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Statistics Modal */}
      <Modal show={showStatsModal} onHide={() => setShowStatsModal(false)} size="lg">
        <Modal.Header closeButton>
          <Modal.Title>
            <i className="fas fa-chart-bar me-2"></i>
            สถิติสินค้า
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {stats && (
            <Row>
              <Col md={6}>
                <div className="mb-3">
                  <h6>ข้อมูลทั่วไป</h6>
                  <ul className="list-unstyled">
                    <li>• รวมทั้งหมด: <strong>{stats.totalProducts}</strong> รายการ</li>
                    <li>• หมวดหมู่: <strong>{stats.totalCategories}</strong> หมวด</li>
                    <li>• มีรูปภาพ: <strong>{stats.productsWithImages}</strong> รายการ</li>
                    <li>• มีข้อมูลสต็อก: <strong>{stats.productsWithStock}</strong> รายการ</li>
                    <li>• มีข้อมูลราคา: <strong>{stats.productsWithPrices}</strong> รายการ</li>
                  </ul>
                </div>
              </Col>
              <Col md={6}>
                <div className="mb-3">
                  <h6>แหล่งที่มา</h6>
                  <ul className="list-unstyled">
                    <li>• สร้างเอง: <strong>{stats.manuallyCreated}</strong> รายการ</li>
                    <li>• Scraped: <strong>{stats.scraped}</strong> รายการ</li>
                  </ul>
                </div>
                <div className="mb-3">
                  <h6>สถานะสต็อก</h6>
                  <ul className="list-unstyled">
                    <li>• สต็อกต่ำ: <strong>{stats.lowStockProducts}</strong> รายการ</li>
                    <li>• หมดสต็อก: <strong>{stats.outOfStockProducts}</strong> รายการ</li>
                    <li>• มูลค่าสต็อกรวม: <strong>{stats.totalStockValue}</strong> หน่วย</li>
                  </ul>
                </div>
              </Col>
            </Row>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowStatsModal(false)}>
            ปิด
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Vector Search Modal */}
      <Modal show={showSearchModal} onHide={() => setShowSearchModal(false)}>
        <Modal.Header closeButton>
          <Modal.Title>ทดสอบการค้นหา Vector</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form.Group className="mb-3">
            <Form.Label>คำค้นหา:</Form.Label>
            <Form.Control
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="เช่น ถ้วยกระดาษ 8 oz"
            />
          </Form.Group>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowSearchModal(false)}>
            ยกเลิก
          </Button>
          <Button variant="primary" onClick={handleVectorSearch} disabled={loading}>
            {loading ? <LoadingSpinner size="sm" /> : 'ค้นหา'}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Image Viewer Modal */}
      {showImageViewer && (
        <ImageViewerModal
          show={showImageViewer}
          onHide={() => setShowImageViewer(false)}
          images={productImages}
          productName={selectedProductForImages?.product_name || 'ไม่ระบุชื่อ'}
          productUrl={selectedProductForImages?.url || ''}
          onSelectionChange={(selectedImages, imageOrder) => {
            console.log('Selected images:', selectedImages, imageOrder);
          }}
          onSaveConfiguration={async (config) => {
            console.log('Save config:', config);
          }}
          onUploadImages={handleUploadImages}
          onDeleteImage={handleDeleteImage}
          maxSelectable={10}
          maxUploadSize={5}
          allowedFormats={['jpg', 'jpeg', 'png', 'gif', 'webp']}
        />
      )}
    </div>
  );
};

export default ProductManagementPage;