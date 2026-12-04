import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, AlertOctagon } from 'lucide-react';
import useDynamicTranslation from '../../../hooks/useDynamicTranslation';

const NotFound = () => {
  const { translate } = useDynamicTranslation();
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <div className="h-16 w-16 bg-red-100 rounded-full flex items-center justify-center text-red-600">
            <AlertOctagon size={32} />
          </div>
        </div>
        <h2 className="mt-6 text-center text-2xl font-extrabold text-gray-900">
          404
        </h2>
        <p className="mt-2 text-center text-xl font-medium text-gray-600">
          {translate('app.notFound.title', 'Page not found')}
        </p>
        <p className="mt-2 text-center text-sm text-gray-500 dark:text-gray-400">
          {translate('app.notFound.hint', 'The requested page does not exist or has been moved.')}
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <Link
            to="/"
            className="btn-primary"
          >
            <ArrowLeft className="h-5 w-5 mr-2" />
            {translate('app.notFound.home', 'Back to the start page')}
          </Link>
        </div>
      </div>
    </div>
  );
};

export default NotFound;
