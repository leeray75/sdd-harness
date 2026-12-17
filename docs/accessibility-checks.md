# Accessibility checks by a person

The automated scan (`tests/e2e/accessibility.spec.ts`, axe-core) and the tests check what the app gives to a screen reader. They do not listen to it. This page is the short list a person runs with a real screen reader before a release: Narrator on Windows, NVDA on Windows, or VoiceOver on macOS. Each step says what the screen reader should announce. A step that does not match is a bug; write down the screen reader, its version and the step number.

Run the app with `pnpm dev`, at 1440 by 900 and at 1024 by 680. Use the keyboard only, except where a step says otherwise.

## Keyboard and focus

1. **Focus is visible.** Tab through the Projects page. Each control shows a 2 px blue ring. Expect no control without one.
2. **The switcher.** Press Ctrl+P (⌘P on macOS) in the Workspace. The list is announced as "Projects, list". The active project is announced, with its environment. Its row shows a blue ring inside its edge. Press Esc.
3. **The search field.** In the Workspace sidebar, Tab to "Search". The field is announced as "Search features and chats" (the screen reader's own words for a text field are fine). Its box shows a blue ring, 2 px outside the box.
4. **Focus after a page change.** On the Workspace, at 1440 by 900 the page rail is hidden, so Tab to "Models & settings" in the sidebar and press Enter. Expect the screen reader to announce the Models and agents page's heading, or the main area, and not silence. The focus must not be lost to the start of the document.

## The action menu

5. **Open.** On any page, press Ctrl+K (⌘K on macOS). Expect "Actions, dialog" and "Search actions, edit text" with the focus in the field.
6. **Filter.** Type `builds`. Expect one option, "Go to Builds", announced as an option, 1 of 1. Clear the field: the first option is announced as active.
7. **Move.** Press Down, Up, Home and End. Expect each active option to be announced and the list to stop at the first and the last.
8. **No match.** Type `zzz`. Expect "No actions match" read out, without moving the focus.
9. **Run.** Clear the field, type `builds`, and press Enter. Expect the menu to close and the Builds page to be announced.
10. **Close.** Press Ctrl+K, then Esc. Expect the menu to close and the focus to return to the control it had before.
11. **Shortcuts behind a dialog.** Open Models and agents, then "Add provider". With the dialog open, press Ctrl+P, Ctrl+N and Ctrl+K. Expect nothing to change: the dialog stays, and no menu or switcher opens.

## Status lines and bars

12. **The No providers bar.** Start the app with no model connected. Expect "No model is connected. The chat can't reply until one is." read once, when the app opens. Expect no repeat when you change page.
13. **A status line.** On the Builds page, a refused start or a failed read is read once, as it appears. Expect the same text not to be read again when you move the focus.
14. **A dialog's status.** Open "Add provider". Test connection is disabled while the key is empty, so type any made-up text in the key field, and do not use a real key. Press Test connection. Expect "Testing the connection…" read once while the test runs. The made-up key fails, so an alert says why: expect that alert read at once, and no listed-models line.
15. **The skeleton.** Open a page that is still loading. Expect its loading text read only if the page is still loading after 200 ms. A page that loads faster reads nothing.

## Logs and the chat

16. **The Activity log.** Open a build's Builds page. Expect the existing lines not to be read when the page opens, or when you change the filter. A new line that the build adds is read once.
17. **The chat.** Open a chat with a history. Expect the history not to be read. Send a message. Expect the reply to be read once, when it is finished, and not word by word while it streams.
18. **Scrolling the chat by keyboard.** Tab to the chat's region ("Chat messages, region"). Press Page Down and Page Up. Expect the chat to scroll.

## Motion and contrast

19. **Reduced motion.** In the system settings, Windows: turn Animation effects off (Settings, Accessibility, Visual effects). macOS: turn Reduce motion on (System Settings, Accessibility, Display). Start a reply. Expect the progress steps' spinner to stay still, and the tab's pulse not to run.
20. **Field edges.** Look at a text field, a select and the message box at 100% zoom, with the screen's brightness at its usual level. Their edges should be visible without strain.

## Recording the result

Write one line for each step: the number, pass or fail, and for a fail the words the screen reader used. Send it with the screen reader's name and version. Do not put any personal data, project name or key in the note.
