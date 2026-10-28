import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { AppNav } from './AppNav';
import { AppSidebar } from './AppSidebar';
import { Toast } from '../common/Toast';

export const AdminLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(() => {
    try {
      const saved = localStorage.getItem('sm_sidebar_open');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const toggleSidebar = () => {
    setSidebarOpen((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sm_sidebar_open', String(next));
      } catch {}
      return next;
    });
  };

  return (
    <div className="admin-layout">
      <AppSidebar collapsed={!sidebarOpen} onToggle={toggleSidebar} />
      <div className="admin-body">
        <AppNav sidebarOpen={sidebarOpen} onToggleSidebar={toggleSidebar} />
        <Outlet />
      </div>
      <Toast />
    </div>
  );
};
