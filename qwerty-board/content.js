/* CONTENT: what is written on the keys. Same places in both views, so the board never changes shape. */
const chars = rows => rows.flatMap(r => [...r]);
const NUM = '1234567890';

/* ! , . ? keep their places when the faces change */
const LETTERS = ['QWERTYUIOP', 'ASDFGHJKL!', 'ZXCVBNM,.?'];
const SYMBOLS = ['\'":;-()/&@', '+=%$#*_<>!', '♥☺☹♪€£°,.?'];
const SYMBOLS_WITH_NUMBERS = [NUM, '\'":;-()&@!', '♥☺☹+=%$,.?'];   // used when the number row is hidden

export function faces(view, numbers) {
  const abc = view === 'letters';
  const rows = abc ? LETTERS : numbers ? SYMBOLS : SYMBOLS_WITH_NUMBERS;
  const plain = chars(numbers ? [NUM, ...rows] : rows).map(c => ({label: c, type: c.toLowerCase()}));
  return [...plain, {label: 'Clear', act: 'clear'},
    {label: abc ? '#+=' : 'ABC', act: 'view'}, {label: 'Space', type: ' '}, {label: 'Delete', act: 'delete'}, {label: 'Enter', act: 'enter'}, {label: 'Speak', act: 'speak'}];
}

/* how a single key is said, when "Speak each letter" is on */
export const SAID = {'!': 'exclamation mark', ',': 'comma', '.': 'period', '?': 'question mark', "'": 'apostrophe', '"': 'quotation mark', ':': 'colon', ';': 'semicolon', '-': 'dash', '(': 'open bracket', ')': 'close bracket', '/': 'slash', '&': 'and', '@': 'at', '+': 'plus', '=': 'equals', '%': 'percent', '$': 'dollar', '#': 'hash', '*': 'asterisk', '_': 'underscore', '<': 'less than', '>': 'greater than', '♥': 'heart', '☺': 'smile', '☹': 'sad face', '♪': 'music', '€': 'euro', '£': 'pound', '°': 'degrees'};

/* the few signs a voice cannot read, as words */
export const readable = s => s.replace(/[♥☺☹♪°_<>*#]/g, c => ` ${SAID[c]} `).replace(/\s+/g, ' ').trim();
