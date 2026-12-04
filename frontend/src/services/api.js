// api.js - Configures axios instances and interceptors
import axios from 'axios';

// Create axios instance
const api = axios.create();

// Add a request interceptor to add authentication token
api.interceptors.request.use(
  (config) => {
    // Get token from localStorage
    const token = localStorage.getItem('auth_token');
    
    if (token) {
      // Format token with Bearer prefix if needed
      const authToken = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
      config.headers.Authorization = authToken;
    }
    
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Add a response interceptor to handle authentication errors
api.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    // Handle 401 Unauthorized errors
    if (error.response && error.response.status === 401) {
      // Log the error details for debugging
      console.error('Authentication error:', error.response.data);
      
      // You may want to redirect to login or refresh token here
      // For example:
      // window.location.href = '/login';
    }
    
    return Promise.reject(error);
  }
);

export default api;
