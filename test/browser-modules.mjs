// Lets Node import browser modules: maps '/shared/…' and '/js/…' to files and
// replaces the drawing code, which needs a canvas.
const root = new URL('../', import.meta.url);
export async function resolve(specifier, context, next) {
  if (specifier === '/js/avatar.js') return { url: 'data:text/javascript,export const drawCharacterCached = () => {};', shortCircuit: true };
  if (specifier.startsWith('/shared/')) return next(new URL('.' + specifier, root).href, context);
  if (specifier.startsWith('/js/')) return next(new URL('./public' + specifier, root).href, context);
  return next(specifier, context);
}
