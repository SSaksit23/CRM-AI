// src/components/ImageViewerModal.tsx
import React, { useState, useEffect, useCallback } from 'react';
import { Modal, Button, Row, Col, Card, Badge, Form, Alert, ProgressBar, Spinner, Dropdown, ButtonGroup, OverlayTrigger, Tooltip } from 'react-bootstrap';
import LoadingSpinner from './LoadingSpinner';

interface ImageData {
  filename: string;
  url?: string;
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

interface ImageMetadata {
  alt?: string;
  title?: string;
  isPrimary?: boolean;
}

interface ImageViewerModalProps {
  show: boolean;
  onHide: () => void;
  images: ImageData[];
  productName: string;
  productUrl: string;
  onSelectionChange: (selectedImages: string[], imageOrder: { [key: string]: number }) => void;
  onSaveConfiguration: (config: {
    selectedImages: string[];
    imageOrder: { [key: string]: number };
  }) => Promise<void>;
  onUploadImages: (files: File[], metadata: ImageMetadata[]) => Promise<void>;
  onDeleteImage: (filename: string) => Promise<void>;
  maxSelectable?: number;
  maxUploadSize?: number;
  allowedFormats?: string[];
}

const ImageViewerModal: React.FC<ImageViewerModalProps> = ({
  show,
  onHide,
  images,
  productName,
  productUrl,
  onSelectionChange,
  onSaveConfiguration,
  onUploadImages,
  onDeleteImage,
  maxSelectable = 10,
  maxUploadSize = 5,
  allowedFormats = ['jpg', 'jpeg', 'png', 'gif', 'webp']
}) => {
  const [selectedImages, setSelectedImages] = useState<Set<string>>(new Set());
  const [imageOrder, setImageOrder] = useState<{ [key: string]: number }>({});
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [filterStatus, setFilterStatus] = useState<'all' | 'selected' | 'unselected'>('all');
  const [sortBy, setSortBy] = useState<'filename' | 'size' | 'uploadedAt' | 'selectionOrder'>('selectionOrder');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [imageLoadErrors, setImageLoadErrors] = useState<Set<string>>(new Set());
  
  // Upload states
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [uploadMetadata, setUploadMetadata] = useState<ImageMetadata[]>([]);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);

  // Image preview states
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  // Generate image URL with proper error handling
  const getImageUrl = useCallback((image: ImageData): string => {
  // ถ้ามี URL ใช้ URL
  if (image.url) {
    return image.url;
  }
  
  // ถ้าไม่มี URL แต่มี filename ให้สร้าง URL
  if (image.filename) {
    const baseUrl = process.env.REACT_APP_API_URL || window.location.origin;
    
    // สำหรับรูปที่อัพโหลดเอง หรือรูปที่มี localPath ที่ชี้ไปยัง products/images
    if (image.uploadedManually || 
        image.filename.startsWith('manual_') || 
        image.filename.startsWith('upload_') ||
        (image.localPath && image.localPath.includes('products/images'))) {
      
      // ใช้ route สำหรับรูปใน products/images
      return `${baseUrl}/api/images/product/${image.filename}?t=${Date.now()}`;
    }
    
    // สำหรับรูปที่ scrape มา (ไม่ได้อัพโหลดเอง)
    return `${baseUrl}/api/images/product/${image.filename}?t=${Date.now()}`;
  }
  
  // fallback
  return '/placeholder-image.png';
}, []);

  // Initialize selected images from props
  useEffect(() => {
    if (images.length > 0) {
      const selected = new Set<string>();
      const order: { [key: string]: number } = {};
      
      images.forEach(img => {
        if (img.selected) {
          selected.add(img.filename);
          if (img.selectionOrder !== undefined && img.selectionOrder !== null) {
            order[img.filename] = img.selectionOrder;
          }
        }
      });
      
      setSelectedImages(selected);
      setImageOrder(order);
    }
  }, [images]);

  // Notify parent of selection changes
  useEffect(() => {
    onSelectionChange(Array.from(selectedImages), imageOrder);
  }, [selectedImages, imageOrder, onSelectionChange]);

  // Clear errors when modal opens
  useEffect(() => {
    if (show) {
      setError(null);
      setSuccess(null);
      setImageLoadErrors(new Set());
    }
  }, [show]);

  // Handles image loading errors
  const handleImageError = useCallback((filename: string) => {
    console.warn(`Failed to load image: ${filename}`);
    setImageLoadErrors(prev => {
      const newSet = new Set(prev);
      newSet.add(filename);
      return newSet;
    });
  }, []);

  // Saves the current selection configuration
  const handleSaveConfiguration = async () => {
    try {
      setLoading(true);
      setError(null);
      
      await onSaveConfiguration({
        selectedImages: Array.from(selectedImages),
        imageOrder: imageOrder
      });
      
      setSuccess('✅ บันทึกการตั้งค่าเรียบร้อย!');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: any) {
      setError(err.message || 'เกิดข้อผิดพลาดในการบันทึก');
    } finally {
      setLoading(false);
    }
  };

  // Handles image selection toggle
  const handleImageSelect = (filename: string) => {
    setSelectedImages(prev => {
      const newSet = new Set(prev);
      
      if (newSet.has(filename)) {
        // Remove from selection
        newSet.delete(filename);
        setImageOrder(prevOrder => {
          const newOrder = { ...prevOrder };
          delete newOrder[filename];
          
          // Reorder remaining selections
          const remainingSelected = Array.from(newSet);
          remainingSelected.forEach((fname, index) => {
            newOrder[fname] = index + 1;
          });
          
          return newOrder;
        });
      } else {
        // Add to selection (check max limit)
        if (newSet.size >= maxSelectable) {
          setError(`⚠️ สามารถเลือกได้สูงสุด ${maxSelectable} รูป`);
          setTimeout(() => setError(null), 3000);
          return prev;
        }
        
        newSet.add(filename);
        setImageOrder(prevOrder => ({
          ...prevOrder,
          [filename]: newSet.size
        }));
      }
      
      return newSet;
    });
  };

  // Handles select all/none
  const handleSelectAll = () => {
    if (selectedImages.size === filteredImages.length) {
      // Deselect all
      setSelectedImages(new Set());
      setImageOrder({});
    } else {
      // Select all (up to max limit)
      const imagesToSelect = filteredImages.slice(0, maxSelectable);
      const newSelected = new Set(imagesToSelect.map(img => img.filename));
      const newOrder: { [key: string]: number } = {};
      
      imagesToSelect.forEach((img, index) => {
        newOrder[img.filename] = index + 1;
      });
      
      setSelectedImages(newSelected);
      setImageOrder(newOrder);
    }
  };

  // Reset to first 3 images
  const handleResetToFirst3 = () => {
    const first3 = images.slice(0, Math.min(3, images.length));
    const newSelected = new Set(first3.map(img => img.filename));
    const newOrder: { [key: string]: number } = {};
    
    first3.forEach((img, index) => {
      newOrder[img.filename] = index + 1;
    });
    
    setSelectedImages(newSelected);
    setImageOrder(newOrder);
  };

  // Handles image deletion
  const handleDeleteImage = async (filename: string) => {
    if (!window.confirm(`🗑️ คุณแน่ใจหรือไม่ว่าต้องการลบรูปภาพ "${filename}"?\n\nการดำเนินการนี้ไม่สามารถย้อนกลับได้`)) {
      return;
    }

    try {
      setLoading(true);
      setError(null);
      
      await onDeleteImage(filename);
      
      // Remove from local state
      setSelectedImages(prev => {
        const newSet = new Set(prev);
        newSet.delete(filename);
        return newSet;
      });
      
      setImageOrder(prev => {
        const newOrder = { ...prev };
        delete newOrder[filename];
        return newOrder;
      });
      
      setSuccess('🗑️ ลบรูปภาพเรียบร้อย!');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: any) {
      setError(`❌ เกิดข้อผิดพลาดในการลบรูปภาพ: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Handles file upload
  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || []);
    
    if (files.length === 0) return;
    
    // Validate files
    const validFiles: File[] = [];
    const errors: string[] = [];
    
    files.forEach(file => {
      // Check file size
      if (file.size > maxUploadSize * 1024 * 1024) {
        errors.push(`📁 ${file.name}: ขนาดไฟล์เกิน ${maxUploadSize}MB`);
        return;
      }
      
      // Check file type
      const extension = file.name.split('.').pop()?.toLowerCase();
      if (!extension || !allowedFormats.includes(extension)) {
        errors.push(`📄 ${file.name}: รูปแบบไฟล์ไม่ถูกต้อง (รองรับ: ${allowedFormats.join(', ')})`);
        return;
      }
      
      validFiles.push(file);
    });
    
    if (errors.length > 0) {
      setError(errors.join('\n'));
      return;
    }
    
    if (validFiles.length === 0) {
      setError('❌ ไม่พบไฟล์ที่ถูกต้อง');
      return;
    }
    
    setUploadFiles(validFiles);
    setUploadMetadata(validFiles.map(file => ({ 
      alt: `รูปภาพ ${file.name}`, 
      title: `รูปภาพสินค้า ${productName}`, 
      isPrimary: false 
    })));
    setShowUploadForm(true);
    
    // Reset file input
    event.target.value = '';
  };

  // Handles upload submission
  const handleUploadSubmit = async () => {
    try {
      setIsUploading(true);
      setError(null);
      setUploadProgress(0);
      
      // Simulate progress
      const progressInterval = setInterval(() => {
        setUploadProgress(prev => {
          if (prev >= 90) {
            clearInterval(progressInterval);
            return prev;
          }
          return prev + 10;
        });
      }, 200);
      
      await onUploadImages(uploadFiles, uploadMetadata);
      
      clearInterval(progressInterval);
      setUploadProgress(100);
      
      setTimeout(() => {
        setShowUploadForm(false);
        setUploadFiles([]);
        setUploadMetadata([]);
        setUploadProgress(0);
        setSuccess('📤 อัปโหลดรูปภาพเรียบร้อย!');
        setTimeout(() => setSuccess(null), 3000);
      }, 500);
      
    } catch (err: any) {
      setError(`❌ เกิดข้อผิดพลาดในการอัปโหลด: ${err.message}`);
    } finally {
      setIsUploading(false);
    }
  };

  // Filter and sort images
  const filteredImages = images
    .filter(img => {
      if (filterStatus === 'selected') return selectedImages.has(img.filename);
      if (filterStatus === 'unselected') return !selectedImages.has(img.filename);
      return true;
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'size':
          return (b.size || 0) - (a.size || 0);
        case 'uploadedAt':
          return new Date(b.uploadedAt || 0).getTime() - new Date(a.uploadedAt || 0).getTime();
        case 'selectionOrder':
          const aOrder = imageOrder[a.filename] || 999;
          const bOrder = imageOrder[b.filename] || 999;
          return aOrder - bOrder;
        default:
          return a.filename.localeCompare(b.filename);
      }
    });

  // Format file size
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Get selection order display
  const getSelectionOrder = (filename: string): number | null => {
    return imageOrder[filename] || null;
  };

  return (
    <>
      <Modal show={show} onHide={onHide} size="xl" fullscreen="lg-down" scrollable>
        <Modal.Header closeButton className="bg-light">
          <Modal.Title className="d-flex align-items-center">
            <div className="me-3">
              <div className="bg-primary bg-opacity-10 p-2 rounded-circle">
                <i className="fas fa-images text-primary"></i>
              </div>
            </div>
            <div>
              <h5 className="mb-0">จัดการรูปภาพสินค้า</h5>
              <small className="text-muted">เลือกและจัดลำดับรูปภาพที่ต้องการส่ง</small>
            </div>
          </Modal.Title>
        </Modal.Header>
        
        <Modal.Body className="p-0">
          {/* Product Info Header */}
          <div className="bg-gradient-primary text-white p-4">
            <div className="d-flex justify-content-between align-items-start">
              <div className="flex-grow-1">
                <h5 className="mb-2 text-white">{productName}</h5>
                <p className="mb-0 opacity-75 small">
                  <i className="fas fa-link me-1"></i>
                  {productUrl}
                </p>
              </div>
              <div className="text-end">
                <div className="mb-2">
                  <Badge bg="light" text="dark" className="me-2 px-3 py-2">
                    <i className="fas fa-images me-1"></i>
                    รูปทั้งหมด: {images.length}
                  </Badge>
                </div>
                <div>
                  <Badge 
                    bg={selectedImages.size > 0 ? "success" : "secondary"} 
                    className="px-3 py-2"
                  >
                    <i className="fas fa-check-circle me-1"></i>
                    เลือกแล้ว: {selectedImages.size}/{maxSelectable}
                  </Badge>
                </div>
              </div>
            </div>
          </div>

          <div className="p-4">
            {/* Alert Messages */}
            {error && (
              <Alert variant="danger" dismissible onClose={() => setError(null)} className="mb-4">
                <div className="d-flex align-items-start">
                  <i className="fas fa-exclamation-triangle me-2 mt-1"></i>
                  <div>
                    <pre style={{ whiteSpace: 'pre-wrap', margin: 0, fontFamily: 'inherit' }}>{error}</pre>
                  </div>
                </div>
              </Alert>
            )}

            {success && (
              <Alert variant="success" dismissible onClose={() => setSuccess(null)} className="mb-4">
                <div className="d-flex align-items-center">
                  <i className="fas fa-check-circle me-2"></i>
                  {success}
                </div>
              </Alert>
            )}

            {/* Enhanced Controls */}
            <Card className="mb-4 border-0 shadow-sm">
              <Card.Body className="py-3">
                <Row className="align-items-center g-3">
                  <Col lg={2} md={3}>
                    <Form.Group>
                      <Form.Label className="small fw-bold text-muted mb-1">
                        <i className="fas fa-eye me-1"></i>แสดงผล
                      </Form.Label>
                      <ButtonGroup className="d-flex">
                        <Button
                          variant={viewMode === 'grid' ? 'primary' : 'outline-primary'}
                          size="sm"
                          onClick={() => setViewMode('grid')}
                          className="flex-fill"
                        >
                          <i className="fas fa-th me-1"></i>Grid
                        </Button>
                        <Button
                          variant={viewMode === 'list' ? 'primary' : 'outline-primary'}
                          size="sm"
                          onClick={() => setViewMode('list')}
                          className="flex-fill"
                        >
                          <i className="fas fa-list me-1"></i>List
                        </Button>
                      </ButtonGroup>
                    </Form.Group>
                  </Col>
                  
                  <Col lg={2} md={3}>
                    <Form.Group>
                      <Form.Label className="small fw-bold text-muted mb-1">
                        <i className="fas fa-filter me-1"></i>กรอง
                      </Form.Label>
                      <Form.Select 
                        size="sm"
                        value={filterStatus} 
                        onChange={(e) => setFilterStatus(e.target.value as any)}
                      >
                        <option value="all">ทั้งหมด ({images.length})</option>
                        <option value="selected">เลือกแล้ว ({selectedImages.size})</option>
                        <option value="unselected">ยังไม่เลือก ({images.length - selectedImages.size})</option>
                      </Form.Select>
                    </Form.Group>
                  </Col>
                  
                  <Col lg={2} md={3}>
                    <Form.Group>
                      <Form.Label className="small fw-bold text-muted mb-1">
                        <i className="fas fa-sort me-1"></i>เรียงตาม
                      </Form.Label>
                      <Form.Select 
                        size="sm"
                        value={sortBy} 
                        onChange={(e) => setSortBy(e.target.value as any)}
                      >
                        <option value="selectionOrder">ลำดับการเลือก</option>
                        <option value="filename">ชื่อไฟล์</option>
                        <option value="size">ขนาดไฟล์</option>
                        <option value="uploadedAt">วันที่อัปโหลด</option>
                      </Form.Select>
                    </Form.Group>
                  </Col>
                  
                  <Col lg={6} md={3}>
                    <Form.Label className="small fw-bold text-muted mb-1">
                      <i className="fas fa-tools me-1"></i>การจัดการ
                    </Form.Label>
                    <div className="d-flex gap-2 flex-wrap">
                      <OverlayTrigger
                        placement="top"
                        overlay={<Tooltip>เลือก/ยกเลิกทั้งหมด</Tooltip>}
                      >
                        <Button
                          variant="outline-primary"
                          size="sm"
                          onClick={handleSelectAll}
                        >
                          <i className="fas fa-check-double me-1"></i>
                          {selectedImages.size === filteredImages.length && filteredImages.length > 0 ? 
                            'ยกเลิกทั้งหมด' : 'เลือกทั้งหมด'
                          }
                        </Button>
                      </OverlayTrigger>
                      
                      <OverlayTrigger
                        placement="top"
                        overlay={<Tooltip>เลือก 3 รูปแรก</Tooltip>}
                      >
                        <Button
                          variant="outline-info"
                          size="sm"
                          onClick={handleResetToFirst3}
                        >
                          <i className="fas fa-list-ol me-1"></i>
                          3 รูปแรก
                        </Button>
                      </OverlayTrigger>
                      
                      <Form.Control
                        type="file"
                        multiple
                        accept={allowedFormats.map(f => `.${f}`).join(',')}
                        onChange={handleFileUpload}
                        style={{ display: 'none' }}
                        id="image-upload"
                      />
                      <OverlayTrigger
                        placement="top"
                        overlay={<Tooltip>อัปโหลดรูปภาพใหม่</Tooltip>}
                      >
                        <Button
                          variant="success"
                          size="sm"
                          onClick={() => document.getElementById('image-upload')?.click()}
                        >
                          <i className="fas fa-upload me-1"></i>
                          อัปโหลด
                        </Button>
                      </OverlayTrigger>
                    </div>
                  </Col>
                </Row>
              </Card.Body>
            </Card>

            {/* Images Display */}
            <Card className="border-0 shadow-sm">
              <Card.Body className="p-3">
                {filteredImages.length === 0 ? (
                  <div className="text-center py-5">
                    <div className="mb-4">
                      <div className="bg-light rounded-circle d-inline-flex align-items-center justify-content-center" style={{ width: '80px', height: '80px' }}>
                        <i className="fas fa-images fa-2x text-muted"></i>
                      </div>
                    </div>
                    <h5 className="text-muted mb-2">
                      {images.length === 0 ? '🖼️ ไม่มีรูปภาพ' : '🔍 ไม่พบรูปภาพที่ตรงกับการกรอง'}
                    </h5>
                    <p className="text-muted mb-4">
                      {images.length === 0 ? 
                        'อัปโหลดรูปภาพเพื่อเริ่มใช้งาน' : 
                        'ลองเปลี่ยนตัวกรองหรือค้นหาใหม่'
                      }
                    </p>
                    {images.length === 0 && (
                      <Button
                        variant="primary"
                        onClick={() => document.getElementById('image-upload')?.click()}
                      >
                        <i className="fas fa-upload me-2"></i>
                        อัปโหลดรูปภาพแรก
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className={viewMode === 'grid' ? 'row g-3' : ''}>
                    {filteredImages.map((image, index) => {
                      const isSelected = selectedImages.has(image.filename);
                      const selectionOrder = getSelectionOrder(image.filename);
                      const hasError = imageLoadErrors.has(image.filename);
                      const imageUrl = getImageUrl(image);
                      
                      if (viewMode === 'list') {
                        return (
                          <div key={image.filename} className={`border-bottom py-3 ${isSelected ? 'bg-success bg-opacity-10' : ''}`}>
                            <Row className="align-items-center">
                              <Col md={2}>
                                <div className="position-relative">
                                  {!hasError ? (
                                    <img
                                      src={imageUrl}
                                      alt={image.alt || image.filename}
                                      className="img-fluid rounded shadow-sm"
                                      style={{ height: '80px', width: '80px', objectFit: 'cover' }}
                                      onError={() => handleImageError(image.filename)}
                                      onClick={() => setPreviewImage(imageUrl)}
                                      role="button"
                                    />
                                  ) : (
                                    <div 
                                      className="d-flex align-items-center justify-content-center bg-light rounded shadow-sm border"
                                      style={{ height: '80px', width: '80px' }}
                                    >
                                      <div className="text-center">
                                        <i className="fas fa-exclamation-triangle text-warning"></i>
                                        <div className="small text-muted">Error</div>
                                      </div>
                                    </div>
                                  )}
                                  {isSelected && selectionOrder && (
                                    <Badge 
                                      bg="primary" 
                                      className="position-absolute top-0 start-0 rounded-circle"
                                      style={{ transform: 'translate(-25%, -25%)', minWidth: '24px', height: '24px' }}
                                    >
                                      {selectionOrder}
                                    </Badge>
                                  )}
                                </div>
                              </Col>
                              <Col md={4}>
                                <div>
                                  <h6 className="mb-1 fw-bold">{image.filename}</h6>
                                  <div className="small text-muted">
                                    {image.size && (
                                      <span className="me-3">
                                        <i className="fas fa-weight-hanging me-1"></i>
                                        {formatFileSize(image.size)}
                                      </span>
                                    )}
                                    {image.uploadedAt && (
                                      <span>
                                        <i className="fas fa-calendar me-1"></i>
                                        {new Date(image.uploadedAt).toLocaleDateString('th-TH', {
                                          year: 'numeric',
                                          month: 'short',
                                          day: 'numeric'
                                        })}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </Col>
                              <Col md={3}>
                                <div className="d-flex gap-1 flex-wrap">
                                  {image.isPrimary && (
                                    <Badge bg="warning" text="dark">
                                      <i className="fas fa-star me-1"></i>หลัก
                                    </Badge>
                                  )}
                                  {image.uploadedManually && (
                                    <Badge bg="info">
                                      <i className="fas fa-upload me-1"></i>อัปโหลด
                                    </Badge>
                                  )}
                                  {isSelected && (
                                    <Badge bg="success">
                                      <i className="fas fa-check me-1"></i>เลือกแล้ว
                                    </Badge>
                                  )}
                                </div>
                              </Col>
                              <Col md={3}>
                                <div className="d-flex gap-1 justify-content-end">
                                  <Button
                                    variant={isSelected ? "success" : "outline-primary"}
                                    size="sm"
                                    onClick={() => handleImageSelect(image.filename)}
                                  >
                                    {isSelected ? (
                                      <>
                                        <i className="fas fa-check me-1"></i>
                                        เลือกแล้ว
                                      </>
                                    ) : (
                                      <>
                                        <i className="fas fa-plus me-1"></i>
                                        เลือก
                                      </>
                                    )}
                                  </Button>
                                  <Dropdown>
                                    <Dropdown.Toggle variant="outline-secondary" size="sm">
                                      <i className="fas fa-ellipsis-v"></i>
                                    </Dropdown.Toggle>
                                    <Dropdown.Menu>
                                      <Dropdown.Item 
                                        onClick={() => setPreviewImage(imageUrl)}
                                      >
                                        <i className="fas fa-eye me-2"></i>
                                        ดูเต็มจอ
                                      </Dropdown.Item>
                                      <Dropdown.Item 
                                        onClick={() => window.open(imageUrl, '_blank')}
                                      >
                                        <i className="fas fa-external-link-alt me-2"></i>
                                        เปิดในแท็บใหม่
                                      </Dropdown.Item>
                                      <Dropdown.Divider />
                                      <Dropdown.Item 
                                        className="text-danger"
                                        onClick={() => handleDeleteImage(image.filename)}
                                      >
                                        <i className="fas fa-trash me-2"></i>
                                       ลบรูปภาพ
                                     </Dropdown.Item>
                                   </Dropdown.Menu>
                                 </Dropdown>
                               </div>
                             </Col>
                           </Row>
                         </div>
                       );
                     }
                     
                     // Grid view
                     return (
                       <Col key={image.filename} xl={2} lg={3} md={4} sm={6} xs={6}>
                         <Card className={`h-100 shadow-sm border-0 ${isSelected ? 'border-2 border-success' : ''} position-relative`}>
                           <div className="position-relative overflow-hidden" style={{ height: '200px' }}>
                             {!hasError ? (
                               <Card.Img
                                 variant="top"
                                 src={imageUrl}
                                 alt={image.alt || image.filename}
                                 className="h-100 w-100"
                                 style={{ objectFit: 'cover', cursor: 'pointer', transition: 'transform 0.2s' }}
                                 onError={() => handleImageError(image.filename)}
                                 onClick={() => setPreviewImage(imageUrl)}
                                 onMouseEnter={(e) => {
                                   e.currentTarget.style.transform = 'scale(1.05)';
                                 }}
                                 onMouseLeave={(e) => {
                                   e.currentTarget.style.transform = 'scale(1)';
                                 }}
                               />
                             ) : (
                               <div 
                                 className="d-flex align-items-center justify-content-center bg-light h-100"
                               >
                                 <div className="text-center p-3">
                                   <i className="fas fa-exclamation-triangle fa-2x text-warning mb-2"></i>
                                   <div className="small text-muted">โหลดรูปไม่ได้</div>
                                   <div className="small text-muted">{image.filename}</div>
                                 </div>
                               </div>
                             )}
                             
                             {/* Selection overlay */}
                             {isSelected && (
                               <div 
                                 className="position-absolute top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center"
                                 style={{ 
                                   backgroundColor: 'rgba(25, 135, 84, 0.3)',
                                   backdropFilter: 'blur(1px)'
                                 }}
                               >
                                 <div className="text-center">
                                   <Badge bg="success" className="fs-3 px-3 py-2 rounded-circle shadow">
                                     {selectionOrder}
                                   </Badge>
                                   <div className="text-white fw-bold mt-2 small">เลือกแล้ว</div>
                                 </div>
                               </div>
                             )}
                             
                             {/* Status badges */}
                             <div className="position-absolute top-0 end-0 p-2">
                               <div className="d-flex flex-column gap-1">
                                 {image.isPrimary && (
                                   <Badge bg="warning" text="dark" className="small">
                                     <i className="fas fa-star me-1"></i>หลัก
                                   </Badge>
                                 )}
                                 {image.uploadedManually && (
                                   <Badge bg="info" className="small">
                                     <i className="fas fa-upload me-1"></i>Upload
                                   </Badge>
                                 )}
                               </div>
                             </div>

                             {/* Hover overlay */}
                             <div className="position-absolute bottom-0 start-0 w-100 bg-dark bg-opacity-75 text-white p-2 opacity-0 hover-overlay" style={{ transition: 'opacity 0.2s' }}>
                               <div className="small">
                                 <div className="fw-bold">{image.filename.length > 20 ? `${image.filename.substring(0, 20)}...` : image.filename}</div>
                                 {image.size && <div>{formatFileSize(image.size)}</div>}
                               </div>
                             </div>
                           </div>
                           
                           <Card.Body className="p-3">
                             <div className="d-flex align-items-center justify-content-between mb-2">
                               <Card.Title className="small mb-0 fw-bold text-truncate" title={image.filename}>
                                 {image.filename.length > 15 ? 
                                   `${image.filename.substring(0, 15)}...` : 
                                   image.filename
                                 }
                               </Card.Title>
                               {image.size && (
                                 <Badge bg="light" text="dark" className="small">
                                   {formatFileSize(image.size)}
                                 </Badge>
                               )}
                             </div>
                             
                             <div className="d-flex gap-1">
                               <Button
                                 variant={isSelected ? "success" : "outline-primary"}
                                 size="sm"
                                 className="flex-grow-1"
                                 onClick={() => handleImageSelect(image.filename)}
                               >
                                 {isSelected ? (
                                   <>
                                     <i className="fas fa-check me-1"></i>
                                     เลือกแล้ว
                                   </>
                                 ) : (
                                   <>
                                     <i className="fas fa-plus me-1"></i>
                                     เลือก
                                   </>
                                 )}
                               </Button>
                               <Dropdown>
                                 <Dropdown.Toggle variant="outline-secondary" size="sm" className="px-2">
                                   <i className="fas fa-ellipsis-v"></i>
                                 </Dropdown.Toggle>
                                 <Dropdown.Menu>
                                   <Dropdown.Item 
                                     onClick={() => setPreviewImage(imageUrl)}
                                   >
                                     <i className="fas fa-eye me-2"></i>
                                     ดูเต็มจอ
                                   </Dropdown.Item>
                                   <Dropdown.Item 
                                     onClick={() => window.open(imageUrl, '_blank')}
                                   >
                                     <i className="fas fa-external-link-alt me-2"></i>
                                     เปิดในแท็บใหม่
                                   </Dropdown.Item>
                                   <Dropdown.Divider />
                                   <Dropdown.Item 
                                     className="text-danger"
                                     onClick={() => handleDeleteImage(image.filename)}
                                   >
                                     <i className="fas fa-trash me-2"></i>
                                     ลบ
                                   </Dropdown.Item>
                                 </Dropdown.Menu>
                               </Dropdown>
                             </div>
                           </Card.Body>
                         </Card>
                       </Col>
                     );
                   })}
                 </div>
               )}
             </Card.Body>
           </Card>
         </div>
       </Modal.Body>
       
       <Modal.Footer className="bg-light">
         <div className="d-flex w-100 justify-content-between align-items-center">
           <div className="d-flex align-items-center gap-3">
             <div>
               <div className="small text-muted">
                 📊 เลือก <strong>{selectedImages.size}</strong> จาก <strong>{images.length}</strong> รูป
                 {maxSelectable && ` (สูงสุด ${maxSelectable} รูป)`}
               </div>
               {selectedImages.size > 0 && (
                 <div className="small text-success">
                   <i className="fas fa-check-circle me-1"></i>
                   พร้อมส่งรูปภาพ {selectedImages.size} รูป
                 </div>
               )}
             </div>
           </div>
           
           <div className="d-flex gap-2">
             <Button variant="light" onClick={onHide} disabled={loading}>
               <i className="fas fa-times me-2"></i>
               ปิด
             </Button>
             <Button 
               variant="primary" 
               onClick={handleSaveConfiguration}
               disabled={loading || selectedImages.size === 0}
               size="lg"
             >
               {loading ? (
                 <>
                   <LoadingSpinner size="sm" />
                   <span className="ms-2">กำลังบันทึก...</span>
                 </>
               ) : (
                 <>
                   <i className="fas fa-save me-2"></i>
                   บันทึกการตั้งค่า ({selectedImages.size} รูป)
                 </>
               )}
             </Button>
           </div>
         </div>
       </Modal.Footer>
     </Modal>

     {/* Upload Form Modal */}
     <Modal show={showUploadForm} onHide={() => !isUploading && setShowUploadForm(false)} size="lg" centered>
       <Modal.Header closeButton={!isUploading} className="bg-success text-white">
         <Modal.Title>
           <i className="fas fa-upload me-2"></i>
           อัปโหลดรูปภาพใหม่
         </Modal.Title>
       </Modal.Header>
       <Modal.Body>
         {isUploading && (
           <div className="mb-4">
             <div className="d-flex justify-content-between mb-2">
               <span className="fw-bold">
                 <i className="fas fa-cloud-upload-alt me-2 text-primary"></i>
                 กำลังอัปโหลด...
               </span>
               <span className="fw-bold text-primary">{uploadProgress}%</span>
             </div>
             <ProgressBar 
               now={uploadProgress} 
               variant="success"
               animated
               style={{ height: '8px' }}
             />
             <div className="text-center mt-2">
               <small className="text-muted">กรุณารอสักครู่...</small>
             </div>
           </div>
         )}
         
         <div className="mb-3">
           <div className="d-flex align-items-center justify-content-between mb-3">
             <h6 className="mb-0">
               <i className="fas fa-file-image me-2 text-primary"></i>
               ไฟล์ที่จะอัปโหลด ({uploadFiles.length} ไฟล์)
             </h6>
             <Badge bg="info">
               รวม {uploadFiles.reduce((sum, file) => sum + file.size, 0) > 0 ? 
                 formatFileSize(uploadFiles.reduce((sum, file) => sum + file.size, 0)) : '0 B'
               }
             </Badge>
           </div>
           
           <div className="border rounded p-3 bg-light">
             {uploadFiles.map((file, index) => (
               <div key={index} className="border bg-white rounded p-3 mb-3 last-child-no-margin">
                 <div className="row align-items-center">
                   <div className="col-md-4">
                     <div className="d-flex align-items-center">
                       <div className="me-3">
                         <div className="bg-primary bg-opacity-10 p-2 rounded-circle">
                           <i className="fas fa-image text-primary"></i>
                         </div>
                       </div>
                       <div>
                         <div className="fw-bold small">{file.name}</div>
                         <small className="text-muted">
                           <i className="fas fa-weight-hanging me-1"></i>
                           {formatFileSize(file.size)}
                         </small>
                       </div>
                     </div>
                   </div>
                   <div className="col-md-8">
                     <Row className="g-2">
                       <Col md={6}>
                         <Form.Group>
                           <Form.Label className="small fw-bold">ข้อความ Alt</Form.Label>
                           <Form.Control
                             size="sm"
                             value={uploadMetadata[index]?.alt || ''}
                             onChange={(e) => {
                               const newMetadata = [...uploadMetadata];
                               newMetadata[index] = { ...newMetadata[index], alt: e.target.value };
                               setUploadMetadata(newMetadata);
                             }}
                             placeholder="คำอธิบายรูปภาพ"
                             disabled={isUploading}
                           />
                         </Form.Group>
                       </Col>
                       <Col md={6}>
                         <Form.Group>
                           <Form.Label className="small fw-bold">Title</Form.Label>
                           <Form.Control
                             size="sm"
                             value={uploadMetadata[index]?.title || ''}
                             onChange={(e) => {
                               const newMetadata = [...uploadMetadata];
                               newMetadata[index] = { ...newMetadata[index], title: e.target.value };
                               setUploadMetadata(newMetadata);
                             }}
                             placeholder="หัวข้อรูปภาพ"
                             disabled={isUploading}
                           />
                         </Form.Group>
                       </Col>
                     </Row>
                     <div className="mt-2">
                       <Form.Check
                         type="checkbox"
                         label="🌟 กำหนดเป็นรูปภาพหลัก"
                         checked={uploadMetadata[index]?.isPrimary || false}
                         onChange={(e) => {
                           const newMetadata = [...uploadMetadata];
                           // Only one can be primary
                           newMetadata.forEach((meta, i) => {
                             meta.isPrimary = i === index ? e.target.checked : false;
                           });
                           setUploadMetadata(newMetadata);
                         }}
                         disabled={isUploading}
                         className="small"
                       />
                     </div>
                   </div>
                 </div>
               </div>
             ))}
           </div>
         </div>

         <Alert variant="info" className="small">
           <i className="fas fa-info-circle me-2"></i>
           <strong>ข้อมูลการอัปโหลด:</strong>
           <ul className="mb-0 mt-1">
             <li>ขนาดไฟล์สูงสุด: {maxUploadSize}MB ต่อไฟล์</li>
             <li>รูปแบบที่รองรับ: {allowedFormats.join(', ').toUpperCase()}</li>
             <li>รูปภาพจะถูกเพิ่มเข้าในรายการและสามารถเลือกใช้งานได้ทันที</li>
           </ul>
         </Alert>
       </Modal.Body>
       <Modal.Footer>
         <Button 
           variant="light" 
           onClick={() => setShowUploadForm(false)}
           disabled={isUploading}
         >
           <i className="fas fa-times me-2"></i>
           ยกเลิก
         </Button>
         <Button 
           variant="success" 
           onClick={handleUploadSubmit}
           disabled={isUploading}
           size="lg"
         >
           {isUploading ? (
             <>
               <Spinner size="sm" className="me-2" />
               กำลังอัปโหลด...
             </>
           ) : (
             <>
               <i className="fas fa-cloud-upload-alt me-2"></i>
               เริ่มอัปโหลด ({uploadFiles.length} ไฟล์)
             </>
           )}
         </Button>
       </Modal.Footer>
     </Modal>

     {/* Image Preview Modal */}
     <Modal 
       show={!!previewImage} 
       onHide={() => setPreviewImage(null)} 
       size="xl" 
       centered
       className="image-preview-modal"
     >
       <Modal.Header closeButton className="border-0">
         <Modal.Title>
           <i className="fas fa-search-plus me-2"></i>
           ดูรูปภาพ
         </Modal.Title>
       </Modal.Header>
       <Modal.Body className="text-center p-1">
         {previewImage && (
           <img
             src={previewImage}
             alt="Preview"
             className="img-fluid rounded shadow"
             style={{ maxHeight: '80vh', maxWidth: '100%' }}
           />
         )}
       </Modal.Body>
       <Modal.Footer className="border-0 justify-content-center">
         <Button variant="outline-secondary" onClick={() => setPreviewImage(null)}>
           <i className="fas fa-times me-2"></i>
           ปิด
         </Button>
         {previewImage && (
           <Button 
             variant="primary" 
             onClick={() => window.open(previewImage, '_blank')}
           >
             <i className="fas fa-external-link-alt me-2"></i>
             เปิดในแท็บใหม่
           </Button>
         )}
       </Modal.Footer>
     </Modal>

     {/* Custom CSS for hover effects */}
      <style>{`
       .hover-overlay {
         transition: opacity 0.2s ease-in-out;
       }
       
       .card:hover .hover-overlay {
         opacity: 1 !important;
       }
       
       .bg-gradient-primary {
         background: linear-gradient(135deg, #0d6efd 0%, #0dcaf0 100%);
       }
       
       .last-child-no-margin > *:last-child {
         margin-bottom: 0 !important;
       }
       
       .image-preview-modal .modal-content {
         background: rgba(0, 0, 0, 0.9);
       }
       
       .image-preview-modal .modal-header,
       .image-preview-modal .modal-footer {
         background: transparent;
         color: white;
       }
       
       .image-preview-modal .btn-close {
         filter: invert(1);
       }
     `}</style>
   </>
 );
};

export default ImageViewerModal;