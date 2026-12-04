import { toast } from 'react-toastify';

/** Writes a test result as text nodes: the URL and messages are shown, never parsed as HTML. */
export const showTestResult = (target, tone, title, lines = []) => {
  if (!target) return;
  const box = document.createElement('div');
  box.className = tone;
  const head = document.createElement('div');
  head.className = 'font-medium';
  head.textContent = title;
  box.appendChild(head);
  lines.forEach(line => {
    const row = document.createElement('div');
    row.className = 'text-xs mt-1';
    row.textContent = line;
    box.appendChild(row);
  });
  target.replaceChildren(box);
};

/** Checks the URL format of an HTTP request node; a real connection test needs a backend endpoint. */
export const testHttpConnection = async (config) => {
  if (!config?.url) {
    toast.error('URL is required for testing');
    return;
  }
  const testResults = document.getElementById('testResults');
  const testResultContent = document.getElementById('testResultContent');
  try {
    showTestResult(testResultContent, 'text-blue-600', 'Testing connection...');
    testResults.style.display = 'block';
    setTimeout(() => {
      try {
        new URL(config.url);
        showTestResult(testResultContent, 'text-green-700', '✅ URL format is valid', [
          `Method: ${config.method || 'GET'}`, `URL: ${config.url}`, 'Note: Full connection test requires backend endpoint']);
      } catch (error) {
        showTestResult(testResultContent, 'text-red-700', '❌ Invalid URL format', [error.message]);
      }
    }, 500);
  } catch (error) {
    showTestResult(testResultContent, 'text-red-700', '❌ Test failed', [error.message]);
  }
};
