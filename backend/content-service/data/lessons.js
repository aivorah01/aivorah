// The starter lessons: five short lessons for each of the five skills.
// Written for this product, not copied from a textbook. Every lesson starts as
// 'in_review'; a maths teacher should read it before students see it.
// After changing this file: npm run build:lessons, in a NEW migration.
//
//   idea       what the skill means and why it works
//   see_it     objects, then a picture, then the number sentence
//   worked     a full example, then one to try the same way
//   less_help  practice with fewer hints each time
//   use_it     the skill in stories and new situations
const SOURCE = 'Written for the Aivorah starter lessons. Not from a textbook or a syllabus document.';

const say = (text) => ({ type: 'say', text });
const see = (text, visual) => ({ type: 'see', text, visual });
const example = (question, lines, answer) => ({ type: 'example', question, lines, answer: String(answer) });
const ask = (answerType, prompt, answer, hints, solution, options) => ({ type: 'practice', answerType, prompt, answer: String(answer), hints, solution, ...(options ? { options } : {}) });
const num = (...a) => ask('number', ...a);
/** The first option is the right one here; the order shown is fixed by `at`. */
const pick = (prompt, right, wrong, at, hints, solution) => {
  const texts = [...wrong];
  texts.splice(at, 0, right);
  return ask('choice', prompt, 'abcd'[at], hints, solution, texts.map((text, i) => ({ id: 'abcd'[i], text })));
};
const lesson = (id, kind, microSkillId, title, goal, steps) => ({ id, kind, microSkillId, title, goal, steps });

const blocks = (n) => ({ kind: 'blocks', hundreds: Math.floor(n / 100), tens: Math.floor(n / 10) % 10, ones: n % 10 });
const groups = (count, size, left = 0) => ({ kind: 'groups', groups: count, size, left });
const array = (rows, cols) => ({ kind: 'array', rows, cols });
const parts = (total, shaded) => ({ kind: 'parts', total, shaded });
const equation = (text) => ({ kind: 'equation', text });

// ---------------------------------------------------------------- place value
const placeValue = [
  lesson('place-value-idea', 'idea', 'pv.meaning', 'What each digit is worth', 'Say what a digit is worth from its place.', [
    say('We only have ten digits, 0 to 9. The place a digit stands in tells us how much it is worth.'),
    see('Here is 243: 2 hundreds, 4 tens and 3 ones.', blocks(243)),
    say('So the 4 in 243 is not worth 4. It is 4 tens, which is 40.'),
    num('What is the 6 worth in 165?', 60, ['Which place is the 6 in?', 'It is in the tens place, so it means 6 tens.', 'Count 6 tens: 10, 20, 30, 40, 50, 60.'], 'The 6 is in the tens place. 6 tens is 60.'),
    pick('Why is the 2 in 218 worth 200?', 'It is in the hundreds place', ['It is the first digit you read', 'All 2s are worth 200'], 1, ['Name the three places in 218.', 'From the right: ones, tens, hundreds.'], 'The 2 stands in the hundreds place, so it means 2 hundreds.'),
  ]),
  lesson('place-value-blocks', 'see_it', 'pv.read', 'See numbers with blocks', 'Build a number from hundreds, tens and ones.', [
    see('A big square is 100. A stick is 10. A small cube is 1. This is 1 square, 3 sticks and 4 cubes.', blocks(134)),
    say('Point to the sticks. There are 3 of them, and each one is 10. So the 3 is worth 30.'),
    see('Now look at 304. There are no sticks, so we write 0 in the tens place to keep every digit in its own place.', blocks(304)),
    see('We can write it as a number sentence.', equation('134 = 100 + 30 + 4')),
    num('A number has 2 squares, 5 sticks and 6 cubes. What number is it?', 256, ['Count the squares first. Each one is 100.', '2 squares make 200. 5 sticks make 50.', '200 + 50 + 6'], '200 + 50 + 6 = 256.'),
    num('A number has 4 squares, no sticks and 7 cubes. What number is it?', 407, ['What do we write when there are no tens?', 'Write 0 in the tens place.', '400 + 0 + 7'], '400 + 0 + 7 = 407. The 0 keeps the 4 in the hundreds place.'),
  ]),
  lesson('place-value-worked', 'worked', 'pv.read', 'Find the value, step by step', 'Use the same three steps for any digit.', [
    example('What is the 7 worth in 571?', ['Say the places from the right: 1 is ones, 7 is tens, 5 is hundreds.', 'The 7 is in the tens place.', '7 tens is 70.'], 70),
    say('Three steps: name the places, find the digit, say its value.'),
    num('What is the 9 worth in 938?', 900, ['Name the places from the right.', '8 is ones, 3 is tens, 9 is hundreds.', '9 hundreds'], 'The 9 is in the hundreds place. 9 hundreds is 900.'),
    num('What is the 4 worth in 624?', 4, ['Name the places from the right.', 'The 4 is the first digit from the right.', 'It is in the ones place.'], 'The 4 is in the ones place, so it is worth 4.'),
  ]),
  lesson('place-value-less-help', 'less_help', 'pv.read', 'Place value with fewer hints', 'Do it on your own, a little more each time.', [
    say('Try each one by yourself first. There are fewer hints as you go. It is fine to get one wrong.'),
    num('What is the 5 worth in 752?', 50, ['Which place is the 5 in?', 'It is in the tens place.'], 'The 5 is in the tens place. 5 tens is 50.'),
    num('What is the 3 worth in 386?', 300, ['Which place is the 3 in?'], 'The 3 is in the hundreds place. 3 hundreds is 300.'),
    num('Write the number: 6 hundreds, 0 tens and 9 ones.', 609, [], '600 + 0 + 9 = 609.'),
  ]),
  lesson('place-value-use', 'use_it', 'pv.use', 'Place value in real life', 'Use place value in a story you have not seen before.', [
    say('Look for hundreds, tens and ones hidden inside a story.'),
    example('Beads come in jars of 100 and strings of 10. Asha has 3 jars, 2 strings and 8 loose beads. How many beads?', ['3 jars are 300.', '2 strings are 20.', '300 + 20 + 8 = 328'], 328),
    num('Stickers come in books of 100 and sheets of 10. Ravi has 5 books, 1 sheet and 4 loose stickers. How many stickers?', 514, ['What are the books, the sheets and the loose ones worth?', '500 and 10 and 4'], '500 + 10 + 4 = 514.'),
    num('What number is 100 more than 462?', 562, ['Which digit changes when we add one hundred?', 'Only the hundreds digit goes up by 1.'], 'One more hundred: 4 hundreds become 5 hundreds, so 562.'),
  ]),
];

// ------------------------------------------------------------------- addition
const addSteps = (a, b) => {
  const ones = (a % 10) + (b % 10);
  const tens = Math.floor(a / 10) + Math.floor(b / 10) + 1;
  return [`Ones first: ${a % 10} + ${b % 10} = ${ones}. That is 1 ten and ${ones % 10} ones.`, `Write ${ones % 10} in the ones place and carry the 1 ten.`, `Tens: ${Math.floor(a / 10)} + ${Math.floor(b / 10)} + 1 = ${tens}. So the answer is ${a + b}.`];
};
const add = (a, b, hints = 3) => num(`${a} + ${b} = ?`, a + b, ['Add the ones first. Do they make 10 or more?', ...addSteps(a, b).slice(0, 2)].slice(0, hints), addSteps(a, b).join(' '));
const addition = [
  lesson('addition-idea', 'idea', 'add.meaning', 'Why we carry', 'Know what the carried 1 means.', [
    say('When the ones make ten or more, we trade ten ones for one ten. That is all that carrying is.'),
    see('In 26 + 18, the ones are 6 and 8. Together they are 14 ones.', { kind: 'blocks', hundreds: 0, tens: 0, ones: 14 }),
    say('14 ones is 1 ten and 4 ones. The 4 stays in the ones. The 1 ten goes to join the other tens.'),
    pick('In 26 + 18 we carry a 1. What is that 1 worth?', 'Ten', ['One', 'Eighteen'], 1, ['Where does the 1 go: with the ones or with the tens?', 'It goes with the tens.'], 'The carried 1 is one ten, made from ten ones.'),
    num('How many tens are inside 16 ones?', 1, ['Ten ones make one ten.', 'Take ten away from 16. How many times can you do it?'], '16 ones is 1 ten and 6 ones.'),
  ]),
  lesson('regroup-with-blocks', 'see_it', 'add.compute', 'Carry with blocks', 'Trade ten cubes for one stick.', [
    see('This is 37: 3 sticks and 7 cubes.', blocks(37)),
    see('This is 15: 1 stick and 5 cubes.', blocks(15)),
    say('Put the cubes together: 7 and 5 make 12 cubes. Trade ten of them for one stick. Now 2 cubes are left.'),
    see('Count the sticks: 3 and 1, and the new one. That is 5 sticks and 2 cubes.', blocks(52)),
    see('Now the same thing in numbers.', equation('37 + 15 = 52')),
    num('46 + 27: after trading ten cubes for a stick, how many cubes are left?', 3, ['How many cubes are 6 and 7 together?', '13 cubes. Trade ten of them.', '13 take away 10'], '6 + 7 = 13 cubes. Trade ten for a stick and 3 are left.'),
    add(46, 27),
  ]),
  lesson('addition-worked', 'worked', 'add.compute', 'Add step by step', 'Use the same steps for every sum.', [
    example('58 + 34 = ?', addSteps(58, 34), 92),
    say('Ones first, then carry, then tens. Remember to add the carried ten.'),
    add(49, 25), add(63, 18),
  ]),
  lesson('addition-less-help', 'less_help', 'add.compute', 'Add with fewer hints', 'Do it on your own, a little more each time.', [
    say('Try each one by yourself first. There are fewer hints as you go. It is fine to get one wrong.'),
    add(27, 36, 2), add(55, 29, 1), add(38, 45, 0),
  ]),
  lesson('addition-use', 'use_it', 'add.use', 'Addition in real life', 'Find the sum hidden in a story.', [
    say('A story does not always say "add". Ask yourself: am I putting amounts together?'),
    example('A bus has 36 people. At the next stop 17 more get on. How many people are on the bus now?', ['More people join, so we put 36 and 17 together.', ...addSteps(36, 17)], 53),
    num('Meena read 47 pages on Saturday and 34 pages on Sunday. How many pages did she read?', 81, ['Are we putting two amounts together?', 'You need 47 + 34.', addSteps(47, 34)[0]], addSteps(47, 34).join(' ')),
    num('A shop sold 28 pens in the morning and 28 pens in the evening. How many pens is that?', 56, ['It is the same number twice.', 'You need 28 + 28.'], addSteps(28, 28).join(' ')),
  ]),
];

// ------------------------------------------------------------- multiplication
const mul = (a, b, hints = 3) => num(`${a} × ${b} = ?`, a * b, [`Think of ${a} groups with ${b} in each.`, `Add ${b} again and again, ${a} times.`, Array(a).fill(b).join(' + ')].slice(0, hints), `${a} groups of ${b}: ${Array(a).fill(b).join(' + ')} = ${a * b}.`);
const multiplication = [
  lesson('multiplication-idea', 'idea', 'mul.meaning', 'What × means', 'Read × as "groups of".', [
    say('3 × 5 means 3 groups of 5. Every group has the same number in it.'),
    see('Here are 3 groups with 5 dots in each group.', groups(3, 5)),
    say('We can add: 5 + 5 + 5 = 15. Multiplying is a quick way to say the same thing.'),
    pick('What does 4 × 6 mean?', '4 groups of 6', ['4 and 6 more', '46'], 0, ['Read × as "groups of".'], '4 × 6 means 4 groups with 6 in each group.'),
    num('5 + 5 + 5 + 5 is how many groups of 5?', 4, ['Count how many fives you see.'], 'There are four fives, so it is 4 groups of 5, or 4 × 5.'),
  ]),
  lesson('groups-to-array-to-equation', 'see_it', 'mul.meaning', 'Groups, then rows, then ×', 'Tell the number of groups from the number in each group.', [
    see('Start with real things. Put out 2 plates with 5 laddoos on each plate. 2 is the number of groups. 5 is how many in each group.', groups(2, 5)),
    see('Now put them in rows. Each plate becomes one row: 2 rows with 5 in each row.', array(2, 5)),
    see('Now write it. The first number is how many groups. The second number is how many in each.', equation('2 × 5 = 10')),
    see('This one is 5 groups of 2. It looks different, but the total is also 10.', groups(5, 2)),
    num('There are 3 bags with 7 marbles in each. How many groups are there?', 3, ['What are the groups here: the bags or the marbles?', 'The bags are the groups.'], 'There are 3 bags, so there are 3 groups.'),
    num('There are 3 bags with 7 marbles in each. How many are in each group?', 7, ['Look inside one bag.'], 'Each bag has 7 marbles, so there are 7 in each group.'),
    pick('Which one shows 3 bags with 7 in each?', '3 × 7', ['3 + 7', '3 × 3'], 2, ['First the number of groups, then how many in each.'], '3 groups of 7 is 3 × 7.'),
  ]),
  lesson('multiplication-worked', 'worked', 'mul.compute', 'Multiply step by step', 'Turn × into equal groups and count.', [
    example('4 × 7 = ?', ['4 × 7 means 4 groups of 7.', '7 + 7 = 14, then 14 + 7 = 21, then 21 + 7 = 28.', 'So 4 × 7 = 28.'], 28),
    say('Say the groups, add them one by one, write the total.'),
    mul(3, 9), mul(5, 7),
  ]),
  lesson('multiplication-less-help', 'less_help', 'mul.compute', 'Multiply with fewer hints', 'Do it on your own, a little more each time.', [
    say('Try each one by yourself first. There are fewer hints as you go. It is fine to get one wrong.'),
    mul(2, 9, 2), mul(4, 9, 1), mul(6, 9, 0),
  ]),
  lesson('multiplication-use', 'use_it', 'mul.use', 'Multiplication in real life', 'Spot equal groups in a story.', [
    say('If every group has the same number, you can multiply.'),
    example('An auto has 3 wheels. How many wheels do 6 autos have?', ['There are 6 groups, one for each auto.', 'Each group has 3 wheels.', '6 × 3 = 18'], 18),
    num('A spider has 8 legs. How many legs do 4 spiders have?', 32, ['What are the groups, and how many are in each?', 'You need 4 × 8.', '8 + 8 + 8 + 8'], '4 groups of 8 is 4 × 8 = 32.'),
    num('A garden has 5 rows with 9 plants in each row. How many plants are there?', 45, ['Each row is one group.', 'You need 5 × 9.'], '5 groups of 9 is 5 × 9 = 45.'),
  ]),
];

// ------------------------------------------------------------------- division
const over = (n, by) => `${Math.floor(n / by)} remainder ${n % by}`;
const div = (n, by, hints = 3) => ask('remainder', `Share ${n} equally among ${by}. How many each, and how many are left over?`, over(n, by),
  [`Give one to each of the ${by}, then again, until you cannot.`, `Which number in the ${by} times table is just below ${n}, or equal to it?`, `${by} × ${Math.floor(n / by)} = ${by * Math.floor(n / by)}. How many are left?`].slice(0, hints),
  `${by} × ${Math.floor(n / by)} = ${by * Math.floor(n / by)}, and ${n} take away ${by * Math.floor(n / by)} is ${n % by}. So each gets ${Math.floor(n / by)} and ${n % by} ${n % by === 1 ? 'is' : 'are'} left over.`);
const division = [
  lesson('division-idea', 'idea', 'div.meaning', 'What sharing equally means', 'Know that every share is the same size.', [
    say('Dividing is sharing so that everyone gets the same. If some cannot be shared fairly, they are left over.'),
    see('11 sweets shared among 3 children: each child gets 3, and 2 are left over.', groups(3, 3, 2)),
    say('We write it as 3 remainder 2. "Remainder" means what is left over.'),
    pick('Three friends share 12 grapes equally. Which is fair?', '4, 4 and 4', ['6, 3 and 3', '5, 4 and 3'], 1, ['Equal means each friend has the same number.'], 'Everyone gets the same: 4, 4 and 4.'),
    num('11 sweets are shared among 3 children, 3 each. How many are left over?', 2, ['How many sweets were given out?', '3 children with 3 each is 9.'], '3 × 3 = 9 were given out, and 11 take away 9 is 2.'),
  ]),
  lesson('share-one-by-one', 'see_it', 'div.meaning', 'Share one by one', 'Share real things fairly and see what is left.', [
    see('Take 13 buttons and 4 cups. Put one button in each cup. Then go round again.', groups(4, 1, 9)),
    see('Go round until you cannot give one to every cup. Each cup has 3. One button is left.', groups(4, 3, 1)),
    say('We stop there. Giving the last button to one cup would not be fair.'),
    see('Now write it.', equation('13 ÷ 4 = 3 remainder 1')),
    num('Share 10 buttons into 4 cups, one by one. How many buttons are in each cup?', 2, ['Give one to each cup. That uses 4 buttons.', 'Go round again. That uses 8 buttons.', 'Can you go round once more?'], 'Two rounds use 8 buttons, so each cup has 2.'),
    num('Share 10 buttons into 4 cups. How many buttons are left over?', 2, ['Two rounds use 8 buttons.'], '10 take away 8 is 2. Two buttons are left over.'),
  ]),
  lesson('division-worked', 'worked', 'div.compute', 'Divide step by step', 'Use times tables to share quickly.', [
    example('Share 23 equally among 5.', ['Look in the 5 times table: 5, 10, 15, 20, 25.', '20 is the biggest one that fits. 5 × 4 = 20, so each gets 4.', '23 take away 20 is 3, so 3 are left over.'], '4 remainder 3'),
    say('Find the biggest one that fits, then see what is left. What is left must be less than the number of shares.'),
    div(19, 4), div(26, 6),
  ]),
  lesson('division-less-help', 'less_help', 'div.compute', 'Divide with fewer hints', 'Do it on your own, a little more each time.', [
    say('Try each one by yourself first. There are fewer hints as you go. It is fine to get one wrong.'),
    div(22, 3, 2), div(31, 7, 1), div(29, 4, 0),
  ]),
  lesson('division-use', 'use_it', 'div.use', 'Division in real life', 'Decide what the leftover means in a story.', [
    say('In a story, think about what happens to the ones left over.'),
    example('14 children go by car. Each car takes 4 children. How many cars are needed?', ['4 × 3 = 12, so 3 cars take 12 children.', '2 children are left over. They need a car too.', 'So 4 cars are needed.'], 4),
    num('A baker has 27 buns and puts 6 in each box. How many full boxes are there?', 4, ['Count in sixes: 6, 12, 18, 24.', 'How many sixes fit into 27?'], '6 × 4 = 24, so 4 boxes are full and 3 buns are left over.'),
    num('17 children sit on benches. Each bench holds 5. How many benches are needed so that everyone sits?', 4, ['How many children sit on 3 benches?', '15 children sit. What about the other 2?'], '3 benches seat 15. The 2 left over need one more bench, so 4.'),
  ]),
];

// ------------------------------------------------------------------ fractions
const same = (n, d, k, hints = 3) => ask('fraction', `${n}/${d} = □/${d * k}. Write the whole fraction.`, `${n * k}/${d * k}`, [`How do we get from ${d} to ${d * k}?`, `We multiply by ${k}. Do the same to the top.`, `${n} × ${k} = ${n * k}`].slice(0, hints), `Multiply the top and the bottom by ${k}: ${n}/${d} = ${n * k}/${d * k}.`);
const fractions = [
  lesson('fractions-idea', 'idea', 'frac.meaning', 'What a fraction says', 'Know what the top and bottom numbers mean.', [
    say('A fraction is about equal parts of one whole. The bottom number says how many equal parts there are. The top number says how many we take.'),
    see('This bar has 5 equal parts and 2 are coloured. That is 2/5.', parts(5, 2)),
    say('If the parts are not the same size, we cannot use a fraction to name them.'),
    ask('fraction', 'A bar has 6 equal parts and 5 are coloured. What fraction is coloured?', '5/6', ['How many equal parts are there altogether? That goes at the bottom.', 'How many are coloured? That goes at the top.'], '5 of 6 equal parts is 5/6.'),
    pick('A roti is torn into 3 pieces of different sizes. Is one piece 1/3 of the roti?', 'No, the pieces are not equal', ['Yes, there are 3 pieces'], 1, ['What must be true about the parts?'], 'Thirds must be 3 equal parts. These are not equal.'),
  ]),
  lesson('fold-equal-parts', 'see_it', 'frac.meaning', 'Fold paper into equal parts', 'See that more parts means smaller parts.', [
    say('Take a strip of paper. Fold it in half and open it.'),
    see('Two equal parts. Each part is 1/2.', parts(2, 1)),
    see('Fold it in half again. Now there are four equal parts. Each part is 1/4, and it is smaller than 1/2.', parts(4, 1)),
    see('Colour 2 of the 4 parts. It is the same amount as 1/2.', parts(4, 2)),
    see('Now write it.', equation('1/2 = 2/4')),
    pick('Which piece is bigger?', '1/3 of a roti', ['1/6 of the same roti'], 0, ['Cut into 6, or cut into 3: which gives smaller pieces?'], 'Cutting into more pieces makes each piece smaller, so 1/3 is bigger than 1/6.'),
    ask('fraction', 'A strip has 1 coloured part and 4 parts that are not coloured. All parts are equal. What fraction is coloured?', '1/5', ['How many parts are there altogether? Count the coloured one too.', '1 and 4 make 5 parts.'], 'There are 5 equal parts altogether and 1 is coloured: 1/5.'),
  ]),
  lesson('fractions-worked', 'worked', 'frac.compute', 'Find equal fractions, step by step', 'Do the same thing to the top and the bottom.', [
    example('2/3 = □/12', ['3 × 4 = 12, so the bottom was multiplied by 4.', 'Do the same to the top: 2 × 4 = 8.', 'So 2/3 = 8/12.'], '8/12'),
    say('Whatever we multiply the bottom by, we multiply the top by the same number.'),
    same(3, 5, 2), same(1, 6, 3),
  ]),
  lesson('fractions-less-help', 'less_help', 'frac.compute', 'Fractions with fewer hints', 'Do it on your own, a little more each time.', [
    say('Try each one by yourself first. There are fewer hints as you go. It is fine to get one wrong.'),
    same(2, 5, 3, 2), same(3, 7, 2, 1), same(5, 6, 2, 0),
  ]),
  lesson('fractions-use', 'use_it', 'frac.use', 'Fractions in real life', 'Find a fraction of real things.', [
    say('To find a fraction of some things, share them into equal groups first.'),
    example('Anu has 15 stickers. She gives away 1/3 of them. How many does she give away?', ['Thirds: share 15 into 3 equal groups.', 'Each group has 5.', 'One group is 5 stickers.'], 5),
    num('There are 18 books. 1/6 of them are about animals. How many is that?', 3, ['How many equal groups do we need?', 'Share 18 into 6 equal groups.'], '18 shared into 6 equal groups is 3 in each, so 3 books.'),
    ask('fraction', 'A pizza is cut into 8 equal slices. Tara eats 3. What fraction is left?', '5/8', ['How many slices are left?', '5 slices are left, out of 8.'], '8 take away 3 is 5, so 5/8 is left.'),
  ]),
];

const all = {
  'math.place-value.three-digit': placeValue, 'math.addition.regrouping': addition, 'math.multiplication.equal-groups': multiplication,
  'math.division.equal-sharing': division, 'math.fractions.equal-parts': fractions,
};
const lessons = Object.entries(all).flatMap(([conceptId, list]) => list.map((l) => {
  let n = 0;
  return { ...l, version: 1, conceptId, provenance: SOURCE, steps: l.steps.map((s) => (s.type === 'practice' ? { id: `p${n += 1}`, ...s } : s)) };
}));

module.exports = { lessons, SOURCE };
