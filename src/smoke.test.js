// Test fumée du refactor reducer : monte l'App complète en jsdom.
// Mocks minimaux : Firebase (aucun réseau), PeerJS, confetti, fetch catalogue.
import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { ChakraProvider } from '@chakra-ui/react';
import './i18n';
import App from './components/App';

jest.mock('./firebase', () => ({ database: {} }));
jest.mock('firebase/database', () => ({
  ref: () => ({}),
  set: () => Promise.resolve(),
  get: () => Promise.resolve({ val: () => null, exists: () => false }),
  update: () => Promise.resolve(),
  remove: () => Promise.resolve(),
  onValue: () => () => {},
  onChildAdded: () => () => {},
  onChildChanged: () => () => {},
  onChildRemoved: () => () => {},
  onDisconnect: () => ({ remove: () => Promise.resolve(), cancel: () => Promise.resolve() }),
  runTransaction: () => Promise.resolve({ committed: false }),
}));
jest.mock('peerjs', () => ({
  __esModule: true,
  default: class Peer {
    on() {} connect() { return { on() {}, send() {}, close() {} }; }
    destroy() {} disconnect() {}
  },
}));
jest.mock('react-confetti', () => () => null);

// Montage de l'app complète en jsdom : plusieurs secondes par test.
jest.setTimeout(30000);

// `act` de react-dom/test-utils est déprécié depuis React 18.3 et la version
// installée de Testing Library l'appelle encore en interne : avertissement
// de dépendance filtré (rien à corriger côté application).
const originalError = console.error;
beforeAll(() => {
  jest.spyOn(console, 'error').mockImplementation((message, ...rest) => {
    if (typeof message === 'string' && message.includes('ReactDOMTestUtils.act')) return;
    originalError(message, ...rest);
  });
});
afterAll(() => console.error.mockRestore());

const SONG = {
  author: 'Taylor Swift', title: 'Shake It Off', year: 2014, style: 'Pop', lang: 'english',
  lyrics: 'I stay out too late\nGot nothing in my brain\nshake shake shake',
};

beforeAll(() => {
  window.matchMedia = window.matchMedia || ((query) => ({
    matches: /min-width/.test(query), media: query, onchange: null,
    addListener: jest.fn(), removeListener: jest.fn(),
    addEventListener: jest.fn(), removeEventListener: jest.fn(), dispatchEvent: jest.fn(),
  }));
  Element.prototype.scrollIntoView = jest.fn();
  global.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  global.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  global.fetch = jest.fn(() => Promise.resolve({
    ok: true, status: 200,
    json: () => Promise.resolve({ 351: SONG }),
  }));
});

beforeEach(() => {
  global.fetch = jest.fn(() => Promise.resolve({
    ok: true, status: 200,
    json: () => Promise.resolve({ 351: SONG }),
  }));
  localStorage.clear();
  const today = new Date().toISOString().split('T')[0];
  localStorage.setItem(`paroldle_daily_index_${today}`, '351');
  localStorage.setItem('paroldle_language', 'fr');
});

// Monte l'app puis attend que les chargements asynchrones (chanson,
// catalogue, dictionnaires) soient appliqués dans act : pas de mise à jour
// d'état hors act pendant les interactions du test.
const renderApp = async () => {
  const utils = render(
    <ChakraProvider>
      <App />
    </ChakraProvider>
  );
  await waitFor(() => expect(document.body.textContent).toMatch(/Syntaxique|Syntactic/));
  await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
  return utils;
};

const openMenu = async () => {
  const menu = screen.queryByRole('button', { name: /menu/i });
  if (menu) await act(async () => { fireEvent.click(menu); });
};

test('fumée : l’interface principale monte sans crash', async () => {
  await renderApp();
  expect(await screen.findByText(/Paroldle/)).toBeInTheDocument();
  // Champ de guess + bouton d'essai présents
  expect(screen.getByLabelText(/deviner|guess/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /essai|try/i })).toBeInTheDocument();
  await openMenu();
  expect(await screen.findByRole('tab', { name: /daily/i })).toBeInTheDocument();
});

test('fumée : saisie et soumission d’un mot', async () => {
  await renderApp();
  const input = await screen.findByLabelText(/deviner|guess/i);
  fireEvent.change(input, { target: { value: 'shake' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  // Le champ se vide après soumission et l'état réagit (feedback ou mot affiché)
  await waitFor(() => expect(input.value).toBe(''));
  await waitFor(() => {
    const reacted = document.body.textContent.includes('🟩')
      || document.body.textContent.toLowerCase().includes('shake');
    expect(reacted).toBe(true);
  });
});

test('fumée : quiz du jour désactivé tant que la chanson n’est pas trouvée', async () => {
  await renderApp();
  await openMenu();
  const quizButton = await screen.findByRole('button', { name: /quiz du jour|today's quiz/i });
  expect(quizButton).toBeDisabled();
});

test('fumée : bascule en mode classique', async () => {
  await renderApp();
  await openMenu();
  const classicTab = await screen.findByRole('tab', { name: /classique|classic/i });
  await act(async () => { fireEvent.click(classicTab); });
  await waitFor(() => expect(classicTab).toHaveAttribute('aria-selected', 'true'));
  // L'interface répond toujours après bascule
  expect(screen.getByLabelText(/deviner|guess/i)).toBeInTheDocument();
});
