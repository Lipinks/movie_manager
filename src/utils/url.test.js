import { toHttpUrl } from './url';

describe('toHttpUrl', () => {
  it.each([
    ['https://example.test/watch/1', 'https://example.test/watch/1'],
    ['  HTTP://Example.test/a b  ', 'HTTP://Example.test/a b'],
    ['www.example.test/watch/1', 'https://www.example.test/watch/1'],
    ['example.test', 'https://example.test/'],
  ])('makes a web address of %j', (typed, address) => {
    expect(toHttpUrl(typed)).toBe(address);
  });

  it.each(['', '   ', undefined, ['javascript', 'alert(1)'].join(':'), 'data:text/html,<p>hi</p>', 'not a link', 'https://'])(
    'gives nothing for %j',
    (typed) => {
      expect(toHttpUrl(typed)).toBe('');
    }
  );
});
