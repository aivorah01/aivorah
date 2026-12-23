// The starter question bank: 160 maths questions for Classes 3 to 5, built from
// fixed lists so the same questions, ids and answers come out every time.
// Every answer is worked out by code, not typed in.
//
// These are new, unreviewed questions. They are loaded as 'in_review' and no
// learner sees one until a platform admin approves it.
const crypto = require('crypto');
const content = require('./content-snapshot.json');

const PROVENANCE = 'Written for the Assessment Engine starter bank 1.0.0 (generated from templates, not from a textbook)';
const conceptBySlug = Object.fromEntries(content.concepts.map((c) => [c.slug, c]));
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex');

const items = [];
const counters = {};
const KIND = { acc: 'accuracy', con: 'conceptual', app: 'application', unf: 'application', rea: 'reasoning', exp: 'reasoning' };

function add(slug, kind, skill, q) {
  const n = (counters[`${slug}.${kind}`] = (counters[`${slug}.${kind}`] || 0) + 1);
  const itemId = `${slug}.${kind}.${String(n).padStart(2, '0')}`;
  let { type, options = null, answer, wrong = {} } = q;
  let misconceptions = {};
  if (kind === 'exp') type = 'explain';
  if (type === 'mcq') {
    // options: [right, ...wrong]; a wrong option is a string or [string, misconceptionId].
    const list = options.map((o, i) => ({ text: Array.isArray(o) ? o[0] : o, mis: Array.isArray(o) ? o[1] : null, right: i === 0 }))
      .sort((a, b) => (hash(itemId + a.text) < hash(itemId + b.text) ? -1 : 1));
    options = list.map((o, i) => ({ id: 'abcd'[i], text: o.text }));
    answer = { optionId: options[list.findIndex((o) => o.right)].id };
    list.forEach((o, i) => { if (o.mis) misconceptions[options[i].id] = o.mis; });
  } else misconceptions = wrong;
  items.push({
    itemId, version: 1, conceptId: conceptBySlug[slug].id, microSkillId: skill, type, dimension: KIND[kind],
    unfamiliar: kind === 'unf', difficulty: q.level || (kind === 'unf' ? 3 : kind === 'app' ? 2 : 1),
    prompt: q.prompt, options, answer: answer || {}, hints: q.hints || [], misconceptions, solution: q.solution,
    provenance: PROVENANCE, reviewStatus: 'in_review',
  });
}

// ------------------------------------------------------------------ addition
{
  const S = 'addition';
  const CARRY = 'mis.addition.no_regroup'; const JOIN = 'mis.addition.digit_concatenation';
  const lost = (a, b) => (Math.floor(a / 10) + Math.floor(b / 10)) * 10 + ((a % 10) + (b % 10)) % 10;
  const joined = (a, b) => `${Math.floor(a / 10) + Math.floor(b / 10)}${(a % 10) + (b % 10)}`;
  const wrong = (a, b) => ({ [lost(a, b)]: CARRY, [joined(a, b)]: JOIN });
  const hints = (a, b) => [`Add the ones first: ${a % 10} + ${b % 10}.`, `${a % 10} + ${b % 10} = ${(a % 10) + (b % 10)}. Carry 1 ten to the tens.`];
  const sol = (a, b) => `${a % 10} + ${b % 10} = ${(a % 10) + (b % 10)}, so write ${((a % 10) + (b % 10)) % 10} ones and carry 1 ten. ${a} + ${b} = ${a + b}.`;
  for (const [a, b] of [[28, 17], [36, 47], [59, 24], [45, 38], [67, 25], [18, 76], [49, 33], [54, 29]]) {
    add(S, 'acc', 'add.compute', { type: 'integer', prompt: `${a} + ${b} = ?`, answer: { value: String(a + b) }, wrong: wrong(a, b), hints: hints(a, b), solution: sol(a, b) });
  }
  for (const [a, b] of [[27, 15], [48, 36], [39, 44], [56, 18]]) {
    const o = (a % 10) + (b % 10);
    add(S, 'con', 'add.meaning', { type: 'mcq', prompt: `In ${a} + ${b}, the ones make ${o}. What do we do with ${o} ones?`,
      options: [`Make 1 ten and ${o % 10} ones`, [`Write ${o} in the ones place`, JOIN], [`Write ${o % 10} and forget the ten`, CARRY], `Make ${o} tens`],
      hints: ['How many ones make one ten?'], solution: `10 ones make 1 ten, so ${o} ones is 1 ten and ${o % 10} ones.` });
  }
  for (const [t, o] of [[4, 13], [6, 15], [3, 18]]) {
    add(S, 'con', 'add.meaning', { type: 'integer', prompt: `What number is ${t} tens and ${o} ones?`, answer: { value: String(t * 10 + o) }, wrong: { [`${t}${o}`]: JOIN, [t * 10 + (o % 10)]: CARRY },
      hints: [`${t} tens is ${t * 10}.`, `Now add ${o} to ${t * 10}.`], solution: `${t} tens is ${t * 10}. ${t * 10} + ${o} = ${t * 10 + o}.` });
  }
  for (const [a, b, text] of [
    [38, 26, 'Meena has 38 stickers. She gets 26 more. How many stickers does she have now?'],
    [47, 35, 'A bus has 47 people. At the next stop 35 people get on. How many people are on the bus?'],
    [29, 56, 'A shop sold 29 pens on Monday and 56 pens on Tuesday. How many pens did it sell?'],
    [64, 18, 'Arjun read 64 pages last week and 18 pages this week. How many pages did he read?'],
  ]) add(S, 'app', 'add.use', { type: 'integer', prompt: text, answer: { value: String(a + b) }, wrong: wrong(a, b), hints: [`You need ${a} + ${b}.`, ...hints(a, b).slice(1)], solution: sol(a, b) });
  for (const [total, part] of [[82, 45], [71, 38], [93, 57], [64, 29]]) {
    add(S, 'unf', 'add.use', { type: 'integer', prompt: `${part} + □ = ${total}. What number goes in the box?`, answer: { value: String(total - part) },
      hints: [`Start at ${part} and count up to ${total}.`, 'Jump to the next ten first.'], solution: `${part} + ${total - part} = ${total}.` });
  }
  for (const [a, b] of [[26, 18], [37, 45], [58, 27], [19, 34], [46, 39]]) {
    const o = (a % 10) + (b % 10);
    add(S, 'rea', 'add.meaning', { type: 'mcq', prompt: `Three children worked out ${a} + ${b}. Who explains it correctly?`,
      options: [`Asha: "${o} ones is 1 ten and ${o % 10} ones, so I add 1 more ten. It is ${a + b}."`, [`Ravi: "I write ${Math.floor(a / 10) + Math.floor(b / 10)} and then ${o}. It is ${joined(a, b)}."`, JOIN], [`Tara: "I only keep the ${o % 10}. It is ${lost(a, b)}."`, CARRY]],
      hints: ['Check what each child does with the extra ten.'], solution: `The extra ten must be added to the tens, so ${a} + ${b} = ${a + b}.` });
  }
  for (const [a, b] of [[28, 17], [35, 48], [57, 26], [44, 39]]) add(S, 'exp', 'add.meaning', { prompt: `Explain to a friend how to work out ${a} + ${b}. Say why you carry.`, hints: ['Start with: "First I add the ones…"'], solution: sol(a, b) });
}

// --------------------------------------------------------------- place value
{
  const S = 'place_value'; const FACE = 'mis.place_value.face_value';
  const PLACES = ['ones', 'tens', 'hundreds'];
  const digit = (n, p) => Math.floor(n / 10 ** p) % 10;
  for (const [n, p] of [[352, 1], [748, 2], [563, 1], [291, 2], [874, 1], [635, 2], [487, 1], [926, 1]]) {
    const d = digit(n, p); const v = d * 10 ** p;
    add(S, 'acc', 'pv.read', { type: 'integer', prompt: `What is the ${d} worth in ${n}?`, answer: { value: String(v) }, wrong: { [d]: FACE },
      hints: [`Which place is the ${d} in?`, `The ${d} is in the ${PLACES[p]} place.`], solution: `The ${d} is in the ${PLACES[p]} place, so it is worth ${v}.` });
  }
  for (const [h, t, o] of [[4, 0, 7], [6, 3, 0], [2, 5, 8], [9, 0, 1]]) {
    const n = h * 100 + t * 10 + o;
    const parts = [`${h} hundreds`, t && `${t} tens`, o && `${o} ones`].filter(Boolean);
    add(S, 'con', 'pv.meaning', { type: 'integer', prompt: `What number is ${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}?`, answer: { value: String(n) },
      hints: [`Start with ${h * 100}.`, 'An empty place needs a 0.'], solution: `${[h * 100, t * 10, o].filter(Boolean).join(' + ')} = ${n}.` });
  }
  for (const [n, p] of [[444, 1], [777, 2], [555, 1]]) {
    const d = digit(n, p);
    add(S, 'con', 'pv.meaning', { type: 'mcq', prompt: `In ${n}, the ${PLACES[p]} digit is ${d}. What does it mean?`,
      options: [`${d} ${PLACES[p]}`, [`${d} ones`, FACE], `${d} ${PLACES[p === 1 ? 2 : 1]}`],
      hints: ['The digits look the same, but each place is different.'], solution: `It is in the ${PLACES[p]} place, so it means ${d} ${PLACES[p]}.` });
  }
  for (const [h, t, o, thing] of [[3, 4, 2, 'pencils'], [5, 1, 6, 'beads'], [2, 7, 5, 'sweets'], [4, 6, 3, 'seeds']]) {
    add(S, 'app', 'pv.use', { type: 'integer', prompt: `A shop packs ${thing} in boxes of 100 and packets of 10. There are ${h} boxes, ${t} packet${t > 1 ? 's' : ''} and ${o} loose ${thing}. How many ${thing} are there?`, answer: { value: String(h * 100 + t * 10 + o) },
      hints: [`${h} boxes is ${h * 100}.`, `${t} packet${t > 1 ? 's' : ''} is ${t * 10}.`], solution: `${h * 100} + ${t * 10} + ${o} = ${h * 100 + t * 10 + o}.` });
  }
  for (const [n, p] of [[346, 1], [518, 1], [672, 2], [253, 2]]) {
    const more = n + 10 ** p;
    add(S, 'unf', 'pv.use', { type: 'integer', prompt: `I am thinking of a number. It is ${10 ** p} more than ${n}. What is my number?`, answer: { value: String(more) },
      hints: [`Only the ${PLACES[p]} digit changes.`], solution: `The ${PLACES[p]} digit goes up by 1, so the number is ${more}.` });
  }
  for (const [n, p] of [[352, 1], [481, 1], [629, 2], [764, 1], [835, 2]]) {
    const d = digit(n, p); const v = d * 10 ** p;
    add(S, 'rea', 'pv.meaning', { type: 'mcq', prompt: `Why is the ${d} in ${n} worth ${v}?`,
      options: [`Because it is in the ${PLACES[p]} place, so it means ${d} ${PLACES[p]}`, [`It is not. The digit ${d} is always worth ${d}`, FACE], `Because ${n} is a big number`],
      hints: ['Think about where the digit sits.'], solution: `A digit's place decides its value. ${d} ${PLACES[p]} is ${v}.` });
  }
  for (const [n, p] of [[352, 1], [584, 2], [273, 1], [946, 2]]) add(S, 'exp', 'pv.meaning', { prompt: `Explain what the ${digit(n, p)} in ${n} is worth, and how you know.`, hints: ['Start with: "It is in the … place…"'], solution: `The ${digit(n, p)} is in the ${PLACES[p]} place, so it is worth ${digit(n, p) * 10 ** p}.` });
}

// ------------------------------------------------------------ multiplication
{
  const S = 'multiplication'; const ADD = 'mis.multiplication.adds_groups'; const SWAP = 'mis.multiplication.groups_vs_size';
  const repeat = (a, b) => Array(a).fill(b).join(' + ');
  for (const [a, b] of [[4, 3], [6, 4], [3, 8], [7, 5], [6, 7], [8, 4], [9, 3], [5, 9]]) {
    add(S, 'acc', 'mul.compute', { type: 'integer', prompt: `${a} × ${b} = ?`, answer: { value: String(a * b) }, wrong: { [a + b]: ADD },
      hints: [`Think of ${a} groups of ${b}.`, `Count in ${b}s, ${a} times.`], solution: `${a} groups of ${b} make ${a * b}.` });
  }
  for (const [a, b] of [[4, 3], [5, 2], [3, 6], [6, 5]]) {
    add(S, 'con', 'mul.meaning', { type: 'mcq', prompt: `Which one shows ${a} groups of ${b}?`, options: [repeat(a, b), [repeat(b, a), SWAP], [`${a} + ${b}`, ADD]],
      hints: ['Each group must have the same number in it.'], solution: `${a} groups of ${b} is ${repeat(a, b)}.` });
  }
  for (const [a, b] of [[5, 4], [4, 7], [3, 9]]) {
    add(S, 'con', 'mul.meaning', { type: 'mcq', prompt: `${repeat(a, b)} is the same as…`, options: [`${a} × ${b}`, [`${a} + ${b}`, ADD], `${b} × ${b}`],
      hints: [`How many ${b}s are there?`], solution: `There are ${a} groups of ${b}, so it is ${a} × ${b}.` });
  }
  for (const [a, b, text] of [
    [6, 5, 'There are 6 plates. Each plate has 5 idlis. How many idlis are there?'],
    [4, 8, 'A box holds 8 crayons. How many crayons are in 4 boxes?'],
    [7, 3, 'An auto has 3 wheels. How many wheels do 7 autos have?'],
    [9, 4, 'There are 9 rows of chairs with 4 chairs in each row. How many chairs are there?'],
  ]) add(S, 'app', 'mul.use', { type: 'integer', prompt: text, answer: { value: String(a * b) }, wrong: { [a + b]: ADD }, hints: ['How many groups? How many in each?', `You need ${a} × ${b}.`], solution: `${a} groups of ${b} is ${a} × ${b} = ${a * b}.` });
  for (const [a, b] of [[4, 6], [3, 7], [5, 8], [6, 9]]) {
    add(S, 'unf', 'mul.use', { type: 'integer', prompt: `□ bags have ${b} mangoes each. There are ${a * b} mangoes altogether. How many bags are there?`, answer: { value: String(a) },
      hints: [`Count in ${b}s until you reach ${a * b}.`], solution: `${a} × ${b} = ${a * b}, so there are ${a} bags.` });
  }
  for (const [a, b] of [[4, 3], [5, 6], [3, 4], [6, 2], [7, 4]]) {
    add(S, 'rea', 'mul.meaning', { type: 'mcq', prompt: `Why does ${a} × ${b} make ${a * b}?`,
      options: [`There are ${a} equal groups with ${b} in each, and together they make ${a * b}`, [`Because ${a} + ${b} makes ${a * b}`, ADD], `Because ${a * b} is bigger than ${a} and ${b}`],
      hints: ['Picture the groups.'], solution: `${repeat(a, b)} = ${a * b}.` });
  }
  for (const [a, b] of [[4, 3], [5, 4], [3, 6], [6, 3]]) add(S, 'exp', 'mul.meaning', { prompt: `Explain why ${a} × ${b} = ${a * b}. You can talk about groups.`, hints: ['Start with: "There are … groups…"'], solution: `${a} groups of ${b}: ${repeat(a, b)} = ${a * b}.` });
}

// ------------------------------------------------------------------ division
{
  const S = 'division'; const LEFT = 'mis.division.remainder_ignored'; const UNEQ = 'mis.division.unequal_sharing';
  const ans = (n, d) => ({ quotient: Math.floor(n / d), remainder: n % d, remainderRequired: true });
  const say = (n, d) => `${Math.floor(n / d)} remainder ${n % d}`;
  for (const [n, d] of [[14, 4], [17, 5], [23, 4], [19, 3], [29, 6], [38, 7], [26, 8], [31, 9]]) {
    add(S, 'acc', 'div.compute', { type: 'division', prompt: `${n} ÷ ${d} = ? Write it like "2 remainder 1".`, answer: ans(n, d), wrong: { [Math.floor(n / d)]: LEFT, [Math.floor(n / d) + 1]: LEFT },
      hints: [`Count in ${d}s without going past ${n}.`, `${Math.floor(n / d)} × ${d} = ${Math.floor(n / d) * d}. How many are left?`], solution: `${Math.floor(n / d)} × ${d} = ${Math.floor(n / d) * d}, and ${n % d} are left. ${say(n, d)}.` });
  }
  for (const [n, d] of [[12, 3], [15, 5], [16, 4], [18, 6]]) {
    const q = n / d; const last = n - (d - 1) * (q + 1);
    add(S, 'con', 'div.meaning', { type: 'mcq', prompt: `${n} sweets are shared equally among ${d} children. Which one is correct?`,
      options: [`Every child gets ${q}`, [last > 0 ? `One child gets ${last} and the others get ${q + 1}` : `One child gets ${q + 1} and the others get ${q}`, UNEQ], `Every child gets ${n}`],
      hints: ['Equal means the same for everyone.'], solution: `${n} ÷ ${d} = ${q}, the same for every child.` });
  }
  for (const [n, d] of [[13, 4], [22, 5], [20, 6]]) {
    add(S, 'con', 'div.meaning', { type: 'mcq', prompt: `${n} shared equally among ${d} is ${say(n, d)}. What does the ${n % d} mean?`,
      options: [`${n % d} are left, not enough to give everyone one more`, `Every person gets ${n % d}`, [`One person gets ${n % d} extra`, UNEQ]],
      hints: [`Can ${n % d} be shared equally among ${d}?`], solution: `The remainder is what is left after equal sharing.` });
  }
  for (const [n, d, text] of [
    [22, 4, '22 laddoos are put equally into 4 boxes. How many are in each box, and how many are left?'],
    [33, 5, '33 books are put equally on 5 shelves. How many are on each shelf, and how many are left?'],
    [27, 6, '27 pencils are shared equally by 6 friends. How many does each get, and how many are left?'],
    [41, 8, '41 flowers are put equally into 8 vases. How many are in each vase, and how many are left?'],
  ]) add(S, 'app', 'div.use', { type: 'division', prompt: `${text} Write it like "2 remainder 1".`, answer: ans(n, d), wrong: { [Math.floor(n / d)]: LEFT, [Math.floor(n / d) + 1]: LEFT }, hints: [`You need ${n} ÷ ${d}.`, `Count in ${d}s without going past ${n}.`], solution: `${n} ÷ ${d} is ${say(n, d)}.` });
  for (const [n, d, one, many] of [[14, 4, 'car', 'cars'], [23, 5, 'boat', 'boats'], [19, 6, 'van', 'vans'], [26, 4, 'auto', 'autos']]) {
    const need = Math.floor(n / d) + 1;
    add(S, 'unf', 'div.use', { type: 'integer', prompt: `${n} people are going on a trip. Each ${one} can take ${d} people. How many ${many} are needed so that everyone can go?`, answer: { value: String(need) }, wrong: { [Math.floor(n / d)]: LEFT },
      hints: [`${Math.floor(n / d)} ${many} take ${Math.floor(n / d) * d} people. Is anyone left?`], solution: `${Math.floor(n / d)} ${many} take ${Math.floor(n / d) * d} people. ${n % d} more need one more ${one}, so ${need}.` });
  }
  for (const [n, d] of [[14, 4], [17, 3], [21, 5], [25, 6], [30, 7]]) {
    const q = Math.floor(n / d);
    add(S, 'rea', 'div.meaning', { type: 'mcq', prompt: `Who explains ${n} ÷ ${d} correctly?`,
      options: [`Asha: "Each of the ${d} gets ${q}. That uses ${q * d}, so ${n % d} are left."`, [`Ravi: "Each gets ${q}. Nothing is left."`, LEFT], [`Tara: "Give one person ${q + n % d} and the others ${q}."`, UNEQ]],
      hints: [`What is ${q} × ${d}?`], solution: `${q} × ${d} = ${q * d} and ${n} - ${q * d} = ${n % d}.` });
  }
  for (const [n, d] of [[14, 4], [16, 5], [20, 3], [23, 6]]) add(S, 'exp', 'div.meaning', { prompt: `You share ${n} counters equally among ${d} children. Explain what you do and what happens at the end.`, hints: ['Start with: "I give each child…"'], solution: `Each child gets ${Math.floor(n / d)}, and ${n % d} are left.` });
}

// ----------------------------------------------------------------- fractions
{
  const S = 'fractions'; const UNEQ = 'mis.fractions.unequal_parts'; const BIG = 'mis.fractions.bigger_denominator'; const PART = 'mis.fractions.part_to_part';
  for (const [n, d, k] of [[1, 2, 2], [1, 3, 2], [3, 4, 2], [2, 5, 2], [1, 4, 3], [2, 3, 3], [1, 5, 3], [3, 5, 2]]) {
    add(S, 'acc', 'frac.compute', { type: 'integer', prompt: `${n}/${d} = □/${d * k}. What number goes in the box?`, answer: { value: String(n * k) }, 
      hints: [`${d} was multiplied by ${k} to make ${d * k}.`, `Multiply ${n} by ${k} too.`], solution: `Multiply the top and the bottom by ${k}: ${n}/${d} = ${n * k}/${d * k}.` });
  }
  for (const [shaded, total] of [[1, 4], [3, 5], [2, 6], [3, 8]]) {
    add(S, 'con', 'frac.meaning', { type: 'mcq', prompt: `A bar is cut into ${total} equal parts. ${shaded} ${shaded > 1 ? 'are' : 'is'} shaded. What fraction is shaded?`,
      options: [`${shaded}/${total}`, [`${shaded}/${total - shaded}`, PART], `${total}/${shaded}`],
      hints: ['Count all the parts for the bottom number.'], solution: `${shaded} out of ${total} equal parts is ${shaded}/${total}.` });
  }
  for (const [n, name] of [[2, 'half'], [3, 'one third'], [4, 'one fourth']]) {
    add(S, 'con', 'frac.meaning', { type: 'mcq', prompt: `A roti is torn into ${n} pieces of different sizes. Is one piece ${name} of the roti?`,
      options: ['No, because the pieces are not equal', [`Yes, because there are ${n} pieces`, UNEQ], 'Yes, if it is the biggest piece'],
      hints: ['Are the pieces the same size?'], solution: `One piece is ${name} only when all ${n} pieces are equal.` });
  }
  for (const [d, total, thing] of [[2, 12, 'mangoes'], [4, 20, 'marbles'], [3, 18, 'stamps'], [5, 25, 'beads']]) {
    add(S, 'app', 'frac.use', { type: 'integer', prompt: `There are ${total} ${thing}. 1/${d} of them are yellow. How many are yellow?`, answer: { value: String(total / d) },
      hints: [`Share ${total} into ${d} equal parts.`, `How many are in one part?`], solution: `${total} ÷ ${d} = ${total / d}.` });
  }
  for (const [n, d] of [[1, 4], [2, 5], [3, 8], [1, 6]]) {
    add(S, 'unf', 'frac.use', { type: 'fraction', prompt: `Kabir ate ${n}/${d} of a cake. What fraction of the cake is left?`, answer: { value: `${d - n}/${d}` },
      hints: [`The whole cake is ${d}/${d}.`], solution: `${d}/${d} - ${n}/${d} = ${d - n}/${d}.` });
  }
  for (const [small, large] of [[4, 8], [2, 3], [3, 6], [5, 10], [4, 6]]) {
    add(S, 'rea', 'frac.meaning', { type: 'mcq', prompt: `Which is more of the same pizza, 1/${small} or 1/${large}? Who explains it correctly?`,
      options: [`Asha: "1/${small}. Fewer equal pieces means each piece is bigger."`, [`Ravi: "1/${large}. ${large} is more than ${small}."`, BIG], 'Tara: "They are the same. Both have a 1 on top."'],
      hints: ['Picture cutting the pizza.'], solution: `Cutting into ${small} makes bigger pieces than cutting into ${large}, so 1/${small} is more.` });
  }
  for (const [n, d] of [[1, 4], [2, 3], [1, 2], [3, 4]]) add(S, 'exp', 'frac.meaning', { prompt: `A shape has ${n}/${d} shaded. Explain what ${n}/${d} means. Say something about the parts.`, hints: ['Start with: "The shape is cut into…"'], solution: `The shape has ${d} equal parts and ${n} ${n > 1 ? 'are' : 'is'} shaded.` });
}

module.exports = { items, PROVENANCE };
