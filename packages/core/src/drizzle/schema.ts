import * as auth from "../auth/auth.sql.ts";
import * as bulletin from "../bulletin/bulletin.sql.ts";
import * as content from "../content/content.sql.ts";
import * as group from "../group/group.sql.ts";
import * as media from "../media/media.sql.ts";
import * as parish from "../parish/parish.sql.ts";
import * as schedule from "../schedule/schedule.sql.ts";

/**
 * Aggregated Drizzle SQLite schema assembled from co-located domain `*.sql.ts` modules.
 */
export const schema = {
  users: auth.users,
  sessions: auth.sessions,
  accounts: auth.accounts,
  verifications: auth.verifications,
  parishProfile: parish.parishProfile,
  churches: parish.churches,
  clergyStaff: parish.clergyStaff,
  groups: group.groups,
  groupMemberships: group.groupMemberships,
  scheduleRules: schedule.scheduleRules,
  scheduleOverrides: schedule.scheduleOverrides,
  mediaObjects: media.mediaObjects,
  mediaTombstones: media.mediaTombstones,
  bulletins: bulletin.bulletins,
  announcements: content.announcements,
  pages: content.pages,
};
