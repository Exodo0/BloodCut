export function smoothMediaForClip(clip, lookup) {
  const motion=clip?.smoothMotion;
  if(!motion||clip.speedCurve||(clip.speedPct??100)!==motion.speedPct||
    clip.inMs<motion.offsetMs||clip.outMs>motion.endMs||clip.outMs<=clip.inMs)return null;
  const stabilized=lookup(clip.stabilizedId);
  const sourceId=stabilized?.derivedFrom===clip.mediaId?stabilized.id:clip.mediaId;
  const derived=lookup(motion.mediaId);
  if(sourceId!==motion.sourceId||!derived||derived.offline||derived.derivedFrom!==sourceId||
    derived.smoothMotion?.offsetMs!==motion.offsetMs||derived.smoothMotion?.endMs!==motion.endMs||
    derived.smoothMotion?.speedPct!==motion.speedPct||derived.smoothMotion?.fps!==motion.fps)return null;
  return derived;
}
