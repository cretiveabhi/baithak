import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { hexToRgba } from '../../lib/collaboratorIdentity';

export interface RemoteCursorState {
  userId: string;
  name: string;
  email: string;
  color: string;
  from: number;
  to: number;
  updatedAt: number;
}

export const remoteCursorsPluginKey = new PluginKey<Map<string, RemoteCursorState>>(
  'baithakRemoteCursors'
);

/**
 * TipTap / ProseMirror extension rendering live remote collaborator cursor carets,
 * floating name tags, and translucent selection highlights mapped cleanly through document edits.
 */
export const RemoteCursorsExtension = Extension.create({
  name: 'baithakRemoteCursors',

  addProseMirrorPlugins() {
    return [
      new Plugin<Map<string, RemoteCursorState>>({
        key: remoteCursorsPluginKey,
        state: {
          init: () => new Map<string, RemoteCursorState>(),
          apply(tr, prevCursors) {
            const meta = tr.getMeta(remoteCursorsPluginKey) as
              | Map<string, RemoteCursorState>
              | undefined;
            if (meta) {
              return new Map(meta);
            }

            // Remap existing remote cursor positions smoothly across local/remote doc edits
            if (tr.docChanged && prevCursors.size > 0) {
              const mapped = new Map<string, RemoteCursorState>();
              const maxPos = tr.doc.content.size;
              prevCursors.forEach((cursor, key) => {
                mapped.set(key, {
                  ...cursor,
                  from: Math.max(0, Math.min(tr.mapping.map(cursor.from), maxPos)),
                  to: Math.max(0, Math.min(tr.mapping.map(cursor.to), maxPos)),
                });
              });
              return mapped;
            }

            return prevCursors;
          },
        },
        props: {
          decorations(state) {
            const cursors = remoteCursorsPluginKey.getState(state);
            if (!cursors || cursors.size === 0) {
              return DecorationSet.empty;
            }
            const docSize = state.doc.content.size;
            const decos: Decoration[] = [];

            cursors.forEach((cursor) => {
              const clampedFrom = Math.max(0, Math.min(cursor.from, docSize));
              const clampedTo = Math.max(0, Math.min(cursor.to, docSize));

              if (clampedFrom !== clampedTo) {
                const start = Math.min(clampedFrom, clampedTo);
                const end = Math.max(clampedFrom, clampedTo);
                decos.push(
                  Decoration.inline(start, end, {
                    class: 'baithak-remote-selection',
                    style: `background-color: ${hexToRgba(cursor.color, 0.25)}; box-shadow: inset 0 -1.5px 0 ${hexToRgba(cursor.color, 0.72)};`,
                  })
                );
              }

              const headPos = clampedTo;
              decos.push(
                Decoration.widget(
                  headPos,
                  () => {
                    const caret = document.createElement('span');
                    caret.className = 'baithak-remote-caret';
                    caret.style.borderLeftColor = cursor.color;
                    caret.setAttribute('contenteditable', 'false');
                    caret.setAttribute('aria-hidden', 'true');

                    const dot = document.createElement('span');
                    dot.className = 'baithak-remote-caret-dot';
                    dot.style.backgroundColor = cursor.color;
                    caret.appendChild(dot);

                    const flag = document.createElement('span');
                    flag.className = 'baithak-remote-caret-label';
                    flag.style.backgroundColor = cursor.color;
                    flag.textContent = cursor.name;
                    caret.appendChild(flag);

                    return caret;
                  },
                  {
                    key: `caret-${cursor.userId}`,
                    side: 1,
                  }
                )
              );
            });

            return DecorationSet.create(state.doc, decos);
          },
        },
      }),
    ];
  },
});
