import { registerApp } from './app.ipc.js';
import { registerBackup } from './backup.ipc.js';
import { registerBookings } from './bookings.ipc.js';
import { registerCategories } from './categories.ipc.js';
import { registerCustomers } from './customers.ipc.js';
import { registerDashboard } from './dashboard.ipc.js';
import { registerDocuments } from './documents.ipc.js';
import { registerEquipmentSets } from './equipment-sets.ipc.js';
import { registerExpenses } from './expenses.ipc.js';
import { registerInvoices } from './invoices.ipc.js';
import { registerItems } from './items.ipc.js';
import { registerMenu } from './menu.ipc.js';
import { registerPayments } from './payments.ipc.js';
import { createRegistry } from './registry.js';
import { registerRentals } from './rentals.ipc.js';
import { registerReports } from './reports.ipc.js';
import { registerSettings } from './settings.ipc.js';

/** Business calls wait until the program is set up and, if sign-in is on, someone has signed in. */
export function isBlocked({ settings, operators }) {
  return !settings.isSetUp() || (operators.signInRequired() && !operators.isSignedIn());
}

/** Builds the complete list of operations. Tests call the same registry as the window. */
export function buildRegistry({ services, logger }) {
  const registry = createRegistry({ logger, isBlocked: () => isBlocked(services) });
  registerApp(registry, services);
  registerSettings(registry, services);
  registerCategories(registry, services);
  registerItems(registry, services);
  registerEquipmentSets(registry, services);
  registerMenu(registry, services);
  registerCustomers(registry, services);
  registerBookings(registry, services);
  registerRentals(registry, services);
  registerPayments(registry, services);
  registerInvoices(registry, services);
  registerExpenses(registry, services);
  registerReports(registry, services);
  registerDocuments(registry, services);
  registerDashboard(registry, services);
  registerBackup(registry, services);
  return registry;
}
