// src/pages/SyncUploadPage.tsx
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { socketService } from '../services/socket';
import { apiCall } from '../services/apiCore';
import type { ApiResponse } from '../types';
import LoadingSpinner from '../components/LoadingSpinner';

// Interfaces
interface SyncOptions {
  syncImages: boolean;
  syncStock: boolean;
  syncPrices: boolean;
  syncDetails: boolean;
  syncDescriptions: boolean;
  syncCategories: boolean;
  syncRelatedProducts: boolean;
  syncCompatibleProducts: boolean;
  syncVoodooPricing: boolean;
  overwriteExisting: boolean;
  preserveProductionLinks: boolean;
}

interface SyncPreset {
  name: string;
  description: string;
  estimatedTime: string;
  icon: string;
  options: SyncOptions;
}

interface SyncCategory {
  name: string;
  fields: string[];
  description: string;
}

interface SyncOptionInfo {
  label: string;
  description: string;
  default: boolean;
  impact: 'high' | 'medium' | 'low';
}

interface Schedule {
  id: string;
  name: string;
  type: 'sync-all' | 'upload-all' | 'sync-and-upload';
  cronExpression?: string;
  intervalType?: 'minutes' | 'hours';
  intervalValue?: number;
  syncOptions?: SyncOptions;
  description?: string;
  enabled: boolean;
  lastRun?: number;
  nextRun?: number;
  lastStatus?: 'success' | 'failed' | 'running';
  lastError?: string;
  createdAt: number;
  updatedAt: number;
}

interface ScheduleResult {
  syncedCount?: number;
  totalUrls?: number;
  uploadedCount?: number;
  totalUploads?: number;
  duration?: number;
  errors?: string[];
  syncOptionsUsed?: SyncOptions;
}

interface CountdownTime {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

interface Alert {
  id: string;
  type: 'success' | 'danger' | 'warning' | 'info';
  message: string;
  timestamp: number;
}

interface SyncOptionsData {
  available: Record<string, SyncOptionInfo>;
  presets: Record<string, SyncPreset>;
  categories: Record<string, SyncCategory>;
}

const SyncUploadPage: React.FC = () => {
  // State
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [countdown, setCountdown] = useState<CountdownTime | null>(null);
  const [nextSchedule, setNextSchedule] = useState<Schedule | null>(null);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    callback: () => void;
  } | null>(null);
  
  // Sync Options State
  const [syncOptionsData, setSyncOptionsData] = useState<SyncOptionsData | null>(null);
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [currentSyncOptions, setCurrentSyncOptions] = useState<SyncOptions>({
    syncImages: true,
    syncStock: true,
    syncPrices: true,
    syncDetails: true,
    syncDescriptions: true,
    syncCategories: true,
    syncRelatedProducts: true,
    syncCompatibleProducts: true,
    syncVoodooPricing: true,
    overwriteExisting: false,
    preserveProductionLinks: true
  });
  const [selectedPreset, setSelectedPreset] = useState<string>('');
  const [isAdvancedMode, setIsAdvancedMode] = useState(false);
  
  // Form state
  const [customScheduleForm, setCustomScheduleForm] = useState({
    name: '',
    intervalValue: 30,
    intervalType: 'minutes' as 'minutes' | 'hours',
    useSyncOptions: false
  });

  // Refs
  const countdownIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Format helpers
  const formatScheduleType = (type: Schedule['type']): string => {
    switch (type) {
      case 'sync-all': return 'Sync สินค้า';
      case 'upload-all': return 'Upload สินค้า';
      case 'sync-and-upload': return 'Sync และ Upload สินค้า';
      default: return type;
    }
  };

  const formatStatusSimple = (schedule: Schedule): string => {
    if (!schedule.lastStatus) return 'ยังไม่เคยทำงาน';
    
    switch (schedule.lastStatus) {
      case 'success': return 'สำเร็จ';
      case 'failed': return 'ล้มเหลว';
      case 'running': return 'กำลังทำงาน';
      default: return 'ไม่ทราบสถานะ';
    }
  };

  const formatResultSummary = (result: ScheduleResult): string => {
    if (!result) return '';
    
    let summary = '';
    
    if (result.syncedCount !== undefined) {
      summary += `Sync: ${result.syncedCount}/${result.totalUrls} รายการ `;
    }
    
    if (result.uploadedCount !== undefined) {
      summary += `Upload: ${result.uploadedCount}/${result.totalUploads} รายการ`;
    }
    
    return summary;
  };

  const formatSyncOptions = (options: SyncOptions | undefined): string => {
    if (!options) return 'ทั้งหมด';
    
    const enabledOptions = Object.entries(options)
      .filter(([key, value]) => value && key.startsWith('sync'))
      .map(([key]) => {
        switch (key) {
          case 'syncImages': return 'รูปภาพ';
          case 'syncStock': return 'สต็อก';
          case 'syncPrices': return 'ราคา';
          case 'syncDetails': return 'รายละเอียด';
          case 'syncDescriptions': return 'คำอธิบาย';
          case 'syncCategories': return 'หมวดหมู่';
          case 'syncRelatedProducts': return 'สินค้าเกี่ยวข้อง';
          case 'syncCompatibleProducts': return 'สินค้าเข้ากันได้';
          case 'syncVoodooPricing': return 'ราคาขั้นบันได';
          default: return key.replace('sync', '');
        }
      });
    
    if (enabledOptions.length === 0) return 'ไม่มี';
    if (enabledOptions.length >= 8) return 'ทั้งหมด';
    
    return enabledOptions.join(', ');
  };

  // Alert management
  const showAlert = useCallback((type: Alert['type'], message: string) => {
    const newAlert: Alert = {
      id: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type,
      message,
      timestamp: Date.now()
    };
    
    setAlerts(prev => [...prev, newAlert]);
    
    // Auto-dismiss after 5 seconds
    setTimeout(() => {
      setAlerts(prev => prev.filter(alert => alert.id !== newAlert.id));
    }, 5000);
  }, []);

  const dismissAlert = useCallback((alertId: string) => {
    setAlerts(prev => prev.filter(alert => alert.id !== alertId));
  }, []);

  // Load sync options data
  const loadSyncOptions = useCallback(async () => {
    try {
      const response: ApiResponse<{ syncOptions: SyncOptionsData }> = await apiCall('/api/schedules/sync-options');
      
      if (response.success && response.data) {
        setSyncOptionsData(response.data.syncOptions);
      } else {
        throw new Error(response.error || 'Failed to load sync options');
      }
    } catch (error: any) {
      console.error('Error loading sync options:', error);
      showAlert('warning', 'ไม่สามารถโหลดข้อมูลตัวเลือก Sync ได้');
    }
  }, [showAlert]);

  // API calls
  const loadSchedules = useCallback(async () => {
    try {
      setLoading(true);
      const response: ApiResponse<{ schedules: Schedule[] }> = await apiCall('/api/schedules');
      
      if (response.success && response.data) {
        setSchedules(response.data.schedules);
        updateNextRunCountdown(response.data.schedules);
      } else {
        throw new Error(response.error || 'Failed to load schedules');
      }
    } catch (error: any) {
      console.error('Error loading schedules:', error);
      showAlert('danger', `Error loading schedules: ${error.message}`);
      setSchedules([]);
    } finally {
      setLoading(false);
    }
  }, [showAlert]);

  const createIntervalSchedule = useCallback(async (
    value: number, 
    type: 'minutes' | 'hours', 
    syncOptions?: SyncOptions
  ) => {
    try {
      const scheduleData: Partial<Schedule> = {
        name: `Sync และ Upload ทุกๆ ${value} ${type === 'minutes' ? 'นาที' : 'ชั่วโมง'}`,
        type: 'sync-and-upload',
        intervalType: type,
        intervalValue: value,
        syncOptions: syncOptions,
        description: `ตั้งเวลาอัตโนมัติทุกๆ ${value} ${type === 'minutes' ? 'นาที' : 'ชั่วโมง'}${
          syncOptions ? ` (${formatSyncOptions(syncOptions)})` : ''
        }`,
        enabled: true
      };

      // Disable existing schedules first
      await disableExistingSchedules();

      showAlert('info', 'กำลังตั้งเวลา...');

      const response: ApiResponse<{ schedule: Schedule }> = await apiCall('/api/schedules', {
        method: 'POST',
        body: JSON.stringify(scheduleData)
      });

      if (response.success && response.data) {
        await loadSchedules();
        showAlert('success', `ตั้งเวลาสำเร็จ: ทุกๆ ${value} ${type === 'minutes' ? 'นาที' : 'ชั่วโมง'}`);
        
        // Run the schedule now
        await runSchedule(response.data.schedule.id, true);
      } else {
        throw new Error(response.error || 'Failed to create schedule');
      }
    } catch (error: any) {
      showAlert('danger', `ตั้งเวลาไม่สำเร็จ: ${error.message}`);
    }
  }, [loadSchedules, showAlert]);

  const disableExistingSchedules = useCallback(async () => {
    try {
      const enabledSchedules = schedules.filter(s => 
        s.enabled && s.type === 'sync-and-upload'
      );

      for (const schedule of enabledSchedules) {
        await apiCall(`/api/schedules/${schedule.id}`, {
          method: 'PUT',
          body: JSON.stringify({ enabled: false })
        });
      }

      return true;
    } catch (error) {
      console.error('Error disabling existing schedules:', error);
      return false;
    }
  }, [schedules]);

  const toggleSchedule = useCallback(async (id: string, enabled: boolean) => {
    try {
      const schedule = schedules.find(s => s.id === id);
      if (!schedule) return;

      // If enabling, disable other schedules first
      if (enabled && schedule.type === 'sync-and-upload') {
        await disableExistingSchedules();
      }

      const response: ApiResponse = await apiCall(`/api/schedules/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ enabled })
      });

      if (response.success) {
        await loadSchedules();
        const action = enabled ? 'เปิดใช้งาน' : 'ปิดใช้งาน';
        showAlert('success', `${action}การตั้งเวลา "${schedule.name}" สำเร็จ`);
      } else {
        throw new Error(response.error || 'Failed to toggle schedule');
      }
    } catch (error: any) {
      showAlert('danger', error.message);
    }
  }, [schedules, disableExistingSchedules, loadSchedules, showAlert]);

  const deleteSchedule = useCallback(async (id: string) => {
    try {
      const response: ApiResponse = await apiCall(`/api/schedules/${id}`, {
        method: 'DELETE'
      });

      if (response.success) {
        await loadSchedules();
        showAlert('success', 'ลบการตั้งเวลาสำเร็จ');
      } else {
        throw new Error(response.error || 'Failed to delete schedule');
      }
    } catch (error: any) {
      showAlert('danger', error.message);
    }
  }, [loadSchedules, showAlert]);

  const runSchedule = useCallback(async (id: string, silent = false) => {
    try {
      const schedule = schedules.find(s => s.id === id);
      if (!schedule && !silent) return;

      if (!silent && schedule) {
        showAlert('info', `กำลังทำงาน: "${schedule.name}"...`);
      }

      const response: ApiResponse = await apiCall(`/api/schedules/${id}/run`, {
        method: 'POST'
      });

      if (response.success) {
        if (!silent && schedule) {
          showAlert('success', `เริ่มทำงานโดยตรง: "${schedule.name}"`);
        }
      } else {
        throw new Error(response.error || 'Failed to run schedule');
      }
    } catch (error: any) {
      if (!silent) {
        showAlert('danger', error.message);
      }
    }
  }, [schedules, showAlert]);

  // Sync Options Handlers
  const handlePresetChange = useCallback((presetKey: string) => {
    if (!syncOptionsData?.presets[presetKey]) return;
    
    setSelectedPreset(presetKey);
    setCurrentSyncOptions(syncOptionsData.presets[presetKey].options);
    setIsAdvancedMode(false);
  }, [syncOptionsData]);

  const handleSyncOptionChange = useCallback((key: keyof SyncOptions, value: boolean) => {
    setCurrentSyncOptions(prev => ({ ...prev, [key]: value }));
    setSelectedPreset(''); // Clear preset when manually changing
    setIsAdvancedMode(true);
  }, []);

  const resetToDefaults = useCallback(() => {
    if (!syncOptionsData) return;
    
    const defaultOptions: SyncOptions = {
      syncImages: true,
      syncStock: true,
      syncPrices: true,
      syncDetails: true,
      syncDescriptions: true,
      syncCategories: true,
      syncRelatedProducts: true,
      syncCompatibleProducts: true,
      syncVoodooPricing: true,
      overwriteExisting: false,
      preserveProductionLinks: true
    };
    
    setCurrentSyncOptions(defaultOptions);
    setSelectedPreset('fullSync');
    setIsAdvancedMode(false);
  }, [syncOptionsData]);

  // Countdown management
  const updateNextRunCountdown = useCallback((scheduleList: Schedule[]) => {
    // Clear existing interval
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }

    // Find next scheduled run
    const activeSchedules = scheduleList.filter(s => s.enabled && s.nextRun);
    
    if (activeSchedules.length === 0) {
      setNextSchedule(null);
      setCountdown(null);
      return;
    }

    // Sort by next run time
    activeSchedules.sort((a, b) => (a.nextRun || 0) - (b.nextRun || 0));
    const nextSched = activeSchedules[0];
    setNextSchedule(nextSched);

    // Start countdown
    const updateCountdown = () => {
      if (!nextSched.nextRun) return;
      
      const now = new Date().getTime();
      const targetTime = new Date(nextSched.nextRun).getTime();
      const diff = targetTime - now;

      if (diff <= 0) {
        setCountdown(null);
        if (countdownIntervalRef.current) {
          clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
        // Reload schedules after a short delay
        setTimeout(() => loadSchedules(), 5000);
        return;
      }

      const days = Math.floor(diff / (1000 * 60 * 60 * 24));
      const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
      const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const seconds = Math.floor((diff % (1000 * 60)) / 1000);

      setCountdown({ days, hours, minutes, seconds });
    };

    updateCountdown();
    countdownIntervalRef.current = setInterval(updateCountdown, 1000);
  }, [loadSchedules]);

  // Event handlers
  const handleQuickInterval = useCallback((value: number, type: 'minutes' | 'hours') => {
    const title = type === 'minutes' ? 'นาที' : 'ชั่วโมง';
    
    setConfirmAction({
      title: 'ยืนยันการตั้งเวลา',
      message: `คุณต้องการตั้งเวลา Sync และ Upload สินค้า ทุกๆ ${value} ${title} หรือไม่?`,
      callback: () => createIntervalSchedule(value, type)
    });
    setShowConfirmModal(true);
  }, [createIntervalSchedule]);

  const handleQuickIntervalWithOptions = useCallback((value: number, type: 'minutes' | 'hours') => {
    setCustomScheduleForm(prev => ({
      ...prev,
      intervalValue: value,
      intervalType: type,
      useSyncOptions: true
    }));
    setShowSyncModal(true);
  }, []);

  const handleCustomSchedule = useCallback(async () => {
    try {
      const { name, intervalValue, intervalType, useSyncOptions } = customScheduleForm;
      
      if (!name.trim()) {
        showAlert('danger', 'กรุณาระบุชื่อการตั้งเวลา');
        return;
      }
      
      if (intervalValue < 1) {
        showAlert('danger', 'ค่าระยะเวลาต้องมากกว่า 0');
        return;
      }

      const syncOptions = useSyncOptions ? currentSyncOptions : undefined;

      setConfirmAction({
        title: 'ยืนยันการตั้งเวลา',
        message: `คุณต้องการตั้งเวลา "${name}" ทำงานทุกๆ ${intervalValue} ${intervalType === 'minutes' ? 'นาที' : 'ชั่วโมง'} หรือไม่?${
          syncOptions ? `<br><br><strong>ตัวเลือก Sync:</strong> ${formatSyncOptions(syncOptions)}` : ''
        }`,
        callback: async () => {
          const scheduleData: Partial<Schedule> = {
            name,
            type: 'sync-and-upload',
            intervalType,
            intervalValue,
            syncOptions,
            description: `ตั้งเวลากำหนดเองทุกๆ ${intervalValue} ${intervalType === 'minutes' ? 'นาที' : 'ชั่วโมง'}${
              syncOptions ? ` (${formatSyncOptions(syncOptions)})` : ''
            }`,
            enabled: true
          };

          await disableExistingSchedules();

          showAlert('info', 'กำลังตั้งเวลา...');

          const response: ApiResponse<{ schedule: Schedule }> = await apiCall('/api/schedules', {
            method: 'POST',
            body: JSON.stringify(scheduleData)
          });

          if (response.success && response.data) {
            setCustomScheduleForm({ name: '', intervalValue: 30, intervalType: 'minutes', useSyncOptions: false });
            await loadSchedules();
            showAlert('success', `ตั้งเวลา "${name}" สำเร็จ`);
            
            // Run the schedule now
            await runSchedule(response.data.schedule.id, true);
          } else {
            throw new Error(response.error || 'Failed to create schedule');
          }
        }
      });
      setShowConfirmModal(true);
    } catch (error: any) {
      showAlert('danger', `ตั้งเวลาไม่สำเร็จ: ${error.message}`);
    }
  }, [customScheduleForm, currentSyncOptions, showAlert, disableExistingSchedules, loadSchedules, runSchedule, formatSyncOptions]);

  const handleRunNow = useCallback(() => {
    setConfirmAction({
      title: 'ยืนยันการทำงาน',
      message: 'คุณต้องการ Sync และ Upload สินค้าทั้งหมด ตอนนี้เลยหรือไม่?',
      callback: async () => {
        try {
          showAlert('info', 'กำลังเริ่มทำงาน Sync และ Upload สินค้า...');

          const scheduleData: Partial<Schedule> = {
            name: `ทำงานทันที ${new Date().toLocaleString('th-TH')}`,
            type: 'sync-and-upload',
            description: 'การทำงานแบบทันที',
            enabled: true
          };

          const response: ApiResponse<{ schedule: Schedule }> = await apiCall('/api/schedules', {
            method: 'POST',
            body: JSON.stringify(scheduleData)
          });

          if (response.success && response.data) {
            await runSchedule(response.data.schedule.id, true);
            await loadSchedules();
          } else {
            throw new Error(response.error || 'Failed to create immediate schedule');
          }
        } catch (error: any) {
          showAlert('danger', `เกิดข้อผิดพลาด: ${error.message}`);
        }
      }
    });
    setShowConfirmModal(true);
  }, [showAlert, runSchedule, loadSchedules]);

  const handleRunNowWithOptions = useCallback(() => {
    setCustomScheduleForm(prev => ({ ...prev, useSyncOptions: true }));
    setShowSyncModal(true);
  }, []);

  const handleConfirmDelete = useCallback((id: string) => {
    const schedule = schedules.find(s => s.id === id);
    if (!schedule) return;
    
    setConfirmAction({
      title: 'ยืนยันการลบ',
      message: `คุณต้องการลบการตั้งเวลา "${schedule.name}" หรือไม่?`,
      callback: () => deleteSchedule(id)
    });
    setShowConfirmModal(true);
  }, [schedules, deleteSchedule]);

  const handleSyncModalConfirm = useCallback(async () => {
    const { intervalValue, intervalType, useSyncOptions } = customScheduleForm;
    
    if (useSyncOptions) {
      if (intervalValue && intervalType) {
        // Create schedule with options
        await createIntervalSchedule(intervalValue, intervalType, currentSyncOptions);
      } else {
        // Run now with options
        try {
          showAlert('info', 'กำลังเริ่มทำงาน Sync และ Upload สินค้าด้วยตัวเลือกที่กำหนด...');

          const scheduleData: Partial<Schedule> = {
            name: `ทำงานทันที (${formatSyncOptions(currentSyncOptions)}) ${new Date().toLocaleString('th-TH')}`,
            type: 'sync-and-upload',
            syncOptions: currentSyncOptions,
            description: `การทำงานแบบทันทีด้วยตัวเลือก: ${formatSyncOptions(currentSyncOptions)}`,
            enabled: true
          };

          const response: ApiResponse<{ schedule: Schedule }> = await apiCall('/api/schedules', {
            method: 'POST',
            body: JSON.stringify(scheduleData)
          });

          if (response.success && response.data) {
            await runSchedule(response.data.schedule.id, true);
            await loadSchedules();
          } else {
            throw new Error(response.error || 'Failed to create immediate schedule');
          }
        } catch (error: any) {
          showAlert('danger', `เกิดข้อผิดพลาด: ${error.message}`);
        }
      }
    }
    
    setShowSyncModal(false);
    setCustomScheduleForm(prev => ({ ...prev, useSyncOptions: false }));
  }, [customScheduleForm, currentSyncOptions, createIntervalSchedule, showAlert, runSchedule, loadSchedules, formatSyncOptions]);

  // Socket events
  useEffect(() => {
    // Listen for real-time updates
    const handleScheduleRunStarted = (data: { id: string; name: string; syncOptions?: SyncOptions }) => {
      const optionsText = data.syncOptions ? ` (${formatSyncOptions(data.syncOptions)})` : '';
      showAlert('info', `กำลังทำงาน: "${data.name}"${optionsText}`);
      loadSchedules();
    };

    const handleScheduleRunCompleted = (data: { 
      id: string; 
      name: string; 
      status: string; 
      error?: string;
      result?: ScheduleResult;
      syncOptions?: SyncOptions;
    }) => {
      if (data.status === 'success') {
        const resultText = data.result ? formatResultSummary(data.result) : '';
        const optionsText = data.syncOptions ? ` (${formatSyncOptions(data.syncOptions)})` : '';
        showAlert('success', `"${data.name}"${optionsText} ทำงานเสร็จสมบูรณ์ ${resultText}`);
      } else {
        showAlert('danger', `"${data.name}" เกิดข้อผิดพลาด: ${data.error}`);
      }
      loadSchedules();
    };

    socketService.on('schedule_run_started', handleScheduleRunStarted);
    socketService.on('schedule_run_completed', handleScheduleRunCompleted);

    return () => {
      socketService.off('schedule_run_started', handleScheduleRunStarted);
      socketService.off('schedule_run_completed', handleScheduleRunCompleted);
    };
  }, [showAlert, loadSchedules, formatResultSummary, formatSyncOptions]);

  // Initial load
  useEffect(() => {
    loadSchedules();
    loadSyncOptions();
    
    // Auto-refresh every minute
    const refreshInterval = setInterval(loadSchedules, 60000);
    
    return () => {
      clearInterval(refreshInterval);
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
      }
    };
  }, [loadSchedules, loadSyncOptions]);

  // Render countdown display
  const renderCountdown = () => {
    if (!nextSchedule) {
      return (
        <div className="alert alert-warning">
          <i className="fas fa-exclamation-triangle me-2"></i>
          ไม่มีการตั้งเวลาที่เปิดใช้งานอยู่ กรุณาตั้งเวลาและเปิดใช้งาน
        </div>
      );
    }

    if (!countdown) {
      return (
        <div className="text-center py-3">
          <span className="text-success fs-4">กำลังทำงาน...</span>
        </div>
      );
    }

    const { days, hours, minutes, seconds } = countdown;

    return (
      <div className="row">
        <div className="col-md-6">
          <div className="card border-0 shadow-sm bg-light p-3">
            <h4 className="text-center mb-3">{nextSchedule.name}</h4>
            <p className="text-center text-muted">{formatScheduleType(nextSchedule.type)}</p>
            {nextSchedule.syncOptions && (
              <div className="text-center mb-2">
                <span className="badge bg-info">
                  {formatSyncOptions(nextSchedule.syncOptions)}
                </span>
              </div>
            )}
            <div className="text-center">
              <div className="fs-1 fw-bold text-primary mb-2">
                {days > 0 && <span className="me-2">{days}d</span>}
                <span>{String(hours).padStart(2, '0')}</span>:
                <span>{String(minutes).padStart(2, '0')}</span>:
                <span>{String(seconds).padStart(2, '0')}</span>
              </div>
              <div className="text-muted">จนถึงการทำงานครั้งถัดไป</div>
            </div>
          </div>
        </div>
        <div className="col-md-6">
          <div className="card border-0 shadow-sm bg-light p-3">
            <h5>รายละเอียดการทำงาน</h5>
            <div className="list-group list-group-flush">
              <div className="list-group-item d-flex justify-content-between border-0 px-0">
                <span>ตั้งเวลา:</span>
               <strong>
                 {nextSchedule.intervalType ? 
                   `ทุกๆ ${nextSchedule.intervalValue} ${nextSchedule.intervalType === 'minutes' ? 'นาที' : 'ชั่วโมง'}` : 
                   nextSchedule.cronExpression
                 }
               </strong>
             </div>
             <div className="list-group-item d-flex justify-content-between border-0 px-0">
               <span>ครั้งถัดไป:</span>
               <strong>
                 {nextSchedule.nextRun ? 
                   new Date(nextSchedule.nextRun).toLocaleString('th-TH') : 
                   'ไม่ได้กำหนด'
                 }
               </strong>
             </div>
             <div className="list-group-item d-flex justify-content-between border-0 px-0">
               <span>ครั้งล่าสุด:</span>
               <strong>
                 {nextSchedule.lastRun ? 
                   new Date(nextSchedule.lastRun).toLocaleString('th-TH') : 
                   'ไม่มี'
                 }
               </strong>
             </div>
             <div className="list-group-item d-flex justify-content-between border-0 px-0">
               <span>สถานะ:</span>
               <strong className={
                 nextSchedule.lastStatus === 'success' ? 'text-success' : 
                 nextSchedule.lastStatus === 'failed' ? 'text-danger' : 
                 nextSchedule.lastStatus === 'running' ? 'text-warning' : ''
               }>
                 {formatStatusSimple(nextSchedule)}
               </strong>
             </div>
             {nextSchedule.syncOptions && (
               <div className="list-group-item d-flex justify-content-between border-0 px-0">
                 <span>ตัวเลือก Sync:</span>
                 <strong className="text-info">
                   {formatSyncOptions(nextSchedule.syncOptions)}
                 </strong>
               </div>
             )}
           </div>
         </div>
       </div>
     </div>
   );
 };

 // Render Sync Options Modal
 const renderSyncOptionsModal = () => {
   if (!syncOptionsData) return null;

   return (
     <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
       <div className="modal-dialog modal-xl">
         <div className="modal-content">
           <div className="modal-header">
             <h5 className="modal-title">
               <i className="fas fa-cogs me-2"></i>
               ตั้งค่าตัวเลือก Sync
             </h5>
             <button 
               type="button" 
               className="btn-close" 
               onClick={() => setShowSyncModal(false)}
             ></button>
           </div>
           <div className="modal-body">
             {/* Preset Selection */}
             <div className="mb-4">
               <h6 className="fw-bold mb-3">
                 <i className="fas fa-magic me-2"></i>
                 ชุดการตั้งค่าสำเร็จรูป
               </h6>
               <div className="row g-3">
                 {Object.entries(syncOptionsData.presets).map(([key, preset]) => (
                   <div key={key} className="col-md-6 col-lg-4">
                     <div 
                       className={`card h-100 cursor-pointer ${
                         selectedPreset === key ? 'border-primary bg-light' : 'border-secondary'
                       }`}
                       onClick={() => handlePresetChange(key)}
                       style={{ cursor: 'pointer' }}
                     >
                       <div className="card-body text-center">
                         <div className="fs-2 mb-2">{preset.icon}</div>
                         <h6 className="card-title">{preset.name}</h6>
                         <p className="card-text small text-muted">{preset.description}</p>
                         <div className="mt-2">
                           <span className={`badge ${
                             preset.estimatedTime === 'เร็วมาก' ? 'bg-success' :
                             preset.estimatedTime === 'เร็ว' ? 'bg-info' :
                             preset.estimatedTime === 'ปานกลาง' ? 'bg-warning' :
                             'bg-danger'
                           }`}>
                             {preset.estimatedTime}
                           </span>
                         </div>
                       </div>
                     </div>
                   </div>
                 ))}
               </div>
             </div>

             {/* Advanced Options Toggle */}
             <div className="mb-3">
               <div className="form-check form-switch">
                 <input 
                   className="form-check-input" 
                   type="checkbox" 
                   id="advancedMode"
                   checked={isAdvancedMode}
                   onChange={(e) => setIsAdvancedMode(e.target.checked)}
                 />
                 <label className="form-check-label" htmlFor="advancedMode">
                   <i className="fas fa-cog me-2"></i>
                   โหมดขั้นสูง (ตั้งค่าแบบละเอียด)
                 </label>
               </div>
             </div>

             {/* Advanced Options */}
             {isAdvancedMode && (
               <div className="border rounded p-3 bg-light">
                 <div className="d-flex justify-content-between align-items-center mb-3">
                   <h6 className="fw-bold mb-0">
                     <i className="fas fa-sliders-h me-2"></i>
                     ตั้งค่าขั้นสูง
                   </h6>
                   <button 
                     className="btn btn-sm btn-outline-secondary"
                     onClick={resetToDefaults}
                   >
                     <i className="fas fa-undo me-2"></i>
                     รีเซ็ตเป็นค่าเริ่มต้น
                   </button>
                 </div>

                 {/* Categories */}
                 {Object.entries(syncOptionsData.categories).map(([categoryKey, category]) => (
                   <div key={categoryKey} className="mb-4">
                     <h6 className="fw-bold text-primary mb-2">{category.name}</h6>
                     <p className="small text-muted mb-3">{category.description}</p>
                     
                     <div className="row g-2">
                       {category.fields.map(field => {
                         const optionInfo = syncOptionsData.available[field];
                         if (!optionInfo) return null;
                         
                         return (
                           <div key={field} className="col-md-6">
                             <div className="form-check">
                               <input 
                                 className="form-check-input" 
                                 type="checkbox" 
                                 id={field}
                                 checked={currentSyncOptions[field as keyof SyncOptions]}
                                 onChange={(e) => handleSyncOptionChange(field as keyof SyncOptions, e.target.checked)}
                               />
                               <label className="form-check-label" htmlFor={field}>
                                 <div className="d-flex align-items-center">
                                   <span className="me-2">{optionInfo.label}</span>
                                   <span className={`badge badge-sm ${
                                     optionInfo.impact === 'high' ? 'bg-danger' :
                                     optionInfo.impact === 'medium' ? 'bg-warning' :
                                     'bg-success'
                                   }`}>
                                     {optionInfo.impact === 'high' ? 'สูง' :
                                      optionInfo.impact === 'medium' ? 'ปานกลาง' : 'ต่ำ'}
                                   </span>
                                 </div>
                                 <div className="small text-muted">{optionInfo.description}</div>
                               </label>
                             </div>
                           </div>
                         );
                       })}
                     </div>
                   </div>
                 ))}
               </div>
             )}

             {/* Current Selection Summary */}
             <div className="alert alert-info">
               <h6 className="fw-bold mb-2">
                 <i className="fas fa-info-circle me-2"></i>
                 สรุปการเลือก
               </h6>
               <div className="row">
                 <div className="col-md-6">
                   <strong>ตัวเลือกที่เลือก:</strong>
                   <div className="mt-1">
                     {formatSyncOptions(currentSyncOptions)}
                   </div>
                 </div>
                 <div className="col-md-6">
                   <strong>ประมาณเวลา:</strong>
                   <div className="mt-1">
                     {selectedPreset && syncOptionsData.presets[selectedPreset] ? 
                       syncOptionsData.presets[selectedPreset].estimatedTime :
                       'ขึ้นอยู่กับตัวเลือกที่เลือก'
                     }
                   </div>
                 </div>
               </div>
             </div>
           </div>
           <div className="modal-footer">
             <button 
               type="button" 
               className="btn btn-secondary"
               onClick={() => setShowSyncModal(false)}
             >
               ยกเลิก
             </button>
             <button 
               type="button" 
               className="btn btn-primary"
               onClick={handleSyncModalConfirm}
             >
               <i className="fas fa-check me-2"></i>
               ยืนยันการตั้งค่า
             </button>
           </div>
         </div>
       </div>
     </div>
   );
 };

 return (
   <div className="container-fluid">
     <div className="d-flex justify-content-between align-items-center mb-4">
       <h1 className="h3 mb-0">ระบบตั้งเวลา Sync และ Upload สินค้าอัตโนมัติ</h1>
       <button 
         className="btn btn-outline-primary" 
         onClick={loadSchedules}
         disabled={loading}
       >
         <i className="fas fa-sync-alt me-2"></i>
         รีเฟรช
       </button>
     </div>

     {/* Alerts */}
     {alerts.map(alert => (
       <div key={alert.id} className={`alert alert-${alert.type} alert-dismissible fade show mb-3`}>
         <div dangerouslySetInnerHTML={{ __html: alert.message }} />
         <button 
           type="button" 
           className="btn-close" 
           onClick={() => dismissAlert(alert.id)}
         ></button>
       </div>
     ))}

     {/* Countdown Timer for Next Run */}
     <div className="card mb-4">
       <div className="card-header bg-primary text-white">
         <h5 className="mb-0">การทำงานครั้งถัดไป</h5>
       </div>
       <div className="card-body">
         {renderCountdown()}
       </div>
     </div>

     {/* Quick Schedule Buttons */}
     <div className="card mb-4">
       <div className="card-header bg-success text-white">
         <h5 className="mb-0">ตั้งเวลาแบบด่วน</h5>
       </div>
       <div className="card-body">
         <p>ตั้งเวลา Sync และ Upload สินค้าทุกๆ:</p>
         
         <div className="d-flex flex-wrap gap-2 mb-3">
           <button className="btn btn-outline-primary" onClick={() => handleQuickInterval(5, 'minutes')}>
             5 นาที
           </button>
           <button className="btn btn-outline-primary" onClick={() => handleQuickInterval(15, 'minutes')}>
             15 นาที
           </button>
           <button className="btn btn-outline-primary" onClick={() => handleQuickInterval(30, 'minutes')}>
             30 นาที
           </button>
           <button className="btn btn-outline-primary" onClick={() => handleQuickInterval(1, 'hours')}>
             1 ชั่วโมง
           </button>
           <button className="btn btn-outline-primary" onClick={() => handleQuickInterval(3, 'hours')}>
             3 ชั่วโมง
           </button>
           <button className="btn btn-outline-primary" onClick={() => handleQuickInterval(6, 'hours')}>
             6 ชั่วโมง
           </button>
           <button className="btn btn-outline-primary" onClick={() => handleQuickInterval(12, 'hours')}>
             12 ชั่วโมง
           </button>
           <button className="btn btn-outline-primary" onClick={() => handleQuickInterval(24, 'hours')}>
             24 ชั่วโมง
           </button>
         </div>
         
         <div className="d-flex flex-wrap gap-2">
           <button className="btn btn-success" onClick={handleRunNow}>
             <i className="fas fa-play me-2"></i>
             Sync และ Upload ทันที
           </button>
           <button className="btn btn-outline-success" onClick={() => handleQuickIntervalWithOptions(30, 'minutes')}>
             <i className="fas fa-cogs me-2"></i>
             ตั้งเวลาด้วยตัวเลือก Sync
           </button>
           <button className="btn btn-outline-info" onClick={handleRunNowWithOptions}>
             <i className="fas fa-play me-2"></i>
             <i className="fas fa-cogs me-2"></i>
             ทำงานทันทีด้วยตัวเลือก
           </button>
         </div>
       </div>
     </div>

     {/* Custom Schedule Form */}
     <div className="card mb-4">
       <div className="card-header bg-info text-white">
         <h5 className="mb-0">ตั้งเวลาแบบกำหนดเอง</h5>
       </div>
       <div className="card-body">
         <div className="row">
           <div className="col-md-3">
             <label className="form-label">ชื่อการตั้งเวลา</label>
             <input 
               type="text" 
               className="form-control"
               placeholder="เช่น: Sync ทุกวัน"
               value={customScheduleForm.name}
               onChange={(e) => setCustomScheduleForm(prev => ({ ...prev, name: e.target.value }))}
             />
           </div>
           
           <div className="col-md-3">
             <label className="form-label">ทำซ้ำทุกๆ</label>
             <div className="input-group">
               <input 
                 type="number" 
                 className="form-control"
                 min="1"
                 value={customScheduleForm.intervalValue}
                 onChange={(e) => setCustomScheduleForm(prev => ({ ...prev, intervalValue: parseInt(e.target.value) || 1 }))}
               />
               <select 
                 className="form-select"
                 value={customScheduleForm.intervalType}
                 onChange={(e) => setCustomScheduleForm(prev => ({ ...prev, intervalType: e.target.value as 'minutes' | 'hours' }))}
               >
                 <option value="minutes">นาที</option>
                 <option value="hours">ชั่วโมง</option>
               </select>
             </div>
           </div>

           <div className="col-md-3">
             <label className="form-label">ตัวเลือก Sync</label>
             <div className="form-check">
               <input 
                 className="form-check-input" 
                 type="checkbox" 
                 id="useSyncOptions"
                 checked={customScheduleForm.useSyncOptions}
                 onChange={(e) => setCustomScheduleForm(prev => ({ ...prev, useSyncOptions: e.target.checked }))}
               />
               <label className="form-check-label" htmlFor="useSyncOptions">
                 ใช้ตัวเลือก Sync แบบกำหนดเอง
               </label>
             </div>
             {customScheduleForm.useSyncOptions && (
               <button 
                 type="button" 
                 className="btn btn-sm btn-outline-secondary mt-2"
                 onClick={() => setShowSyncModal(true)}
               >
                 <i className="fas fa-cogs me-2"></i>
                 ตั้งค่า Sync Options
               </button>
             )}
           </div>
           
           <div className="col-md-3">
             <label className="form-label">&nbsp;</label>
             <div className="d-grid">
               <button 
                 type="button" 
                 className="btn btn-primary"
                 onClick={handleCustomSchedule}
               >
                 <i className="fas fa-save me-2"></i>
                 บันทึกการตั้งเวลา
               </button>
             </div>
           </div>
         </div>
       </div>
     </div>

     {/* Schedule List */}
     <div className="card">
       <div className="card-header bg-secondary text-white">
         <h5 className="mb-0">รายการตั้งเวลา</h5>
       </div>
       <div className="card-body">
         {loading ? (
           <div className="text-center py-4">
             <LoadingSpinner size="lg" />
             <p className="mt-2">กำลังโหลดข้อมูล...</p>
           </div>
         ) : (
           <div className="table-responsive">
             <table className="table table-striped table-hover">
               <thead>
                 <tr>
                   <th>ชื่อ</th>
                   <th>ประเภท</th>
                   <th>เวลาทำซ้ำ</th>
                   <th>ตัวเลือก Sync</th>
                   <th>สถานะ</th>
                   <th>ทำงานล่าสุด</th>
                   <th>ทำงานถัดไป</th>
                   <th>การจัดการ</th>
                 </tr>
               </thead>
               <tbody>
                 {schedules.length === 0 ? (
                   <tr>
                     <td colSpan={8} className="text-center py-4">
                       ไม่พบการตั้งเวลา กรุณาตั้งเวลาใหม่
                     </td>
                   </tr>
                 ) : (
                   schedules.map(schedule => {
                     const statusClass = 
                       schedule.lastStatus === 'success' ? 'text-success' : 
                       schedule.lastStatus === 'failed' ? 'text-danger' : 
                       schedule.lastStatus === 'running' ? 'text-warning' : '';
                     
                     const rowClass = schedule.enabled ? '' : 'opacity-50';
                     
                     const lastRun = schedule.lastRun ? 
                       new Date(schedule.lastRun).toLocaleString('th-TH') : 'ไม่มี';
                     const nextRun = schedule.nextRun ? 
                       new Date(schedule.nextRun).toLocaleString('th-TH') : 'ไม่ได้กำหนด';
                     
                     let intervalText = schedule.cronExpression || '';
                     if (schedule.intervalType && schedule.intervalValue) {
                       intervalText = `ทุกๆ ${schedule.intervalValue} ${schedule.intervalType === 'minutes' ? 'นาที' : 'ชั่วโมง'}`;
                     }
                     
                     return (
                       <tr key={schedule.id} className={rowClass}>
                         <td>
                           <div>{schedule.name}</div>
                           {schedule.description && (
                             <div className="small text-muted">{schedule.description}</div>
                           )}
                         </td>
                         <td>{formatScheduleType(schedule.type)}</td>
                         <td>{intervalText}</td>
                         <td>
                           <span className={`badge ${
                             schedule.syncOptions ? 'bg-info' : 'bg-secondary'
                           }`}>
                             {formatSyncOptions(schedule.syncOptions)}
                           </span>
                         </td>
                         <td className={statusClass}>
                           <div className="d-flex align-items-center">
                             <i className={`fas ${
                               schedule.lastStatus === 'success' ? 'fa-check-circle' :
                               schedule.lastStatus === 'failed' ? 'fa-exclamation-triangle' :
                               schedule.lastStatus === 'running' ? 'fa-spinner fa-spin' :
                               'fa-question-circle'
                             } me-2`}></i>
                             {formatStatusSimple(schedule)}
                           </div>
                           {schedule.lastStatus === 'failed' && schedule.lastError && (
                             <div className="small text-danger mt-1">
                               {schedule.lastError}
                             </div>
                           )}
                         </td>
                         <td>{lastRun}</td>
                         <td>{nextRun}</td>
                         <td>
                           <div className="btn-group btn-group-sm">
                             <button 
                               className="btn btn-outline-primary"
                               onClick={() => toggleSchedule(schedule.id, !schedule.enabled)}
                               title={schedule.enabled ? 'หยุดการทำงาน' : 'เริ่มการทำงาน'}
                             >
                               <i className={`fas ${schedule.enabled ? 'fa-pause' : 'fa-play'}`}></i>
                             </button>
                             <button 
                               className="btn btn-outline-primary"
                               onClick={() => runSchedule(schedule.id)}
                               title="ทำงานทันที"
                               disabled={!schedule.enabled}
                             >
                               <i className="fas fa-bolt"></i>
                             </button>
                             <button 
                               className="btn btn-outline-danger"
                               onClick={() => handleConfirmDelete(schedule.id)}
                               title="ลบการตั้งเวลา"
                             >
                               <i className="fas fa-trash"></i>
                             </button>
                           </div>
                         </td>
                       </tr>
                     );
                   })
                 )}
               </tbody>
             </table>
           </div>
         )}
       </div>
     </div>

     {/* Sync Options Modal */}
     {showSyncModal && renderSyncOptionsModal()}

     {/* Confirmation Modal */}
     {showConfirmModal && confirmAction && (
       <div className="modal fade show d-block" style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}>
         <div className="modal-dialog">
           <div className="modal-content">
             <div className="modal-header">
               <h5 className="modal-title">{confirmAction.title}</h5>
               <button 
                 type="button" 
                 className="btn-close" 
                 onClick={() => setShowConfirmModal(false)}
               ></button>
             </div>
             <div className="modal-body">
               <div dangerouslySetInnerHTML={{ __html: confirmAction.message }} />
             </div>
             <div className="modal-footer">
               <button 
                 type="button" 
                 className="btn btn-secondary"
                 onClick={() => setShowConfirmModal(false)}
               >
                 ยกเลิก
               </button>
               <button 
                 type="button" 
                 className="btn btn-primary"
                 onClick={() => {
                   confirmAction.callback();
                   setShowConfirmModal(false);
                   setConfirmAction(null);
                 }}
               >
                 ยืนยัน
               </button>
             </div>
           </div>
         </div>
       </div>
     )}
   </div>
 );
};

export default SyncUploadPage;