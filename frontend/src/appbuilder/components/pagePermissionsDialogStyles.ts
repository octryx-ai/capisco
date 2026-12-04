import React from 'react';

/** Inline styles of the page permissions dialog. */
// ------------------------------------------------------------------ Styles

export const overlayStyle: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(15,23,42,0.45)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000
};

export const dialogStyle: React.CSSProperties = {
  color: 'var(--apb-text, #4a5058)',
  background: 'var(--apb-surface, #ffffff)',
  borderRadius: 'var(--apb-radius)',
  width: 'min(760px, 94vw)',
  maxHeight: '86vh',
  display: 'flex',
  flexDirection: 'column',
  boxShadow: '0 20px 50px rgba(0,0,0,0.25)'
};

export const headerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '12px 16px',
  borderBottom: '1px solid var(--apb-border, #e8e9ec)'
};

export const footerStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'flex-end',
  gap: 8,
  padding: '12px 16px',
  borderTop: '1px solid var(--apb-border, #e8e9ec)'
};

export const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '12px',
  fontWeight: 500,
  color: 'var(--apb-text, #4a5058)',
  marginBottom: 4
};

export const inputStyle: React.CSSProperties = {
  padding: '8px',
  border: '1px solid var(--apb-border, #e8e9ec)',
  borderRadius: 'var(--apb-radius-sm)',
  fontSize: '14px',
  width: '100%'
};

export const hintStyle: React.CSSProperties = { fontSize: '12px', color: 'var(--apb-muted, #656c7a)', marginTop: 4 };

export const thStyle: React.CSSProperties = {
  textAlign: 'left',
  padding: '8px',
  borderBottom: '1px solid var(--apb-border, #e8e9ec)',
  fontSize: '12px',
  color: 'var(--apb-text, #4a5058)',
  fontWeight: 600
};

export const tdStyle: React.CSSProperties = { padding: '8px', borderBottom: '1px solid #f3f4f6' };

export const primaryButtonStyle: React.CSSProperties = {
  padding: '8px 14px',
  background: '#2f5ba8',
  color: '#fff',
  border: 'none',
  borderRadius: 'var(--apb-radius-sm)',
  fontSize: '14px',
  cursor: 'pointer'
};

export const secondaryButtonStyle: React.CSSProperties = {
  padding: '8px 14px',
  background: 'var(--apb-surface, #ffffff)',
  color: 'var(--apb-text, #4a5058)',
  border: '1px solid var(--apb-border, #e8e9ec)',
  borderRadius: 'var(--apb-radius-sm)',
  fontSize: '14px',
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center'
};

export const iconButtonStyle: React.CSSProperties = {
  color: 'var(--apb-text, #4a5058)',
  background: 'transparent',
  border: 'none',
  cursor: 'pointer',
  padding: 4
};

export const errorStyle: React.CSSProperties = {
  padding: '8px 12px',
  background: '#fdf3f3',
  border: '1px solid #fecaca',
  borderRadius: 'var(--apb-radius-sm)',
  color: '#9d2525',
  fontSize: '14px',
  marginBottom: 12
};

export const infoStyle: React.CSSProperties = {
  padding: '8px 12px',
  background: '#eef3fb',
  border: '1px solid #bfdbfe',
  borderRadius: 'var(--apb-radius-sm)',
  color: '#26497f',
  fontSize: '12px',
  marginBottom: 12
};
