export function number(prompt, numerator, hints, retry, unit = '', denominator = 1, traps = []) {
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) || denominator < 1) {
    throw new RangeError('题目生成失败，请换一题。');
  }
  return { prompt, numerator, denominator, unit, hints, retry, traps };
}

// Option 0 is the editorial key, never its fixed position on screen.
export function select(seed, prompt, options, hints, retry) {
  const permutations = [[2,1,0], [1,0,2], [0,2,1], [0,1,2], [2,0,1], [1,2,0]];
  const position = [...prompt].reduce((x, c) => (x * 10 + c.codePointAt(0)) % 1009, seed);
  const order = permutations[position % 6];
  const choices = order.map(i => options[i]);
  if (new Set(choices).size !== 3 || choices.some(v => !v)) throw new Error('选项需要复核。');
  const line = choices.map((word, i) => 'ABC'[i] + '. ' + word).join('　');
  return { prompt: prompt + '\n' + line, choices, correctIndex: order.indexOf(0), hints, retry };
}
