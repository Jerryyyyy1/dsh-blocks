/* dsh-blocks client entry: register dictionaries and the dsh-block fence layer. */
export function createPlugin(React) {
  const dictionaries = { zh: ZH, en: EN };

  return {
    inject: ['slots', 'locale'],
    apply(ctx) {
      try {
        if (!ctx || !ctx.locale || typeof ctx.locale.register !== 'function' || typeof ctx.locale.bind !== 'function') return;
        ctx.effect(() => ctx.locale.register('dsh-blocks', dictionaries), 'dsh-blocks: dictionaries');
        const t = ctx.locale.bind('dsh-blocks');
        const view = createView(React, t);
        ctx.effect(() => {
          if (!ctx.slots || typeof ctx.slots.inject !== 'function' || typeof ctx.slots.register !== 'function') return undefined;
          return ctx.slots.inject('conversation.chat.markdown.fence', () => {
            if (!ctx.slots || typeof ctx.slots.register !== 'function') return () => {};
            return ctx.slots.register({
              name: 'conversation.chat.markdown.fence',
              key: 'dsh-block',
              id: 'dsh-blocks/fence',
              locale: 'dsh-blocks',
            }, view.BlockFence);
          });
        }, 'dsh-blocks: fence layer');
      } catch (error) {
        try { console.error('dsh-blocks: apply failed', error); } catch (ignored) { /* noop */ }
      }
    },
  };
}
