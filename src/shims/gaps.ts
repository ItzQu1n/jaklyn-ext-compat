// Shim: fills common chrome.* gaps in extension background contexts.
// Every block only fills what is missing, so real implementations win.

(() => {
  const chromeApi = (globalThis as any).chrome;
  if (!chromeApi) return;

  const emptyEvent = () => ({
    addListener() {},
    removeListener() {},
    hasListener() {
      return false;
    },
  });

  const respond = (callback: any, value?: any): any => {
    if (typeof callback === 'function') {
      setTimeout(() => callback(value), 0);
      return undefined;
    }
    return Promise.resolve(value);
  };

  const ensure = (namespace: any, methods: Record<string, any>, events: string[] = []): any => {
    const target = namespace || {};
    for (const [name, impl] of Object.entries(methods)) {
      if (!target[name]) target[name] = impl;
    }
    for (const name of events) {
      if (!target[name]) target[name] = emptyEvent();
    }
    return target;
  };

  const setting = () => ({
    get: (_details: any, callback: any) => respond(callback, {}),
    set: (_details: any, callback: any) => respond(callback),
    clear: (_details: any, callback: any) => respond(callback),
    onChange: emptyEvent(),
  });

  const category = (existing: any): any =>
    new Proxy(existing || {}, {
      get(target, prop) {
        if (typeof prop !== 'string') return target[prop];
        if (!target[prop]) target[prop] = setting();
        return target[prop];
      },
    });

  // Alarms.
  chromeApi.alarms = ensure(
    chromeApi.alarms,
    {
      create: () => {},
      get: (_name: any, callback: any) => respond(callback, undefined),
      getAll: (callback: any) => respond(callback, []),
      clear: (_name: any, callback: any) => respond(callback, false),
      clearAll: (callback: any) => respond(callback),
    },
    ['onAlarm'],
  );

  // Windows.
  chromeApi.windows = ensure(
    chromeApi.windows,
    {
      get: (_id: any, callback: any) => respond(callback, undefined),
      getAll: (callback: any) => respond(callback, []),
      getCurrent: (callback: any) => respond(callback, undefined),
      getLastFocused: (callback: any) => respond(callback, undefined),
      create: (_options: any, callback: any) => respond(callback, undefined),
      update: (_id: any, _options: any, callback: any) => respond(callback),
      remove: (_id: any, callback: any) => respond(callback),
    },
    ['onCreated', 'onRemoved', 'onFocusChanged'],
  );

  // Privacy settings (uBO and others read arbitrary entries).
  chromeApi.privacy = chromeApi.privacy || {};
  for (const name of ['network', 'services', 'websites']) {
    chromeApi.privacy[name] = category(chromeApi.privacy[name]);
  }

  // Shadow DOM helper.
  chromeApi.dom = ensure(chromeApi.dom, {
    openOrClosedShadowRoot: (element: any) => element.shadowRoot ?? null,
  });

  // Chromium exposes local/sync/managed storage areas; mirror missing ones.
  if (chromeApi.storage) {
    for (const area of ['sync', 'managed']) {
      if (!chromeApi.storage[area]) chromeApi.storage[area] = chromeApi.storage.local;
    }
  }

  // Localization.
  chromeApi.i18n = ensure(chromeApi.i18n, {
    getMessage: () => '',
    getUILanguage: () => 'en',
  });
})();
