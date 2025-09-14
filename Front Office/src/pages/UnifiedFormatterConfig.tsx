// src/pages/UnifiedFormatterConfig.tsx
import React, { useState, useEffect, useCallback } from 'react';
import { getConfiguration, updateConfiguration, resetConfiguration } from '../services/configurationApi';

const styles = {
    cardHeader: { backgroundColor: '#312783', color: '#FFFFFF' },
    buttonPrimary: { backgroundColor: '#EF7D00', borderColor: '#EF7D00', color: '#FFFFFF' },
    buttonSecondary: { borderColor: '#312783', color: '#312783' }
};

const UnifiedFormatterConfig: React.FC = () => {
    const [config, setConfig] = useState<any>(null);

    const fetchData = useCallback(async () => {
        const response = await getConfiguration('unified-formatter');
        if (response.success) setConfig(response.config);
    }, []);

    useEffect(() => { fetchData(); }, [fetchData]);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { id, value, type, checked } = e.target;
        const keys = id.split('.');
        setConfig((prev: any) => {
            const newConfig = JSON.parse(JSON.stringify(prev));
            let current = newConfig;
            keys.slice(0, -1).forEach(key => current = current[key]);
            current[keys[keys.length - 1]] = type === 'checkbox' ? checked : (type === 'number' ? Number(value) : value);
            return newConfig;
        });
    };
    
    const handleSave = async () => {
        await updateConfiguration('unified-formatter', config);
        alert('Settings saved!');
    };

    const handleReset = async () => {
        if(window.confirm('Reset to default?')) {
            await resetConfiguration('unified-formatter');
            fetchData();
            alert('Settings reset.');
        }
    };
    
    if (!config) return <div>Loading...</div>;

    return (
        <div className="container-fluid">
            <div className="card shadow-sm">
                <div className="card-header" style={styles.cardHeader}>
                    <h4 className="mb-0">Unified Context Formatter Configuration</h4>
                </div>
                <div className="card-body">
                    <div className="form-check form-switch mb-4">
                        <input className="form-check-input" type="checkbox" id="enabled" checked={config.enabled} onChange={handleInputChange} />
                        <label className="form-check-label" htmlFor="enabled">Enable Formatter</label>
                    </div>
                    <div className="row g-4">
                        <div className="col-lg-4"><h5>Knowledge Context</h5>
                            {Object.entries(config.sections.knowledgeContext).map(([key, val]) => (
                                <div className="form-check form-switch" key={key}>
                                    <input className="form-check-input" type="checkbox" id={`sections.knowledgeContext.${key}`} checked={!!val} onChange={handleInputChange}/>
                                    <label className="form-check-label text-capitalize">{key}</label>
                                </div>
                            ))}
                        </div>
                        <div className="col-lg-4"><h5>Product Context</h5>
                             {Object.entries(config.sections.productContext).map(([key, val]) => (
                                <div className="form-check form-switch" key={key}>
                                    <input className="form-check-input" type="checkbox" id={`sections.productContext.${key}`} checked={!!val} onChange={handleInputChange}/>
                                    <label className="form-check-label text-capitalize">{key}</label>
                                </div>
                            ))}
                        </div>
                        <div className="col-lg-4"><h5>Context Integration</h5>
                             {Object.entries(config.sections.contextIntegration).map(([key, val]) => (
                                <div className="form-check form-switch" key={key}>
                                    <input className="form-check-input" type="checkbox" id={`sections.contextIntegration.${key}`} checked={!!val} onChange={handleInputChange}/>
                                    <label className="form-check-label text-capitalize">{key}</label>
                                </div>
                            ))}
                        </div>
                    </div>
                    <hr/>
                    <h5>Formatting</h5>
                    <div className="row g-3">
                         {Object.entries(config.formatting.separators).map(([key, val]) => (
                            <div className="col-md-4" key={key}><label>{key} Separator</label><input type="text" className="form-control" id={`formatting.separators.${key}`} value={val as string} onChange={handleInputChange} /></div>
                         ))}
                         {Object.entries(config.formatting.indentation).map(([key, val]) => (
                            <div className="col-md-4" key={key}><label>Indentation {key}</label><input type="text" className="form-control" id={`formatting.indentation.${key}`} value={val as string} onChange={handleInputChange} /></div>
                         ))}
                         <div className="col-12">
                             <h5>Confidence Display</h5>
                             <div className="form-check form-switch"><input className="form-check-input" type="checkbox" id="formatting.confidenceDisplay.enabled" checked={config.formatting.confidenceDisplay.enabled} onChange={handleInputChange}/><label>Enabled</label></div>
                             <label>Format</label><input type="text" className="form-control" id="formatting.confidenceDisplay.format" value={config.formatting.confidenceDisplay.format} onChange={handleInputChange}/>
                             <label>Threshold</label><input type="number" step="0.1" className="form-control" id="formatting.confidenceDisplay.threshold" value={config.formatting.confidenceDisplay.threshold} onChange={handleInputChange}/>
                         </div>
                    </div>
                     <hr className="my-4" />
                    <div className="d-flex justify-content-end gap-2">
                        <button className="btn" style={styles.buttonSecondary} onClick={handleReset}>Reset</button>
                        <button className="btn" style={styles.buttonPrimary} onClick={handleSave}>Save</button>
                    </div>
                </div>
            </div>
        </div>
    );
};
export default UnifiedFormatterConfig;