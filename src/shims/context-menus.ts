// Shim: chrome.contextMenus API stub. Menu items are registered and events
// exist so extensions do not crash, but no menu is drawn in the browser yet.

(() => {
  const chromeApi = (globalThis as any).chrome;
  if (!chromeApi || chromeApi.contextMenus) return;

  const items = new Map<any, any>();
  const listeners: Array<(info: any, tab?: any) => void> = [];
  let nextId = 1;

  const onClicked = {
    addListener(listener: (info: any, tab?: any) => void) {
      listeners.push(listener);
    },
    removeListener(listener: (info: any, tab?: any) => void) {
      const index = listeners.indexOf(listener);
      if (index >= 0) listeners.splice(index, 1);
    },
    hasListener(listener: (info: any, tab?: any) => void) {
      return listeners.includes(listener);
    },
  };

  const done = (callback: any, value?: any): any => {
    if (typeof callback === 'function') {
      setTimeout(() => callback(value), 0);
      return undefined;
    }
    return Promise.resolve(value);
  };

  chromeApi.contextMenus = {
    create(props: any = {}, callback?: any) {
      const id = props.id === undefined ? `jaklyn-menu-${nextId++}` : props.id;
      items.set(id, props);
      return done(callback, id);
    },
    update(id: any, props: any = {}, callback?: any) {
      if (items.has(id)) items.set(id, { ...items.get(id), ...props });
      return done(callback);
    },
    remove(id: any, callback?: any) {
      items.delete(id);
      return done(callback);
    },
    removeAll(callback?: any) {
      items.clear();
      return done(callback);
    },
    onClicked,
  };

  // Kept for future menu UI: read the registered items.
  (chromeApi.contextMenus as any)._items = items;
})();
