import React from 'react';
import { Alert } from 'react-bootstrap';

interface ErrorBoundaryState {
  hasError: boolean;
  error?: Error;
  errorInfo?: React.ErrorInfo;
}

// The props and state types are now correctly placed within < >
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error('Error caught by boundary:', error, errorInfo);
    this.setState({ errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="container-fluid p-4">
          <Alert variant="danger">
            <Alert.Heading>
              <i className="fas fa-exclamation-triangle me-2"></i>
              เกิดข้อผิดพลาด
            </Alert.Heading>
            <p>มีบางอย่างผิดพลาดกับแอปพลิเคชัน กรุณารีเฟรชหน้าเว็บ</p>
            <hr />
            <div className="d-flex justify-content-end gap-2">
              <button 
                className="btn btn-outline-secondary"
                onClick={() => this.setState({ hasError: false, error: undefined, errorInfo: undefined })}
              >
                <i className="fas fa-redo me-1"></i>
                ลองใหม่
              </button>
              <button 
                className="btn btn-outline-danger"
                onClick={() => window.location.reload()}
              >
                <i className="fas fa-sync-alt me-1"></i>
                รีเฟรช
              </button>
            </div>
            {process.env.NODE_ENV === 'development' && this.state.error && (
              <details className="mt-3">
                <summary className="btn btn-link p-0">รายละเอียดข้อผิดพลาด (Development)</summary>
                <pre className="mt-2 small text-danger" style={{ fontSize: '0.8rem', maxHeight: '300px', overflow: 'auto' }}>
                  {this.state.error.toString()}
                  {this.state.error.stack}
                  {this.state.errorInfo && (
                    <>
                      {'\n\nComponent Stack:'}
                      {this.state.errorInfo.componentStack}
                    </>
                  )}
                </pre>
              </details>
            )}
          </Alert>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;