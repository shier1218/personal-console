/**
 * 基于硬件信息生成稳定的设备唯一标识（重装软件后不变）
 */
import os from 'os';
import crypto from 'crypto';
import { execSync } from 'child_process';
import fs from 'fs';

function readWindowsMachineGuid() {
  if (process.platform !== 'win32') return null;
  try {
    const out = execSync(
      'reg query "HKLM\\SOFTWARE\\Microsoft\\Cryptography" /v MachineGuid',
      { encoding: 'utf8', windowsHide: true },
    );
    const match = out.match(/MachineGuid\s+REG_SZ\s+(\S+)/);
    return match?.[1]?.trim() || null;
  } catch {
    return null;
  }
}

function readLinuxMachineId() {
  try {
    return fs.readFileSync('/etc/machine-id', 'utf8').trim() || null;
  } catch {
    try {
      return fs.readFileSync('/var/lib/dbus/machine-id', 'utf8').trim() || null;
    } catch {
      return null;
    }
  }
}

function readMacPlatformUuid() {
  if (process.platform !== 'darwin') return null;
  try {
    const out = execSync('ioreg -rd1 -c IOPlatformExpertDevice', { encoding: 'utf8' });
    const match = out.match(/"IOPlatformUUID"\s*=\s*"([^"]+)"/);
    return match?.[1] || null;
  } catch {
    return null;
  }
}

export function getMachineFingerprint() {
  const platformId = readWindowsMachineGuid() || readLinuxMachineId() || readMacPlatformUuid();
  const cpu = os.cpus()[0];
  const parts = [
    platformId,
    os.hostname(),
    os.platform(),
    os.arch(),
    cpu?.model || '',
    String(cpu?.speed || ''),
  ].filter(Boolean);
  return parts.join('|');
}

/** 将硬件指纹哈希为稳定的 UUID 格式，用作 devices.id */
export function fingerprintToDeviceId(fingerprint) {
  const hash = crypto.createHash('sha256').update(fingerprint).digest('hex');
  const variant = ((parseInt(hash.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0');
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `4${hash.slice(13, 16)}`,
    `${variant}${hash.slice(18, 20)}`,
    hash.slice(20, 32),
  ].join('-');
}

export function getMachineIdentity() {
  const machineId = getMachineFingerprint();
  const deviceId = fingerprintToDeviceId(machineId);
  return {
    deviceId,
    machineId,
    hostname: os.hostname(),
  };
}
