// Shim: chrome.notifications on top of the web Notification API.
// Injected into an extension's background context by patchExtension().
declare const Notification: any;

(() => {
  const chromeApi = (globalThis as any).chrome;
  if (!chromeApi || chromeApi.notifications) return;

  const listeners: Array<(id: string) => void> = [];
  const shown = new Map<string, { close: () => void }>();
  let nextId = 1;

  const dispatchClicked = (id: string): void => {
    for (const listener of listeners) {
      try {
        listener(id);
      } catch {
        // A broken listener must not break the shim.
      }
    }
  };

  const show = (id: string, title: string, options: any): { close: () => void } => {
    if (typeof Notification !== 'undefined') {
      const notification = new Notification(title, {
        body: options.message,
        icon: options.iconUrl,
      });
      notification.onclick = () => dispatchClicked(id);
      return { close: () => notification.close() };
    }

    // Service worker context: clicks cannot be routed to the shim there.
    const registration = (globalThis as any).registration;
    if (registration?.showNotification) {
      void registration.showNotification(title, { body: options.message, icon: options.iconUrl });
    }
    return { close: () => {} };
  };

  chromeApi.notifications = {
    create(idOrOptions: any, maybeOptions?: any, callback?: Function) {
      const options = typeof idOrOptions === 'string' ? maybeOptions ?? {} : idOrOptions ?? {};
      const id = typeof idOrOptions === 'string' ? idOrOptions : `jaklyn-notification-${nextId++}`;
      try {
        shown.get(id)?.close();
        shown.set(id, show(id, options.title ?? 'Notification', options));
      } catch {
        // Notification may be unavailable without a display.
      }
      if (typeof callback === 'function') setTimeout(() => callback(id), 0);
      return Promise.resolve(id);
    },
    clear(id: string, callback?: Function) {
      shown.get(id)?.close();
      shown.delete(id);
      if (typeof callback === 'function') setTimeout(() => callback(true), 0);
      return Promise.resolve(true);
    },
    getAll(callback?: Function) {
      const ids = [...shown.keys()];
      if (typeof callback === 'function') setTimeout(() => callback(ids), 0);
      return Promise.resolve(ids);
    },
    update(id: string, options: any, callback?: Function) {
      return chromeApi.notifications.create(id, options, callback);
    },
    onClicked: {
      addListener(listener: (id: string) => void) {
        listeners.push(listener);
      },
      removeListener(listener: (id: string) => void) {
        const index = listeners.indexOf(listener);
        if (index >= 0) listeners.splice(index, 1);
      },
      hasListener(listener: (id: string) => void) {
        return listeners.includes(listener);
      },
    },
    onClosed: {
      addListener() {},
      removeListener() {},
      hasListener() {
        return false;
      },
    },
  };
})();
