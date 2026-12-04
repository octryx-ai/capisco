/**
 * Ends the session on the server (POST /api/auth/logout) before the browser forgets the token.
 * Best effort: a failure or a token that is already invalid never keeps anybody signed in locally.
 */
export async function endServerSession() {
  let token = null;
  try {
    token = localStorage.getItem('auth_token');
  } catch {
    return;
  }
  if (!token) return;
  const backendUrl = process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081';
  try {
    await fetch(`${backendUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: token.startsWith('Bearer ') ? token : `Bearer ${token}` },
      // keepalive: the request survives the page change that follows a sign-out.
      keepalive: true
    });
  } catch {
    // Ignored on purpose: the local sign-out happens regardless.
  }
}
