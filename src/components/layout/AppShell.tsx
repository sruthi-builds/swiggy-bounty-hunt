import React from 'react';
import { TopNavBar } from './TopNavBar';

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen bg-[#F6F7F9]">
    <TopNavBar />
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-8">{children}</main>
  </div>
);
