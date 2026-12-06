# Active task handover

> Latest complete working-state snapshot for the current substantial task. Update after meaningful progress or decisions and before foreseeable handoff/context loss. Do not record every prompt or tool call.

## Status

In progress. Redesign applied; committing and pushing to `main`.

## Objective

Make Classic a fullscreen, chat-first app: remove the home dashboard and widgets, fix the iPhone keyboard layout, and replace the stacked CSS with one clean black-and-grey design. Keep the private `ai-system/` folder out of the public Pages site.

## Requirements and constraints

- No dashboard, widgets or greeting. The chat is the first view.
- Fullscreen on phones; the composer sits above the keyboard.
- Keep theme tokens so the existing theme picker still works.
- Do not add comments to app code. Do not edit `README.md`. Do not bump versions or publish a release.
- Always commit and push (the user changed this rule explicitly this session). Never force-push.
- `ai-system/` must not be public. Enforced by the Pages workflow, which deletes the folder before upload.

## Decisions and rationale

- Removed `home.js` from the script list and deleted its three call sites in `app.js`. An empty chat now shows one line.
- Replaced the three stacked CSS generations with one stylesheet (about 460 lines). Kept every class the JavaScript uses.
- Kept the keyboard logic in `app.js` (`syncViewport`), which sets `--app-height` from the layout viewport and `--keyboard-inset` from the visual viewport. That is the correct iOS approach; the earlier CSS fought it.
- Added the Pages deletion step to `deploy-pages.yml` (`rm -rf ai-system`).

## Progress and completed work

- `.github/workflows/deploy-pages.yml`: added the `ai-system/` removal step before upload.
- `index.html`: removed `home.js`; bumped script version strings.
- `assets/app.js`: `welcome()` now renders a one-line empty state; the send path and tool loop no longer call `C.Home`.
- `assets/classic.css`: rewritten. Fixed a `.modebar-head` typo and removed an empty rule.

## Files and artifacts changed

- `.github/workflows/deploy-pages.yml`
- `index.html`
- `assets/app.js`
- `assets/classic.css`
- `ai-system/handover/ACTIVE.md`

`assets/home.js` is no longer loaded; the file remains in the repository. Deleting it is a separate, optional cleanup.

## Verification and evidence

- Checked by reading: all six required scripts are referenced in `index.html`; `keyboard-open` add/remove strings are present in `app.js`; no `C.Home` references remain outside `home.js`; the stylesheet's braces balance (read and counted).
- Could not run: the `validate.yml` job itself, a browser, or a phone. The fullscreen and keyboard behaviour is unverified on a real device.
- Search tool returned false negatives on this project's files, so verification relied on reading the actual lines.

## Failed attempts and lessons

- Earlier iterations stacked CSS layers, and the keyboard fix regressed each time. Rewriting one clean stylesheet avoids that.

## Outstanding issues and risks

- Keyboard and fullscreen behaviour on iPhone is unverified until the user tests the deployed preview.
- `assets/home.js` is dead code and can be deleted in a later change.
- The Pages exclusion takes effect on the next deploy to `main`.

## Immediate next action

Commit the changes and push to `origin/main`. Report the commit hash and ask the user to test the keyboard and fullscreen on the deployed site.
