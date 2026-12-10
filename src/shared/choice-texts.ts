// The fixed texts of the paused choice cards (p6-build-start, D59, design-notes §6 "Choice cards"). They moved here from
// the Workspace's BuildChoiceCards (p7-decision-screens) so the Builds page's decision screens use the same words. Pure,
// shared code: no Node, Electron or DOM API.

/** The fixed texts of the cards. */
export const CHOICE_TEXTS = {
  question: 'What next?',
  confirm: 'Confirm',
  recommended: 'Recommended',
  limit: 'The spec has been revised twice, which is the limit',
  cards: {
    revise: {
      title: 'Revise the spec',
      text: 'Claude asks you to settle the problem, then edits the spec. You approve the changed spec, and the build goes on.',
    },
    deviation: {
      title: 'Continue as a deviation',
      text: 'The build goes on with the spec as it is. The deviation is written in the summary.',
    },
    continue: {
      title: 'Continue',
      text: 'The build goes on from the step where it stopped.',
    },
    stop: {
      title: 'Stop the build',
      text: 'The build ends here. Nothing is committed.',
    },
  },
} as const;
