/**
 * Calculates estimated reading time from article text.
 * Uses configurable READING_WPM (default 200 words per minute).
 * @param {string} text
 * @returns {{ minutes: number, words: number, text: string }}
 */
const calculateReadingTime = (text = '') => {
  const wpm = Math.max(50, Number(process.env.READING_WPM) || 200);
  const cleaned = typeof text === 'string' ? text.trim() : '';
  const words = cleaned ? cleaned.split(/\s+/).filter(Boolean).length : 0;
  const minutes = words > 0 ? Math.max(1, Math.ceil(words / wpm)) : 1;

  return {
    minutes,
    words,
    text: `${minutes} min read`,
  };
};

module.exports = { calculateReadingTime };
