# Terminology

Canonical words for Parvis CMS code and design docs. One concept, one word.

## Terms

- **Parish**: one Catholic parish community that owns a Site, Schedules,
  Bulletins, Announcements, and Groups. A Parish has its own isolated
  database.
- **Pastorate**: a Parish community made up of two or more Church buildings
  sharing clergy, staff, a Bulletin, or a Site (also called a cluster or
  parish family).
- **Church**: one physical worship building belonging to a Parish or
  Pastorate. A Schedule Rule or Schedule Override may belong to one Church
  or to the whole Parish.
- **Site**: the public website parishioners visit to see Mass times,
  Confession, Adoration, Bulletins, Announcements, and Groups.
- **Admin**: the staff application where Parish Admins, Parish Editors, and
  Group Leaders manage one Parish or Pastorate.
- **Console**: the open-source multi-parish hosting application used by a
  diocese or hosting operator to provision Parishes, route custom or
  shared domains, and track migrations.
- **Schedule Rule**: a recurring weekly liturgy entry (Mass, Confession,
  Adoration, or Devotion) defined by day of week, start time, optional end
  time, language, and location.
- **Schedule Override**: a date-specific exception (`add`, `cancel`, or
  `modify`) for a Holy Day, funeral, weather closure, or special liturgy.
  A Schedule Override changes only its calendar date and never alters a
  Schedule Rule.
- **Effective Schedule**: the resolved list of liturgies for a specific
  date, computed from active Schedule Rules plus that date's Schedule
  Overrides.
- **Bulletin**: a weekly parish PDF published for a Sunday date, stored in
  object storage and linked on the Site.
- **Bulletin Ingestion**: the background pipeline that turns an uploaded or
  emailed Bulletin into a reviewed Proposal of Schedule Overrides,
  Schedule Rule changes, and Announcements.
- **Proposal**: a staged set of suggested changes extracted from one
  Bulletin. A Proposal changes nothing on the Site until an authorized
  staff member reviews and approves its items.
- **Sponsor Page**: a page of paid local business advertisements or
  publisher boilerplate (typically at the back of a Bulletin) that carries
  no parish schedule or announcement content.
- **Private Pastoral Data**: personal names or contact details printed in a
  Bulletin for pastoral care rather than public web syndication — including
  Mass intentions for the living or deceased, "Pray for the Sick" lists,
  recently deceased lists, personal cell phone numbers, and home addresses.
- **Announcement**: a time-bound parish notice shown on the Site and
  optionally pinned to the homepage.
- **Group**: a parish ministry, society, or apostolate (such as Knights of
  Columbus, Youth Ministry, or Sacred Music).
- **Sub-site**: an optional dedicated section on the Site (`/groups/:slug`)
  managed by a Group's leaders.
- **Parish Admin**: a signed-in staff member with full administrative
  control over one Parish, including staff access, Parish profile,
  Schedules, Bulletins, Proposals, Announcements, and Groups.
- **Parish Editor**: a signed-in staff member who can manage Schedules,
  Bulletins, Proposals, Announcements, and Groups, but not Parish-wide
  administrative settings.
- **Group Leader**: a signed-in volunteer who can edit only their assigned
  Groups and Sub-sites.
- **Public**: an unauthenticated visitor reading the Site or downloading
  published Bulletins.
