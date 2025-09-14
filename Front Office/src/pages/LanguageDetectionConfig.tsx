// src/pages/LanguageDetectionConfig.tsx
import React, { useState, useEffect, useCallback } from 'react';
import { getConfiguration, updateConfiguration, resetConfiguration } from '../services/configurationApi';

const styles = {
    cardHeader: { backgroundColor: '#312783', color: '#FFFFFF' },
    buttonPrimary: { backgroundColor: '#EF7D00', borderColor: '#EF7D00', color: '#FFFFFF' },
    buttonSecondary: { borderColor: '#312783', color: '#312783' }
};

const LanguageDetectionConfig: React.FC = () => {
    const [config, setConfig] = useState<any>(null);

    const fetchData = useCallback(async () => {
        const response = await getConfiguration('language-detection');
        if (response.success) setConfig(response.config);
    }, []);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { id, value, type } = e.target;
        const checked = (e.target as HTMLInputElement).checked;

        if (id === 'supportedLanguages') {
             setConfig((prev: any) => ({ ...prev, [id]: value.split(',').map(s => s.trim()) }));
        } else {
             setConfig((prev: any) => ({ ...prev, [id]: type === 'checkbox' ? checked : (e.target.type === 'number' ? Number(value) : value) }));
        }
    };
    
    const handleSave = async () => {
        await updateConfiguration('language-detection', config);
        alert('Settings saved!');
    };

    const handleReset = async () => {
        if(window.confirm('Reset to default?')) {
            await resetConfiguration('language-detection');
            fetchData();
            alert('Settings reset.');
        }
    };

    if (!config) return <div>Loading...</div>;

    return (
        <div className="container-fluid">
            <div className="card shadow-sm">
                <div className="card-header" style={styles.cardHeader}>
                    <h4 className="mb-0">Language Detection Configuration</h4>
                </div>
                <div className="card-body">
                    <div className="form-check form-switch mb-3">
                        <input className="form-check-input" type="checkbox" id="enabled" checked={config.enabled} onChange={handleInputChange} />
                        <label className="form-check-label" htmlFor="enabled">Enabled</label>
                    </div>
                    <div className="row g-3">
                        <div className="col-md-6"><label>Min Text Length</label><input type="number" className="form-control" id="minTextLength" value={config.minTextLength} onChange={handleInputChange} /></div>
                        <div className="col-md-6"><label>English Confidence Threshold</label><input type="number" step="0.01" className="form-control" id="englishConfidenceThreshold" value={config.englishConfidenceThreshold} onChange={handleInputChange} /></div>
                        <div className="col-md-6"><label>Min English Words Ratio</label><input type="number" step="0.01" className="form-control" id="minEnglishWordsRatio" value={config.minEnglishWordsRatio} onChange={handleInputChange} /></div>
                        <div className="col-md-6"><label>Min English Words</label><input type="number" className="form-control" id="minEnglishWords" value={config.minEnglishWords} onChange={handleInputChange} /></div>
                        <div className="col-md-6"><label>Cache Timeout (ms)</label><input type="number" className="form-control" id="cacheTimeout" value={config.cacheTimeout} onChange={handleInputChange} /></div>
                        <div className="col-md-6 d-flex align-items-end">
                            <div className="form-check form-switch mb-1">
                                <input className="form-check-input" type="checkbox" id="lockAfterFirstDetection" checked={config.lockAfterFirstDetection} onChange={handleInputChange} />
                                <label className="form-check-label">Lock After First Detection</label>
                            </div>
                        </div>
                        <div className="col-md-6"><label>Supported Languages (comma-separated)</label><input type="text" className="form-control" id="supportedLanguages" value={config.supportedLanguages.join(', ')} onChange={handleInputChange} /></div>
                        <div className="col-md-6"><label>Default Language</label>
                            <select className="form-select" id="defaultLanguage" value={config.defaultLanguage} onChange={handleInputChange}>
                                {config.supportedLanguages.map((lang: string) => <option key={lang} value={lang}>{lang}</option>)}
                            </select>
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
export default LanguageDetectionConfig;