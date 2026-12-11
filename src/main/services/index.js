import { createActivityService } from './activity.service.js';
import { createAlertService } from './alerts.service.js';
import { createAvailabilityService } from './availability.service.js';
import { createBookingService } from './bookings.service.js';
import { createCategoryService } from './categories.service.js';
import { createCustomerService } from './customers.service.js';
import { createDashboardService } from './dashboard.service.js';
import { createEquipmentSetService } from './equipment-sets.service.js';
import { createExpenseCategoryService, createExpenseService } from './expenses.service.js';
import { createInvoiceService } from './invoices.service.js';
import { createItemService } from './items.service.js';
import { createCostingService, createMenuItemService } from './menu.service.js';
import { createOperatorService } from './operators.service.js';
import { createPaymentService } from './payments.service.js';
import { createRentalService } from './rentals.service.js';
import { createReportService } from './reports.service.js';
import { createSettingsService } from './settings.service.js';

/**
 * Creates every business service for one open database. Services reach each other
 * through this object, and never through another module's repository.
 */
export function createServices(context) {
  const services = {};
  services.settings = createSettingsService(context);
  services.operators = createOperatorService(context, services);
  services.itemCategories = createCategoryService(context, 'item');
  services.menuCategories = createCategoryService(context, 'menu');
  services.availability = createAvailabilityService(context);
  services.items = createItemService(context, services);
  services.equipmentSets = createEquipmentSetService(context, services);
  services.menuItems = createMenuItemService(context, services);
  services.costing = createCostingService(context, services);
  services.customers = createCustomerService(context);
  services.bookings = createBookingService(context, services);
  services.rentals = createRentalService(context, services);
  services.payments = createPaymentService(context, services);
  services.invoices = createInvoiceService(context, services);
  services.expenseCategories = createExpenseCategoryService(context, services);
  services.expenses = createExpenseService(context, services);
  services.reports = createReportService(context, services);
  services.alerts = createAlertService(context, services);
  services.dashboard = createDashboardService(context, services);
  services.activity = createActivityService(context);
  return services;
}
