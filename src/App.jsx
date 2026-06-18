import React, { useState, useEffect } from 'react';
import Layout from './components/Layout';
import AuthPage from './components/AuthPage';
import DeviceRegistrationModal from './components/DeviceRegistrationModal';
import FileAssistant from './modules/FileAssistant';
import Vault from './modules/Vault';
import Notes from './modules/Notes';
import Todos from './modules/Todos';
import Devices from './modules/Devices';
import Settings from './modules/Settings';
import { isDeviceRegistered, saveLocalDevice, loadLocalDevice } from './services/deviceService';
import { isElectronEnv } from './utils/electron';
import { loadTodos, getDueTodayTodos, getOpenTodoCount } from './services/todoService';
import { loadNotes } from './services/notesService';
import { pullAndMergeFromCloud } from './services/syncManager';
import {
  initAuth,
  onAuthStateChange,
  getCurrentUserEmail,
  signOut,
  isAuthenticated,
} from './services/authService';
import { lockVault } from './services/vaultService';

const MODULES = {
  files: FileAssistant,
  vault: Vault,
  notes: Notes,
  todos: Todos,
  devices: Devices,
  settings: Settings,
};

async function bootstrapUserData() {
  await loadLocalDevice();
  await loadNotes();
  await loadTodos();
  return pullAndMergeFromCloud();
}

export default function App() {
  const [activeModule, setActiveModule] = useState('files');
  const [authReady, setAuthReady] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);
  const [userEmail, setUserEmail] = useState('');
  const [showRegistration, setShowRegistration] = useState(false);
  const [appReady, setAppReady] = useState(false);
  const [todoCount, setTodoCount] = useState(0);

  useEffect(() => {
    if (!isElectronEnv()) return;

    let cancelled = false;

    (async () => {
      await initAuth();
      if (cancelled) return;
      setLoggedIn(isAuthenticated());
      setUserEmail(getCurrentUserEmail() || '');
      setAuthReady(true);
    })();

    const unsub = onAuthStateChange((session) => {
      setLoggedIn(!!session?.user);
      setUserEmail(session?.user?.email || '');
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!authReady || !loggedIn) {
      setAppReady(false);
      return;
    }

    let cancelled = false;
    (async () => {
      const registered = await isDeviceRegistered();
      if (cancelled) return;
      setShowRegistration(!registered);

      if (registered) {
        const syncResult = await bootstrapUserData();
        if (!syncResult.success) {
          console.warn('[Sync] 启动同步未完成:', syncResult.error);
        }
        setTodoCount(getOpenTodoCount());
        const dueToday = getDueTodayTodos();
        if (dueToday.length > 0) {
          window.alert(`今日到期待办 ${dueToday.length} 条：\n${dueToday.map((t) => `- ${t.title}`).join('\n')}`);
        }
      }
      if (!cancelled) setAppReady(true);
    })();

    return () => { cancelled = true; };
  }, [authReady, loggedIn]);

  const handleAuthenticated = async () => {
    setLoggedIn(true);
    setUserEmail(getCurrentUserEmail() || '');
  };

  const handleRegistration = async (deviceInfo) => {
    await saveLocalDevice(deviceInfo);
    const syncResult = await pullAndMergeFromCloud();
    if (!syncResult.success) {
      console.warn('[Sync] 登记后同步未完成:', syncResult.error);
    }
    setShowRegistration(false);
    setAppReady(true);
    setTodoCount(getOpenTodoCount());
  };

  const handleSignOut = async () => {
    lockVault();
    await signOut();
    setLoggedIn(false);
    setUserEmail('');
    setAppReady(false);
    setShowRegistration(false);
    setActiveModule('files');
  };

  if (!isElectronEnv()) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-gray-500">请通过 <code className="text-primary-600">npm run dev</code> 在 Electron 中运行</p>
      </div>
    );
  }

  if (!authReady) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-gray-400">加载中...</p>
      </div>
    );
  }

  if (!loggedIn) {
    return <AuthPage onAuthenticated={handleAuthenticated} />;
  }

  if (!appReady) {
    return (
      <div className="flex items-center justify-center h-screen">
        <p className="text-gray-400">加载中...</p>
      </div>
    );
  }

  const ActiveComponent = MODULES[activeModule];

  return (
    <>
      {showRegistration && (
        <DeviceRegistrationModal onComplete={handleRegistration} />
      )}
      <Layout
        activeModule={activeModule}
        onNavigate={setActiveModule}
        todoCount={todoCount}
        userEmail={userEmail}
        onSignOut={handleSignOut}
      >
        {activeModule === 'todos' ? (
          <Todos onTodoCountChange={setTodoCount} />
        ) : (
          <ActiveComponent />
        )}
      </Layout>
    </>
  );
}
