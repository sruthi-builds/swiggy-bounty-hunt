import React from 'react';
import { Link } from 'react-router-dom';

export const NotFoundPage: React.FC = () => (
  <div className="card mx-auto max-w-md p-8 text-center">
    <p className="text-4xl font-extrabold text-[#FC8019]">404</p>
    <h1 className="mt-2 text-lg font-bold text-slate-900">Page not found</h1>
    <p className="mt-1 text-xs text-slate-500">
      Let’s get you back to your Swiggy Bounty Hunt dashboard.
    </p>
    <Link to="/customer" className="btn-primary mt-5">
      Go to Customer Dashboard
    </Link>
  </div>
);
