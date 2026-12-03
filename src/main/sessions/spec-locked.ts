// The spec-locked trigger (p5-chat-blocks, D53). The spec-lock watcher of a project calls it with each changed value. It
// reports a feature once per approval: an approval that appears after a value already seen (not the first value, so an
// approval already on disk when the app starts adds no line), and that is not the same approval as the value before.
// An approval that goes away and comes back is reported again. Pure: no Node, Electron or file API.

/** The lock's value as the trigger reads it: the current feature and its approval. */
export interface LockValueLike {
  feature: string | null;
  approval: string;
}

/**
 * Makes the trigger for one watcher. The returned function takes each changed value in turn; `onApproved` gets the
 * feature when its approval has just appeared.
 */
export function specLockedTrigger(
  onApproved: (feature: string) => void,
): (value: LockValueLike) => void {
  let previous: LockValueLike | null = null;
  return (value) => {
    const approvedNow = value.approval === 'approved' && value.feature !== null;
    const sameApproval =
      previous !== null && previous.approval === 'approved' && previous.feature === value.feature;
    const appeared = previous !== null && approvedNow && !sameApproval;
    previous = { feature: value.feature, approval: value.approval };
    if (appeared && value.feature !== null) onApproved(value.feature);
  };
}
