/** @file Makes ids for new rows. */

/** Returns an id no other row has. */
export function newRecordId(): string {
  return crypto.randomUUID();
}
