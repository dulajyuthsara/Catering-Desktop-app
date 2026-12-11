/** What the program knows about itself after start: business name, preferences, operator. */

const state = {
  mode: 'ready', businessName: 'Lakshitha Catering', logoUrl: null, currencySymbol: 'LKR',
  today: null, operator: null, operators: [], signInRequired: false, preferences: {}, version: '',
};
const listeners = new Set();

export const session = state;

export function setSession(bootstrap) {
  Object.assign(state, {
    mode: bootstrap.mode, version: bootstrap.version ?? '', today: bootstrap.today ?? null,
    businessName: bootstrap.businessName || 'Lakshitha Catering', logoUrl: bootstrap.logoUrl ?? null,
    currencySymbol: bootstrap.currencySymbol || 'LKR', preferences: bootstrap.preferences ?? {},
    signInRequired: Boolean(bootstrap.signInRequired), operators: bootstrap.operators ?? [],
    operator: bootstrap.operator ?? null,
  });
  for (const listener of listeners) listener(state);
}

export function onSession(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setToday(today) {
  state.today = today;
}
