# Phase 6: checks that need a person

The build cannot run these checks: they need a real model, a real paste, a real push to a hosted remote, a real GitHub page, a
real desktop, a screen reader, or a remote backend. Each section is one check. Run them on the app you build (`pnpm dev` or the
packaged app), note the result on the blank line, and keep the note with the phase's progress file. Source: the phase 6 specs
(`p6-next-feature-and-walk`, Design §8, and the "Not checked by eye" notes of rows 1 to 5).

## 1. A real click on the ticket chip

- **Set up:** a project with a GitHub repository set and a feature whose `SUBTASK.md` or SPECS.md names an issue of it (for example `#12`).
- **The clicks:** open the feature in the Workspace, click the ticket chip in the header.
- **Look for:** the issue page opens in your browser, once. Nothing opens for a chip whose ticket names no issue.
- **Result:**

## 2. The documents pane's collapsed default on your desktop

- **Set up:** a feature with a spec, on a window at your normal desktop size.
- **The clicks:** open the Workspace and the feature. Do not touch the pane.
- **Look for:** the pane starts collapsed at your window size, and it opens with Expand. The e2e test assumes a short window; the desktop may differ.
- **Result:**

## 3. The pane's 2 s live update on a WSL, SSH and dev container project

- **Set up:** one project each on WSL, an SSH server and a dev container (the saved servers of D43 and D44), each with a feature open in the pane.
- **The clicks:** open the feature, then change `SPECS.md` in a terminal on that machine.
- **Look for:** the pane shows the new text within about 2 seconds, on all three. A project that cannot be reached shows the last documents read.
- **Result:**

## 4. A real long spec's highlight (over 2,000 lines)

- **Set up:** a `SPECS.md` of more than 2,000 lines in a feature folder.
- **The clicks:** open the feature, then the Spec tab in the documents pane. Scroll to the middle and the end.
- **Look for:** the highlight of the current section follows the scroll, the pane does not freeze, and the file's end is reached.
- **Result:**

## 5. The separator's ARIA values with a screen reader

- **Set up:** a screen reader (NVDA on Windows, VoiceOver on macOS) and a feature whose documents pane is open.
- **The clicks:** Tab to the separator between the chat and the pane, then move it with the arrow keys.
- **Look for:** the screen reader announces the separator's role and its current and maximum values, and the values change as the separator moves.
- **Result:**

## 6. The Revise recovery when the gesture window closes

- **Set up:** a feature whose build is paused for a spec problem, with Revise the spec offered.
- **The clicks:** wait until the gesture window of the pause has closed (D59 and D3 say what it is), then click Revise the spec.
- **Look for:** the bar shows the refusal in its alert line, the spec stays unchanged, and the bar can recover by Approve spec after the change is made by the user.
- **Result:**

## 7. A pause asked in the last step

- **Set up:** a build that is running its last step (the review of the last round).
- **The clicks:** click Pause while the last step runs.
- **Look for:** the bar reads "Pausing after this step", the build stops after the step, and Continue or Stop is offered.
- **Result:**

## 8. A real-model planner, Approve plan and Approve spec, build and review

- **Set up:** the dev spike model (`HARNESS_SPIKE_*`, `pnpm secrets:set agentgateway`) for an unpackaged run, and a project with a GitHub repository.
- **The clicks:** New feature, Describe an idea, answer the planner's question cards, Approve plan, Approve spec, Start build, and let the review finish.
- **Look for:** the plan and the spec are written by the model, the review card shows the four numbers, and the Report tab's Acceptance criteria table has a row per criterion with pass or fail.
- **Result:**

## 9. A real paste of Copy ticket

- **Set up:** a shipped feature with a `SUBTASK.md` (the child ticket draft).
- **The clicks:** click Copy ticket on the closed bar or the shipped card, then paste into a text editor.
- **Look for:** the pasted text is the child ticket draft, and the card shows "Copied". With the clipboard refused, the card shows "Could not copy. Try again.".
- **Result:**

## 10. A real push to a hosted remote

- **Set up:** a project whose `origin` is a hosted GitHub repository, with your credentials.
- **The clicks:** Approve & push on the review card, then Mark as done.
- **Look for:** the branch appears on the hosted remote with the approved commit message, the receipts show, and the shipped card shows the branch line.
- **Result:**

## 11. Open pull request opening the real GitHub page

- **Set up:** the project of check 10, pushed, with its GitHub repository set.
- **The clicks:** click Open pull request on the closed bar.
- **Look for:** your browser opens GitHub's "Open a pull request" page for the pushed branch (the URL ends with `/pull/new/<branch>`), and the bar shows "Opened in your browser".
- **Result:**

## 12. Start next feature with a real model reading the carried summary

- **Set up:** a shipped feature (checks 8 to 10), and the dev spike model.
- **The clicks:** click Start next feature, pick "I already have a spec" or describe an idea in the message box, and send.
- **Look for:** the carried card shows "Carried from <feature>" with the summary as plain text, the planner's first reply refers to the previous feature only as background, and the new chat's file holds the carry line after its header.
- **Result:**
