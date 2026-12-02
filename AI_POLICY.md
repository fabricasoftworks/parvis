# AI Usage Policy

Parvis CMS welcomes responsible use of AI coding assistants—so long as a human contributor remains fully accountable for every line submitted.

## Rules

1. **Disclose all AI usage.**
   In your pull request description, state which tool(s) you used (for example, Claude Code, Cursor, Codex, OpenCode, or Antigravity) and the extent of AI assistance.

2. **You must understand every line you submit.**
   If you cannot explain what your changes do, why they are necessary, and how they interact with the rest of Parvis without asking an AI tool, do not open the pull request.

3. **Keep issues, discussions, and PR descriptions human-edited and concise.**
   AI tools tend to produce verbose walls of text. Review, verify, and trim any AI-assisted writing before posting so maintainers can read it quickly.

4. **No AI-generated media assets.**
   Do not submit AI-generated artwork, illustrations, photography, icons, audio, or video. Parvis serves Catholic parishes where authentic liturgical art and photography matter. Text and code are the only acceptable AI-assisted contributions, subject to the rules above.

5. **Follow `AGENTS.md`.**
   If you use a coding agent, run it from the repository root so it loads [`AGENTS.md`](./AGENTS.md), and verify `pnpm check && pnpm build` locally before opening a pull request.

## Enforcement

Pull requests that contain unverified AI slop, fail to disclose obvious AI generation, or waste maintainer review time will be closed without review. Repeated violations will result in a block from the repository.
