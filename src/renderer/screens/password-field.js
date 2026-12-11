/** A password box. The text is never shown, stored or logged by the page. */
import { textField } from '../components/fields.js';

export function passwordField({ name, label, hint, autocomplete = 'current-password' }) {
  const field = textField({ name, label, hint, type: 'password', autocomplete });
  return field;
}
