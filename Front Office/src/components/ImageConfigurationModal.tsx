// src/components/ImageConfigurationModal.tsx
import React, { useState, useEffect } from 'react';
import { Modal, Button, Form, Alert, Tabs, Tab, Table, Badge, Card } from 'react-bootstrap';
import LoadingSpinner from './LoadingSpinner';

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

interface ImageConfigurationModalProps {
  show: boolean;
  onHide: () => void;
  onSave: (config: ImageConfig) => Promise<void>;
  currentConfig?: ImageConfig | null;
}

const ImageConfigurationModal: React.FC<ImageConfigurationModalProps> = ({
  show,
  onHide,
  onSave,
  currentConfig
}) => {
  const [config, setConfig] = useState<ImageConfig>({
    enabled: true,
    maxImagesPerProduct: 10,
    preventDuplicateSends: true,
    autoSendOnUrlDetection: true,
    imageSelectionMode: 'manual',
    sendDelay: 1000,
    imageDisplayMode: 'individual',
    useOriginalImages: true
  });
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (currentConfig) {
      setConfig(currentConfig);
    }
  }, [currentConfig]);

  const handleSave = async () => {
    setLoading(true);
    setError(null);
    setSuccess(null);
    
    try {
      await onSave(config);
      setSuccess('บันทึกการตั้งค่าเรียบร้อยแล้ว');
      setTimeout(() => {
        setSuccess(null);
        onHide();
      }, 2000);
    } catch (err: any) {
      setError(err.message || 'เกิดข้อผิดพลาดในการบันทึก');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    if (currentConfig) {
      setConfig(currentConfig);
    }
    setError(null);
    setSuccess(null);
  };

  return (
    <Modal show={show} onHide={onHide} size="lg" centered>
      <Modal.Header closeButton>
        <Modal.Title>
          <i className="fas fa-cog me-2 text-primary"></i>
          ตั้งค่าการจัดการรูปภาพ
        </Modal.Title>
      </Modal.Header>
      
      <Modal.Body>
        {error && (
          <Alert variant="danger" dismissible onClose={() => setError(null)}>
            {error}
          </Alert>
        )}
        
        {success && (
          <Alert variant="success" dismissible onClose={() => setSuccess(null)}>
            {success}
          </Alert>
        )}

        <Tabs defaultActiveKey="general" id="config-tabs">
          <Tab eventKey="general" title="ทั่วไป">
            <div className="mt-3">
              <Card className="mb-3">
                <Card.Header>
                  <h6 className="mb-0">การเปิดใช้งาน</h6>
                </Card.Header>
                <Card.Body>
                  <Form.Check
                    type="switch"
                    id="enabled-switch"
                    label="เปิดใช้งานระบบจัดการรูปภาพ"
                    checked={config.enabled}
                    onChange={(e) => setConfig(prev => ({ ...prev, enabled: e.target.checked }))}
                  />
                  <Form.Text className="text-muted">
                    เมื่อปิดใช้งาน ระบบจะไม่ส่งรูปภาพอัตโนมัติ
                  </Form.Text>
                </Card.Body>
              </Card>

              <Card className="mb-3">
                <Card.Header>
                  <h6 className="mb-0">การส่งอัตโนมัติ</h6>
                </Card.Header>
                <Card.Body>
                  <Form.Check
                    type="switch"
                    id="auto-send-switch"
                    label="ส่งรูปภาพอัตโนมัติเมื่อตรวจพบ URL"
                    checked={config.autoSendOnUrlDetection}
                    onChange={(e) => setConfig(prev => ({ 
                      ...prev, 
                      autoSendOnUrlDetection: e.target.checked 
                    }))}
                    disabled={!config.enabled}
                  />
                  <Form.Text className="text-muted">
                    ระบบจะส่งรูปภาพอัตโนมัติเมื่อตรวจพบ URL สินค้าในข้อความ
                  </Form.Text>
                </Card.Body>
              </Card>

              <Card className="mb-3">
                <Card.Header>
                  <h6 className="mb-0">การป้องกันการส่งซ้ำ</h6>
                </Card.Header>
                <Card.Body>
                  <Form.Check
                    type="switch"
                    id="prevent-duplicate-switch"
                    label="ป้องกันการส่งรูปภาพซ้ำ"
                    checked={config.preventDuplicateSends}
                    onChange={(e) => setConfig(prev => ({ 
                      ...prev, 
                      preventDuplicateSends: e.target.checked 
                    }))}
                    disabled={!config.enabled}
                  />
                  <Form.Text className="text-muted">
                    ป้องกันการส่งรูปภาพสินค้าเดิมซ้ำภายใน 24 ชั่วโมง
                  </Form.Text>
                </Card.Body>
              </Card>
            </div>
          </Tab>

          <Tab eventKey="images" title="รูปภาพ">
            <div className="mt-3">
              <Card className="mb-3">
                <Card.Header>
                  <h6 className="mb-0">จำนวนรูปภาพ</h6>
                </Card.Header>
                <Card.Body>
                  <Form.Group className="mb-3">
                    <Form.Label>จำนวนรูปภาพสูงสุดต่อสินค้า</Form.Label>
                    <Form.Range
                      min={1}
                      max={20}
                      value={config.maxImagesPerProduct}
                      onChange={(e) => setConfig(prev => ({ 
                        ...prev, 
                        maxImagesPerProduct: parseInt(e.target.value) 
                      }))}
                      disabled={!config.enabled}
                    />
                    <div className="d-flex justify-content-between">
                      <small className="text-muted">1</small>
                      <Badge bg="primary">{config.maxImagesPerProduct} รูป</Badge>
                      <small className="text-muted">20</small>
                    </div>
                  </Form.Group>
                </Card.Body>
              </Card>

              <Card className="mb-3">
                <Card.Header>
                  <h6 className="mb-0">โหมดการเลือกรูปภาพ</h6>
                </Card.Header>
                <Card.Body>
                  <Form.Group className="mb-3">
                    <Form.Select
                      value={config.imageSelectionMode}
                      onChange={(e) => setConfig(prev => ({ 
                        ...prev, 
                        imageSelectionMode: e.target.value as any 
                      }))}
                      disabled={!config.enabled}
                    >
                      <option value="manual">เลือกเอง (Manual)</option>
                      <option value="primary_first">รูปหลักก่อน</option>
                      <option value="all">ทั้งหมด</option>
                      <option value="random">สุ่ม</option>
                    </Form.Select>
                    <Form.Text className="text-muted">
                      {config.imageSelectionMode === 'manual' && 'ให้ผู้ใช้เลือกรูปภาพเอง'}
                      {config.imageSelectionMode === 'primary_first' && 'เลือกรูปหลักก่อน แล้วตามด้วยรูปอื่น'}
                      {config.imageSelectionMode === 'all' && 'เลือกรูปภาพทั้งหมดตามจำนวนที่กำหนด'}
                     {config.imageSelectionMode === 'random' && 'เลือกรูปภาพแบบสุ่ม'}
                   </Form.Text>
                 </Form.Group>
               </Card.Body>
             </Card>

             <Card className="mb-3">
               <Card.Header>
                 <h6 className="mb-0">คุณภาพรูปภาพ</h6>
               </Card.Header>
               <Card.Body>
                 <Form.Check
                   type="switch"
                   id="original-images-switch"
                   label="ใช้รูปภาพต้นฉบับ (คุณภาพสูง)"
                   checked={config.useOriginalImages}
                   onChange={(e) => setConfig(prev => ({ 
                     ...prev, 
                     useOriginalImages: e.target.checked 
                   }))}
                   disabled={!config.enabled}
                 />
                 <Form.Text className="text-muted">
                   {config.useOriginalImages 
                     ? 'ใช้รูปภาพต้นฉบับคุณภาพสูง (ขนาดไฟล์ใหญ่กว่า)'
                     : 'ปรับขนาดรูปภาพให้เหมาะสม (ขนาดไฟล์เล็กกว่า)'
                   }
                 </Form.Text>
               </Card.Body>
             </Card>
           </div>
         </Tab>

         <Tab eventKey="display" title="การแสดงผล">
           <div className="mt-3">
             <Card className="mb-3">
               <Card.Header>
                 <h6 className="mb-0">รูปแบบการส่งรูปภาพ</h6>
               </Card.Header>
               <Card.Body>
                 <Form.Group className="mb-3">
                   <Form.Select
                     value={config.imageDisplayMode}
                     onChange={(e) => setConfig(prev => ({ 
                       ...prev, 
                       imageDisplayMode: e.target.value as any 
                     }))}
                     disabled={!config.enabled}
                   >
                     <option value="individual">ส่งทีละรูป</option>
                     <option value="carousel">แบบ Carousel</option>
                     <option value="flex">แบบ Flex Message</option>
                   </Form.Select>
                   <Form.Text className="text-muted">
                     {config.imageDisplayMode === 'individual' && 'ส่งรูปภาพทีละรูปตามลำดับ'}
                     {config.imageDisplayMode === 'carousel' && 'ส่งรูปภาพในรูปแบบ Image Carousel'}
                     {config.imageDisplayMode === 'flex' && 'ส่งรูปภาพในรูปแบบ Flex Message'}
                   </Form.Text>
                 </Form.Group>
               </Card.Body>
             </Card>

             <Card className="mb-3">
               <Card.Header>
                 <h6 className="mb-0">ความหน่วงในการส่ง</h6>
               </Card.Header>
               <Card.Body>
                 <Form.Group className="mb-3">
                   <Form.Label>ระยะห่างการส่งรูปภาพ (มิลลิวินาที)</Form.Label>
                   <Form.Range
                     min={500}
                     max={5000}
                     step={500}
                     value={config.sendDelay}
                     onChange={(e) => setConfig(prev => ({ 
                       ...prev, 
                       sendDelay: parseInt(e.target.value) 
                     }))}
                     disabled={!config.enabled || config.imageDisplayMode !== 'individual'}
                   />
                   <div className="d-flex justify-content-between">
                     <small className="text-muted">0.5 วินาที</small>
                     <Badge bg="info">{config.sendDelay / 1000} วินาที</Badge>
                     <small className="text-muted">5 วินาที</small>
                   </div>
                   <Form.Text className="text-muted">
                     ใช้เฉพาะเมื่อส่งรูปภาพทีละรูป เพื่อป้องกัน spam
                   </Form.Text>
                 </Form.Group>
               </Card.Body>
             </Card>
           </div>
         </Tab>

         <Tab eventKey="advanced" title="ขั้นสูง">
           <div className="mt-3">
             <Card className="mb-3">
               <Card.Header>
                 <h6 className="mb-0">การตั้งค่าขั้นสูง</h6>
               </Card.Header>
               <Card.Body>
                 <Alert variant="warning">
                   <i className="fas fa-exclamation-triangle me-2"></i>
                   การเปลี่ยนแปลงการตั้งค่าเหล่านี้อาจส่งผลต่อประสิทธิภาพของระบบ
                 </Alert>
                 
                 <Table striped bordered hover size="sm">
                   <tbody>
                     <tr>
                       <td><strong>ขนาดไฟล์สูงสุด</strong></td>
                       <td>10 MB</td>
                       <td><Badge bg="secondary">ไม่สามารถเปลี่ยนแปลงได้</Badge></td>
                     </tr>
                     <tr>
                       <td><strong>รูปแบบที่รองรับ</strong></td>
                       <td>JPG, PNG, GIF, WebP</td>
                       <td><Badge bg="secondary">ไม่สามารถเปลี่ยนแปลงได้</Badge></td>
                     </tr>
                     <tr>
                       <td><strong>Timeout การส่ง</strong></td>
                       <td>30 วินาที</td>
                       <td><Badge bg="secondary">ไม่สามารถเปลี่ยนแปลงได้</Badge></td>
                     </tr>
                   </tbody>
                 </Table>
               </Card.Body>
             </Card>

             <Card className="mb-3">
               <Card.Header>
                 <h6 className="mb-0">การตรวจสอบ URL</h6>
               </Card.Header>
               <Card.Body>
                 <div className="mb-3">
                   <label className="form-label">รูปแบบ URL ที่ตรวจสอบ:</label>
                   <div className="border rounded p-3 bg-light">
                     <code>
                       hongthaipackaging.com/product/*<br/>
                       www.hongthaipackaging.com/product/*<br/>
                       *.com/product/*<br/>
                       *.html
                     </code>
                   </div>
                   <Form.Text className="text-muted">
                     ระบบจะตรวจสอบ URL ตามรูปแบบเหล่านี้
                   </Form.Text>
                 </div>
               </Card.Body>
             </Card>
           </div>
         </Tab>

         <Tab eventKey="statistics" title="สถิติ">
           <div className="mt-3">
             <Card className="mb-3">
               <Card.Header>
                 <h6 className="mb-0">สถิติการใช้งาน</h6>
               </Card.Header>
               <Card.Body>
                 <div className="row">
                   <div className="col-md-4">
                     <div className="text-center p-3 bg-primary bg-opacity-10 rounded">
                       <div className="h4 text-primary">0</div>
                       <small className="text-muted">ผู้ใช้ทั้งหมด</small>
                     </div>
                   </div>
                   <div className="col-md-4">
                     <div className="text-center p-3 bg-success bg-opacity-10 rounded">
                       <div className="h4 text-success">0</div>
                       <small className="text-muted">สินค้าทั้งหมด</small>
                     </div>
                   </div>
                   <div className="col-md-4">
                     <div className="text-center p-3 bg-info bg-opacity-10 rounded">
                       <div className="h4 text-info">0</div>
                       <small className="text-muted">รูปภาพที่ส่ง</small>
                     </div>
                   </div>
                 </div>
                 
                 <hr />
                 
                 <div className="text-center">
                   <p className="text-muted mb-0">
                     สถิติจะแสดงหลังจากที่มีการใช้งานระบบ
                   </p>
                 </div>
               </Card.Body>
             </Card>

             <Card className="mb-3">
               <Card.Header>
                 <h6 className="mb-0">การทำงานล่าสุด</h6>
               </Card.Header>
               <Card.Body>
                 <div className="text-center py-4">
                   <i className="fas fa-history fa-2x text-muted mb-3"></i>
                   <p className="text-muted">ยังไม่มีประวัติการทำงาน</p>
                 </div>
               </Card.Body>
             </Card>
           </div>
         </Tab>
       </Tabs>
     </Modal.Body>
     
     <Modal.Footer>
       <div className="d-flex justify-content-between w-100">
         <div>
           <Button variant="outline-secondary" onClick={handleReset}>
             <i className="fas fa-undo me-2"></i>
             รีเซ็ต
           </Button>
         </div>
         <div className="d-flex gap-2">
           <Button variant="secondary" onClick={onHide} disabled={loading}>
             ยกเลิก
           </Button>
           <Button variant="primary" onClick={handleSave} disabled={loading}>
             {loading ? (
               <>
                 <LoadingSpinner size="sm" />
                 <span className="ms-2">กำลังบันทึก...</span>
               </>
             ) : (
               <>
                 <i className="fas fa-save me-2"></i>
                 บันทึกการตั้งค่า
               </>
             )}
           </Button>
         </div>
       </div>
     </Modal.Footer>
   </Modal>
 );
};

export default ImageConfigurationModal;