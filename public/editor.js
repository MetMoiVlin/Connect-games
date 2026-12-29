import { computerWords } from './words.mjs';
import { loadEdits } from './library.mjs';
try { await import('./firebase-auth.js'); } catch {
  document.getElementById('firebase-status').textContent = 'Sign-in is unavailable while offline.';
  document.getElementById('firebase-sign-in').hidden = true;
}

const get = id => document.getElementById(id);
const familiar = new Set(computerWords);
const PAGE_SIZE = 50;
let baseEntries = [];
let dictionaryWords = [];
let generalWords = new Set();
let capitalWords = new Set();
let entries = [];
let settings = new Map();
let recordsByWord = new Map();
let matchingWords = [];
let currentPage = 0;
let selectedWord = '';
let selectedBotAllowed = false;
let canEdit = false;

function recordKey(row) {
  return [row.word.toLowerCase(), row.topic || '', row.part_of_speech || ''].join('|');
}

function updateRecords(library) {
  entries = library.entries;
  settings = new Map(library.settings.map(row => [row.word, row]));
  const overrides = new Set(entries.map(recordKey));
  const combined = [...baseEntries.filter(row => !overrides.has(recordKey(row))), ...entries];
  recordsByWord = new Map();
  for (const row of combined) {
    const word = row.word.toLowerCase();
    if (word.length < 2 || word.length > 48 || !/^[a-z]+(?:[ -][a-z]+)*$/.test(word)) continue;
    if (!recordsByWord.has(word)) recordsByWord.set(word, []);
    recordsByWord.get(word).push(row);
  }
  const words = new Set([...dictionaryWords, ...capitalWords, ...recordsByWord.keys(), ...settings.keys()]);
  matchingWords = [...words].sort();
  const topicNames = new Set(combined.map(row => row.topic).filter(Boolean));
  const list = get('topic-options');
  list.replaceChildren(...[...topicNames].sort().map(topic => new Option(topic)));
  const filter = get('filter-topic');
  const previous = filter.value;
  filter.replaceChildren(new Option('All topics', ''), new Option('No topic', 'none'), new Option('Capital cities', 'capitals'),
    ...[...topicNames].sort().map(topic => new Option(topic, 'topic:' + topic)));
  filter.value = [...filter.options].some(option => option.value === previous) ? previous : '';
  const choices = get('additional-topics');
  choices.replaceChildren(...[...topicNames].sort().map(topic => {
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = topic;
    label.append(checkbox, document.createTextNode(' ' + topic));
    return label;
  }));
}

function filteredWords() {
  const term = get('search').value.trim().toLowerCase();
  const topic = get('filter-topic').value;
  const level = get('filter-level').value;
  if (!term && !topic && !level) return matchingWords;
  return matchingWords.filter(word => {
    if (term && !word.includes(term)) return false;
    const records = recordsByWord.get(word) || [];
    const capital = capitalWords.has(word);
    if (topic === 'capitals') return capital && (!level || level === 'unknown');
    if (topic === 'none') {
      if (capital || records.some(record => record.topic)) return false;
      return !level || (level === 'unknown' && !records.length) ||
        records.some(record => level === 'unknown' ? !record.level : record.level === level);
    }
    const matching = topic.startsWith('topic:')
      ? records.filter(record => record.topic === topic.slice(6))
      : records;
    if (topic && !matching.length) return false;
    if (!level) return true;
    if (!topic && level === 'unknown' && (capital || !matching.length)) return true;
    return matching.some(record => level === 'unknown' ? !record.level : record.level === level);
  });
}

function computerLabel(word) {
  const setting = settings.get(word);
  if (setting?.bot_preference === 'allow') return 'Allowed';
  if (setting?.bot_preference === 'block') return 'Blocked';
  if (entries.some(row => row.word === word)) return 'Depends on filters';
  if (familiar.has(word)) return 'Familiar';
  if (capitalWords.has(word)) return 'Capitals topic';
  return 'Not selected';
}

function renderList() {
  const words = filteredWords();
  const pages = Math.max(1, Math.ceil(words.length / PAGE_SIZE));
  currentPage = Math.min(currentPage, pages - 1);
  get('count').textContent = `${words.length.toLocaleString()} words`;
  get('page').textContent = `Page ${currentPage + 1} of ${pages}`;
  get('previous').disabled = currentPage === 0;
  get('next').disabled = currentPage + 1 >= pages;
  const rows = words.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map(word => {
    const row = document.createElement('tr');
    const wordCell = document.createElement('td');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'word-button';
    button.textContent = word;
    button.addEventListener('click', () => selectWord(word));
    wordCell.append(button);
    const records = recordsByWord.get(word) || [];
    const levelOrder = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
    const levels = [...new Set(records.map(record => record.level).filter(level => levelOrder.includes(level)))];
    levels.sort((a, b) => levelOrder.indexOf(a) - levelOrder.indexOf(b));
    if (records.some(record => !levelOrder.includes(record.level))) levels.push('Unknown');
    const levelCell = document.createElement('td');
    levelCell.textContent = levels.length ? levels.join(', ') : 'Unknown';
    const topics = new Set(records.map(record => record.topic).filter(Boolean));
    if (capitalWords.has(word)) topics.add('Capital cities');
    const topicCell = document.createElement('td');
    topicCell.textContent = topics.size ? [...topics].sort().join(', ') : 'None';
    const playerCell = document.createElement('td');
    playerCell.textContent = settings.get(word)?.allowed === 0 ? 'Blocked' :
      generalWords.has(word) || entries.some(entry => entry.word === word) || settings.get(word)?.allowed === 1
        ? 'Allowed' : capitalWords.has(word) ? 'Capitals topic' : 'Selected filters';
    const botCell = document.createElement('td');
    botCell.textContent = computerLabel(word);
    row.append(wordCell, levelCell, topicCell, playerCell, botCell);
    return row;
  });
  get('results').replaceChildren(...rows);
}

function fillRecord(row) {
  get('edit-topic').value = row?.topic || '';
  get('edit-part').value = row?.part_of_speech || '';
  get('edit-level').value = row?.level || '';
  get('edit-meaning').value = row?.meaning || '';
  selectedBotAllowed = row?.bot_allowed === undefined ? familiar.has(selectedWord) : Boolean(row.bot_allowed);
}

function selectWord(word) {
  selectedWord = word;
  get('edit-word').value = word;
  get('edit-allowed').checked = settings.get(word)?.allowed !== 0;
  get('edit-bot').value = settings.get(word)?.bot_preference || 'default';
  const records = recordsByWord.get(word) || [];
  const options = records.map((row, index) => new Option(
    [row.topic || 'General', row.part_of_speech, row.level || 'Unknown'].join(' · '), String(index)
  ));
  options.push(new Option('Add another topic or type', 'new'));
  get('edit-record').replaceChildren(...options);
  for (const checkbox of get('additional-topics').querySelectorAll('input')) checkbox.checked = false;
  fillRecord(records[0]);
  const remove = get('remove-word');
  remove.disabled = !word;
  remove.textContent = settings.get(word)?.allowed === 0 ? 'Restore to game' : 'Remove from game';
  get('editor-status').textContent = '';
  if (canEdit) get('edit-word').focus();
}

get('edit-record').addEventListener('change', event => {
  const index = event.target.value;
  fillRecord(index === 'new' ? null : (recordsByWord.get(selectedWord) || [])[Number(index)]);
});
get('search').addEventListener('input', () => { currentPage = 0; renderList(); });
for (const id of ['filter-topic', 'filter-level']) {
  get(id).addEventListener('change', () => { currentPage = 0; renderList(); });
}
get('edit-word').addEventListener('input', () => {
  get('remove-word').disabled = !selectedWord || get('edit-word').value.trim().toLowerCase() !== selectedWord;
});
get('previous').addEventListener('click', () => { currentPage--; renderList(); });
get('next').addEventListener('click', () => { currentPage++; renderList(); });
get('new-word').addEventListener('click', () => selectWord(''));

get('editor-form').addEventListener('submit', async event => {
  event.preventDefault();
  const word = get('edit-word').value.trim().toLowerCase();
  const part = get('edit-part').value;
  const botPreference = get('edit-bot').value;
  const payload = {
    word, topic: get('edit-topic').value, part_of_speech: part,
    level: get('edit-level').value, meaning: get('edit-meaning').value,
    bot_allowed: selectedBotAllowed,
    additional_topics: [...get('additional-topics').querySelectorAll('input:checked')]
      .map(input => input.value)
      .filter(topic => !(recordsByWord.get(word) || []).some(row => row.topic === topic && row.part_of_speech === part)),
    settings: { allowed: get('edit-allowed').checked, bot_preference: botPreference },
  };
  const status = get('editor-status');
  if (!part && (payload.topic.trim() || payload.level || payload.meaning.trim() || payload.additional_topics.length)) {
    status.textContent = 'Choose a word type to save a topic, level or meaning.';
    return;
  }
  const button = event.submitter;
  let saved = false;
  button.disabled = true;
  status.textContent = 'Saving…';
  try {
    const response = await fetch('./api/library', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not save.');
    saved = true;
    const library = await loadEdits({ requireOnline: true });
    updateRecords(library);
    renderList();
    selectWord(word);
    status.textContent = 'Saved. The game will use this change when it next opens online.';
  } catch (error) {
    status.textContent = saved ? 'Saved, but the list could not refresh. Reload when online.' :
      'Could not save. Check your connection and try again.';
  } finally { button.disabled = false; }
});

get('remove-word').addEventListener('click', async event => {
  if (!selectedWord || get('edit-word').value.trim().toLowerCase() !== selectedWord) return;
  const word = selectedWord;
  const allowed = settings.get(word)?.allowed === 0;
  const status = get('editor-status');
  const button = event.currentTarget;
  button.disabled = true;
  status.textContent = allowed ? 'Restoring…' : 'Removing…';
  let saved = false;
  try {
    const response = await fetch('./api/library', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ word, part_of_speech: '', settings: {
        allowed, bot_preference: settings.get(word)?.bot_preference || 'default',
      } }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not save.');
    saved = true;
    updateRecords(await loadEdits({ requireOnline: true }));
    renderList();
    selectWord(word);
    status.textContent = allowed ? 'Restored. The game will use this change when it next opens online.' :
      'Removed from the game. You can restore it here at any time.';
  } catch {
    status.textContent = saved ? 'Saved, but the list could not refresh. Reload when online.' :
      'Could not save. Check your connection and try again.';
  } finally {
    button.disabled = !selectedWord || get('edit-word').value.trim().toLowerCase() !== selectedWord;
  }
});

async function loadEditorAccounts() {
  const response = await fetch('./api/editors', { cache: 'no-store' });
  if (!response.ok) throw new Error('Could not load editor accounts.');
  const { editors } = await response.json();
  get('editor-accounts').replaceChildren(...editors.map(email => {
    const item = document.createElement('li');
    const label = document.createElement('span'); label.textContent = email + ' ';
    const button = document.createElement('button'); button.type = 'button'; button.className = 'quiet'; button.textContent = 'Remove';
    button.setAttribute('aria-label', 'Remove editor ' + email);
    button.addEventListener('click', () => changeEditor(email, false));
    item.append(label, button); return item;
  }));
}
async function changeEditor(email, enabled) {
  const status = get('editor-accounts-status'); status.textContent = 'Saving…';
  try {
    const response = await fetch('./api/editors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, enabled }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Could not save.');
    await loadEditorAccounts(); status.textContent = enabled ? 'Editor added.' : 'Editor removed.';
    if (enabled) get('editor-email').value = '';
  } catch (error) { status.textContent = error.message || 'Could not save. Try again online.'; }
}
get('editor-accounts-form').addEventListener('submit', event => { event.preventDefault(); changeEditor(get('editor-email').value, true); });

try {
  const [general, topics, words, countries, library] = await Promise.all([
    ...['cefr-j.json', 'vocabulary.json', 'dictionary.txt', 'countries.json'].map(async file => {
      const response = await fetch('./' + file);
      if (!response.ok) throw new Error('Could not load the dictionary.');
      return file.endsWith('.json') ? response.json() : response.text();
    }),
    loadEdits(),
  ]);
  baseEntries = [...general, ...topics.data].filter(row => ['noun', 'verb', 'adjective'].includes(row.part_of_speech));
  dictionaryWords = words.toLowerCase().split(/\s+/).filter(word => /^[a-z]{2,48}$/.test(word));
  generalWords = new Set(dictionaryWords);
  capitalWords = new Set(countries.flatMap(country => country.capital || []).map(name =>
    name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  ).filter(name => /^[a-z]+(?:[ -][a-z]+)*$/.test(name)));
  updateRecords(library);
  renderList();
  selectWord('');
} catch {
  get('count').textContent = 'Could not load the dictionary. Reconnect and reload the page.';
}

try {
  const response = await fetch('./api/editor-access', { cache: 'no-store' });
  if (!response.ok) throw new Error('Access check failed');
  const access = await response.json();
  canEdit = access.canEdit === true;
  get('editor-form').hidden = !canEdit;
  get('new-word').hidden = !canEdit;
  get('editor-management').hidden = access.canManageEditors !== true;
  if (access.canManageEditors === true) loadEditorAccounts().catch(() => { get('editor-accounts-status').textContent = 'Could not load editor accounts.'; });
  get('access-status').textContent = canEdit ? 'You can edit this library.' :
    access.authenticated ? 'Only approved editors can edit this library.' :
      'The library is read-only. Approved editors can sign in to edit.';
} catch {
  get('access-status').textContent = 'Editing is unavailable while offline.';
}
