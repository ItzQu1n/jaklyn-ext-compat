// Shim: fills in the chrome.webNavigation methods Electron does not provide.
// Existing events and methods are left untouched.
(() => {
  const chromeApi = (globalThis as any).chrome;
  if (!chromeApi) return;

  const navigation = (chromeApi.webNavigation = chromeApi.webNavigation || {});

  const emptyEvent = () => ({
    addListener() {},
    removeListener() {},
    hasListener() {
      return false;
    },
  });

  for (const name of [
    'onBeforeNavigate',
    'onCommitted',
    'onCompleted',
    'onDOMContentLoaded',
    'onErrorOccurred',
    'onCreatedNavigationTarget',
  ]) {
    if (!navigation[name]) navigation[name] = emptyEvent();
  }

  const respond = (callback: any, value: any): any => {
    if (typeof callback === 'function') {
      setTimeout(() => callback(value), 0);
      return undefined;
    }
    return Promise.resolve(value);
  };

  if (!navigation.getFrame) {
    navigation.getFrame = (_details: any, callback?: any) =>
      respond(callback, { errorOccurred: true });
  }
  if (!navigation.getAllFrames) {
    navigation.getAllFrames = (_details: any, callback?: any) => respond(callback, []);
  }
})();
