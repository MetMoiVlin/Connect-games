import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js';
import { getAuth, onAuthStateChanged, sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, signOut } from 'https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js';
import { firebaseConfig } from './firebase-config.js';

const auth = getAuth(initializeApp(firebaseConfig));
const status = document.getElementById('firebase-status');
const form = document.getElementById('firebase-sign-in');
const emailInput = document.getElementById('firebase-email');
const signOutButton = document.getElementById('firebase-sign-out');
const key = 'connect-words-sign-in-email';

form.addEventListener('submit', async event => {
  event.preventDefault();
  const email = emailInput.value.trim();
  status.textContent = 'Sending your sign-in link…';
  try {
    await sendSignInLinkToEmail(auth, email, { url: location.origin + '/editor', handleCodeInApp: true });
    localStorage.setItem(key, email);
    status.textContent = 'Check your email for the sign-in link. Open it on this device.';
  } catch { status.textContent = 'Unable to send a sign-in link. Check the email and try again later.'; }
});
signOutButton.addEventListener('click', async () => { await signOut(auth); location.assign('/editor'); });

if (isSignInWithEmailLink(auth, location.href)) {
  const email = localStorage.getItem(key) || prompt('Enter the email address where you received the sign-in link:');
  if (email) {
    try {
      await signInWithEmailLink(auth, email, location.href);
      localStorage.removeItem(key);
      history.replaceState(null, '', '/editor');
      status.textContent = 'Signed in.';
    } catch { status.textContent = 'This sign-in link is invalid or expired. Request a new one.'; }
  }
}
await new Promise(resolve => { const unsubscribe = onAuthStateChanged(auth, () => { unsubscribe(); resolve(); }); });
form.hidden = Boolean(auth.currentUser);
signOutButton.hidden = !auth.currentUser;

const nativeFetch = window.fetch.bind(window);
window.fetch = async (resource, options = {}) => {
  const url = new URL(typeof resource === 'string' ? resource : resource.url, location.href);
  if (url.origin === location.origin && url.pathname.startsWith('/api/') && auth.currentUser) {
    const headers = new Headers(options.headers || (resource instanceof Request ? resource.headers : undefined));
    headers.set('Authorization', 'Bearer ' + await auth.currentUser.getIdToken());
    options = { ...options, headers };
  }
  return nativeFetch(resource, options);
};
