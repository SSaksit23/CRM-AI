// src/pages/ProductSearchConfig.tsx
import React, { useState, useEffect, useCallback } from 'react';
import { getConfiguration, updateConfiguration, resetConfiguration } from '../services/configurationApi';
import 'bootstrap/dist/css/bootstrap.min.css';

const styles = {
  cardHeader: {
    backgroundColor: '#312783',
    color: '#FFFFFF',
  },
  buttonPrimary: {
    backgroundColor: '#EF7D00',
    borderColor: '#EF7D00',
    color: '#FFFFFF',
  },
  buttonSecondary: {
    borderColor: '#312783',
    color: '#312783',
  }
};

const ProductSearchConfig: React.FC = () => {
    const [config, setConfig] = useState<any>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchData = useCallback(async () => {
        try {
            setIsLoading(true);
            setError(null);
            const response = await getConfiguration('product-search');
            if (response.success) {
                setConfig(response.config);
            } else {
                throw new Error(response.error || 'Failed to fetch config');
            }
        } catch (err: any) {
            setError(err.message || 'An unexpected error occurred.');
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { id, value, type, checked } = e.target;
        const keys = id.split('.');
        
        setConfig((prevConfig: any) => {
            let newConfig = { ...prevConfig };
            let current = newConfig;
            for (let i = 0; i < keys.length - 1; i++) {
                current = current[keys[i]];
            }
            current[keys[keys.length - 1]] = type === 'checkbox' ? checked : (type === 'number' ? parseFloat(value) || 0 : value);
            return newConfig;
        });
    };

    const handleSave = async () => {
        if (!config) return;
        try {
            await updateConfiguration('product-search', config);
            alert('Product Search configuration saved successfully!');
            fetchData();
        } catch (err) {
            alert('Failed to save configuration.');
        }
    };

    const handleReset = async () => {
        if (window.confirm('Are you sure you want to reset to default settings?')) {
            try {
                await resetConfiguration('product-search');
                alert('Product Search configuration has been reset.');
                fetchData();
            } catch (err) {
                alert('Failed to reset configuration.');
            }
        }
    };

    if (isLoading) return <div className="d-flex justify-content-center align-items-center" style={{ height: '80vh' }}><div className="spinner-border text-primary" role="status"><span className="visually-hidden">Loading...</span></div></div>;
    if (error) return <div className="alert alert-danger">Error: {error}</div>;
    if (!config) return <div className="alert alert-warning">No configuration data found.</div>;

    return (
        <div className="container-fluid">
            <div className="card shadow-sm">
                <div className="card-header" style={styles.cardHeader}>
                    <h4 className="mb-0">Product Search Configuration</h4>
                </div>
                <div className="card-body">
                    <div className="row g-4">
                        {/* Basic Settings */}
                        <div className="col-md-6">
                            <h5>Basic Settings</h5>
                            <div className="mb-3">
                                <label htmlFor="topResults" className="form-label">Top Results</label>
                                <input type="number" className="form-control" id="topResults" value={config.topResults || ''} onChange={handleInputChange} />
                            </div>
                            <div className="mb-3">
                                <label htmlFor="contextWindow" className="form-label">Context Window</label>
                                <input type="number" className="form-control" id="contextWindow" value={config.contextWindow || ''} onChange={handleInputChange} />
                            </div>
                            <div className="mb-3">
                                <label htmlFor="relevanceThreshold" className="form-label">Relevance Threshold</label>
                                <input type="number" step="0.01" className="form-control" id="relevanceThreshold" value={config.relevanceThreshold || ''} onChange={handleInputChange} />
                            </div>
                             <div className="mb-3">
                                <label htmlFor="embeddingBoostFactor" className="form-label">Embedding Boost Factor</label>
                                <input type="number" step="0.1" className="form-control" id="embeddingBoostFactor" value={config.embeddingBoostFactor || ''} onChange={handleInputChange} />
                            </div>
                        </div>

                        {/* Score Thresholds */}
                        <div className="col-md-6">
                            <h5>Score Thresholds</h5>
                            {config.scoreThresholds && Object.entries(config.scoreThresholds).map(([key, value]) => (
                                <div className="mb-2" key={key}>
                                    <label htmlFor={`scoreThresholds.${key}`} className="form-label text-capitalize">{key.replace(/([A-Z])/g, ' $1')}</label>
                                    <input type="number" className="form-control" id={`scoreThresholds.${key}`} value={value as number} onChange={handleInputChange} />
                                </div>
                            ))}
                        </div>

                        {/* Search Methods */}
                        <div className="col-md-6">
                            <h5>Search Methods</h5>
                             {config.searchMethods && Object.entries(config.searchMethods).map(([key, value]) => (
                                <div className="form-check form-switch mb-2" key={key}>
                                    <input className="form-check-input" type="checkbox" id={`searchMethods.${key}`} checked={!!value} onChange={handleInputChange} />
                                    <label className="form-check-label text-capitalize" htmlFor={`searchMethods.${key}`}>{key.replace(/([A-Z])/g, ' $1')}</label>
                                </div>
                            ))}
                        </div>
                         {/* Caching & Cleanup */}
                        <div className="col-md-6">
                            <h5>Caching (TTL in seconds)</h5>
                             {config.caching && Object.entries(config.caching).map(([key, value]) => (
                                <div className="mb-2" key={key}>
                                    <label htmlFor={`caching.${key}`} className="form-label text-capitalize">{key.replace(/([A-Z])/g, ' $1')}</label>
                                    <input type="number" className="form-control" id={`caching.${key}`} value={value as number} onChange={handleInputChange} />
                                </div>
                            ))}
                             <h5 className="mt-4">Cleanup (in ms)</h5>
                            {config.cleanup && Object.entries(config.cleanup).map(([key, value]) => (
                                <div className="mb-2" key={key}>
                                    <label htmlFor={`cleanup.${key}`} className="form-label text-capitalize">{key.replace(/([A-Z])/g, ' $1')}</label>
                                    <input type="number" className="form-control" id={`cleanup.${key}`} value={value as number} onChange={handleInputChange} />
                                </div>
                            ))}
                        </div>
                    </div>
                    
                    <hr className="my-4" />

                    <div className="d-flex justify-content-end gap-2">
                        <button className="btn" style={styles.buttonSecondary} onClick={handleReset}>Reset to Defaults</button>
                        <button className="btn" style={styles.buttonPrimary} onClick={handleSave}>Save Changes</button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ProductSearchConfig;