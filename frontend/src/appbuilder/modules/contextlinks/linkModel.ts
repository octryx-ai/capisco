const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
export function referenceDay(value: unknown): string | null {
    // Source date strings retain their declared calendar day; do not reinterpret local timestamps as UTC.
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:$|T| )/.test(value)) {
        const day = value.slice(0, 10), date = new Date(day + 'T00:00:00Z');
        return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day ? day : null;
    }
    const numeric = typeof value === 'number' ? value : typeof value === 'string' && /^\d{13}$/.test(value) ? Number(value) : NaN;
    if (!Number.isFinite(numeric) || Math.abs(numeric) > 8640000000000000)
        return null;
    const day = new Date(numeric).toISOString().slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : null;
}
export function internalPageLink(config: unknown, row: Record<string, unknown>): string | null {
    if (!object(config) || !Number.isSafeInteger(Number(config.pageId)) || Number(config.pageId) <= 0 || !object(config.params))
        return null;
    const required = Array.isArray(config.requiredParams) ? config.requiredParams : Object.keys(config.params);
    const params = new URLSearchParams();
    for (const [key, field] of Object.entries(config.params)) {
        if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(key))
            return null;
        const spec = typeof field === 'string' ? { field, transform: 'identity' } : object(field) ? field : null;
        if (!spec || typeof spec.field !== 'string')
            return null;
        let value = row[spec.field];
        if (spec.transform === 'date') {
            const day = referenceDay(value);
            if (!day)
                return null;
            const offset = Number(spec.offsetDays || 0);
            if (!Number.isInteger(offset) || Math.abs(offset) > 366)
                return null;
            const d = new Date(day + 'T00:00:00Z');
            if (!Number.isFinite(d.getTime()))
                return null;
            d.setUTCDate(d.getUTCDate() + offset);
            value = d.toISOString().slice(0, 10);
        }
        else if (spec.transform && spec.transform !== 'identity')
            return null;
        if (value !== null && value !== undefined && ['string', 'number', 'boolean'].includes(typeof value))
            params.set(key, String(value));
    }
    if (!required.length || required.some(k => typeof k !== 'string' || !params.get(k)))
        return null;
    return `/appbuilder/${config.pageId}/view?${params}`;
}
