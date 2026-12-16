/**
 * First-run setup: business details, staff names, backup folder, preferences. About 5 minutes.
 * What is typed is kept in this computer's storage until setup is finished, so closing the window
 * mid-way loses nothing. Required details left empty do not block finishing (PC-11); Settings reminds.
 */
import { formatTime } from '/shared/dates.js';
import { banner, focusBanner } from '../components/banner.js';
import { button, iconButton, setBusy } from '../components/buttons.js';
import { checkField, selectField, textareaField, textField } from '../components/fields.js';
import { stepper } from '../components/stepper.js';
import { api, ApiError } from '../lib/api.js';
import { h, icon } from '../lib/dom.js';
import { queueNotice } from '../shell/shell.js';
import { openRestoreDialog } from './restore-dialog.js';

const DRAFT = 'setup.draft';
const STEPS = [
  { id: 'business', label: 'Business details' },
  { id: 'staff', label: 'Staff names' },
  { id: 'backup', label: 'Backup folder' },
  { id: 'prefs', label: 'Preferences' },
];
const REMINDER_TIMES = ['06:00', '07:00', '08:00', '09:00', '10:00', '12:00'];

const readDraft = () => { try { return JSON.parse(localStorage.getItem(DRAFT)) ?? {}; } catch { return {}; } };
const writeDraft = (value) => { try { localStorage.setItem(DRAFT, JSON.stringify(value)); } catch { /* storage may be unavailable */ } };

export function renderSetup(root, { onDone }) {
  const draft = readDraft();
  const state = { names: draft.names ?? [], later: Boolean(draft.later), folder: null, logo: null, step: 'business' };

  const name = textField({ name: 'name', label: 'Business name', value: draft.name ?? '', required: 'Business name is missing. Enter the name to print on invoices.', maxLength: 160 });
  const address = textareaField({ name: 'address', label: 'Address', value: draft.address ?? '', rows: 2, hint: 'Needed before you can issue invoices. You can add it later in Settings.' });
  const phone = textField({ name: 'phone', label: 'Phone number', value: draft.phone ?? '', inputMode: 'tel', hint: 'Needed before you can issue invoices. You can add it later in Settings.' });
  const terms = textareaField({ name: 'terms', label: 'Invoice terms and conditions', value: draft.terms ?? '', rows: 3, hint: 'Printed at the bottom of every invoice. Needed before you can issue invoices. You can add it later in Settings.' });
  const staffInput = textField({ name: 'staff', label: 'Add a name', placeholder: 'For example: Nimali' });
  const laterBox = checkField({ name: 'later', label: 'Do this later', checked: state.later, hint: 'Backups stay on this computer only until you choose a folder in Settings.' });
  const remind = checkField({ name: 'remind', label: 'Remind me about equipment due back', checked: draft.remind ?? true });
  const notify = checkField({ name: 'notify', label: 'Show a Windows notification', checked: draft.notify ?? true });
  const remindAt = selectField({
    name: 'remindAt', label: 'Show reminders at', value: draft.remindAt ?? '08:00',
    options: REMINDER_TIMES.map((time) => ({ value: time, label: formatTime(time) })),
  });

  const save = () => writeDraft({
    name: name.get(), address: address.get(), phone: phone.get(), terms: terms.get(), names: state.names, later: laterBox.get(),
    remind: remind.get(), notify: notify.get(), remindAt: remindAt.get(),
  });
  for (const field of [name, address, phone, terms, laterBox, remind, notify, remindAt]) field.onChange(save);

  const banners = h('div');
  const stepBody = h('div', { class: 'wizard__form' });
  const title = h('h1', { class: 'wizard__step-title', tabindex: '-1' });
  const next = button({ label: 'Next', variant: 'primary', onClick: () => advance() });
  const back = button({ label: 'Back', onClick: () => go(STEPS[STEPS.findIndex((step) => step.id === state.step) - 1].id) });
  const rail = stepper({ steps: STEPS, current: 'business', vertical: true, label: 'Setup steps', onSelect: (id) => go(id) });

  /* Step 1 */
  const logoPreview = h('span', { class: 'logo-choice__preview' }, icon('image', { size: 24 }));
  const logoName = h('span', { class: 'form-note' }, 'No logo yet. Invoices will show the name only.');
  const logoButton = button({ label: 'Choose logo file', onClick: async () => {
    setBusy(logoButton, true, 'Choosing...');
    try {
      const chosen = await api.setup.chooseLogo();
      if (chosen) {
        state.logo = chosen;
        logoPreview.replaceChildren(h('img', { src: chosen.logoUrl, alt: '', width: 64, height: 64, class: 'logo-choice__preview' }));
        logoName.textContent = chosen.fileName;
      }
    } catch (error) { banners.replaceChildren(banner({ tone: 'danger', text: error.message })); } finally { setBusy(logoButton, false); }
  } });
  const useBackup = button({ label: 'Use a backup from another computer', variant: 'quiet', onClick: () => openRestoreDialog({
    title: 'Use a backup from another computer',
    intro: 'Choose a backup file made by this program. It is checked first. Setup is then skipped, because everything is in the backup, staff names and passwords too.',
    chooseFile: () => api.setup.chooseBackup(),
    restore: (token) => api.setup.restore({ token, confirmation: 'RESTORE' }),
  }) });

  /* Step 2 */
  const staffList = h('ul', { class: 'name-list', 'aria-label': 'Staff names' });
  function paintNames() {
    staffList.replaceChildren(...state.names.map((person, index) => h('li', null, h('span', { class: 'truncate' }, person),
      iconButton({ icon: 'x', label: `Remove ${person}`, onClick: () => { state.names.splice(index, 1); save(); paintNames(); } }))));
    staffList.hidden = state.names.length === 0;
  }
  function addName() {
    const value = staffInput.get().trim();
    if (value === '') { staffInput.setError('Type a name first.'); staffInput.focus(); return; }
    if (state.names.some((existing) => existing.toLowerCase() === value.toLowerCase())) { staffInput.setError(`${value} is already in the list. Add an initial so the two can be told apart.`); staffInput.focus(); return; }
    state.names.push(value);
    staffInput.set('');
    staffInput.setError(null);
    save();
    paintNames();
    staffInput.focus();
  }
  staffInput.input.addEventListener('keydown', (event) => { if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); event.stopPropagation(); addName(); } });
  paintNames();

  /* Step 3 */
  const folderPath = h('input', { class: 'field__input', type: 'text', readOnly: true, 'aria-label': 'Backup folder', placeholder: 'No folder chosen' });
  const folderStatus = h('div');
  const folderButton = button({ label: 'Choose folder', icon: 'folder-open', onClick: async () => {
    setBusy(folderButton, true, 'Choosing...');
    folderStatus.replaceChildren();
    try {
      const chosen = await api.setup.chooseSyncedFolder();
      if (chosen) {
        state.folder = chosen.folder;
        folderPath.value = chosen.folder;
        folderStatus.replaceChildren(banner({ tone: 'success', title: 'Folder is ready.', text: chosen.message || 'Backups will be copied here.' }));
        laterBox.set(false);
      }
    } catch (error) {
      const element = banner({ tone: 'danger', text: error instanceof ApiError ? error.message : 'This folder cannot be used. Choose another folder.' });
      folderStatus.replaceChildren(element);
      focusBanner(element);
    } finally { setBusy(folderButton, false); }
  } });
  const folderError = h('p', { class: 'field__error is-shown', hidden: true }, icon('circle-alert'), h('span'));

  const views = {
    business: () => [name.el, address.el, phone.el,
      h('div', { class: 'field' }, h('span', { class: 'field__label' }, 'Logo ', h('span', { class: 'field__optional' }, '(optional)')),
        h('div', { class: 'logo-choice' }, logoPreview, h('div', { class: 'stack', style: { alignItems: 'flex-start' } }, logoButton, logoName)),
        h('span', { class: 'field__hint' }, 'PNG or JPG. Shown on invoices.')),
      terms.el, h('div', null, useBackup)],
    staff: () => [h('p', { class: 'form-note' }, 'These names appear in the list at the bottom of the left menu. They show who recorded each action. They are labels, not passwords.'),
      h('div', { class: 'name-add' }, staffInput.el, button({ label: 'Add name', onClick: addName })), staffList],
    backup: () => [h('p', { class: 'form-note' }, 'Choose a folder that your OneDrive or Google Drive app keeps in step with the internet. This app copies backup files into the folder. It cannot tell whether they have reached the internet. To save backups straight into your Google Drive, tick Do this later and connect it in Settings after the setup.'),
      h('div', { class: 'field' }, h('span', { class: 'field__label' }, 'Backup folder'), h('div', { class: 'row', style: { flexWrap: 'nowrap' } }, folderPath, folderButton)),
      folderStatus, laterBox.el, folderError],
    prefs: () => [remind.el, remindAt.el, notify.el,
      h('p', { class: 'form-note' }, 'Backups are made by themselves every day and a few minutes after changes. You can change the time and how long backups are kept in Settings.')],
  };
  const titles = { business: 'Business details', staff: 'Staff names', backup: 'Backup folder', prefs: 'Preferences' };

  function check(id) {
    folderError.hidden = true;
    if (id === 'business') return name.validate() === null;
    if (id === 'staff') {
      if (state.names.length > 0) { staffInput.setError(null); return true; }
      staffInput.setError('Add at least one staff name.');
      return false;
    }
    if (id === 'backup') {
      if (state.folder || laterBox.get()) return true;
      folderError.hidden = false;
      folderError.lastChild.textContent = "Choose a backup folder, or tick 'Do this later' to skip (backups stay on this computer only).";
      return false;
    }
    return true;
  }
  const firstProblem = (id) => ({ business: () => name.focus(), staff: () => staffInput.focus(), backup: () => folderButton.focus() }[id]?.());

  function go(id) {
    const leaving = state.step;
    if (leaving !== id) rail.setState(leaving, check(leaving) ? 'complete' : 'error');
    state.step = id;
    const index = STEPS.findIndex((step) => step.id === id);
    title.textContent = titles[id];
    stepBody.replaceChildren(...views[id]());
    banners.replaceChildren();
    rail.setCurrent(id);
    back.hidden = index === 0;
    next.querySelector('.btn__label').textContent = index === STEPS.length - 1 ? 'Finish setup' : 'Next';
    next.dataset.label = next.querySelector('.btn__label').textContent;
    title.focus();
  }

  async function advance() {
    const index = STEPS.findIndex((step) => step.id === state.step);
    if (!check(state.step)) { firstProblem(state.step); return; }
    if (index < STEPS.length - 1) { go(STEPS[index + 1].id); return; }
    for (const step of STEPS.slice(0, -1)) {
      if (!check(step.id)) { go(step.id); check(step.id); firstProblem(step.id); return; }
    }
    setBusy(next, true, 'Setting up...');
    try {
      const result = await api.setup.complete({
        business: { name: name.get(), address: address.get(), phone: phone.get(), terms: terms.get() },
        operators: state.names.map((person) => ({ name: person })),
        preferences: { reminderDaysBefore: remind.get() ? 1 : 0, notificationsEnabled: notify.get(), notificationTime: remindAt.get() },
      });
      try { localStorage.removeItem(DRAFT); } catch { /* ignore */ }
      queueNotice({ tone: 'info', title: 'Setup is done.', text: 'Add your rental items and food menu to start taking bookings.' });
      if (result?.warning) queueNotice({ tone: 'warning', text: String(result.warning.message ?? result.warning) });
      onDone();
    } catch (error) {
      setBusy(next, false);
      const element = banner({ tone: 'danger', title: 'Setup is not finished.', text: `${error instanceof ApiError ? error.message : 'Something went wrong.'} What you typed is kept.` });
      banners.replaceChildren(element);
      focusBanner(element);
      if (error instanceof ApiError && error.fields.name) { go('business'); name.setError(error.fields.name); name.focus(); }
    }
  }

  // Enter moves to the next field in a one-line box. In the last field it does nothing (use Next).
  stepBody.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || event.target.tagName !== 'INPUT' || event.target.type === 'checkbox') return;
    event.preventDefault();
    const inputs = [...stepBody.querySelectorAll('input:not([readonly]):not([type=checkbox]), textarea, select')];
    inputs[inputs.indexOf(event.target) + 1]?.focus();
  });

  root.replaceChildren(h('div', { class: 'fullscreen' }, h('div', { class: 'wizard' },
    h('aside', { class: 'wizard__side' },
      h('div', { class: 'brand-title' }, 'Lakshitha Catering & Event Rental'),
      h('p', { class: 'wizard__help' }, 'Set up takes about 5 minutes. You can change everything later in Settings.'),
      rail.el),
    h('div', { class: 'wizard__main' },
      h('div', { class: 'wizard__scroll' }, banners, title, stepBody),
      h('div', { class: 'wizard__foot' }, h('span', { class: 'form-note' }, 'You can go back and change anything before you finish.'),
        h('div', { class: 'wizard__foot-right' }, back, next))))));
  go('business');
}
