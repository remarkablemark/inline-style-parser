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
  it.each([';', '}'])('ignores "%s" inside a value comment', (delimiter) => {
    const style = `color: red /* a ${delimiter} b */; width: 1px;`;
    expect(removePosition(inlineStyleParser(style))).toEqual([
      { type: 'declaration', property: 'color', value: 'red' },
      { type: 'declaration', property: 'width', value: '1px' }
    ]);
  });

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
