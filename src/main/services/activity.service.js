import { createActivityRepository } from '../repositories/activity.repo.js';

const parse = (json) => (json === null ? null : JSON.parse(json));

/** Who did what, and why. The log is written by the other services and only read here (S-03). */
export function createActivityService(context) {
  const activity = createActivityRepository(context);
  return {
    list(filter) {
      const page = activity.list(filter);
      return {
        ...page,
        rows: page.rows.map(({ beforeJson, afterJson, ...row }) => ({ ...row, before: parse(beforeJson), after: parse(afterJson) })),
      };
    },
    operators: () => activity.operators(),
  };
}
