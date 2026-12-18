// Shim: chrome.declarativeNetRequest on top of chrome.webRequest (blocking).
// Injected into an extension's background context by patchExtension().
// Static rulesets are provided as globalThis.__jaklynStaticDnrRules.
(() => {
  const chromeApi = (globalThis as any).chrome;
  if (!chromeApi || chromeApi.declarativeNetRequest) return;

  interface Rule {
    id: number;
    priority?: number;
    action: { type: string; redirect?: { url?: string; extensionPath?: string } };
    condition: {
      urlFilter?: string;
      regexFilter?: string;
      resourceTypes?: string[];
      excludedResourceTypes?: string[];
      initiatorDomains?: string[];
      excludedInitiatorDomains?: string[];
      requestDomains?: string[];
      excludedRequestDomains?: string[];
      isUrlFilterCaseSensitive?: boolean;
    };
  }

  const staticRules: Rule[] = Array.isArray((globalThis as any).__jaklynStaticDnrRules)
    ? (globalThis as any).__jaklynStaticDnrRules
    : [];
  let dynamicRules: Rule[] = [];
  let sessionRules: Rule[] = [];

  const dnrType = (electronType?: string): string => {
    switch (electronType) {
      case 'mainFrame':
        return 'main_frame';
      case 'subFrame':
        return 'sub_frame';
      case 'xhr':
        return 'xmlhttprequest';
      case 'webSocket':
        return 'websocket';
      default:
        return electronType || 'other';
    }
  };

  const hostOf = (url?: string): string => {
    if (!url) return '';
    try {
      return new URL(url).hostname;
    } catch {
      return '';
    }
  };

  const domainMatches = (host: string, domains: string[]): boolean =>
    domains.some((domain) => host === domain || host.endsWith(`.${domain}`));

  // Chrome's urlFilter syntax: | anchors, || domain anchor, ^ separator, * wildcard.
  const filterToRegex = (filter: string, caseSensitive: boolean): RegExp => {
    let source = '';
    let rest = filter;
    if (rest.startsWith('||')) {
      source += '^[a-z][a-z0-9+.-]*:\\/\\/(?:[^/]+\\.)?';
      rest = rest.slice(2);
    } else if (rest.startsWith('|')) {
      source += '^';
      rest = rest.slice(1);
    }
    const anchorEnd = rest.endsWith('|');
    if (anchorEnd) rest = rest.slice(0, -1);
    for (const char of rest) {
      if (char === '*') source += '.*';
      else if (char === '^') source += '(?:[^a-z0-9_\\-.%]|$)';
      else source += char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
    if (anchorEnd) source += '$';
    return new RegExp(source, caseSensitive ? '' : 'i');
  };

  const matchesRule = (rule: Rule, details: any): boolean => {
    const condition = rule.condition || {};
    const url: string = details.url || '';

    if (condition.urlFilter && !filterToRegex(condition.urlFilter, !!condition.isUrlFilterCaseSensitive).test(url)) {
      return false;
    }
    if (condition.regexFilter) {
      try {
        if (!new RegExp(condition.regexFilter, condition.isUrlFilterCaseSensitive ? '' : 'i').test(url)) return false;
      } catch {
        return false;
      }
    }

    const type = dnrType(details.type);
    if (condition.resourceTypes && !condition.resourceTypes.includes(type)) return false;
    if (condition.excludedResourceTypes?.includes(type)) return false;

    const initiator = hostOf(details.initiator);
    if (condition.initiatorDomains && !domainMatches(initiator, condition.initiatorDomains)) return false;
    if (condition.excludedInitiatorDomains && domainMatches(initiator, condition.excludedInitiatorDomains)) return false;

    const requestHost = hostOf(url);
    if (condition.requestDomains && !domainMatches(requestHost, condition.requestDomains)) return false;
    if (condition.excludedRequestDomains && domainMatches(requestHost, condition.excludedRequestDomains)) return false;

    return true;
  };

  const handleRequest = (details: any): any => {
    const rules = [...staticRules, ...dynamicRules, ...sessionRules].sort(
      (a, b) => (b.priority ?? 1) - (a.priority ?? 1),
    );

    for (const rule of rules) {
      if (!matchesRule(rule, details)) continue;
      const action = rule.action || { type: 'block' };

      if (action.type === 'allow' || action.type === 'allowAllRequests') return {};
      if (action.type === 'block') return { cancel: true };
      if (action.type === 'redirect') {
        if (action.redirect?.url) return { redirectURL: action.redirect.url };
        if (action.redirect?.extensionPath && chromeApi.runtime?.id) {
          return { redirectURL: `chrome-extension://${chromeApi.runtime.id}${action.redirect.extensionPath}` };
        }
      }
      if (action.type === 'upgradeScheme' && url(details).startsWith('http:')) {
        return { redirectURL: details.url.replace(/^http:/, 'https:') };
      }
    }
    return {};
  };

  const url = (details: any): string => details.url || '';

  const mergeRules = (rules: Rule[], addRules: Rule[] = [], removeRuleIds: number[] = []): Rule[] => {
    const removed = new Set(removeRuleIds);
    const merged = rules.filter((rule) => !removed.has(rule.id));
    for (const rule of addRules) {
      const index = merged.findIndex((existing) => existing.id === rule.id);
      if (index >= 0) merged[index] = rule;
      else merged.push(rule);
    }
    return merged;
  };

  const respond = (callback: any, value?: any): any => {
    if (typeof callback === 'function') {
      setTimeout(() => callback(value), 0);
      return undefined;
    }
    return Promise.resolve(value);
  };

  chromeApi.declarativeNetRequest = {
    MAX_NUMBER_OF_DYNAMIC_RULES: 5000,
    MAX_NUMBER_OF_SESSION_RULES: 5000,
    MAX_NUMBER_OF_STATIC_RULES: 30000,
    updateDynamicRules: (options: any = {}, callback?: any) => {
      dynamicRules = mergeRules(dynamicRules, options.addRules, options.removeRuleIds);
      return respond(callback);
    },
    getDynamicRules: (callback?: any) => respond(callback, [...dynamicRules]),
    updateSessionRules: (options: any = {}, callback?: any) => {
      sessionRules = mergeRules(sessionRules, options.addRules, options.removeRuleIds);
      return respond(callback);
    },
    getSessionRules: (callback?: any) => respond(callback, [...sessionRules]),
    getEnabledRulesets: (callback?: any) => respond(callback, []),
    updateEnabledRulesets: (_options: any, callback?: any) => respond(callback),
    setEnabledRulesets: (_options: any, callback?: any) => respond(callback),
    isRegexSupported: (_options: any, callback?: any) => respond(callback, { isSupported: true }),
    getMatchedRules: (callback?: any) => respond(callback, { rulesMatchedInfo: [] }),
  };

  if (chromeApi.webRequest?.onBeforeRequest?.addListener) {
    chromeApi.webRequest.onBeforeRequest.addListener(
      handleRequest,
      { urls: ['<all_urls>'] },
      ['blocking'],
    );
  }
})();
