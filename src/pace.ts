/**
 * Lets the bot game wait for the table's effects: a bot only moves once the last
 * move has finished playing out on screen, so notices never pile up.
 */
let probe: () => boolean = () => false;
let judgeProbe: () => boolean = () => false;

/** The effects player tells us how to ask whether it is still busy. */
export function setFxProbe(fn: () => boolean, judging: () => boolean) {
  probe = fn;
  judgeProbe = judging;
}

/** Whether effects or a notice in the middle of the screen are still showing. */
export const fxActive = () => probe();
/** Whether a judgment is still being shown (nobody plays on until it is over). */
export const judgeShowing = () => judgeProbe();
