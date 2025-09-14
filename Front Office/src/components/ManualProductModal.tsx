import React, { useState, useEffect } from 'react';
import { Modal, Form, Button, Row, Col, Badge, Alert, Card } from 'react-bootstrap';
import { productApi } from '../services/dataManagementApi';
import LoadingSpinner from './LoadingSpinner';

interface ManualProductData {
  id?: string;
  product_name: string;
  sku?: string;
  category?: string;
  status: 'active' | 'inactive' | 'draft';
  price?: string;
  stock_quantity?: number;
  url?: string;
  short_description?: string;
  tags: string[];
  details: Record<string, string>;
}

interface DetailRow {
  key: string;
  value: string;
  id: string;
}

interface ManualProductModalProps {
  show: boolean;
  onHide: () => void;
  productData?: ManualProductData | null;
  onSave: (data: ManualProductData) => void;
  categories?: string[];
}

const ManualProductModal: React.FC<ManualProductModalProps> = ({
  show,
  onHide,
  productData,
  onSave,
  categories = []
}) => {
  const [formData, setFormData] = useState<ManualProductData>({
    product_name: '',
    sku: '',
    category: '',
    status: 'active',
    price: '',
    stock_quantity: undefined,
    url: '',
    short_description: '',
    tags: [],
    details: {}
  });

  const [detailRows, setDetailRows] = useState<DetailRow[]>([
    { key: '', value: '', id: Date.now().toString() }
  ]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tagInput, setTagInput] = useState('');

  const isEditMode = !!productData;

  // Reset form when modal opens/closes
  useEffect(() => {
    if (show && productData) {
      // Edit mode - populate form
      setFormData({
        ...productData,
        tags: productData.tags || [],
        details: productData.details || {}
      });
      setTagInput((productData.tags || []).join(', '));
      
      // Populate detail rows
      const details = productData.details || {};
      const rows = Object.entries(details).map(([key, value], index) => ({
        key,
        value,
        id: (Date.now() + index).toString()
      }));
      
      if (rows.length === 0) {
        rows.push({ key: '', value: '', id: Date.now().toString() });
      }
      
      setDetailRows(rows);
    } else if (show) {
      // Create mode - reset form
      setFormData({
        product_name: '',
        sku: '',
        category: '',
        status: 'active',
        price: '',
        stock_quantity: undefined,
        url: '',
        short_description: '',
        tags: [],
        details: {}
      });
      setDetailRows([{ key: '', value: '', id: Date.now().toString() }]);
      setTagInput('');
    }
    
    setError(null);
  }, [show, productData]);

  const handleInputChange = (field: keyof ManualProductData, value: any) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleTagsChange = (value: string) => {
    setTagInput(value);
    const tags = value.split(',').map(tag => tag.trim()).filter(tag => tag.length > 0);
    handleInputChange('tags', tags);
  };

  const addDetailRow = () => {
    setDetailRows(prev => [
      ...prev,
      { key: '', value: '', id: Date.now().toString() }
    ]);
  };

  const removeDetailRow = (id: string) => {
    if (detailRows.length > 1) {
      setDetailRows(prev => prev.filter(row => row.id !== id));
    } else {
      // Reset the last row instead of removing it
      setDetailRows([{ key: '', value: '', id: Date.now().toString() }]);
    }
  };

  const updateDetailRow = (id: string, field: 'key' | 'value', value: string) => {
    setDetailRows(prev => prev.map(row => 
      row.id === id ? { ...row, [field]: value } : row
    ));
  };

  const collectDetailsData = (): Record<string, string> => {
    const details: Record<string, string> = {};
    detailRows.forEach(row => {
      if (row.key.trim() && row.value.trim()) {
        details[row.key.trim()] = row.value.trim();
      }
    });
    return details;
  };

  const validateForm = (): boolean => {
    if (!formData.product_name.trim()) {
      setError('กรุณากรอกชื่อสินค้า');
      return false;
    }

    if (formData.price && isNaN(parseFloat(formData.price))) {
      setError('ราคาต้องเป็นตัวเลข');
      return false;
    }

    if (formData.stock_quantity !== undefined && formData.stock_quantity < 0) {
      setError('จำนวนสต็อกต้องไม่ติดลบ');
      return false;
    }

    if (formData.url && !isValidUrl(formData.url)) {
      setError('URL ไม่ถูกต้อง');
      return false;
    }

    return true;
  };

  const isValidUrl = (url: string): boolean => {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const finalData: ManualProductData = {
        ...formData,
        details: collectDetailsData(),
        stock_quantity: formData.stock_quantity || undefined,
        price: formData.price || undefined
      };

      await onSave(finalData);
    } catch (error: any) {
      setError(error.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล');
    } finally {
      setLoading(false);
    }
  };

  const renderDetailRows = () => {
    return detailRows.map((row) => (
      <Row key={row.id} className="mb-2">
        <Col md={4}>
          <Form.Control
            type="text"
            placeholder="หัวข้อ (เช่น วัสดุ)"
            value={row.key}
            onChange={(e) => updateDetailRow(row.id, 'key', e.target.value)}
          />
        </Col>
        <Col md={6}>
          <Form.Control
            type="text"
            placeholder="รายละเอียด (เช่น กระดาษ)"
            value={row.value}
            onChange={(e) => updateDetailRow(row.id, 'value', e.target.value)}
          />
        </Col>
        <Col md={2}>
          <Button
            variant="outline-danger"
            size="sm"
            onClick={() => removeDetailRow(row.id)}
            style={{ width: '100%' }}
          >
            <i className="fas fa-trash"></i>
          </Button>
        </Col>
      </Row>
    ));
  };

  return (
    <Modal show={show} onHide={onHide} size="lg" centered>
      <Modal.Header closeButton>
        <Modal.Title>
          <i className="fas fa-plus-circle me-2"></i>
          {isEditMode ? 'แก้ไขสินค้าที่สร้างเอง' : 'เพิ่มสินค้าใหม่'}
        </Modal.Title>
      </Modal.Header>
      
      <Form onSubmit={handleSubmit}>
        <Modal.Body>
          {error && (
            <Alert variant="danger" dismissible onClose={() => setError(null)}>
              <i className="fas fa-exclamation-triangle me-2"></i>
              {error}
            </Alert>
          )}

          {/* ข้อมูลพื้นฐาน */}
          <Card className="mb-4">
            <Card.Header className="bg-primary text-white">
              <h6 className="mb-0">ข้อมูลพื้นฐาน</h6>
            </Card.Header>
            <Card.Body>
              <Row className="mb-3">
                <Col md={8}>
                  <Form.Group>
                    <Form.Label>ชื่อสินค้า *</Form.Label>
                    <Form.Control
                      type="text"
                      value={formData.product_name}
                      onChange={(e) => handleInputChange('product_name', e.target.value)}
                      placeholder="กรอกชื่อสินค้า"
                      required
                    />
                  </Form.Group>
                </Col>
                <Col md={4}>
                  <Form.Group>
                    <Form.Label>SKU</Form.Label>
                    <Form.Control
                      type="text"
                      value={formData.sku || ''}
                      onChange={(e) => handleInputChange('sku', e.target.value)}
                      placeholder="รหัสสินค้า"
                    />
                  </Form.Group>
                </Col>
              </Row>

              <Row className="mb-3">
                <Col md={4}>
                  <Form.Group>
                    <Form.Label>หมวดหมู่</Form.Label>
                    <Form.Control
                      type="text"
                      list="categoryList"
                      value={formData.category || ''}
                      onChange={(e) => handleInputChange('category', e.target.value)}
                      placeholder="เลือกหรือกรอกหมวดหมู่"
                    />
                    <datalist id="categoryList">
                      {categories.map(category => (
                        <option key={category} value={category} />
                      ))}
                    </datalist>
                  </Form.Group>
                </Col>
                <Col md={4}>
                  <Form.Group>
                    <Form.Label>สถานะ</Form.Label>
                    <Form.Select
                      value={formData.status}
                      onChange={(e) => handleInputChange('status', e.target.value)}
                    >
                      <option value="active">เปิดใช้งาน</option>
                      <option value="inactive">ปิดใช้งาน</option>
                      <option value="draft">แบบร่าง</option>
                    </Form.Select>
                  </Form.Group>
                </Col>
                <Col md={4}>
                  <Form.Group>
                    <Form.Label>URL สินค้า</Form.Label>
                    <Form.Control
                      type="url"
                      value={formData.url || ''}
                      onChange={(e) => handleInputChange('url', e.target.value)}
                      placeholder="https://..."
                    />
                  </Form.Group>
                </Col>
              </Row>

              <Form.Group className="mb-3">
                <Form.Label>รายละเอียดสั้น</Form.Label>
                <Form.Control
                  as="textarea"
                  rows={3}
                  value={formData.short_description || ''}
                  onChange={(e) => handleInputChange('short_description', e.target.value)}
                  placeholder="รายละเอียดสั้นๆ เกี่ยวกับสินค้า"
                />
              </Form.Group>
            </Card.Body>
          </Card>

          {/* ราคาและสต็อก */}
          <Card className="mb-4">
            <Card.Header className="bg-success text-white">
              <h6 className="mb-0">ราคาและสต็อก</h6>
            </Card.Header>
            <Card.Body>
              <Row>
                <Col md={6}>
                  <Form.Group>
                    <Form.Label>ราคา</Form.Label>
                    <Form.Control
                      type="text"
                      value={formData.price || ''}
                      onChange={(e) => handleInputChange('price', e.target.value)}
                      placeholder="เช่น 100.00"
                    />
                  </Form.Group>
                </Col>
                <Col md={6}>
                  <Form.Group>
                    <Form.Label>จำนวนสต็อก</Form.Label>
                    <Form.Control
                      type="number"
                      min="0"
                      value={formData.stock_quantity || ''}
                      onChange={(e) => handleInputChange('stock_quantity', e.target.value ? parseInt(e.target.value) : undefined)}
                      placeholder="จำนวนสินค้าในสต็อก"
                    />
                  </Form.Group>
                </Col>
              </Row>
            </Card.Body>
          </Card>

          {/* แท็ก */}
          <Card className="mb-4">
            <Card.Header className="bg-info text-white">
              <h6 className="mb-0">แท็ก</h6>
            </Card.Header>
            <Card.Body>
              <Form.Group>
                <Form.Control
                  type="text"
                  value={tagInput}
                  onChange={(e) => handleTagsChange(e.target.value)}
                  placeholder="แยกแท็กด้วยเครื่องหมายจุลภาค เช่น ถ้วย,กระดาษ,ร้อน"
                />
                <Form.Text className="text-muted">
                  แยกแท็กด้วยเครื่องหมายจุลภาค
                </Form.Text>
              </Form.Group>
              
              {formData.tags.length > 0 && (
                <div className="mt-2">
                  {formData.tags.map((tag, index) => (
                    <Badge key={index} bg="secondary" className="me-1">
                      {tag}
                    </Badge>
                  ))}
                </div>
              )}
            </Card.Body>
          </Card>

          {/* รายละเอียดเพิ่มเติม */}
          <Card className="mb-4">
            <Card.Header className="bg-warning text-dark">
              <h6 className="mb-0">รายละเอียดเพิ่มเติม</h6>
            </Card.Header>
            <Card.Body>
              {renderDetailRows()}
              <Button
                type="button"
                variant="outline-success"
                size="sm"
                onClick={addDetailRow}
                className="mt-2"
              >
                <i className="fas fa-plus me-2"></i>
                เพิ่มรายละเอียด
              </Button>
            </Card.Body>
          </Card>

          {/* แสดงข้อมูลการ Index */}
          <Alert variant="info">
            <i className="fas fa-info-circle me-2"></i>
            หลังจากบันทึกสินค้า ระบบจะทำการ Index ข้อมูลไปยัง Vector Database อัตโนมัติเพื่อให้สามารถค้นหาได้
          </Alert>
        </Modal.Body>
        
        <Modal.Footer>
          <Button variant="outline-secondary" onClick={onHide} disabled={loading}>
            <i className="fas fa-times me-2"></i>
            ยกเลิก
          </Button>
          <Button type="submit" variant="primary" disabled={loading}>
            {loading ? (
              <>
                <LoadingSpinner size="sm" />
                <span className="ms-2">กำลังบันทึก...</span>
              </>
            ) : (
              <>
                <i className="fas fa-save me-2"></i>
                บันทึกและ Index
              </>
            )}
          </Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
};

export default ManualProductModal;