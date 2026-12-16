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
    ['--label: \\" /* handover */ "keep";', '\\"  "keep"']
  ])('parses "%s"', (style, value) => {
    expect(inlineStyleParser(style)[0].value).toBe(value);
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
