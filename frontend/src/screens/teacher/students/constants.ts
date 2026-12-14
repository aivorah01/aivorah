// A student counts as "inactive" only if they have ALREADY engaged at least
// once (a real last-active date) and haven't returned in 3+ days. A freshly
// added student who has never logged in is NOT inactive — otherwise every new
// student shows up under Inactive the moment the teacher adds them. Never-active
// students that linger are surfaced via "Needs Attention" instead (after its own
// grace window), so the two buckets don't both fire on brand-new accounts.
export const INACTIVE_DAYS = 3;

export const STUDENT_FILTERS = ['All', 'Needs Attention', 'Active Today', 'Inactive', 'Streak Risk', 'Top Performers'];

// Enchanting Forest palette — matches app theme
export const AVATAR_GRADIENTS: [string, string][] = [
  ['#5F8A86', '#7AADA8'],   // slate teal → mint
  ['#5A8A70', '#7AADA8'],   // forest green → mint
  ['#B8797E', '#C4836A'],   // rose → peach
  ['#0E6E86', '#0E6E86'],   // gold → khaki
  ['#5F8A86', '#5A8A70'],   // teal → green
  ['#C4836A', '#B8797E'],   // peach → rose
];

export const IB_PROGRAMS = ['IB PYP', 'IB MYP', 'IB DP'];
