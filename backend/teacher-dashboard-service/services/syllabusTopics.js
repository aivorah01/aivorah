/**
 * A grade's syllabus topics, from learning-paths-service — the same list
 * students and parents see, so every screen shows the same total.
 */
const { normalizeCurriculum } = require('../utils/curriculum');

const LEARNING_PATHS_SERVICE_URL =
  process.env.LEARNING_PATHS_SERVICE_URL || 'http://localhost:3014';

/** [{ subject, topic }]; [] when the service can't be reached. */
async function fetchSyllabusTopics(curriculum, grade) {
  if (!grade) return [];
  const query = new URLSearchParams({ curriculum: normalizeCurriculum(curriculum, 'IB PYP'), grade });
  try {
    const res = await fetch(`${LEARNING_PATHS_SERVICE_URL}/curriculum/syllabus-topics?${query}`);
    if (!res.ok) return [];
    const { topics } = await res.json();
    return Array.isArray(topics) ? topics : [];
  } catch {
    return [];
  }
}

module.exports = { fetchSyllabusTopics };
