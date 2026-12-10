// Dev aid (SPEC 16.3 "Spacing"): ?debug=layout draws the gutter lines and outlines every icon in a
// button or pill. Only with the parameter; nothing else changes. DOM only (one class on <body>).
export function applyDebugLayout(search = globalThis.location?.search ?? '') {
  const on = new URLSearchParams(search).get('debug') === 'layout';
  globalThis.document?.body?.classList.toggle('debug-layout', on);
  return on;
}
