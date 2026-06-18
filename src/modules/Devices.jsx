import React, { useState, useEffect } from 'react';
import {
  loadLocalDevice,
  getLocalDevice,
  updateDeviceInfo,
  addSoftware,
  removeSoftware,
  updateLastActive,
} from '../services/deviceService';
import {
  fetchAllDevices,
  isSupabaseConfigured,
  isSyncReady,
  checkSupabaseConnection,
  deleteDeviceFromCloud,
} from '../services/supabaseService';
import { pullAndMergeFromCloud } from '../services/syncManager';
import { getLastSyncAt } from '../services/syncStateService';

function DeviceCard({ device, isLocal, onEdit, onDelete }) {
  const formatTime = (iso) => {
    if (!iso) return '未知';
    return new Date(iso).toLocaleString('zh-CN', {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  };

  return (
    <div className={`card p-5 ${isLocal ? 'ring-2 ring-primary-200' : ''}`}>
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-primary-100 rounded-xl flex items-center justify-center">
            <svg className="w-5 h-5 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
            </svg>
          </div>
          <div>
            <h3 className="font-semibold text-gray-800">{device.name}</h3>
            <p className="text-sm text-gray-500">{device.purpose}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {isLocal && onEdit && (
            <button onClick={onEdit} className="btn-ghost text-xs text-primary-600">编辑</button>
          )}
          {!isLocal && onDelete && (
            <button onClick={() => onDelete(device)} className="btn-ghost text-xs text-red-500">删除</button>
          )}
          {isLocal && (
            <span className="tag bg-primary-100 text-primary-700">本机</span>
          )}
        </div>
      </div>

      {device.description && (
        <p className="text-sm text-gray-600 mb-3">{device.description}</p>
      )}

      <div className="flex items-center gap-4 text-xs text-gray-400">
        <span>最后活跃：{formatTime(device.last_active_at || device.lastActiveAt)}</span>
        {(device.software?.length > 0) && (
          <span>{device.software.length} 个软件</span>
        )}
      </div>
    </div>
  );
}

function DeviceEditForm({ device, onSave, onCancel }) {
  const [form, setForm] = useState({
    name: device.name || '',
    purpose: device.purpose || '',
    description: device.description || '',
  });
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setError('请填写设备名称');
      return;
    }
    if (!form.purpose.trim()) {
      setError('请填写设备用途');
      return;
    }
    await onSave(form);
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="card w-full max-w-md mx-4 p-6">
        <h3 className="text-lg font-semibold text-gray-800 mb-4">编辑设备信息</h3>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">设备名称</label>
            <input
              className="input-field"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              autoFocus
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">设备用途</label>
            <input
              className="input-field"
              value={form.purpose}
              onChange={(e) => setForm({ ...form, purpose: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">主要用途描述</label>
            <textarea
              className="input-field resize-none"
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          {error && <p className="text-sm text-red-500">{error}</p>}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onCancel} className="btn-secondary flex-1">取消</button>
            <button type="submit" className="btn-primary flex-1">保存</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function SoftwareForm({ onAdd }) {
  const [form, setForm] = useState({ name: '', version: '', note: '' });
  const [show, setShow] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    await onAdd(form);
    setForm({ name: '', version: '', note: '' });
    setShow(false);
  };

  if (!show) {
    return (
      <button onClick={() => setShow(true)} className="btn-secondary text-sm">
        + 添加软件
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="card p-4 space-y-2">
      <input className="input-field" placeholder="软件名称 *" value={form.name}
        onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus />
      <input className="input-field" placeholder="版本号" value={form.version}
        onChange={(e) => setForm({ ...form, version: e.target.value })} />
      <input className="input-field" placeholder="备注" value={form.note}
        onChange={(e) => setForm({ ...form, note: e.target.value })} />
      <div className="flex gap-2">
        <button type="button" onClick={() => setShow(false)} className="btn-secondary flex-1 text-sm">取消</button>
        <button type="submit" className="btn-primary flex-1 text-sm">添加</button>
      </div>
    </form>
  );
}

export default function Devices() {
  const [localDevice, setLocalDevice] = useState(null);
  const [cloudDevices, setCloudDevices] = useState([]);
  const [supabaseReady, setSupabaseReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [lastSyncAt, setLastSyncAtState] = useState(null);
  const [showEdit, setShowEdit] = useState(false);

  const formatSyncTime = (iso) => {
    if (!iso) return '';
    return new Date(iso).toLocaleString('zh-CN', {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit',
    });
  };

  useEffect(() => {
    loadLocalDevice().then(setLocalDevice);
    Promise.all([isSupabaseConfigured(), Promise.resolve(isSyncReady())]).then(
      ([configured, authed]) => setSupabaseReady(configured && authed),
    );
    getLastSyncAt().then(setLastSyncAtState);
    checkSupabaseConnection().then((info) => {
      console.log('[Supabase] 连接检查:', info);
      if (!info.tablesReady && info.apiError) {
        console.warn('[Supabase] 数据表未就绪:', info.apiError);
      }
    });
    loadCloudDevices();
    updateLastActive();
  }, []);

  const loadCloudDevices = async () => {
    const result = await fetchAllDevices();
    if (result.success) setCloudDevices(result.devices);
  };

  const handleSync = async () => {
    if (!localDevice) return;
    setSyncing(true);
    setSyncMessage('');

    console.log('[Sync] 开始同步...');
    const result = await pullAndMergeFromCloud();
    setSyncing(false);

    if (result.success) {
      setSyncMessage('');
      if (result.lastSyncAt) setLastSyncAtState(result.lastSyncAt);
      else getLastSyncAt().then(setLastSyncAtState);
      const updated = getLocalDevice();
      if (updated) setLocalDevice({ ...updated });
      loadCloudDevices();
      console.log('[Sync] 同步成功', result.lastSyncAt);
    } else {
      const msg = result.error || '同步未完成';
      setSyncMessage(`同步失败: ${msg}`);
      console.error('[Sync] 同步失败:', result);
    }
  };

  const handleAddSoftware = async (software) => {
    await addSoftware(software);
    const updated = getLocalDevice();
    setLocalDevice({ ...updated });
  };

  const handleRemoveSoftware = async (id) => {
    await removeSoftware(id);
    const updated = getLocalDevice();
    setLocalDevice({ ...updated });
  };

  const handleSaveDevice = async (updates) => {
    const updated = await updateDeviceInfo(updates);
    setLocalDevice({ ...updated });
    setShowEdit(false);
  };

  const handleDeleteCloudDevice = async (device) => {
    if (!window.confirm(`确定从云端删除设备「${device.name}」？`)) return;
    const result = await deleteDeviceFromCloud(device.id);
    if (result.success) {
      setCloudDevices((prev) => prev.filter((d) => d.id !== device.id));
    } else {
      window.alert(`删除失败: ${result.error || '未知错误'}`);
    }
  };

  const allDevices = (() => {
    const local = localDevice ? [localDevice] : [];
    const legacyIds = new Set(localDevice?.previousDeviceIds || []);
    const cloud = cloudDevices.filter(
      (d) => d.id !== localDevice?.id
        && d.machineId !== localDevice?.machineId
        && !legacyIds.has(d.id),
    );
    return [...local, ...cloud];
  })();

  return (
    <div className="flex flex-col h-full">
      <div className="px-6 py-4 border-b border-gray-100 bg-white flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-gray-800">我的设备</h2>
          <p className="text-sm text-gray-500">管理所有设备，云端同步数据</p>
          {lastSyncAt && (
            <p className="text-xs text-gray-400 mt-1">上次同步时间：{formatSyncTime(lastSyncAt)}</p>
          )}
        </div>
        <div className="flex items-center gap-3">
          <span className={`tag ${supabaseReady ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'}`}>
            {supabaseReady ? '云端同步已就绪' : '同步未就绪'}
          </span>
          <button onClick={handleSync} disabled={syncing || !supabaseReady} className="btn-primary">
            {syncing ? '同步中...' : '同步到云端'}
          </button>
        </div>
      </div>

      {syncMessage && (
        <div className={`px-6 py-2 text-sm ${syncMessage.includes('失败') ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700'}`}>
          {syncMessage}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-6 py-4">
        {/* 本机详情 */}
        {localDevice && (
          <div className="mb-8">
            <h3 className="text-sm font-semibold text-gray-500 mb-3">本机信息</h3>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <DeviceCard device={localDevice} isLocal onEdit={() => setShowEdit(true)} />

              <div>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-semibold text-gray-700">已安装软件</h4>
                  <SoftwareForm onAdd={handleAddSoftware} />
                </div>
                {(localDevice.software || []).length === 0 ? (
                  <p className="text-sm text-gray-400 py-4">暂无软件记录</p>
                ) : (
                  <div className="space-y-2">
                    {localDevice.software.map((sw) => (
                      <div key={sw.id} className="card px-4 py-3 flex items-center justify-between">
                        <div>
                          <span className="font-medium text-sm text-gray-800">{sw.name}</span>
                          {sw.version && <span className="text-xs text-gray-400 ml-2">v{sw.version}</span>}
                          {sw.note && <p className="text-xs text-gray-400 mt-0.5">{sw.note}</p>}
                        </div>
                        <button onClick={() => handleRemoveSoftware(sw.id)} className="btn-ghost text-xs text-red-400">
                          移除
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 所有设备 */}
        <div>
          <h3 className="text-sm font-semibold text-gray-500 mb-3">所有设备</h3>
          {allDevices.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              <p>暂无设备信息</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {allDevices.map((device) => (
                <DeviceCard
                  key={device.id}
                  device={device}
                  isLocal={device.id === localDevice?.id}
                  onEdit={device.id === localDevice?.id ? () => setShowEdit(true) : undefined}
                  onDelete={device.id !== localDevice?.id ? handleDeleteCloudDevice : undefined}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {showEdit && localDevice && (
        <DeviceEditForm
          device={localDevice}
          onSave={handleSaveDevice}
          onCancel={() => setShowEdit(false)}
        />
      )}
    </div>
  );
}
