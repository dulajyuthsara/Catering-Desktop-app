/**
 * "Who is working?" The names are labels, not proof of identity (PC-15). With password sign-in on,
 * the same screen asks for the password too. Forgotten password: the recovery code (given once when
 * sign-in was switched on) sets a new one.
 */
import { MIN_PASSWORD_LENGTH } from '/shared/constants.js';
import { banner, focusBanner } from '../components/banner.js';
import { button, setBusy } from '../components/buttons.js';
import { passwordField } from './password-field.js';
import { textField } from '../components/fields.js';
import { api, ApiError } from '../lib/api.js';
import { h } from '../lib/dom.js';
import { session } from '../lib/session.js';

export function renderSignIn(root, { data, onDone }) {
  const needPassword = data.mode === 'sign_in';
  const operators = data.operators;
  const status = h('div');
  const password = passwordField({ name: 'password', label: 'Password' });
  const recoveryCode = textField({ name: 'recoveryCode', label: 'Recovery code', hint: 'The code you were shown when password sign-in was switched on.' });
  const newPassword = passwordField({ name: 'newPassword', label: 'New password', hint: `At least ${MIN_PASSWORD_LENGTH} characters.`, autocomplete: 'new-password' });
  const recoveryBox = h('div', { class: 'card-body', hidden: true }, recoveryCode.el, newPassword.el);
  let recovering = false;
  let locked = null;

  const list = h('div', { class: 'who-list', role: 'radiogroup', 'aria-label': 'Who is working?' }, operators.map((operator, index) =>
    h('label', null, h('input', { type: 'radio', name: 'operator', value: operator.id, checked: index === 0 }), h('span', null, operator.name))));
  const chosenId = () => Number(list.querySelector('input:checked')?.value);

  const submit = button({ label: needPassword ? 'Sign in' : 'Continue', variant: 'primary', type: 'submit' });
  const forgot = button({
    label: 'Forgot the password?', variant: 'quiet', hidden: !needPassword,
    onClick: () => {
      recovering = !recovering;
      recoveryBox.hidden = !recovering;
      forgot.querySelector('.btn__label').textContent = recovering ? 'Back to password' : 'Forgot the password?';
      password.el.hidden = recovering;
      submit.querySelector('.btn__label').textContent = recovering ? 'Set new password' : 'Sign in';
      submit.dataset.label = submit.querySelector('.btn__label').textContent;
    },
  });

  function fail(text, { field, tone = 'danger' } = {}) {
    const element = banner({ tone, text });
    status.replaceChildren(element);
    focusBanner(element);
    field?.focus();
  }

  function countdown(seconds) {
    locked = Date.now() + seconds * 1000;
    const tick = () => {
      const left = Math.ceil((locked - Date.now()) / 1000);
      if (left <= 0) { locked = null; status.replaceChildren(); return; }
      status.replaceChildren(banner({ tone: 'danger', text: `Too many tries. Wait ${left} second${left === 1 ? '' : 's'} and try again.` }));
      setTimeout(tick, 1000);
    };
    tick();
  }

  const form = h('form', { class: 'card-body', novalidate: '', onSubmit: async (event) => {
    event.preventDefault();
    if (locked || submit.getAttribute('aria-busy') === 'true') return;
    status.replaceChildren();
    const operatorId = chosenId();
    if (!operatorId) { fail('Choose your name from the list.'); return; }
    setBusy(submit, true, needPassword ? 'Signing in...' : 'Opening...');
    try {
      if (recovering) {
        await api.session.recover({ operatorId, recoveryCode: recoveryCode.get(), password: newPassword.get() });
      } else if (needPassword) {
        if (password.get() === '') { password.setError('Password is missing. Type your password.'); password.focus(); return; }
        await api.session.signIn({ operatorId, password: password.get() });
      } else {
        await api.session.select({ operatorId });
      }
      onDone();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'TOO_MANY_ATTEMPTS') countdown(60);
      else if (error instanceof ApiError && error.code === 'WRONG_PASSWORD') {
        fail('That name and password do not match. Check the password and try again.', { field: recovering ? recoveryCode : password });
      } else fail(error instanceof ApiError ? error.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(submit, false);
    }
  } },
  status,
  h('div', { class: 'field' }, h('span', { class: 'field__label', id: 'who' }, 'Who is working?'), list),
  needPassword ? password.el : null, recoveryBox,
  h('div', { class: 'row' }, submit, forgot),
  needPassword ? h('p', { class: 'form-note' }, 'Forgot the password? Ask the person who set up this app, or use the recovery code.') : null);

  root.replaceChildren(h('div', { class: 'fullscreen' }, h('div', { class: 'center-card center-card--sm' },
    h('h1', { class: 'brand-title' }, session.businessName),
    h('section', { class: 'panel' }, h('div', { class: 'panel__body' }, form)))));
  list.querySelector('input')?.focus();
}
