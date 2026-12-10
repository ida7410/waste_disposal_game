// Host settings (SPEC.md 15.1). A host page or app sets `window.Sortify` (the name
// to use) with any of dataUrl, apiUrl and onEvent. The older `window.SortRight`
// still works. Each key is taken from `Sortify` when it has that key, otherwise from
// `SortRight`. Looked up on every call, never cached at import. No DOM.
export function hostSetting(key, host = globalThis.window) {
  for (const name of ['Sortify', 'SortRight']) {
    const settings = host?.[name];
    if (settings && typeof settings === 'object' && key in settings) return settings[key];
  }
  return undefined;
}
