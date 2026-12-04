import { useEffect, useState } from 'react';
import { getAuthHeaders, getBackendUrl } from '../../utils/backend';
/** Page/application permissions gate each configured internal destination. */
export function useAuthorizedPages(ids: number[], enabled = true) {
    const signature = [...new Set(ids.filter(x => Number.isSafeInteger(x) && x > 0))].sort((a, b) => a - b).slice(0, 8).join(',');
    const [state, setState] = useState<{
        signature: string;
        allowed: number[];
    }>({ signature: '', allowed: [] });
    useEffect(() => {
        if (!enabled || !signature)
            return;
        const abort = new AbortController();
        const timeout = setTimeout(() => abort.abort(), 5000);
        Promise.all(signature.split(',').map(async (id) => { try {
            const r = await fetch(`${getBackendUrl()}/api/appbuilder/v2/pages/${id}/permissions/mine`, { headers: getAuthHeaders(), signal: abort.signal });
            if (!r.ok)
                return null;
            return (await r.json()).canView === true ? Number(id) : null;
        }
        catch {
            return null;
        } }))
            .then(values => { if (!abort.signal.aborted)
            setState({ signature, allowed: values.filter((v): v is number => v !== null) }); }).finally(() => clearTimeout(timeout));
        return () => { clearTimeout(timeout); abort.abort(); };
    }, [signature, enabled]);
    return enabled && state.signature === signature ? state.allowed : [];
}
