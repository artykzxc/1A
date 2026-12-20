// Coordinate semantic feedback without coupling channel preferences.
export function createFeedback({visual, light, audio, haptic, hidden}) {
 const patterns = {'lesson-start': 12, 'lesson-end': 8, 'room-change': 8, 'day-end': 18};
 return function feedback(event, target) {
  if (hidden() || !event) return;
  visual(event, target);
  if (event === 'group') return; // Existing click handler owns group sound and light.
  light(target);
  audio(event);
  if (Object.hasOwn(patterns, event)) haptic(patterns[event]);
 };
}
