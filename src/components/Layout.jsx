import React from 'react';
import Sidebar from './Sidebar';
import UserBar from './UserBar';

export default function Layout({
  activeModule,
  onNavigate,
  children,
  todoCount,
  userEmail,
  onSignOut,
}) {
  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar activeModule={activeModule} onNavigate={onNavigate} todoCount={todoCount} />
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <UserBar email={userEmail} onSignOut={onSignOut} />
        <main className="flex-1 overflow-hidden flex flex-col bg-surface-50 min-h-0">
          {children}
        </main>
      </div>
    </div>
  );
}
