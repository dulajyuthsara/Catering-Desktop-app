/**
 * Staff names and sign-in (SCREENS 23, Q29-Q31, PC-15, PC-19). A name used on records is never deleted: it is stopped, and
 * the history keeps it. Every person may do everything (PC-19); the name only says who did it.
 */
import { button } from '../../components/buttons.js';
import { confirmDialog } from '../../components/dialog.js';
import { checkField, textField } from '../../components/fields.js';
import { statusPill } from '../../components/status.js';
import { toast } from '../../components/toast.js';
import { api } from '../../lib/api.js';
import { h } from '../../lib/dom.js';
import { openFormDialog } from '../payments/dialogs.js';
import { refreshSession } from './shared.js';
import { openDisableSignIn, openEnableSignIn, openPasswordDialog } from './sign-in.js';

function openNameDialog({ operator = null, onSaved }) {
  const fields = { name: textField({ name: 'name', label: 'Name', value: operator?.name ?? '', required: 'Name is missing. Enter a first name or a short name.', maxLength: 60, hint: 'If two people share a first name, add an initial.' }) };
  return openFormDialog({
    title: operator ? 'Rename' : 'Add a name', size: 'sm', fields, saveLabel: 'Save name', onSaved,
    submit: async (values) => {
      const result = operator ? await api.operators.update({ id: operator.id, name: values.name, active: operator.active }) : await api.operators.create({ name: values.name });
      toast(`${values.name} saved.`);
      return result;
    },
  });
}

export async function buildStaff(ctx, data, { reload, notices }) {
  const operators = await api.operators.list();
  const signInOn = data.security.signInRequired;
  const changed = async () => { await refreshSession(); await reload(); };
  const run = async (work, done) => {
    notices.clear();
    try { await work(); toast(done); await changed(); } catch (error) { notices.refused(error, 'Not done. Nothing was changed.'); }
  };

  const row = (operator) => h('div', { class: 'staff-row', role: 'listitem' },
    h('strong', { class: 'truncate', title: operator.name }, operator.name),
    h('span', null, operator.active ? statusPill('In use', 'success') : statusPill('Stopped', 'neutral'),
      signInOn && operator.active ? h('span', { class: 'form-note' }, operator.hasPassword ? ' Has a password' : ' No password') : null),
    h('span', { class: 'row' },
      button({ label: 'Rename', size: 'sm', variant: 'quiet', onClick: () => openNameDialog({ operator, onSaved: changed }) }),
      operator.active ? button({ label: 'Set password', size: 'sm', variant: 'quiet', onClick: () => openPasswordDialog({ operator, signInOn, onDone: changed }) }) : null,
      operator.active
        ? button({ label: 'Stop using', size: 'sm', variant: 'quiet', onClick: async () => {
          const sure = await confirmDialog({ title: `Stop using ${operator.name}?`, text: `${operator.name} will not be offered when choosing who is working. Records made under this name keep it.`, confirmLabel: 'Stop using this name' });
          if (sure) run(() => api.operators.update({ id: operator.id, name: operator.name, active: false }), `${operator.name} stopped.`);
        } })
        : button({ label: 'Use again', size: 'sm', variant: 'quiet', onClick: () => run(() => api.operators.update({ id: operator.id, name: operator.name, active: true }), `${operator.name} is in use again.`) })));

  const signIn = checkField({ name: 'signIn', label: 'Ask for a password when the app opens', checked: signInOn, hint: 'Off by default. A password only says who is working. On a shared computer, anyone who can open Windows can still reach the data.' });
  signIn.onChange(() => {
    signIn.reset(signInOn); // the switch only moves when the dialog succeeds
    if (signInOn) openDisableSignIn({ onDone: changed });
    else openEnableSignIn({ operators: operators.filter((operator) => operator.active), onDone: changed });
  });

  return {
    el: h('div', { class: 'settings-form' },
      h('div', { class: 'stack' }, h('div', { class: 'row' }, h('strong', null, 'Names of people who use the program'), h('span', { class: 'spacer' }),
        button({ label: 'Add a name', icon: 'plus', variant: 'primary', onClick: () => openNameDialog({ onSaved: changed }) })),
      h('div', { class: 'staff-list', role: 'list', 'aria-label': 'Staff names' }, operators.map(row)),
      signIn.el)),
  };
}
