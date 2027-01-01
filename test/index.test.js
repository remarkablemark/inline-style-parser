const cssParse = require('css/lib/parse');
const inlineStyleParser = require('..');
const { cases, errors, snapshots } = require('./data');

/**
 * @param {string} inlineStyle
 * @return {Array}
 */
function getDeclarations(inlineStyle) {
  const {
    stylesheet: { rules }
  } = cssParse(`a{${inlineStyle}}`);
  return rules[0].declarations;
}

/**
 * @param {Object[]} declarations
 * @return {Object[]}
 */
function removePosition(declarations) {
  return declarations.map(({ type, property, value }) => ({
    type,
    property,
    value
  }));
}

// compare output with `css.parse` declarations
describe('when compared to `css.parse`', () => {
  it.each(cases)('parses "%s"', (style) => {
    expect(removePosition(inlineStyleParser(style))).toEqual(
      removePosition(getDeclarations(style))
    );
  });
});

describe('declaration values with comment markers', () => {
  it.each([
    ['content: "Build /* beta */";', '"Build /* beta */"'],
    ["content: 'Build /* beta */' /* handover */;", "'Build /* beta */'"],
    [
      'content: "Build \\"ready\\" /* beta */" /* handover */;',
      '"Build \\"ready\\" /* beta */"'
    ],
    [
      'background-image: url("icons/*draft*/tick.svg");',
      'url("icons/*draft*/tick.svg")'
    ],
    // Unterminated quote: the final `"keep"` is followed by an unclosed `"`,
    // which now extends to the declaration end. A quote that never closes is
    // read as running to the `;`/`}` delimiter (or end of input); this is the
    // visible trade-off of making the value regex linear (see VALUE_REGEX).
    ['--label: \\" /* handover */ "keep";', '\\"  "keep";']
  ])('parses "%s"', (style, value) => {
    expect(inlineStyleParser(style)[0].value).toBe(value);
  });
});

describe('does not blow up on an unterminated quoted value', () => {
  // Regression for the quadratic VALUE_REGEX: a value that opens a quote and
  // never closes it used to be parsed in time proportional to the square of
  // its length (a ~256 KB value blocked the event loop for ~18 s). It must now
  // parse in roughly linear time.
  it.each([
    ['single quote', 'a:' + "'\\".repeat(200000)],
    ['double quote', 'a:' + '"\\'.repeat(200000)]
  ])('parses a 400 KB %s value quickly', (_name, style) => {
    const start = process.hrtime.bigint();
    inlineStyleParser(style);
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    expect(ms).toBeLessThan(1000);
  });
});

describe('unterminated comments', () => {
  // Regression for the quadratic COMMENT_REGEX and VALUE_COMMENT_REGEX: every
  // unclosed `/*` used to rescan the rest of the string.
  const inputs = [
    ['value', (count) => 'a:' + '/*a'.repeat(count)],
    ['property', (count) => 'a' + '/*a'.repeat(count) + ':b']
  ];

  /**
   * Fastest of several runs, to filter out GC and scheduler noise.
   *
   * @param {string} style
   * @return {number} - Milliseconds.
   */
  function measure(style) {
    let fastest = Infinity;
    for (let run = 0; run < 5; run++) {
      const start = process.hrtime.bigint();
      inlineStyleParser(style);
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      fastest = Math.min(fastest, ms);
    }
    return fastest;
  }

  it.each(inputs)('parses %s in linear time', (_name, getStyle) => {
    const count = 2000;
    const scale = 16;
    measure(getStyle(count)); // warm up

    const small = measure(getStyle(count));
    const large = measure(getStyle(count * scale));

    // 16x the input takes about 16x the time when linear and about 256x when
    // quadratic, so 64x separates the two with a 4x margin on each side. The
    // floor keeps timer noise on the small input from skewing the ratio.
    expect(large / Math.max(small, 0.1)).toBeLessThan(scale * 4);
  });

  it('keeps an unterminated comment in the property', () => {
    expect(inlineStyleParser('a/*b*/c/*d:e')[0].property).toBe('ac/*d');
  });
});

// match snapshots
describe('inline-style-parser', () => {
  it.each(snapshots)('%s', (_name, style) => {
    expect(inlineStyleParser(style)).toMatchSnapshot();
  });
});

// errors
describe('error', () => {
  it.each(errors)('throws when argument is `%s`', (value, message) => {
    expect(() => inlineStyleParser(value)).toThrow(message);
  });
});

describe('options', () => {
  describe.each`
    style  | options             | expected
    ${':'} | ${undefined}        | ${[]}
    ${'a'} | ${{ silent: true }} | ${[]}
    ${''}  | ${{ source: 'a' }}  | ${[]}
  `(
    'when style="$style" and options=`$options`',
    ({ style, options, expected }) => {
      it(`returns expected output \`${JSON.stringify(expected)}\``, () => {
        expect(inlineStyleParser(style, options)).toEqual(expected);
      });
    }
  );

  describe('source', () => {
    it('parses declaration', () => {
      expect(
        inlineStyleParser('a:b', { source: 'file.css' })
      ).toMatchSnapshot();
    });
  });
});
