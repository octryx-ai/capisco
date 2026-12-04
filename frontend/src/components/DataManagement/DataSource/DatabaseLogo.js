import React from 'react';
import { SiPostgresql, SiMysql, SiOracle, SiMariadb, SiSqlite } from "react-icons/si";
import { DiMsqlServer } from "react-icons/di";
import { Database } from 'lucide-react';

/**
 * Component to display database-specific logos
 * @param {Object} props
 * @param {string} props.driverClass - The database driver class string
 * @param {string} props.size - Size of the icon (small, medium, large)
 */
const DatabaseLogo = ({ driverClass, size = 'medium' }) => {
  // Determine icon size based on prop
  const iconSize = size === 'small' ? 16 : size === 'large' ? 24 : 20;

  // Determine which logo to display based on driver class
  if (!driverClass) {
    return <Database size={iconSize} className="text-gray-400" />;
  }

  const driverLower = driverClass.toLowerCase();

  // Return the appropriate database logo
  if (driverLower.includes('mysql')) {
    return <SiMysql size={iconSize} color="#00758F" />;
  } 
  
  if (driverLower.includes('postgresql')) {
    return <SiPostgresql size={iconSize} color="#336791" />;
  } 
  
  if (driverLower.includes('sqlserver')) {
    return <DiMsqlServer size={iconSize} color="#CC2927" />;
  } 
  
  if (driverLower.includes('oracle')) {
    return <SiOracle size={iconSize} color="#F80000" />;
  } 
  
  if (driverLower.includes('mariadb')) {
    return <SiMariadb size={iconSize} color="#003545" />;
  } 
  
  if (driverLower.includes('sqlite')) {
    return <SiSqlite size={iconSize} color="#0F80CC" />;
  }
  
  // Default to generic database icon
  return <Database size={iconSize} className="text-gray-500 dark:text-gray-400" />;
};

export default DatabaseLogo;