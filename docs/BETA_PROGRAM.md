# The beta tester program

Kanvaz ships at the weekend. Testers get a build on Friday and report by Monday, so
anything that blocks the release is found before it goes out. Everything stays on
GitHub, in a private repository, and nobody needs Discord.

## How it fits together

- **`p4inz-code/kanvaz-beta`** is a private repo. Only invited people can see it. It
  holds the weekly test builds as pre-releases, the tester guide and checklist, and
  the issue forms for reports.
- **`.github/workflows/beta-build.yml`** in this repo builds a test version and sends it
  to the private repo. Nothing from it is published here.
- Testers are invited to the private repo only. They never get access to this one's
  settings or secrets.

A branch of this public repo cannot be private, and Discussions on a public repo are
public, which is why the private repo exists.

## One-time setup (owner)

1. Create a fine-grained personal access token at
   <https://github.com/settings/personal-access-tokens/new>. Resource owner:
   `p4inz-code`. Repository access: only `kanvaz-beta`. Permission: Contents, read and
   write. Set an expiry and note it in your calendar.
2. In this repo, Settings, Secrets and variables, Actions, add a repository secret named
   `BETA_REPO_TOKEN` with that token.
3. Invite each tester to `kanvaz-beta` from Settings, Collaborators. Triage lets them
   label and close issues and nothing else. Read is enough for someone who only tests.

   ```powershell
   gh api repos/p4inz-code/kanvaz-beta/collaborators/USERNAME -X PUT -f permission=triage
   ```

## The weekly routine

| Day | Maintainer |
|---|---|
| Thursday | Merge what is ready. Run `npm run lint` and `npm run validate` |
| Friday | Actions, Beta build, Run workflow. Version `X.Y.Z-beta.N`, with notes on what changed and what to try. Check the release appears in `kanvaz-beta` with Windows and Linux files |
| Friday to Monday | Answer questions. Fix blockers on `main` |
| Monday | Read the weekly reports. Fix or hold the release for anything labeled `blocker` |
| Weekend | Normal release process in `docs/RELEASING.md` |

Test builds are unsigned and have no macOS file for now. Windows testers will see the
unknown publisher warning and the guide in `kanvaz-beta` tells them what to do.

## Rules

- Never put a real release tag (`vX.Y.Z` with no suffix) through this workflow.
- A tester's report is private. Do not copy it to a public issue without asking.
- Rotate `BETA_REPO_TOKEN` when it expires or when a tester leaves.
