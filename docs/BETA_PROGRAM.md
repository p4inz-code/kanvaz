# The beta tester program

Kanvaz ships at the weekend. Testers get a build on Friday and report by Monday, so
anything that blocks the release is found before it goes out. Everything stays on
GitHub, in a private repository, and nobody needs Discord.

## How it fits together

- **`p4inz-code/kanvaz-beta`** is a public repo, the beta lab. Anyone can download a test
  build, file a bug and apply to be a tester or a contributor, by issue, email or Discord.
  It holds the weekly test builds as pre-releases, the guide and checklist, and the issue
  forms (weekly report, bug report, apply to join).
- **`.github/workflows/beta-build.yml`** in this repo builds a test version and sends it to
  the beta lab. Nothing from it is published as a release here.
- Because the lab is public, reports and screenshots are public. Its README tells testers
  to leave out private images, and to email anything sensitive.

## One-time setup (owner)

1. Create a fine-grained personal access token at
   <https://github.com/settings/personal-access-tokens/new>. Resource owner:
   `p4inz-code`. Repository access: only `kanvaz-beta`. Permission: Contents, read and
   write. Set an expiry and note it in your calendar.
2. In this repo, Settings, Secrets and variables, Actions, add a repository secret named
   `BETA_REPO_TOKEN` with that token.
3. Optional: give trusted people the Triage role on `kanvaz-beta`, so they can label and
   close issues. Testers need no access at all.

   ```powershell
   gh api repos/p4inz-code/kanvaz-beta/collaborators/USERNAME -X PUT -f permission=triage
   ```

## Applications

People apply with the "Apply to join" issue form, by email, or on Discord. Read them,
answer kindly and quickly, and say plainly what you are offering. Close the issue when it
is settled. Do not share an applicant's email in public.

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
- Reports in the lab are public. Emailed reports are private, so do not copy them anywhere without asking.
- Rotate `BETA_REPO_TOKEN` when it expires or when a tester leaves.
