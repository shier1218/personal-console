import { scopedDataFile } from './userScope';

const DEVICE_FILE = 'device.json';

function devicePath() {
  return scopedDataFile(DEVICE_FILE);
}

let localDevice = null;
let cachedIdentity = null;

export async function getMachineIdentity() {
  if (!cachedIdentity) {
    cachedIdentity = await window.electronAPI.getMachineIdentity();
  }
  return cachedIdentity;
}

async function applyMachineIdentity(device) {
  const { deviceId, machineId, hostname } = await getMachineIdentity();
  return {
    ...device,
    id: deviceId,
    machineId,
    hostname,
  };
}

function collectPreviousDeviceIds(device, identity) {
  const previous = new Set(device.previousDeviceIds || []);
  if (device.id && device.id !== identity.deviceId) {
    previous.add(device.id);
  }
  return [...previous];
}

export async function loadLocalDevice() {
  const raw = await window.electronAPI.dataRead(devicePath());
  if (raw) {
    try {
      localDevice = JSON.parse(raw);
      const identity = await getMachineIdentity();
      const needsUpdate =
        localDevice.id !== identity.deviceId
        || localDevice.machineId !== identity.machineId
        || localDevice.hostname !== identity.hostname;
      if (needsUpdate) {
        const previousDeviceIds = collectPreviousDeviceIds(localDevice, identity);
        localDevice = {
          ...(await applyMachineIdentity(localDevice)),
          previousDeviceIds,
        };
        await window.electronAPI.dataWrite(devicePath(), JSON.stringify(localDevice, null, 2));
      }
    } catch {
      localDevice = null;
    }
  }
  return localDevice;
}

export async function saveLocalDevice(device, { skipSync = false } = {}) {
  localDevice = await applyMachineIdentity({
    ...device,
    lastActiveAt: new Date().toISOString(),
  });
  await window.electronAPI.dataWrite(devicePath(), JSON.stringify(localDevice, null, 2));
  if (!skipSync) {
    import('./syncManager').then((m) => m.syncDeviceChange(localDevice)).catch(() => {});
  }
  return localDevice;
}

export function getLocalDevice() {
  return localDevice;
}

export async function isDeviceRegistered() {
  const device = await loadLocalDevice();
  return device !== null && device.name;
}

export async function updateLastActive() {
  if (localDevice) {
    localDevice = await applyMachineIdentity({
      ...localDevice,
      lastActiveAt: new Date().toISOString(),
    });
    await window.electronAPI.dataWrite(devicePath(), JSON.stringify(localDevice, null, 2));
    import('./syncManager').then((m) => m.syncDeviceChange(localDevice)).catch(() => {});
  }
}

export async function updateDeviceInfo(updates) {
  if (!localDevice) return null;
  localDevice = await applyMachineIdentity({
    ...localDevice,
    name: updates.name?.trim() || localDevice.name,
    purpose: updates.purpose?.trim() || localDevice.purpose,
    description: updates.description?.trim() ?? localDevice.description,
    lastActiveAt: new Date().toISOString(),
  });
  await window.electronAPI.dataWrite(devicePath(), JSON.stringify(localDevice, null, 2));
  import('./syncManager').then((m) => m.syncDeviceChange(localDevice)).catch(() => {});
  return localDevice;
}

export async function addSoftware(software) {
  if (!localDevice) return null;
  const item = {
    id: crypto.randomUUID(),
    name: software.name,
    version: software.version || '',
    note: software.note || '',
    addedAt: new Date().toISOString(),
  };
  localDevice.software = [...(localDevice.software || []), item];
  await saveLocalDevice(localDevice);
  return item;
}

export async function removeSoftware(id) {
  if (!localDevice) return;
  localDevice.software = (localDevice.software || []).filter((s) => s.id !== id);
  await saveLocalDevice(localDevice);
}
