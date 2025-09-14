// src/components/ProductionOrderModal.tsx
import React, { useState } from 'react';
import { Modal, Form, Button, Row, Col, Card, Alert, Badge } from 'react-bootstrap';
import LoadingSpinner from './LoadingSpinner';

interface PackDetails {
  pieces_per_pack: number;
  boxes_per_case: number;
  pieces_per_case: number;
}

interface PriceTier {
  min: number;
  max: number;
  price: number;
}

interface PrintingPriceTier {
  min: number;
  max: number;
  prices: {
    '1-2': number;
    '3-4': number;
    '5-6': number;
  };
}

interface ProductDimensions {
  length: number;
  width: number;
  height: number;
  weight: number;
}

interface ProductionProduct {
  mc: string;
  code: string;
  name: string;
  specs: string;
  pack_details: PackDetails;
  pricing: {
    regular: PriceTier[];
    printing: PrintingPriceTier[];
  };
  dimensions: ProductDimensions;
  category: string;
}

interface ProductionOrderModalProps {
  show: boolean;
  onHide: () => void;
  onSave: (product: ProductionProduct) => Promise<void>;
}

const ProductionOrderModal: React.FC<ProductionOrderModalProps> = ({ show, onHide, onSave }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [productData, setProductData] = useState<ProductionProduct>({
    mc: '',
    code: '',
    name: '',
    specs: '',
    pack_details: {
      pieces_per_pack: 0,
      boxes_per_case: 0,
      pieces_per_case: 0
    },
    pricing: {
      regular: [{
        min: 0,
        max: 0,
        price: 0
      }],
      printing: [{
        min: 0,
        max: 0,
        prices: {
          '1-2': 0,
          '3-4': 0,
          '5-6': 0
        }
      }]
    },
    dimensions: {
      length: 0,
      width: 0,
      height: 0,
      weight: 0
    },
    category: 'บรรจุภัณฑ์กระดาษ'
  });

  const resetForm = () => {
    setProductData({
      mc: '',
      code: '',
      name: '',
      specs: '',
      pack_details: {
        pieces_per_pack: 0,
        boxes_per_case: 0,
        pieces_per_case: 0
      },
      pricing: {
        regular: [{
          min: 0,
          max: 0,
          price: 0
        }],
        printing: [{
          min: 0,
          max: 0,
          prices: {
            '1-2': 0,
            '3-4': 0,
            '5-6': 0
          }
        }]
      },
      dimensions: {
        length: 0,
        width: 0,
        height: 0,
        weight: 0
      },
      category: 'บรรจุภัณฑ์กระดาษ'
    });
    setError(null);
    setSuccess(null);
  };

  const handleClose = () => {
    if (!loading) {
      resetForm();
      onHide();
    }
  };

  const validateForm = (): boolean => {
    // Basic validation
    if (!productData.mc || !productData.code || !productData.name || !productData.specs) {
      setError('กรุณากรอกข้อมูลพื้นฐานให้ครบถ้วน');
      return false;
    }

    // Pack details validation
    if (productData.pack_details.pieces_per_pack <= 0 || 
        productData.pack_details.boxes_per_case <= 0 || 
        productData.pack_details.pieces_per_case <= 0) {
      setError('กรุณากรอกข้อมูลการบรรจุให้ถูกต้อง');
      return false;
    }

    // Pricing validation
    for (const tier of productData.pricing.regular) {
      if (tier.min < 0 || tier.max <= tier.min || tier.price < 0) {
        setError('กรุณาตรวจสอบช่วงราคามาตรฐาน');
        return false;
      }
    }

    for (const tier of productData.pricing.printing) {
      if (tier.min < 0 || tier.max <= tier.min) {
        setError('กรุณาตรวจสอบช่วงราคาพิมพ์');
        return false;
      }
      if (tier.prices['1-2'] < 0 || tier.prices['3-4'] < 0 || tier.prices['5-6'] < 0) {
        setError('กรุณาตรวจสอบราคาพิมพ์ตามจำนวนสี');
        return false;
      }
    }

    // Dimensions validation
    if (productData.dimensions.length <= 0 || 
        productData.dimensions.width <= 0 || 
        productData.dimensions.height <= 0 || 
        productData.dimensions.weight <= 0) {
      setError('กรุณากรอกมิติและน้ำหนักให้ถูกต้อง');
      return false;
    }

    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!validateForm()) return;

    try {
      setLoading(true);
      await onSave(productData);
      setSuccess('บันทึกสินค้าสั่งผลิตเรียบร้อยแล้ว');
      setTimeout(() => {
        resetForm();
        onHide();
      }, 1500);
    } catch (err: any) {
      setError(err.message || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล');
    } finally {
      setLoading(false);
    }
  };

  const addRegularPriceTier = () => {
    setProductData(prev => ({
      ...prev,
      pricing: {
        ...prev.pricing,
        regular: [...prev.pricing.regular, { min: 0, max: 0, price: 0 }]
      }
    }));
  };

  const removeRegularPriceTier = (index: number) => {
    if (productData.pricing.regular.length > 1) {
      setProductData(prev => ({
        ...prev,
        pricing: {
          ...prev.pricing,
          regular: prev.pricing.regular.filter((_, i) => i !== index)
        }
      }));
    }
  };

  const addPrintingPriceTier = () => {
    setProductData(prev => ({
      ...prev,
      pricing: {
        ...prev.pricing,
        printing: [...prev.pricing.printing, {
          min: 0,
          max: 0,
          prices: { '1-2': 0, '3-4': 0, '5-6': 0 }
        }]
      }
    }));
  };

  const removePrintingPriceTier = (index: number) => {
    if (productData.pricing.printing.length > 1) {
      setProductData(prev => ({
        ...prev,
        pricing: {
          ...prev.pricing,
          printing: prev.pricing.printing.filter((_, i) => i !== index)
        }
      }));
    }
  };

  const updateRegularTier = (index: number, field: keyof PriceTier, value: number) => {
    setProductData(prev => ({
      ...prev,
      pricing: {
        ...prev.pricing,
        regular: prev.pricing.regular.map((tier, i) => 
          i === index ? { ...tier, [field]: value } : tier
        )
      }
    }));
  };

  const updatePrintingTier = (index: number, field: 'min' | 'max', value: number) => {
    setProductData(prev => ({
      ...prev,
      pricing: {
        ...prev.pricing,
        printing: prev.pricing.printing.map((tier, i) => 
          i === index ? { ...tier, [field]: value } : tier
        )
      }
    }));
  };

  const updatePrintingPrice = (index: number, colorRange: '1-2' | '3-4' | '5-6', value: number) => {
    setProductData(prev => ({
      ...prev,
      pricing: {
        ...prev.pricing,
        printing: prev.pricing.printing.map((tier, i) => 
          i === index ? { 
            ...tier, 
            prices: { ...tier.prices, [colorRange]: value }
          } : tier
        )
      }
    }));
  };

  return (
    <Modal 
      show={show} 
      onHide={handleClose} 
      size="xl" 
      centered
      backdrop={loading ? 'static' : true}
      keyboard={!loading}
    >
      <Modal.Header closeButton={!loading}>
        <Modal.Title>
          <i className="fas fa-industry me-2 text-primary"></i>
          เพิ่มสินค้าสั่งผลิต
        </Modal.Title>
      </Modal.Header>

      <Modal.Body style={{ maxHeight: '70vh', overflowY: 'auto' }}>
        {error && <Alert variant="danger" dismissible onClose={() => setError(null)}>{error}</Alert>}
        {success && <Alert variant="success">{success}</Alert>}

        <Form onSubmit={handleSubmit}>
          {/* ข้อมูลพื้นฐาน */}
          <Card className="mb-4">
            <Card.Header className="bg-primary text-white">
              <h5 className="mb-0"><i className="fas fa-info-circle me-2"></i>ข้อมูลพื้นฐาน</h5>
            </Card.Header>
            <Card.Body>
              <Row>
                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Label>รหัสสินค้า (MC) <span className="text-danger">*</span></Form.Label>
                    <Form.Control
                      type="text"
                      value={productData.mc}
                      onChange={(e) => setProductData(prev => ({ ...prev, mc: e.target.value }))}
                      placeholder="MC-001"
                      required
                      disabled={loading}
                    />
                  </Form.Group>
                </Col>
                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Label>รหัสสินค้า (Code) <span className="text-danger">*</span></Form.Label>
                    <Form.Control
                      type="text"
                      value={productData.code}
                      onChange={(e) => setProductData(prev => ({ ...prev, code: e.target.value }))}
                      placeholder="PROD-001"
                      required
                      disabled={loading}
                    />
                  </Form.Group>
                </Col>
                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Label>ชื่อสินค้า <span className="text-danger">*</span></Form.Label>
                    <Form.Control
                      type="text"
                      value={productData.name}
                      onChange={(e) => setProductData(prev => ({ ...prev, name: e.target.value }))}
                      placeholder="กล่องกระดาษขาว"
                      required
                      disabled={loading}
                    />
                  </Form.Group>
                </Col>
                <Col md={6}>
                  <Form.Group className="mb-3">
                    <Form.Label>รายละเอียด SPEC <span className="text-danger">*</span></Form.Label>
                    <Form.Control
                      type="text"
                      value={productData.specs}
                      onChange={(e) => setProductData(prev => ({ ...prev, specs: e.target.value }))}
                      placeholder="กล่องกระดาษ 300g"
                      required
                      disabled={loading}
                    />
                  </Form.Group>
                </Col>
              </Row>
            </Card.Body>
          </Card>

          {/* ขนาดบรรจุ */}
          <Card className="mb-4">
            <Card.Header className="bg-info text-white">
              <h5 className="mb-0"><i className="fas fa-box-open me-2"></i>ขนาดบรรจุ</h5>
            </Card.Header>
            <Card.Body>
              <Row>
                <Col md={4}>
                  <Form.Group className="mb-3">
                    <Form.Label>ชิ้นต่อแพ็ค <span className="text-danger">*</span></Form.Label>
                    <Form.Control
                      type="number"
                      value={productData.pack_details.pieces_per_pack}
                      onChange={(e) => setProductData(prev => ({ 
                        ...prev, 
                        pack_details: { ...prev.pack_details, pieces_per_pack: parseInt(e.target.value) || 0 }
                      }))}
                      min="1"
                      required
                      disabled={loading}
                    />
                  </Form.Group>
                </Col>
                <Col md={4}>
                  <Form.Group className="mb-3">
                    <Form.Label>กล่องต่อลัง <span className="text-danger">*</span></Form.Label>
                    <Form.Control
                      type="number"
                      value={productData.pack_details.boxes_per_case}
                      onChange={(e) => setProductData(prev => ({ 
                        ...prev, 
                        pack_details: { ...prev.pack_details, boxes_per_case: parseInt(e.target.value) || 0 }
                      }))}
                      min="1"
                      required
                      disabled={loading}
                    />
                  </Form.Group>
                </Col>
                <Col md={4}>
                  <Form.Group className="mb-3">
                    <Form.Label>ชิ้นต่อลัง <span className="text-danger">*</span></Form.Label>
                    <Form.Control
                      type="number"
                      value={productData.pack_details.pieces_per_case}
                      onChange={(e) => setProductData(prev => ({ 
                        ...prev, 
                        pack_details: { ...prev.pack_details, pieces_per_case: parseInt(e.target.value) || 0 }
                      }))}
                      min="1"
                      required
                      disabled={loading}
                    />
                  </Form.Group>
                </Col>
              </Row>
            </Card.Body>
          </Card>

          {/* ราคามาตรฐาน */}
          <Card className="mb-4">
            <Card.Header className="bg-success text-white d-flex justify-content-between align-items-center">
              <h5 className="mb-0"><i className="fas fa-tags me-2"></i>ราคามาตรฐานตามจำนวน</h5>
              <Button variant="light" size="sm" onClick={addRegularPriceTier} disabled={loading}>
                <i className="fas fa-plus me-1"></i>เพิ่มช่วงราคา
              </Button>
            </Card.Header>
            <Card.Body>
              {productData.pricing.regular.map((tier, index) => (
                <div key={index} className="border rounded p-3 mb-3 bg-light">
                  <Row>
                    <Col md={3}>
                      <Form.Group className="mb-3">
                        <Form.Label>จำนวนขั้นต่ำ</Form.Label>
                        <Form.Control
                          type="number"
                          value={tier.min}
                          onChange={(e) => updateRegularTier(index, 'min', parseInt(e.target.value) || 0)}
                          min="0"
                          disabled={loading}
                        />
                      </Form.Group>
                    </Col>
                    <Col md={3}>
                      <Form.Group className="mb-3">
                        <Form.Label>จำนวนสูงสุด</Form.Label>
                        <Form.Control
                          type="number"
                          value={tier.max}
                          onChange={(e) => updateRegularTier(index, 'max', parseInt(e.target.value) || 0)}
                          min="0"
                          disabled={loading}
                        />
                      </Form.Group>
                    </Col>
                    <Col md={4}>
                      <Form.Group className="mb-3">
                        <Form.Label>ราคาต่อชิ้น (บาท)</Form.Label>
                        <Form.Control
                          type="number"
                          step="0.01"
                          value={tier.price}
                          onChange={(e) => updateRegularTier(index, 'price', parseFloat(e.target.value) || 0)}
                          min="0"
                          disabled={loading}
                        />
                      </Form.Group>
                    </Col>
                    <Col md={2} className="d-flex align-items-end">
                      {productData.pricing.regular.length > 1 && (
                        <Button 
                          variant="outline-danger" 
                          size="sm" 
                          onClick={() => removeRegularPriceTier(index)}
                          disabled={loading}
                          className="mb-3"
                        >
                          <i className="fas fa-trash"></i>
                        </Button>
                      )}
                    </Col>
                  </Row>
                </div>
              ))}
            </Card.Body>
          </Card>

          {/* ราคาพิมพ์ */}
          <Card className="mb-4">
            <Card.Header className="bg-warning text-dark d-flex justify-content-between align-items-center">
              <h5 className="mb-0"><i className="fas fa-print me-2"></i>ราคาพิมพ์ตามจำนวนสี</h5>
              <Button variant="dark" size="sm" onClick={addPrintingPriceTier} disabled={loading}>
                <i className="fas fa-plus me-1"></i>เพิ่มช่วงราคา
              </Button>
            </Card.Header>
            <Card.Body>
              {productData.pricing.printing.map((tier, index) => (
                <div key={index} className="border rounded p-3 mb-3 bg-light">
                  <Row className="mb-3">
                    <Col md={5}>
                      <Form.Group>
                        <Form.Label>จำนวนขั้นต่ำ</Form.Label>
                        <Form.Control
                          type="number"
                          value={tier.min}
                          onChange={(e) => updatePrintingTier(index, 'min', parseInt(e.target.value) || 0)}
                          min="0"
                          disabled={loading}
                        />
                      </Form.Group>
                    </Col>
                    <Col md={5}>
                      <Form.Group>
                        <Form.Label>จำนวนสูงสุด</Form.Label>
                        <Form.Control
                          type="number"
                          value={tier.max}
                          onChange={(e) => updatePrintingTier(index, 'max', parseInt(e.target.value) || 0)}
                          min="0"
                          disabled={loading}
                        />
                      </Form.Group>
                    </Col>
                    <Col md={2} className="d-flex align-items-end">
                      {productData.pricing.printing.length > 1 && (
                        <Button 
                          variant="outline-danger" 
                          size="sm" 
                          onClick={() => removePrintingPriceTier(index)}
                          disabled={loading}
                        >
                          <i className="fas fa-trash"></i>
                        </Button>
                      )}
                    </Col>
                  </Row>
                  <Row>
                    <Col md={4}>
                      <Form.Group>
                        <Form.Label>
                          <Badge bg="info" className="me-1">1-2 สี</Badge>
                          ราคาต่อชิ้น
                        </Form.Label>
                        <Form.Control
                          type="number"
                          step="0.01"
                          value={tier.prices['1-2']}
                          onChange={(e) => updatePrintingPrice(index, '1-2', parseFloat(e.target.value) || 0)}
                          min="0"
                          disabled={loading}
                        />
                      </Form.Group>
                    </Col>
                    <Col md={4}>
                      <Form.Group>
                        <Form.Label>
                          <Badge bg="warning" className="me-1">3-4 สี</Badge>
                          ราคาต่อชิ้น
                        </Form.Label>
                        <Form.Control
                          type="number"
                          step="0.01"
                          value={tier.prices['3-4']}
                          onChange={(e) => updatePrintingPrice(index, '3-4', parseFloat(e.target.value) || 0)}
                          min="0"
                          disabled={loading}
                        />
                      </Form.Group>
                    </Col>
                    <Col md={4}>
                      <Form.Group>
                        <Form.Label>
                          <Badge bg="danger" className="me-1">5-6 สี</Badge>
                          ราคาต่อชิ้น
                        </Form.Label>
                        <Form.Control
                          type="number"
                          step="0.01"
                          value={tier.prices['5-6']}
                          onChange={(e) => updatePrintingPrice(index, '5-6', parseFloat(e.target.value) || 0)}
                          min="0"
                          disabled={loading}
                        />
                      </Form.Group>
                    </Col>
                  </Row>
                </div>
              ))}
            </Card.Body>
          </Card>

          {/* มิติและน้ำหนัก */}
          <Card className="mb-4">
            <Card.Header className="bg-secondary text-white">
              <h5 className="mb-0"><i className="fas fa-ruler-combined me-2"></i>มิติและน้ำหนัก</h5>
            </Card.Header>
            <Card.Body>
              <Row>
                <Col md={3}>
                  <Form.Group className="mb-3">
                    <Form.Label>ความยาว (ซม.) <span className="text-danger">*</span></Form.Label>
                    <Form.Control
                      type="number"
                      step="0.01"
                      value={productData.dimensions.length}
                      onChange={(e) => setProductData(prev => ({
                        ...prev,
                        dimensions: { ...prev.dimensions, length: parseFloat(e.target.value) || 0 }
                      }))}
                      min="0"
                      required
                      disabled={loading}
                    />
                  </Form.Group>
                </Col>
                <Col md={3}>
                  <Form.Group className="mb-3">
                    <Form.Label>ความกว้าง (ซม.) <span className="text-danger">*</span></Form.Label>
                    <Form.Control
                      type="number"
                      step="0.01"
                      value={productData.dimensions.width}
                      onChange={(e) => setProductData(prev => ({
                        ...prev,
                        dimensions: { ...prev.dimensions, width: parseFloat(e.target.value) || 0 }
                      }))}
                      min="0"
                      required
                      disabled={loading}
                    />
                  </Form.Group>
                </Col>
                <Col md={3}>
                  <Form.Group className="mb-3">
                    <Form.Label>ความสูง (ซม.) <span className="text-danger">*</span></Form.Label>
                    <Form.Control
                      type="number"
                      step="0.01"
                      value={productData.dimensions.height}
                      onChange={(e) => setProductData(prev => ({
                        ...prev,
                        dimensions: { ...prev.dimensions, height: parseFloat(e.target.value) || 0 }
                      }))}
                      min="0"
                      required
                      disabled={loading}
                    />
                  </Form.Group>
                </Col>
                <Col md={3}>
                  <Form.Group className="mb-3">
                    <Form.Label>น้ำหนัก (กรัม) <span className="text-danger">*</span></Form.Label>
                    <Form.Control
                      type="number"
                      step="0.01"
                      value={productData.dimensions.weight}
                      onChange={(e) => setProductData(prev => ({
                        ...prev,
                        dimensions: { ...prev.dimensions, weight: parseFloat(e.target.value) || 0 }
                      }))}
                      min="0"
                      required
                      disabled={loading}
                    />
                  </Form.Group>
                </Col>
              </Row>
            </Card.Body>
          </Card>
        </Form>
      </Modal.Body>

      <Modal.Footer>
        <Button variant="secondary" onClick={handleClose} disabled={loading}>
          ยกเลิก
        </Button>
        <Button variant="primary" onClick={handleSubmit} disabled={loading}>
          {loading ? (
            <>
              <LoadingSpinner size="sm" />
              <span className="ms-2">กำลังบันทึก...</span>
            </>
          ) : (
            <>
              <i className="fas fa-save me-2"></i>
              บันทึกสินค้า
            </>
          )}
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default ProductionOrderModal;