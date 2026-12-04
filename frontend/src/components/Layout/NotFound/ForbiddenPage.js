import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldOff } from 'lucide-react';

const ForbiddenPage = () => {
  return (
    <div className="min-h-screen bg-gray-100 dark:bg-gray-900 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white dark:bg-gray-800 py-8 px-4 sm:rounded-md sm:px-10 text-center">
          <div className="flex justify-center mb-4">
            <div className="rounded-full bg-red-100 dark:bg-red-900/40 p-6">
              <ShieldOff className="h-12 w-12 text-red-600 dark:text-red-300" />
            </div>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-gray-100 mb-4">Access Denied</h2>
          <p className="text-gray-600 dark:text-gray-300 mb-6">You do not have the necessary permissions to access this page.</p>
          <div className="flex justify-center">
            <Link
              to="/"
              className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md text-sm font-medium text-white bg-blue-600 hover:bg-blue-700
                focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
              Back to Start
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ForbiddenPage;
