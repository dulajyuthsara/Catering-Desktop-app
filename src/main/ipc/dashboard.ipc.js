import { LIMITS } from '../../shared/constants.js';
import { ACTIVITY_AREAS } from '../repositories/activity.repo.js';
import { businessDate, nothing, paging, search, strict, z } from './fields.js';

/** The first page and the activity log. Everything here only reads. */
export function registerDashboard({ define }, { dashboard, activity }) {
  define('dashboard:summary', nothing, () => dashboard.summary());
  define('dashboard:attention', nothing, () => dashboard.attention());
  define('dashboard:comingUp', nothing, () => dashboard.comingUp());
  define('dashboard:owing', nothing, () => dashboard.owing());
  define('dashboard:charts', nothing, () => dashboard.charts());
  define('dashboard:badges', nothing, () => dashboard.badges());

  define('activity:list', strict({
    ...paging, search, from: businessDate.optional(), to: businessDate.optional(),
    operator: z.string().max(LIMITS.shortText).optional(), area: z.enum(Object.keys(ACTIVITY_AREAS)).optional(),
    correctionsOnly: z.boolean().default(false),
  }), (input) => activity.list(input));
  define('activity:operators', nothing, () => activity.operators());
}
