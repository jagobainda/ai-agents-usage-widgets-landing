const SAFE_ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const optionId = (id: string) => `widget-${id}`;
export const popupId = (id: string) => `usage-${id}`;

export function openPopupRule(ids: string[]) {
    const unsafe = ids.find(id => !SAFE_ID.test(id));
    if (unsafe !== undefined) throw new Error(`The widget id "${unsafe}" must be lowercase words joined by hyphens`);
    const selectors = ids.map(id => `main:has(#${optionId(id)}:checked) #${popupId(id)}`);
    return `${selectors.join()}{opacity:1;visibility:visible}`;
}
