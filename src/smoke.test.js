// Test fumée du refactor reducer : monte l'App complète en jsdom.
// Mocks minimaux : Firebase (aucun réseau), PeerJS, confetti, fetch catalogue.
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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
  onDisconnect: () => ({ remove: () => Promise.resolve() }),
  runTransaction: () => Promise.resolve(),
}));
jest.mock('peerjs', () => ({
  __esModule: true,
  default: class Peer {
    on() {} connect() { return { on() {}, send() {}, close() {} }; }
    destroy() {} disconnect() {}
  },
}));
jest.mock('react-confetti', () => () => null);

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

const renderApp = () => render(
  <ChakraProvider>
    <App />
  </ChakraProvider>
);

const openMenu = async () => {
  const menu = screen.queryByRole('button', { name: /menu/i });
  if (menu) fireEvent.click(menu);
};

test('fumée : l’interface principale monte sans crash', async () => {
  renderApp();
  expect(await screen.findByText(/Paroldle/)).toBeInTheDocument();
  // Champ de guess + bouton d'essai présents
  expect(screen.getByLabelText(/deviner|guess/i)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /essai|try/i })).toBeInTheDocument();
  await openMenu();
  expect(await screen.findByRole('tab', { name: /daily/i })).toBeInTheDocument();
});

test('fumée : saisie et soumission d’un mot', async () => {
  renderApp();
  const input = await screen.findByLabelText(/deviner|guess/i);
  // Attendre le chargement de la chanson (fetch mocké)
  // Catalogue mis en cache entre tests : attendre le rendu des paroles masquées
  await waitFor(() => expect(document.body.textContent).toMatch(/Syntaxique|Syntactic/));
  await new Promise(r=>setTimeout(r,300));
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
  renderApp();
  await openMenu();
  const quizButton = await screen.findByRole('button', { name: /quiz du jour|today's quiz/i });
  expect(quizButton).toBeDisabled();
});

test('fumée : bascule en mode classique', async () => {
  renderApp();
  await openMenu();
  const classicTab = await screen.findByRole('tab', { name: /classique|classic/i });
  fireEvent.click(classicTab);
  await waitFor(() => expect(classicTab).toHaveAttribute('aria-selected', 'true'));
  // L'interface répond toujours après bascule
  expect(screen.getByLabelText(/deviner|guess/i)).toBeInTheDocument();
});
