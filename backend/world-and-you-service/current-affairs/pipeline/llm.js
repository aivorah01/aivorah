// The pipeline's AI calls: the service's list of models
// (services/aiText.js), JSON answers only, with a per-run call budget.
// write: 6 stories, each may need one retry. quiz: one question per story,
// up to 7 stories per call, both age groups, one retry each (42 stories a week).
const MAX_WAIT_MS = 65 * 1000;
const BUDGET = { select: 1, verify: 8, write: 12, quiz: 24 };

// Nobody waits for the pipeline, so when every model is at its limit for this
// minute it waits and asks again. A daily limit is not waited for.
async function completePatiently(messages, options) {
  const { complete, waitForModelMs } = require('../../services/aiText');
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await complete(messages, options);
    } catch (err) {
      const wait = waitForModelMs();
      if (!wait || wait > MAX_WAIT_MS || attempt === 3) throw err;
      await new Promise((resolve) => { setTimeout(resolve, wait + 250); });
    }
  }
}

function createLlm({ ask, budget = {} } = {}) {
  const limits = { ...BUDGET, ...budget };
  const used = { select: 0, verify: 0, write: 0, quiz: 0 };
  const call = ask || (async (prompt, { maxTokens }) => {
    const { extractJSON } = require('../../services/dailyTidbit');
    return extractJSON(await completePatiently([{ role: 'user', content: prompt }], { temperature: 0.2, maxTokens }));
  });
  // Returns the parsed JSON, or throws { budget: true } once a step's calls are used up.
  async function json(step, prompt, { maxTokens = 1500 } = {}) {
    if (used[step] >= limits[step]) {
      const err = new Error(`AI call limit for ${step} reached (${limits[step]})`);
      err.budget = true;
      throw err;
    }
    used[step] += 1;
    return call(prompt, { maxTokens, step });
  }
  return { json, used };
}

module.exports = { createLlm, BUDGET };
