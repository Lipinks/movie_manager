// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom';
import { act } from '@testing-library/react';
import { TextEncoder, TextDecoder } from 'util';
import { clearFeedback } from './components/common/feedback';

// React Router 7 needs TextEncoder/TextDecoder, which the jsdom bundled with
// react-scripts 5 doesn't provide.
if (typeof global.TextEncoder === 'undefined') global.TextEncoder = TextEncoder;
if (typeof global.TextDecoder === 'undefined') global.TextDecoder = TextDecoder;

// jsdom has no layout to scroll; without this it only logs an error.
window.scrollTo = () => {};
// Nor a box for alert(), which a message falls back to on a page rendered alone.
window.alert = () => {};

// A message stays for seconds, longer than a test: none is left for the next.
afterEach(() => act(() => clearFeedback()));
