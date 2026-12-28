/* dsh-blocks client entry: register dictionaries, the dsh-block fence layer,
 * and an optional wildcard HOC layer that upgrades structured plain fences. */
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
        blockLoadSettings();
        ctx.effect(() => {
          const style = document.createElement('style');
          style.setAttribute('data-plugin', 'dsh-blocks-settings');
          style.textContent = BLOCK_SETTINGS_CSS;
          document.head.appendChild(style);
          return () => style.remove();
        }, 'dsh-blocks: settings styles');
        registerBlockSettingsSection(ctx, React);
        ctx.effect(() => {
          if (!ctx.slots || typeof ctx.slots.inject !== 'function' || typeof ctx.slots.register !== 'function') return undefined;
          const disposeKeyed = ctx.slots.inject('conversation.chat.markdown.fence', () => {
            if (!ctx.slots || typeof ctx.slots.register !== 'function') return () => {};
            return ctx.slots.register({
              name: 'conversation.chat.markdown.fence',
              key: 'dsh-block',
              id: 'dsh-blocks/fence',
              locale: 'dsh-blocks',
            }, view.BlockFence);
          });
          const disposeWildcard = ctx.slots.inject('conversation.chat.markdown.fence', () => {
            if (!ctx.slots || typeof ctx.slots.register !== 'function') return () => {};
            return ctx.slots.register({
              name: 'conversation.chat.markdown.fence',
              id: 'dsh-blocks/auto',
              locale: 'dsh-blocks',
              order: 100,
            }, view.AutoFenceLayer);
          });
          return () => { try { disposeWildcard(); } catch (ignored) {} try { disposeKeyed(); } catch (ignored) {} };
        }, 'dsh-blocks: fence layer');
      } catch (error) {
        try { console.error('dsh-blocks: apply failed', error); } catch (ignored) { /* noop */ }
      }
    },
  };
}
