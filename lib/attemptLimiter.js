// A small sliding-window counter for sign-in and registration attempts (review finding R5).
// It remembers the times of recent attempts per key and says how long to wait once there
// have been `max` attempts inside `windowMs`. The counts live in memory, which is right
// for one server; several servers would need them in the database.

function createAttemptLimiter({ max, windowMs, now = () => Date.now() }) {
  const attempts = new Map(); // key -> times of recent attempts

  function recent(key) {
    const time = now();
    const list = (attempts.get(key) || []).filter((t) => time - t < windowMs);
    if (list.length > 0) attempts.set(key, list);
    else attempts.delete(key);
    return list;
  }

  return {
    // Milliseconds until another attempt is allowed; 0 means go ahead.
    retryAfterMs(key) {
      const list = recent(key);
      return list.length >= max ? list[0] + windowMs - now() : 0;
    },
    record(key) {
      attempts.set(key, [...recent(key), now()]);
    },
    clear(key) {
      attempts.delete(key);
    }
  };
}

module.exports = { createAttemptLimiter };
