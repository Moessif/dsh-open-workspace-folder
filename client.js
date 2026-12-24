window.__ModuleLoader__.load({
  id: '@local/open-workspace-folder',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useRef, useState } = React;

    const NS = 'open-workspace-folder';
    const DICTIONARIES = {
      zh: {
        label: '打开工作区文件夹',
        opening: '正在打开…',
        failed: '无法打开工作区文件夹',
        unavailable: '当前会话没有工作区文件夹',
      },
      en: {
        label: 'Open workspace folder',
        opening: 'Opening…',
        failed: 'Could not open the workspace folder',
        unavailable: 'This session has no workspace folder',
      },
    };

    const APPS_ROUTE = 'open-in-app/apps';
    const OPEN_ROUTE = 'open-in-app/open';

    function detectPlatform() {
      const declared = typeof document !== 'undefined' && document.documentElement
        ? document.documentElement.dataset.platform
        : '';
      if (declared) return declared;
      const ua = typeof navigator !== 'undefined'
        ? (navigator.platform || '') + ' ' + (navigator.userAgent || '')
        : '';
      if (/Win/i.test(ua)) return 'win32';
      if (/Mac/i.test(ua)) return 'darwin';
      return 'linux';
    }

    function preferredApps() {
      switch (detectPlatform()) {
        case 'win32': return ['explorer', 'filemanager', 'finder'];
        case 'darwin': return ['finder', 'explorer', 'filemanager'];
        default: return ['filemanager', 'explorer', 'finder'];
      }
    }

    async function resolveApp() {
      const preferred = preferredApps();
      try {
        const response = await fetch(APPS_ROUTE, { headers: { accept: 'application/json' } });
        if (response.ok) {
          const payload = await response.json();
          const apps = Array.isArray(payload && payload.apps)
            ? payload.apps.filter(id => typeof id === 'string')
            : [];
          for (const id of preferred) {
            if (apps.includes(id)) return id;
          }
          if (apps.length > 0) return apps[0];
        }
      } catch (_error) {
        // Fall back to the platform's own file manager when availability cannot be read.
      }
      return preferred[0];
    }

    const BUTTON_CSS = [
      '.dsh-open-workspace-folder {',
      '  width: 28px; height: 28px; display: flex; align-items: center; justify-content: center;',
      '  padding: 0; border: none; border-radius: 50%; background: transparent;',
      '  color: var(--dsw-alias-label-secondary); cursor: pointer; -webkit-app-region: no-drag;',
      '}',
      '.dsh-open-workspace-folder:hover:not(:disabled) {',
      '  background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary);',
      '}',
      '.dsh-open-workspace-folder:disabled { opacity: 0.4; cursor: default; }',
      '.dsh-open-workspace-folder:focus-visible {',
      '  outline: 1.5px solid var(--dsw-alias-brand-primary); outline-offset: 1px;',
      '}',
      '.dsh-open-workspace-folder[data-state="error"] { color: var(--dsw-alias-state-error-primary); }',
      '.dsh-open-workspace-folder img { display: block; width: 18px; height: 18px; object-fit: contain; pointer-events: none; }',
    ].join('\n');

    function FolderIcon() {
      return h('svg', {
        viewBox: '0 0 24 24',
        width: 18,
        height: 18,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        focusable: false,
        style: { display: 'block', pointerEvents: 'none' },
      },
      h('path', { d: 'M3.5 18V6.6c0-.6.5-1.1 1.1-1.1h4l1.8 2h7.9c.6 0 1.1.5 1.1 1.1V10' }),
      h('path', { d: 'M3.5 18l2.2-6.6c.2-.5.6-.8 1.2-.8h13.1c.8 0 1.3.8 1 1.5L19.2 18c-.2.5-.6.8-1.2.8H4.4c-.5 0-.9-.3-.9-.8z' }));
    }

    function OpenWorkspaceFolderButton({ useSession, useSessions, sessionId, t }) {
      const sessionCwd = typeof useSession === 'function'
        ? useSession(snapshot => (snapshot && typeof snapshot.cwd === 'string' ? snapshot.cwd : undefined))
        : undefined;
      const listedCwd = typeof useSessions === 'function'
        ? useSessions((list) => {
          const byId = list && list.byId;
          if (!byId || typeof byId !== 'object') return undefined;
          const row = Object.prototype.hasOwnProperty.call(byId, sessionId) ? byId[sessionId] : undefined;
          if (!row) return undefined;
          const projected = row.projectionValues && row.projectionValues.workingDirectory;
          if (typeof projected === 'string' && projected !== '') return projected;
          return typeof row.cwd === 'string' && row.cwd !== '' ? row.cwd : undefined;
        })
        : undefined;
      const cwd = listedCwd || sessionCwd;

      const [phase, setPhase] = useState('idle');
      const [iconFailed, setIconFailed] = useState(false);
      const busyRef = useRef(false);
      const timerRef = useRef(null);

      useEffect(() => () => {
        if (timerRef.current !== null) clearTimeout(timerRef.current);
      }, []);

      const open = useCallback(async () => {
        if (busyRef.current || typeof cwd !== 'string' || cwd === '') return;
        busyRef.current = true;
        setPhase('opening');
        if (timerRef.current !== null) {
          clearTimeout(timerRef.current);
          timerRef.current = null;
        }
        let ok = false;
        try {
          const app = await resolveApp();
          const response = await fetch(OPEN_ROUTE, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ app, path: cwd }),
          });
          ok = response.ok;
          if (!response.ok) {
            console.error('[open-workspace-folder] failed to open folder: HTTP ' + response.status);
          }
        } catch (error) {
          console.error('[open-workspace-folder] failed to open folder', error);
        }
        busyRef.current = false;
        if (ok) {
          setPhase('idle');
        } else {
          setPhase('error');
          timerRef.current = setTimeout(() => {
            timerRef.current = null;
            setPhase('idle');
          }, 3000);
        }
      }, [cwd]);

      const busy = phase === 'opening';
      const hasCwd = typeof cwd === 'string' && cwd !== '';
      const disabled = busy || !hasCwd;
      const label = busy
        ? t('opening')
        : phase === 'error'
          ? t('failed')
          : hasCwd ? t('label') : t('unavailable');
      const title = hasCwd && !busy && phase !== 'error' ? label + '\n' + cwd : label;

      return h(React.Fragment, null,
        h('style', null, BUTTON_CSS),
        h('button', {
          type: 'button',
          className: 'dsh-open-workspace-folder',
          'data-open-workspace-folder': true,
          'data-state': phase === 'error' ? 'error' : undefined,
          disabled,
          'aria-label': label,
          'aria-busy': busy || undefined,
          title,
          onClick: open,
        },
        iconFailed
          ? h(FolderIcon)
          : h('img', {
            src: 'open-in-app/icon/explorer',
            alt: '',
            width: 18,
            height: 18,
            draggable: false,
            onError: () => setIconFailed(true),
          })));
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICTIONARIES), 'open-workspace-folder: dictionaries');
        const translate = ctx.locale.bind(NS);
        ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: 'open-workspace-folder',
          order: -20,
          label: () => translate('label'),
          locale: NS,
        }, OpenWorkspaceFolderButton));
      },
    };
  },
});
