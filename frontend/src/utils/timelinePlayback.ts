/**
 * While the Animation timeline is open it drives playback on its own (moving
 * the playhead, posing the model and saving the time). The 3D stage then must
 * not run its own playback loop, or the two overwrite each other's time and the
 * keyframe button, playhead and saved time disagree.
 */
let openTimelines = 0;

export const timelineOpened = () => {
  openTimelines += 1;
};

export const timelineClosed = () => {
  openTimelines = Math.max(0, openTimelines - 1);
};

/** True while a timeline is open and driving playback. */
export const isTimelineDrivingPlayback = () => openTimelines > 0;
