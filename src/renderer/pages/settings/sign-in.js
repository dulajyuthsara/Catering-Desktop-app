/**
 * Password sign-in (SCREENS 23, PC-15). Off by default. A password only says who is working: anyone who can open Windows
 * can still reach the data. Switching on shows the recovery code once and makes the person confirm they wrote it down.
 */
import { MIN_PASSWORD_LENGTH as MIN } from '/shared/constants.js';
import { banner } from '../../components/banner.js';
import { button } from '../../components/buttons.js';
import { openDialog } from '../../components/dialog.js';
import { checkField } from '../../components/fields.js';
import { toast } from '../../components/toast.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { passwordField } from '../../screens/password-field.js';
import { openFormDialog } from '../payments/dialogs.js';

const SHORT = `Password is too short. Use at least ${MIN} characters.`;
const SAME = 'Passwords do not match. Type the same password twice.';

/** The code is shown once. The only way out is to tick that it was written down, so it cannot be dismissed by accident. */
function showRecoveryCode(code, onDone) {
  const written = checkField({ name: 'written', label: 'I have written the recovery code down and will keep it outside the office' });
  const done = button({ label: 'Done', variant: 'primary', onClick: () => {
    if (!written.get()) { written.setError('Tick the box when you have written the code down.'); written.focus(); return; }
    dialog.close(); onDone?.();
  } });
  const dialog = openDialog({
    title: 'Write down the recovery code', size: 'sm', closable: false, initialFocus: written.input,
    body: [h('p', { class: 'dialog__text' }, 'If everyone forgets their password, this code is the only way back in. It is shown only now and is not saved anywhere the program can show it again.'),
      h('div', { class: 'recovery-code', role: 'status', lang: 'en' }, code), written.el],
    footer: [done],
  });
}

/** One password and repeat for every active name, then the switch. Nothing is switched on until every name has one. */
export function openEnableSignIn({ operators, onDone }) {
  const fields = {};
  const rows = operators.map((operator) => {
    fields[`password-${operator.id}`] = passwordField({ name: `password-${operator.id}`, label: `Password for ${operator.name}`, autocomplete: 'new-password' });
    fields[`repeat-${operator.id}`] = passwordField({ name: `repeat-${operator.id}`, label: `Repeat the password for ${operator.name}`, autocomplete: 'new-password' });
    return h('div', { class: 'form-grid' }, fields[`password-${operator.id}`].el, fields[`repeat-${operator.id}`].el);
  });
  return openFormDialog({
    title: 'Ask for a password when the app opens', size: 'md', fields, saveLabel: 'Switch on', layout: h('div', { class: 'stack' }, ...rows),
    intro: [banner({ tone: 'info', text: 'A password only says who is working. On a shared computer, anyone who can open Windows can still reach the data.' })],
    validate: (values) => Object.fromEntries(operators.flatMap(({ id }) => [
      ...(values[`password-${id}`].length > 0 && values[`password-${id}`].length < MIN ? [[`password-${id}`, SHORT]] : []),
      ...(values[`password-${id}`] !== values[`repeat-${id}`] ? [[`repeat-${id}`, SAME]] : []),
      ...(values[`password-${id}`] === '' ? [[`password-${id}`, 'Password is missing. Choose one for this name.']] : []),
    ])),
    submit: async (values) => {
      for (const { id } of operators) await api.operators.setPassword({ id, password: values[`password-${id}`] });
      return api.operators.enableSignIn();
    },
    onSaved: ({ recoveryCode }) => showRecoveryCode(recoveryCode, onDone),
  });
}

/** Turning it off needs the password of the person working now. */
export function openDisableSignIn({ onDone }) {
  return openFormDialog({
    title: 'Switch off passwords?', size: 'sm', danger: true, saveLabel: 'Switch off', cancelLabel: 'Not yet', onSaved: onDone,
    intro: [h('p', { class: 'dialog__text' }, 'Anyone will be able to open the program by choosing a name. Enter your own password to continue.')],
    fields: { password: passwordField({ name: 'password', label: 'Your password' }) },
    submit: async ({ password }) => { await api.operators.disableSignIn({ password }); toast('Passwords are switched off.'); return null; },
  });
}

/** With sign-in on, the person working must give their own password first (the main process checks it). */
export function openPasswordDialog({ operator, signInOn, onDone }) {
  const fields = {
    ...(signInOn ? { currentPassword: passwordField({ name: 'currentPassword', label: 'Your own password now' }) } : {}),
    password: passwordField({ name: 'password', label: `New password for ${operator.name}`, autocomplete: 'new-password', hint: `At least ${MIN} characters.` }),
    repeat: passwordField({ name: 'repeat', label: 'Repeat the new password', autocomplete: 'new-password' }),
  };
  return openFormDialog({
    title: `Password for ${operator.name}`, size: 'sm', fields, saveLabel: 'Save password', onSaved: onDone,
    validate: (values) => ({
      ...(values.password.length < MIN ? { password: SHORT } : {}),
      ...(values.password !== values.repeat ? { repeat: SAME } : {}),
    }),
    submit: async (values) => {
      await api.operators.setPassword({ id: operator.id, password: values.password, currentPassword: values.currentPassword ?? '' });
      toast(`Password for ${operator.name} saved.`);
      return null;
    },
  });
}
