// Shim: chrome.action / chrome.browserAction so extensions that expect the
// toolbar action API do not crash. Badge updates are not shown in the toolbar
// yet; the methods record state and events are dispatched from the browser.

(() => {
  const chromeApi = (globalThis as any).chrome;
  if (!chromeApi) return;

  const listeners: Array<(tab: any) => void> = [];
  const state: { badgeText: string; badgeColor: any; title: string; popup: string } = {
    badgeText: '',
    badgeColor: '#000000',
    title: '',
    popup: '',
  };

  const onClicked = {
    addListener(listener: (tab: any) => void) {
      listeners.push(listener);
    },
    removeListener(listener: (tab: any) => void) {
      const index = listeners.indexOf(listener);
      if (index >= 0) listeners.splice(index, 1);
    },
    hasListener(listener: (tab: any) => void) {
      return listeners.includes(listener);
    },
  };

  const respond = (callback: any, value?: any): any => {
    if (typeof callback === 'function') {
      setTimeout(() => callback(value), 0);
      return undefined;
    }
    return Promise.resolve(value);
  };

  const api = {
    setBadgeText(details: any = {}, callback?: any) {
      state.badgeText = details.text ?? '';
      return respond(callback);
    },
    getBadgeText(_details?: any, callback?: any) {
      return respond(callback, state.badgeText);
    },
    setBadgeBackgroundColor(details: any = {}, callback?: any) {
      state.badgeColor = details.color ?? '';
      return respond(callback);
    },
    getBadgeBackgroundColor(_details?: any, callback?: any) {
      return respond(callback, state.badgeColor);
    },
    setTitle(details: any = {}, callback?: any) {
      state.title = details.title ?? '';
      return respond(callback);
    },
    getTitle(_details?: any, callback?: any) {
      return respond(callback, state.title);
    },
    setIcon(_details?: any, callback?: any) {
      return respond(callback);
    },
    setPopup(details: any = {}, callback?: any) {
      state.popup = details.popup ?? '';
      return respond(callback);
    },
    getPopup(_details?: any, callback?: any) {
      return respond(callback, state.popup);
    },
    enable(_tabId?: any, callback?: any) {
      return respond(callback);
    },
    disable(_tabId?: any, callback?: any) {
      return respond(callback);
    },
    openPopup() {
      return Promise.resolve();
    },
    onClicked,
  };

  chromeApi.action = chromeApi.action || api;
  chromeApi.browserAction = chromeApi.browserAction || api;
})();
