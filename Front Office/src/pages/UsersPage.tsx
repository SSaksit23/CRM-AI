import React, { useEffect, useState } from 'react';
import { Row, Col, Card, Table, Badge, Form, Button, Modal } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { userApi, aiApi } from '../services/api';
import { User } from '../types';
import { debounce } from '../utils/helpers'; 
import UserAvatar from '../components/UserAvatar';
import LoadingSpinner from '../components/LoadingSpinner';

const UsersPage: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [filteredUsers, setFilteredUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [showModal, setShowModal] = useState(false);
  const navigate = useNavigate();

  // Helper function to format currency safely inside the component
  const formatCurrency = (amount: number | undefined | null): string => {
    const num = typeof amount === 'number' ? amount : 0;
    return new Intl.NumberFormat('th-TH', {
      style: 'currency',
      currency: 'THB'
    }).format(num);
  };

  // Helper function to format date safely inside the component
  const formatDate = (timestamp: number | undefined | null): string => {
    if (!timestamp) return 'N/A';
    return new Date(timestamp).toLocaleString('th-TH', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  useEffect(() => {
    loadUsers();
  }, []);

  useEffect(() => {
    if (users) {
      const filtered = users.filter(user =>
        (user.displayName && user.displayName.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (user.userId && user.userId.toLowerCase().includes(searchTerm.toLowerCase()))
      );
      setFilteredUsers(filtered);
    }
  }, [users, searchTerm]);

  const loadUsers = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await userApi.getAllUsers();
      if (response.success && response.data) {
        setUsers(response.data.users || []);
      } else {
        throw new Error(response.message || 'Failed to load users');
      }
    } catch (err: any) {
      setError(err.message || 'เกิดข้อผิดพลาดในการโหลดข้อมูลผู้ใช้');
      setUsers([]);
    } finally {
      setLoading(false);
    }
  };

  const toggleUserAI = async (userId: string, enabled: boolean) => {
    try {
      await aiApi.toggleUser(userId, enabled);
      setUsers(prev => prev.map(user =>
        user.userId === userId
          ? { ...user, aiEnabled: enabled }
          : user
      ));
    } catch (err: any) {
      setError('เกิดข้อผิดพลาดในการเปลี่ยนสถานะ AI');
    }
  };

  const handleShowUserDetails = (user: User) => {
    setSelectedUser(user);
    setShowModal(true);
  };

  const handleNavigateToChat = (userId: string) => {
    navigate(`/chat/${userId}`);
  };

  const debouncedSearch = debounce((term: string) => {
    setSearchTerm(term);
  }, 300);

  if (loading) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ height: '400px' }}>
        <LoadingSpinner size="lg" message="กำลังโหลดข้อมูลผู้ใช้..." />
      </div>
    );
  }

  return (
    <div className="fade-in">
      <div className="d-flex justify-content-between align-items-center mb-4">
        <h2 className="mb-0">
          <i className="fas fa-users me-2 text-primary"></i>
          ผู้ใช้งาน ({filteredUsers.length})
        </h2>
        <Button variant="outline-primary" onClick={loadUsers}>
          <i className="fas fa-sync-alt me-2"></i>
          รีเฟรช
        </Button>
      </div>

      {error && (
        <div className="alert alert-danger alert-dismissible fade show" role="alert">
          {error}
          <button
            type="button"
            className="btn-close"
            onClick={() => setError(null)}
            aria-label="Close"
          ></button>
        </div>
      )}

      <Row className="mb-4">
        <Col md={6}>
          <Form.Control
            type="text"
            placeholder="ค้นหาผู้ใช้ด้วยชื่อ หรือ ID..."
            onChange={(e) => debouncedSearch(e.target.value)}
            className="form-control-custom"
          />
        </Col>
      </Row>

      <Card className="card-custom">
        <Card.Header className="card-header-custom">
          <h5 className="mb-0">
            <i className="fas fa-list me-2"></i>
            รายการผู้ใช้งาน
          </h5>
        </Card.Header>
        <Card.Body className="p-0">
          <div className="table-responsive">
            <Table className="mb-0" hover>
              <thead className="table-light">
                <tr>
                  <th>ผู้ใช้</th>
                  <th>สถานะ</th>
                  <th>ข้อความ</th>
                  <th>ค่าใช้จ่าย AI</th>
                  <th>ออนไลน์ล่าสุด</th>
                  <th>AI</th>
                  <th>การจัดการ</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.length > 0 ? (
                  filteredUsers.map((user) => (
                    <tr key={user.userId}>
                      <td>
                        <div className="d-flex align-items-center">
                          <UserAvatar
                            userId={user.userId}
                            displayName={user.displayName}
                            pictureUrl={user.pictureUrl}
                            size={40}
                          />
                          <div className="ms-3">
                            <h6 className="mb-0">{user.displayName || 'N/A'}</h6>
                            <small className="text-muted">{user.userId}</small>
                          </div>
                        </div>
                      </td>
                      <td>
                        <Badge
                          bg={user.lastActive && user.lastActive > Date.now() - 300000 ? 'success' : 'secondary'}
                          className="badge-custom"
                        >
                          {user.lastActive && user.lastActive > Date.now() - 300000 ? 'ออนไลน์' : 'ออฟไลน์'}
                        </Badge>
                      </td>
                      <td>
                        <div>
                          <strong>{(user.stats?.totalMessages || 0) + (user.stats?.aiMessages || 0)}</strong> ทั้งหมด
                          <br />
                          <small className="text-muted">
                            API: {user.stats?.totalMessages || 0} | AI: {user.stats?.aiMessages || 0}
                          </small>
                        </div>
                      </td>
                      <td>
                        <div>
                          <strong className="text-primary">{formatCurrency(user.stats?.costs?.total)}</strong>
                          <br />
                          <small className="text-muted">
                            Token: {(user.stats?.totalTokens?.ai?.input || 0) + (user.stats?.totalTokens?.ai?.output || 0)}
                          </small>
                        </div>
                      </td>
                      <td>
                        <small>{formatDate(user.lastActive)}</small>
                      </td>
                      <td>
                        <Form.Check
                          type="switch"
                          id={`ai-switch-${user.userId}`}
                          checked={!!user.aiEnabled}
                          onChange={(e) => toggleUserAI(user.userId, e.target.checked)}
                        />
                      </td>
                      <td>
                        <div className="d-flex gap-2">
                          <Button
                            variant="outline-primary"
                            size="sm"
                            onClick={() => handleShowUserDetails(user)}
                          >
                            <i className="fas fa-eye"></i>
                          </Button>
                          <Button
                            variant="outline-success"
                            size="sm"
                            onClick={() => handleNavigateToChat(user.userId)}
                          >
                            <i className="fas fa-comments"></i>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="text-center py-5">
                      <i className="fas fa-users fa-3x text-muted mb-3"></i>
                      <h5 className="text-muted">ไม่พบผู้ใช้งาน</h5>
                      <p className="text-muted">
                        {searchTerm ? 'ไม่พบผู้ใช้ที่ตรงกับการค้นหา' : 'ยังไม่มีผู้ใช้งานในระบบ'}
                      </p>
                    </td>
                  </tr>
                )}
              </tbody>
            </Table>
          </div>
        </Card.Body>
      </Card>

      {/* User Details Modal */}
      <Modal show={showModal} onHide={() => setShowModal(false)} size="lg">
        <Modal.Header closeButton>
          <Modal.Title>
            <i className="fas fa-user me-2"></i>
            รายละเอียดผู้ใช้
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {selectedUser && (
            <Row>
              <Col md={4} className="text-center mb-4 mb-md-0">
                <UserAvatar
                  userId={selectedUser.userId}
                  displayName={selectedUser.displayName}
                  pictureUrl={selectedUser.pictureUrl}
                  size={80}
                />
                <h5 className="mt-3 mb-1">{selectedUser.displayName}</h5>
                <p className="text-muted small">{selectedUser.userId}</p>
                <Badge
                  bg={selectedUser.aiEnabled ? 'success' : 'secondary'}
                  className="badge-custom"
                >
                  {selectedUser.aiEnabled ? 'AI เปิดใช้งาน' : 'AI ปิดใช้งาน'}
                </Badge>
              </Col>
              <Col md={8}>
                <h6 className="text-primary mb-3">สถิติการใช้งาน</h6>
                <Row>
                  <Col sm={6}>
                    <div className="mb-3">
                      <strong>ข้อความทั้งหมด:</strong>
                      <div className="ms-2">
                        <div>API: {selectedUser.stats?.totalMessages || 0}</div>
                        <div>AI: {selectedUser.stats?.aiMessages || 0}</div>
                        <div className="fw-bold">รวม: {(selectedUser.stats?.totalMessages || 0) + (selectedUser.stats?.aiMessages || 0)}</div>
                      </div>
                    </div>
                    <div className="mb-3">
                      <strong>ออนไลน์ล่าสุด:</strong>
                      <div className="ms-2">{formatDate(selectedUser.lastActive)}</div>
                    </div>
                  </Col>
                  <Col sm={6}>
                    <div className="mb-3">
                      <strong>Token ที่ใช้:</strong>
                      <div className="ms-2">
                        <div>Input: {selectedUser.stats?.totalTokens?.ai?.input || 0}</div>
                        <div>Output: {selectedUser.stats?.totalTokens?.ai?.output || 0}</div>
                        <div className="fw-bold">รวม: {(selectedUser.stats?.totalTokens?.ai?.input || 0) + (selectedUser.stats?.totalTokens?.ai?.output || 0)}</div>
                      </div>
                    </div>
                    <div className="mb-3">
                      <strong>ค่าใช้จ่าย AI:</strong>
                      <div className="ms-2">
                        <div>Input: {formatCurrency(selectedUser.stats?.costs?.input)}</div>
                        <div>Output: {formatCurrency(selectedUser.stats?.costs?.output)}</div>
                        <div className="fw-bold text-primary">รวม: {formatCurrency(selectedUser.stats?.costs?.total)}</div>
                      </div>
                    </div>
                  </Col>
                </Row>
              </Col>
            </Row>
          )}
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={() => setShowModal(false)}>
            ปิด
          </Button>
          {selectedUser && (
            <Button
              variant="primary"
              onClick={() => {
                if (selectedUser) {
                  setShowModal(false);
                  handleNavigateToChat(selectedUser.userId);
                }
              }}
            >
              <i className="fas fa-comments me-2"></i>
              เริ่มแชท
            </Button>
          )}
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default UsersPage;