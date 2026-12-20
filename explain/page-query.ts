// The query keys a page reads itself, beside its settings, in the one module that names them. The
// player, the host loader, the resize protocol and the share pages all import it; it imports nothing.

/**
 * The step, the events in a model probe (tools/lib/explain-event-log.ts), the embedding host's
 * origin and the theme. No setting may take one as its id.
 */
export const PAGE_QUERY = { step: 'step', sent: 'sent', frame: 'rayner.frame', move: 'rayner.move', parentOrigin: 'parentOrigin', theme: 'theme' } as const;
