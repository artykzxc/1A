// Pure transition classifier: no effects on initial load, group changes or stale ticks.
export function classifyTransition(previous, current) {
    if (!previous || previous.group !== current.group || previous.date !== current.date ||
        current.time < previous.time || current.time - previous.time > 5000) return null;
    if (current.mode === 'finished' && current.total > 0 && current.done === current.total && previous.done < current.done) return 'day-end';
    if (current.mode === 'live' && (previous.mode !== 'live' || previous.lesson !== current.lesson)) return 'lesson-start';
    if (previous.mode === 'live' && current.mode !== 'live' && current.done > previous.done) return current.transition?.change ? 'room-change' : 'lesson-end';
    return null;
}
