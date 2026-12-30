// A stored hint counts pages from the start of the chapter's own file ("page 8"), while the printed book has another
// number on that page (53). Say which one it is, so the student does not open the wrong page.
export const hintText = (hint: unknown) => String(hint ?? '')
  .replace(/\b(page \d+)(?: (?:of|in) (?:your|the) (?:text)?book)?\b(?! of this chapter)/gi, '$1 of this chapter');
