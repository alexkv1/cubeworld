// Coloured chat: a backtick and a digit change the colour, `0 goes back.
// "`4Hello `2world" -> [['#ff7b7b', 'Hello '], ['#7cfc6b', 'world']]
//                          0     1 sky      2 green    3 blue     4 red      5 purple   6 brown    7 grey     8 orange   9 yellow
export const CHAT_COLORS = [null, '#a8ecff', '#7cfc6b', '#6fb8ff', '#ff7b7b', '#d59aff', '#d9a36a', '#b8c4d0', '#ffb04a', '#ffe36b'];
export function parseColors(text) {
  const out = []; let color = null;
  for (const [i, part] of String(text).split(/`(?=\d)/).entries()) {
    const s = i ? part.slice(1) : part; if (i) color = CHAT_COLORS[+part[0]];
    if (s) out.push([color, s]);
  }
  return out;
}
export const stripColors = (text) => String(text).replace(/`\d/g, '');
