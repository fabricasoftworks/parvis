# Design

Each file states the intent of one major Parvis CMS system: the goals it
must meet and the rules parishes and operators rely on. Teammates read it
to learn why the system works the way it does. Agents read it before they
change the system.

## File contract

Each file has an H1 title and one paragraph that says what the user gets.
Then it has these H2 sections, in this order:

1. `Intent`: the goals that the system must meet, and why. Each goal
   decides between real options, such as "proposes changes; never edits
   live Mass times silently".
2. `Rules`: limits that users rely on, such as who can act, what the
   system guarantees, and what the system is not.
3. `Flows` (optional): worked examples that each follow one real parish
   request through the rules.
4. `Gaps`: only when the product does not meet a goal or a rule yet. Say
   how it falls short, and which goal or rule it breaks.

These files state intent. The code shows what the product does, not what it
should do. Do not change a goal or a rule only to match the code. Name only
user actions, visible names, required access, and outcomes that a user can
see. Leave out source paths, symbols, schemas, history, and rollout notes.
Use the words in [`../TERMINOLOGY.md`](../TERMINOLOGY.md).

## Systems

- [Bulletin Ingestion](./bulletin-ingestion.md) _(Draft)_: turning a
  weekly parish Bulletin PDF into a reviewed Proposal of Schedule
  Overrides, Schedule Rule updates, and Announcements.
