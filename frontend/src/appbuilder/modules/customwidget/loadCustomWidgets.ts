import axios from 'axios';
import { registerModule, getComponentModule } from '../registry';
import { buildCustomWidgetModule, CustomWidgetDefinition } from './CustomWidgetRuntime';

const getBackendUrl = () => process.env.REACT_APP_BACKEND_URL || 'http://localhost:8081';
const getAuthHeaders = () => ({
  headers: {
    Authorization: localStorage.getItem('auth_token') || '',
    'Content-Type': 'application/json'
  }
});

/**
 * Loads the customer-defined widgets from the backend and registers them in
 * the module registry (type custom:<name>). Called at startup by editor and
 * viewer
 * ; further calls refresh the registration.
 */
export const loadCustomWidgets = async (): Promise<CustomWidgetDefinition[]> => {
  try {
    const response = await axios.get(`${getBackendUrl()}/api/appbuilder/custom-widgets`, getAuthHeaders());
    const widgets: CustomWidgetDefinition[] = Array.isArray(response.data) ? response.data : [];
    widgets.forEach(widget => {
      registerModule(buildCustomWidgetModule(widget));
    });
    return widgets;
  } catch (error) {
    console.warn('[CustomWidgets] Loading failed:', error);
    return [];
  }
};

/** Checks whether a component type is a (still) registered custom widget. */
export const isCustomWidgetRegistered = (type: string): boolean =>
  Boolean(getComponentModule(type));

export const customWidgetApi = {
  getAll: async () => (await axios.get(`${getBackendUrl()}/api/appbuilder/custom-widgets/all`, getAuthHeaders())).data,
  create: async (widget: Partial<CustomWidgetDefinition>) =>
    (await axios.post(`${getBackendUrl()}/api/appbuilder/custom-widgets`, widget, getAuthHeaders())).data,
  update: async (id: number, widget: Partial<CustomWidgetDefinition>) =>
    (await axios.put(`${getBackendUrl()}/api/appbuilder/custom-widgets/${id}`, widget, getAuthHeaders())).data,
  remove: async (id: number) =>
    axios.delete(`${getBackendUrl()}/api/appbuilder/custom-widgets/${id}`, getAuthHeaders())
};
