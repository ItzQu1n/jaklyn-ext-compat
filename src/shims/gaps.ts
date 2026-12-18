// Shim: fills common chrome.* gaps in extension background contexts.
// Every block only fills an API that is missing, so real implementations win.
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

  if (!chromeApi.alarms) {
    chromeApi.alarms = {
      create() {},
      get(_name: any, callback: any) {
        return respond(callback, undefined);
      },
      getAll(callback: any) {
        return respond(callback, []);
      },
      clear(_name: any, callback: any) {
        return respond(callback, false);
      },
      clearAll(callback: any) {
        return respond(callback);
      },
      onAlarm: emptyEvent(),
    };
  }

  if (!chromeApi.windows) {
    chromeApi.windows = {
      get(_id: any, callback: any) {
        return respond(callback, undefined);
      },
      getAll(callback: any) {
        return respond(callback, []);
      },
      getCurrent(callback: any) {
        return respond(callback, undefined);
      },
      getLastFocused(callback: any) {
        return respond(callback, undefined);
      },
      create(_options: any, callback: any) {
        return respond(callback, undefined);
      },
      update(_id: any, _options: any, callback: any) {
        return respond(callback);
      },
      remove(_id: any, callback: any) {
        return respond(callback);
      },
      onCreated: emptyEvent(),
      onRemoved: emptyEvent(),
      onFocusChanged: emptyEvent(),
    };
  }

  if (!chromeApi.privacy) {
    const setting = () => ({
      get(_details: any, callback: any) {
        return respond(callback, {});
      },
      set(_details: any, callback: any) {
        return respond(callback);
      },
      clear(_details: any, callback: any) {
        return respond(callback);
      },
      onChange: emptyEvent(),
    });
    chromeApi.privacy = {
      network: { webRTCIPHandlingPolicy: setting() },
      services: {},
      websites: {},
    };
  }

  if (!chromeApi.dom) {
    chromeApi.dom = {
      openOrClosedShadowRoot: (element: any) => element.shadowRoot ?? null,
    };
  }

  // Chromium exposes local/sync/managed storage areas; mirror missing ones.
  if (chromeApi.storage) {
    for (const area of ['sync', 'managed']) {
      if (!chromeApi.storage[area]) chromeApi.storage[area] = chromeApi.storage.local;
    }
  }

  if (!chromeApi.i18n) {
    chromeApi.i18n = {
      getMessage: () => '',
      getUILanguage: () => 'en',
    };
  }
})();
