/** A presentation projection, never an application/role grant. No production IDs. */
export function assistantApplications(apps: any[], assistant: any, roles: string[] = []) {
  const admin = roles.some(role => role.replace(/^ROLE_/, '') === 'ADMIN');
  const chat = Boolean(assistant?.visible);
  const entries: any[] = [];
  if (chat)
    entries.push({
      id: 'assistant-chat',
      type: 'item',
      visible: true,
      title: 'Assistant',
      translationKey: 'assistant.title',
      icon: 'Sparkles',
      path: '/assistant'
    });
  if (admin)
    entries.push({
      id: 'assistant-access',
      type: 'item',
      visible: true,
      title: 'Assistant access & models',
      translationKey: 'assistant.management',
      icon: 'ShieldCheck',
      path: '/assistant-settings'
    });
  const strip = (nodes: any[]): any[] =>
    (nodes || [])
      .filter(n => !['/assistant', '/assistant-settings'].includes(n.path))
      .map(n => ({ ...n, children: n.children ? strip(n.children) : undefined }));
  const result = apps.map(app => ({ ...app, menu: strip(app.menu) }));
  if (!entries.length) return result;
  const platform = result.find(app => app.name === 'Platform');
  const section = {
    id: 'assistant-platform-section',
    type: 'section',
    visible: true,
    title: 'Assistant',
    translationKey: 'assistant.title',
    children: entries
  };
  if (platform) {
    if (admin) {
      const sysIdx = (platform.menu || []).findIndex((n: any) => n?.type === 'section' && (n.translationKey === 'navigation.system' || n.title === 'System'));
      if (sysIdx >= 0) {
        platform.menu = platform.menu.map((n: any, i: number) => (i === sysIdx ? { ...n, children: [...(n.children || []), ...entries] } : n));
      } else {
        platform.menu = [...(platform.menu || []), section];
      }
    } else {
      platform.menu = [section];
      platform.startPath = '/assistant';
    }
  } else
    result.push({
      id: 'assistant-platform',
      name: 'Platform',
      type: 'INTERNAL',
      icon: 'Wrench',
      color: '#2f5ba8',
      startPath: chat ? '/assistant' : '/assistant-settings',
      menu: [section],
      description: '',
      sortOrder: 90
    });
  return result;
}
