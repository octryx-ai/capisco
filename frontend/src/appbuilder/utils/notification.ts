/**
 * Shows a notification
 */
export const showNotification = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const notification = document.createElement('div');
    notification.textContent = message;
    notification.style.position = 'fixed';
    notification.style.bottom = '20px';
    notification.style.right = '20px';
    notification.style.padding = '10px 20px';
    notification.style.borderRadius = '4px';
    notification.style.boxShadow = '0 2px 4px rgba(0, 0, 0, 0.1)';
    notification.style.zIndex = '9999';
    notification.style.fontFamily = 'system-ui, -apple-system, sans-serif';
    
    // Style depending on the type
    if (type === 'success') {
      notification.style.backgroundColor = '#10b981';
      notification.style.color = 'white';
    } else if (type === 'error') {
      notification.style.backgroundColor = '#c02f2f';
      notification.style.color = 'white';
    } else {
      notification.style.backgroundColor = '#3a6bbd';
      notification.style.color = 'white';
    }
    
    document.body.appendChild(notification);
    
    // Fade out after 3 seconds
    setTimeout(() => {
      notification.style.opacity = '0';
      notification.style.transition = 'opacity 0.5s';
      
      // Remove after fading out
      setTimeout(() => {
        document.body.removeChild(notification);
      }, 500);
    }, 3000);
  };