/**
 * Last Trees: the part that runs on Google. It is the same for every island.
 *
 *   phone  ->  doPost  ->  Submissions tab + private Drive folder
 *   you    ->  dashboard (Admin.html)  ->  Trees tab  ->  one commit to GitHub  ->  the app
 *   moderators  ->  doPost, signed in with a code sent by email  ->  the same
 *
 * Nothing a stranger sends reaches the app until you approve it. Contributors' email addresses never leave
 * the Sheet, except to you.
 * How to set it up is in README.md, next to this file.
 */

var DATA = 'data/trees.json';
/** In front of the number of a tree on an island this register does not cover. The other letters are in island.json. */
var ELSEWHERE = 'MDV';
/** Where the shared app is. Other islands' apps are built from its `islands` branch, and their list of species comes from there too, because an island's own repository has only its settings, map and trees. */
var APP = 'Kenaa/Last-Trees-of-Male';

var TABS = {
  Submissions: ['id', 'received', 'state', 'result', 'kind', 'treeId', 'status', 'date', 'reason', 'place', 'ward', 'island',
    'lat', 'lng', 'species', 'speciesText', 'notes', 'privateLand', 'name', 'email', 'people', 'consent', 'photos', 'lang', 'osm', 'written'],
  Trees: ['id', 'hidden', 'status', 'verified', 'species', 'calledLocally', 'nameEn', 'nameDv', 'placeEn', 'placeDv', 'ward', 'island',
    'lat', 'lng', 'privateLand', 'girthCm', 'heightM', 'ageYears', 'notesEn', 'notesDv', 'photos', 'history', 'recorded', 'credit', 'sources', 'osm'],
  Islands: ['id', 'received', 'name', 'island', 'contact', 'message', 'lang'],
  Messages: ['id', 'received', 'tree', 'message', 'name', 'contact', 'lang'],
  Volunteers: ['id', 'received', 'state', 'name', 'email', 'message', 'lang'],
  Moderators: ['id', 'invited', 'state', 'name', 'email', 'seen'],
  Log: ['when', 'who', 'what']
};

var STATUSES = ['standing', 'lost', 'cutback', 'threatened', 'relocated'];
var REASONS = ['unknown', 'road-widening', 'construction', 'maintenance', 'powerlines', 'storm', 'disease', 'building-damage', 'safety', 'relocated'];

var MAX_PHOTOS = 5;
var MAX_FULL = 2 * 1024 * 1024;
var MAX_THUMB = 300 * 1024;
/** The longest side of a photograph in pixels. The app sends 1600, and 480 for the small copy. */
var MAX_SIDE = 2000;
var MAX_SIDE_THUMB = 640;
var PER_HOUR = 120;
var MAX_PENDING = 500;
/** How much of your Drive photographs that are not approved may fill: those that wait, and those in the bin. */
var MAX_WAITING = 2 * 1024 * 1024 * 1024;
var MAX_UNAPPROVED = 4 * 1024 * 1024 * 1024;
/** Google empties the bin after this many days. */
var BIN_DAYS = 30;

/* ---------- what the phone talks to ---------- */

function doPost(e) {
  try {
    return json_(receive_(JSON.parse((e && e.postData && e.postData.contents) || '{}')));
  } catch (err) {
    // The phone keeps the record and tries again later.
    console.error(err);
    return json_({ ok: false, retry: true, error: 'try-again' });
  }
}

function doGet() {
  if (!isAdmin_()) return json_({ ok: true, service: 'last-trees-of-male' });
  return HtmlService.createHtmlOutputFromFile('Admin')
    .setTitle('Last Trees: to review')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function receive_(body) {
  // People never see this field, so whatever fills it in is a program. It gets an ordinary answer.
  if (body.website) return { ok: true };
  if (body.kind === 'island') return island_(body);
  if (body.kind === 'contact') return contact_(body);
  if (body.kind === 'volunteer') return volunteer_(body);
  if (body.kind === 'moderate') return moderate_(body);
  var record = clean_(body);
  if (record.error) return { ok: false, error: record.error };
  if (find_('Submissions', record.id)) return { ok: true };
  if (record.kind === 'change' && !find_('Trees', record.treeId)) return { ok: false, error: 'gone' };

  var photos = readPhotos_(body.photos);
  if (photos === null) return { ok: false, error: 'photoType' };
  if (photos.length && !record.people) return { ok: false, error: 'people' };

  var saved = [];
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    // The same record can arrive twice when the first answer was lost on the way.
    var all = read_('Submissions');
    if (all.some(function (s) { return s.id === record.id; })) return { ok: true };
    var cache = CacheService.getScriptCache();
    var hour = 'n' + Math.floor(Date.now() / 3600000);
    var sofar = Number(cache.get(hour) || 0);
    var size = photos.reduce(function (sum, p) { return sum + p.full.length + p.thumb.length; }, 0);
    if (sofar >= PER_HOUR || !room_(all, size)) return { ok: false, retry: true, error: 'busy' };
    photos.forEach(function (photo, i) {
      var one = { size: photo.full.length + photo.thumb.length };
      saved.push(one);
      one.full = savePhoto_(photo.full, record.id + '-' + (i + 1));
      one.small = savePhoto_(photo.thumb, record.id + '-' + (i + 1) + '-s');
    });
    record.photos = JSON.stringify(saved);
    record.received = now_();
    record.state = 'new';
    append_('Submissions', record);
    SpreadsheetApp.flush();
    cache.put(hour, String(sofar + 1), 3700);
  } catch (err) {
    saved.forEach(function (p) { trash_(p.full); trash_(p.small); });
    throw err;
  } finally {
    lock.releaseLock();
  }
  tell_();
  return { ok: true };
}

/** Whether one more record fits, by how many wait and by how much of your Drive their photographs fill. */
function room_(all, more) {
  var waiting = 0;
  var files = more;
  var binned = 0;
  var emptied = stamp_(new Date(Date.now() - BIN_DAYS * 86400000));
  all.forEach(function (s) {
    if (s.state === 'new') waiting++;
    else if (s.state !== 'rejected') return;
    list_(s.photos).forEach(function (p) {
      if (!p) return;
      // records from before December 2026 do not say how large their photographs are
      var size = Number(p.size) || 700 * 1024;
      if (s.state === 'new') files += size;
      else if (!p.gone && (!p.binned || p.binned > emptied)) binned += size;
    });
  });
  if (waiting >= MAX_PENDING || (more && files > MAX_WAITING)) return false;
  return !more || files + binned <= MAX_UNAPPROVED || files + binned - emptied_(all, emptied) <= MAX_UNAPPROVED;
}

/**
 * When the bin seems too full, looks whether you have emptied it yourself, and returns how much that made free. The oldest
 * come first, and it stops at the first that is still there. What is gone is written down, so the next look goes on from there.
 */
function emptied_(all, since) {
  var stop = Date.now() + 8000;
  var free = 0;
  all.filter(function (s) { return s.state === 'rejected'; }).some(function (s) {
    var photos = list_(s.photos).filter(Boolean);
    if (!photos.length || photos[0].gone || !photos[0].binned || photos[0].binned <= since) return false;
    if (Date.now() > stop || photos.some(function (p) { return inDrive_(p.full); })) return true;
    photos.forEach(function (p) {
      p.gone = true;
      free += Number(p.size) || 700 * 1024;
    });
    update_('Submissions', s._row, { photos: JSON.stringify(photos) });
    return false;
  });
  return free;
}
function inDrive_(id) {
  try { return Boolean(DriveApp.getFileById(id)); } catch (err) { return false; }
}

/** Somebody wants a register for their own island. It is kept in the Islands tab, and only you can see it. */
function island_(body) {
  return private_('Islands', {
    id: text_(body, 'id', 40), received: now_(), name: text_(body, 'name', 80), island: text_(body, 'island', 80),
    contact: text_(body, 'contact', 120), message: text_(body, 'message', 2000), lang: body.lang === 'dv' ? 'dv' : 'en'
  }, ['name', 'island', 'contact'], 'Last Trees: someone wants a register for their island', 'Their name and how to reach them are');
}

/** A correction, a request to take something down, or anything else. It is kept in the Messages tab, and only you can see it. */
function contact_(body) {
  return private_('Messages', {
    id: text_(body, 'id', 40), received: now_(), tree: text_(body, 'tree', 40), message: text_(body, 'message', 2000),
    name: text_(body, 'name', 80), contact: text_(body, 'contact', 120), lang: body.lang === 'dv' ? 'dv' : 'en'
  }, ['message'], 'Last Trees: someone sent you a message', 'It is');
}

/** Somebody would like to become a moderator. It lets nobody in: you decide, on the Moderators page of the app. */
function volunteer_(body) {
  var email = address_(body.email);
  if (!email) return { ok: false, error: 'broken' };
  return private_('Volunteers', {
    id: text_(body, 'id', 40), received: now_(), state: 'new', name: text_(body, 'name', 80), email: email,
    message: text_(body, 'message', 2000), lang: body.lang === 'dv' ? 'dv' : 'en'
  }, ['name', 'email'], 'Last Trees: someone would like to be a moderator', 'You can invite them on the Moderators page of the app. Their message is also');
}

/** Keeps a message in a tab of its own and tells you about it. Nothing here is ever published. */
function private_(tab, row, needed, subject, what) {
  if (!/^[0-9a-f-]{36}$/i.test(row.id) || needed.some(function (key) { return !row[key]; })) return { ok: false, error: 'broken' };
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    makeTab_(tab);
    if (find_(tab, row.id)) return { ok: true };
    var rows = read_(tab);
    // only what came lately counts, so that a tab never fills up for good
    var since = function (hours) {
      var from = stamp_(new Date(Date.now() - hours * 3600000));
      return rows.filter(function (r) { return r.received > from; }).length;
    };
    if (since(1) >= 20 || since(24) >= 200) return { ok: false, retry: true, error: 'busy' };
    append_(tab, row);
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  try {
    // One email in half an hour for each tab, like records. A flood of messages must not use up the day's emails.
    var props = props_();
    var last = 'LAST_MAIL_' + tab.toUpperCase();
    if (props.getProperty('MAIL') !== 'off' && Date.now() - Number(props.getProperty(last) || 0) >= 30 * 60000) {
      props.setProperty(last, String(Date.now()));
      MailApp.sendEmail(admins_()[0], subject, what + ' in the ' + tab + ' tab of your Sheet.\n\n' + book_().getUrl());
    }
  } catch (err) {
    console.warn(err);
  }
  return { ok: true };
}

function text_(body, key, max) {
  return typeof body[key] === 'string' ? body[key].replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, max) : '';
}

/** Keeps only the fields it knows, at a sensible length. Everything else in the message is dropped. */
function clean_(body) {
  var text = function (key, max) { return text_(body, key, max); };
  var one = function (key, list) { return list.indexOf(body[key]) >= 0 ? body[key] : ''; };
  var number = function (key, limit) {
    var n = body[key];
    return typeof n === 'number' && isFinite(n) && Math.abs(n) <= limit ? String(Math.round(n * 1e6) / 1e6) : '';
  };
  var record = {
    id: text('id', 40),
    kind: body.kind === 'change' ? 'change' : 'new',
    treeId: /^[A-Z]{3}-\d{4,6}$/.test(body.treeId) ? body.treeId : '',
    status: one('status', STATUSES),
    date: validDate_(body.date) ? body.date : '',
    reason: one('reason', REASONS),
    place: text('place', 200),
    ward: one('ward', wardsFor_(body.ward)),
    island: text('island', 80),
    lat: number('lat', 90),
    lng: number('lng', 180),
    species: /^[a-z0-9-]{1,60}$/.test(body.species || '') ? body.species : '',
    speciesText: text('speciesText', 200),
    notes: text('notes', 3000),
    privateLand: body.privateLand === true ? 'yes' : '',
    name: text('name', 80),
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email || '') ? text('email', 120) : '',
    // the app has asked people to blur faces since 29 December 2026. Before that, people who agreed could be seen.
    people: body.people !== true ? '' : body.faces === 2 ? 'blurred' : 'yes',
    // which licences they agreed to: the words in the app changed on 29 December 2026
    consent: body.consent !== true ? '' : body.v === 2 ? 'photographs CC BY-SA 4.0, the rest CC0' : 'CC BY 4.0',
    lang: body.lang === 'dv' ? 'dv' : 'en',
    osm: /^[nwr]\d{1,15}$/.test(body.osm || '') ? body.osm : '',
    written: text('written', 30)
  };
  if (!/^[0-9a-f-]{36}$/i.test(record.id) || !record.status) record.error = 'broken';
  else if (!record.consent) record.error = 'consent';
  else if (record.kind === 'change' && !record.treeId) record.error = 'broken';
  else if (record.kind === 'new' && !(record.lat && record.lng) && !record.place) record.error = 'where';
  if (!record.lat || !record.lng) record.lat = record.lng = '';
  return record;
}

function validDate_(date) {
  var m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(date || '');
  return Boolean(m) && (!m[2] || (m[2] >= '01' && m[2] <= '12')) && (!m[3] || (m[3] >= '01' && m[3] <= '31'));
}

/** Returns the photographs as bytes, or null if any of them is not a JPEG of a sensible size. */
function readPhotos_(list) {
  if (!list) return [];
  if (!Array.isArray(list) || list.length > MAX_PHOTOS) return null;
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var full = jpeg_(list[i] && list[i].full, MAX_FULL, MAX_SIDE);
    var thumb = jpeg_(list[i] && list[i].thumb, MAX_THUMB, MAX_SIDE_THUMB);
    if (!full || !thumb) return null;
    out.push({ full: full, thumb: thumb });
  }
  return out;
}

function jpeg_(base64, max, side) {
  if (typeof base64 !== 'string' || base64.length > max * 1.4) return null;
  try {
    return stripJpeg_(Utilities.base64Decode(base64), side);
  } catch (err) {
    return null;
  }
}

/**
 * Cuts out the hidden parts of a JPEG, where phones write the place and the camera, and anything added after
 * the picture. The picture itself is not touched. Returns null for anything that is not a whole JPEG, or that is larger
 * than `side` pixels: a small file can hold a picture so large that the phone that opens it runs out of memory.
 */
function stripJpeg_(bytes, side) {
  var at = function (i) { return bytes[i] & 255; };
  if (bytes.length < 4 || at(0) !== 0xff || at(1) !== 0xd8) return null;
  var out = bytes.slice(0, 2);
  var i = 2;
  while (i + 4 <= bytes.length) {
    if (at(i) !== 0xff) return null;
    var marker = at(i + 1);
    var end = i + 2 + at(i + 2) * 256 + at(i + 3);
    // E1 and up are notes left by programs. E2 is kept when it holds the colours, and EE says how they are stored.
    var colours = marker === 0xe2 && at(i + 4) === 0x49 && at(i + 5) === 0x43 && at(i + 6) === 0x43;
    // C0 to CF say how large the picture is, except these three
    if (side && marker >= 0xc0 && marker <= 0xcf && [0xc4, 0xc8, 0xcc].indexOf(marker) < 0) {
      var longest = Math.max(at(i + 5) * 256 + at(i + 6), at(i + 7) * 256 + at(i + 8));
      // no height here means that it comes after the picture, where it is not checked
      if (longest > side || !(at(i + 5) || at(i + 6))) return null;
    }
    var note = (marker >= 0xe1 && marker <= 0xef && marker !== 0xee && !colours) || marker === 0xfe;
    if (!note) out = out.concat(bytes.slice(i, end));
    i = end;
    if (marker !== 0xda) continue;
    // the picture: runs until a marker that is not a filler (00) or a restart (D0 to D7)
    var start = i;
    while (i + 1 < bytes.length && !(at(i) === 0xff && at(i + 1) !== 0 && at(i + 1) !== 0xff && !(at(i + 1) >= 0xd0 && at(i + 1) <= 0xd7))) i++;
    out = out.concat(bytes.slice(start, i));
    if (i + 1 >= bytes.length) return null;
    if (at(i + 1) === 0xd9) return out.concat(bytes.slice(i, i + 2));
  }
  return null;
}

function savePhoto_(bytes, name) {
  return folder_().createFile(Utilities.newBlob(bytes, 'image/jpeg', name + '.jpg')).getId();
}
function trash_(id) {
  try { if (id) DriveApp.getFileById(id).setTrashed(true); } catch (err) { console.warn(err); }
}

/**
 * Puts the photographs of rejected records in Google Drive's bin, which Google empties after 30 days. It stops after
 * a while, and the next rejection goes on from there.
 */
function binRejected_() {
  var stop = Date.now() + 20000;
  var done = {};
  read_('Submissions').some(function (s) {
    var photos = s.state === 'rejected' ? list_(s.photos).filter(Boolean) : [];
    if (photos.length && !photos[0].binned) {
      photos.forEach(function (p) { trash_(p.full); trash_(p.small); });
      done[s.id] = photos;
    }
    return Date.now() > stop;
  });
  if (!Object.keys(done).length) return;
  var when = now_();
  locked_(function () {
    read_('Submissions').forEach(function (s) {
      if (!done[s.id]) return;
      // somebody may have put the record back in the queue in the meantime
      if (s.state !== 'rejected') return done[s.id].forEach(takeBack_);
      update_('Submissions', s._row, { photos: JSON.stringify(done[s.id].map(function (p) { return Object.assign({}, p, { binned: when }); })) });
    });
  });
}

/** Takes the photographs of a record out of the bin, when you write "new" over "rejected" in the Sheet. */
function takeBack_(photo) {
  [photo.full, photo.small].forEach(function (id) {
    try { if (id) DriveApp.getFileById(id).setTrashed(false); } catch (err) { console.warn(err); }
  });
}
function unbin_(s) {
  var photos = list_(s.photos).filter(Boolean);
  if (s.state !== 'new' || !photos.some(function (p) { return p.binned; })) return;
  photos.forEach(function (p) { takeBack_(p); delete p.binned; delete p.gone; });
  s.photos = JSON.stringify(photos);
  update_('Submissions', s._row, { photos: s.photos });
}

/** At most one email every half hour, and never anything a stranger wrote. */
function tell_() {
  try {
    var props = props_();
    if (props.getProperty('MAIL') === 'off' || Date.now() - Number(props.getProperty('LAST_MAIL') || 0) < 30 * 60000) return;
    props.setProperty('LAST_MAIL', String(Date.now()));
    var n = pending_();
    var where = props.getProperty('DASHBOARD_URL');
    MailApp.sendEmail(admins_()[0], 'Last Trees: ' + n + (n === 1 ? ' record' : ' records') + ' to review',
      'Someone sent a tree. ' + (n === 1 ? 'One record is' : n + ' records are') + ' waiting for you.' + (where ? '\n\n' + where : ''));
  } catch (err) {
    console.warn(err);
  }
}

/* ---------- what the dashboard talks to: every one of these checks who is asking ---------- */

function adminOverview() { requireAdmin_(); return overview_(); }
function adminThumbs(ids) { requireAdmin_(); return thumbs_(ids); }
function adminSubmission(id) { requireAdmin_(); return submission_(id); }
function adminDecide(id, approve, edit) { return decide_(requireAdmin_(), id, approve, edit); }
function adminHide(id, hidden) { return hide_(requireAdmin_(), id, hidden); }
function adminPublish() { requireAdmin_(); return publishAgain_(); }

/* ---------- the work itself. Whoever calls these has checked who is asking ---------- */

/** `me` is left out for the dashboard, which is only yours. Hidden trees are shown to nobody else. */
function overview_(me) {
  var trees = read_('Trees');
  var hidden = {};
  if (me && !me.owner) {
    trees.forEach(function (t) { if (t.hidden === 'yes') hidden[t.id] = true; });
    trees = trees.filter(function (t) { return !hidden[t.id]; });
  }
  var place = {};
  trees.forEach(function (t) { place[t.id] = t.placeEn || t.placeDv; });
  var near = function (s) { return s.kind === 'new' && trees.some(function (t) { return metres_(t, Number(s.lat), Number(s.lng)) <= 25; }); };
  var waiting = read_('Submissions').filter(function (s) { return s.state === 'new' && !hidden[s.treeId]; }).map(function (s) {
    return {
      id: s.id, kind: s.kind, treeId: s.treeId, status: s.status, received: s.received,
      place: s.place || place[s.treeId] || s.island || s.ward, species: s.species, speciesText: s.speciesText,
      photos: list_(s.photos).length, near: Boolean(s.lat) && near(s)
    };
  });
  return {
    fresh: waiting.filter(function (s) { return s.kind === 'new'; }),
    changes: waiting.filter(function (s) { return s.kind === 'change'; }),
    trees: trees.map(function (t) {
      return { id: t.id, hidden: t.hidden === 'yes', status: t.status, verified: t.verified === 'yes', place: t.placeEn || t.placeDv || t.island || t.ward, species: t.species, calledLocally: t.calledLocally };
    }).reverse(),
    behind: Boolean(props_().getProperty('DIRTY')),
    problem: props_().getProperty('PROBLEM') || '',
    species: species_(),
    island: settings_().name.en,
    wards: settings_().wards.map(function (w) { return { id: w.id, en: w.en }; })
  };
}

function thumbs_(ids) {
  var known = {};
  read_('Submissions').forEach(function (s) { known[s.id] = list_(s.photos)[0]; });
  var out = {};
  ids.slice(0, 30).forEach(function (id) { if (known[id]) out[id] = picture_(known[id].small || known[id].full); });
  return out;
}

function submission_(id) {
  var s = find_('Submissions', id);
  if (!s) throw problem_('gone', 'That record is no longer in the Sheet.');
  var tree = s.treeId ? find_('Trees', s.treeId) : null;
  if (/"binned"/.test(s.photos)) locked_(function () { unbin_(s); });
  s.photos = list_(s.photos).map(function (p) { return picture_(p.full); });
  s.nearby = s.lat ? nearby_(Number(s.lat), Number(s.lng), s.id, s.treeId) : [];
  s.tree = tree ? {
    id: tree.id, status: tree.status, place: tree.placeEn || tree.placeDv, ward: tree.ward, island: tree.island,
    lat: tree.lat, lng: tree.lng, species: tree.species, speciesText: tree.calledLocally, hidden: tree.hidden === 'yes'
  } : null;
  delete s._row;
  return s;
}

/**
 * Approves or rejects one record. `edit` holds the fields as you left them on the review page.
 * The decision is saved in the Sheet first, so it is safe even when GitHub does not answer.
 */
function decide_(who, id, approve, edit, why) {
  var treeId = locked_(function () {
    var s = find_('Submissions', id);
    if (!s) throw problem_('gone', 'That record is no longer in the Sheet.');
    if (s.state !== 'new') throw problem_('decided', 'That record has already been decided.');
    if (!approve) {
      update_('Submissions', s._row, { state: 'rejected' });
      log_(who, 'Rejected ' + id + (why ? ': ' + why : ''));
      return '';
    }
    unbin_(s);
    var made = s.kind === 'change' ? merge_(s, edit || {}) : add_(s, edit || {});
    update_('Submissions', s._row, { state: 'approved', result: made });
    log_(who, 'Approved ' + id + ' as ' + made);
    dirty_();
    return made;
  });
  if (!approve) {
    binRejected_();
    return { published: true, treeId: '' };
  }
  var result = tryPublish_('Publish ' + treeId, treeId);
  result.treeId = treeId;
  return result;
}

/** Rejects several records for the same reason. Those that somebody has decided already are left as they are. */
function rejectMany_(who, ids, why) {
  var count = locked_(function () {
    var rows = read_('Submissions').filter(function (s) { return s.state === 'new' && ids.indexOf(s.id) >= 0; });
    rows.forEach(function (s) { update_('Submissions', s._row, { state: 'rejected' }); });
    if (rows.length) log_(who, 'Rejected ' + rows.length + (rows.length === 1 ? ' record: ' : ' records: ') + why);
    return rows.length;
  });
  binRejected_();
  return { rejected: count };
}

function hide_(who, id, hidden) {
  change_(id, function () { return { hidden: hidden ? 'yes' : '' }; }, who, (hidden ? 'Hid ' : 'Showed ') + id);
  return tryPublish_((hidden ? 'Hide ' : 'Show ') + id, hidden ? '' : id);
}

/** Does something with nobody else in between. */
function locked_(work) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var result = work();
    SpreadsheetApp.flush();
    return result;
  } finally {
    lock.releaseLock();
  }
}

/** Changes one row of the Trees tab, and writes down who did it. */
function change_(id, changes, who, what) {
  locked_(function () {
    var tree = find_('Trees', id);
    if (!tree) throw problem_('gone', 'There is no tree with that number.');
    update_('Trees', tree._row, changes(tree));
    log_(who, what);
    dirty_();
  });
}

function publishAgain_() {
  locked_(dirty_);
  return tryPublish_('Publish changes');
}

/** Notes that the site is behind the Sheet. A new value each time, so that a change made during an update is not missed. */
function dirty_() { props_().setProperty('DIRTY', Utilities.getUuid()); }

/** What a published tree looks like in the form that corrects it. */
function published_(id) {
  var t = find_('Trees', id);
  if (!t) throw problem_('gone', 'There is no tree with that number.');
  var last = list_(t.history).pop() || {};
  if (last.status !== t.status) last = {};
  return {
    id: t.id, hidden: t.hidden === 'yes', status: t.status, verified: t.verified === 'yes', date: last.date || '', reason: last.reason || '',
    place: t.placeEn || t.placeDv, ward: t.ward, island: t.island, species: t.species, speciesText: t.calledLocally, notes: t.notesEn || t.notesDv,
    name: t.credit, privateLand: t.privateLand, lat: t.lat, lng: t.lng, photo: (list_(t.photos)[0] || {}).src || ''
  };
}

/**
 * Corrects a published tree. A wrong status takes the place of the last thing in the tree's history. Something new that
 * happened to the tree comes in as a change, and is added to the history instead.
 */
function correct_(who, id, edit) {
  change_(id, function (t) {
    var now = published_(id);
    var v = edited_(now, edit);
    var history = list_(t.history);
    if (v.status !== now.status || v.date !== now.date || v.reason !== now.reason) {
      if (history.length && history[history.length - 1].status === t.status) history.pop();
      if (v.status !== 'standing') history.push({ status: v.status, date: v.date, reason: v.reason });
    }
    var changes = {
      status: v.status, verified: v.verified, species: v.species, calledLocally: v.species ? '' : v.speciesText,
      ward: v.island ? '' : v.ward, island: v.island, credit: v.name, privateLand: v.privateLand, history: JSON.stringify(history)
    };
    // words go back into the language they are written in, and what is there in the other one stays
    if (v.place !== now.place) changes[thaana_(v.place) ? 'placeDv' : 'placeEn'] = v.place;
    if (v.notes !== now.notes) {
      if (v.notes) changes[thaana_(v.notes) ? 'notesDv' : 'notesEn'] = v.notes;
      else changes.notesEn = changes.notesDv = '';
    }
    return changes;
  }, who, 'Corrected ' + id);
  return tryPublish_('Correct ' + id, id);
}

function edited_(s, edit) {
  var pickText = function (key, max) { return typeof edit[key] === 'string' ? edit[key].trim().slice(0, max) : s[key]; };
  var pickOne = function (key, list) { return typeof edit[key] === 'string' ? (list.indexOf(edit[key]) >= 0 ? edit[key] : '') : s[key]; };
  var out = {
    status: pickOne('status', STATUSES) || s.status,
    date: typeof edit.date === 'string' ? edit.date.trim() : s.date,
    reason: pickOne('reason', REASONS),
    place: pickText('place', 200),
    ward: pickOne('ward', wards_()),
    island: pickText('island', 80),
    species: typeof edit.species === 'string' ? (/^[a-z0-9-]{1,60}$/.test(edit.species) ? edit.species : '') : s.species,
    speciesText: pickText('speciesText', 200),
    notes: pickText('notes', 3000),
    name: pickText('name', 80),
    privateLand: pickOne('privateLand', ['yes']),
    verified: edit.verified === true ? 'yes' : ''
  };
  if (out.date && !validDate_(out.date)) throw problem_('date', 'Write the date as 2026, 2026-07 or 2026-07-08.');
  return out;
}

var thaana_ = function (text) { return /[\u0780-\u07bf]/.test(text); };

function add_(s, edit) {
  var v = edited_(s, edit);
  var pin = pin_(s);
  var id = nextId_(prefix_(v.island, v.ward, pin.lat, pin.lng));
  append_('Trees', {
    id: id, status: v.status, verified: v.verified, species: v.species, calledLocally: v.species ? '' : v.speciesText,
    placeEn: thaana_(v.place) ? '' : v.place, placeDv: thaana_(v.place) ? v.place : '',
    ward: v.island ? '' : v.ward, island: v.island, lat: pin.lat, lng: pin.lng, privateLand: v.privateLand,
    notesEn: thaana_(v.notes) ? '' : v.notes, notesDv: thaana_(v.notes) ? v.notes : '',
    photos: JSON.stringify(newPhotos_(id, [], s, v.name)),
    history: JSON.stringify(v.status === 'standing' ? [] : [{ status: v.status, date: v.date, reason: v.reason }]),
    recorded: s.received.slice(0, 10), credit: v.name, osm: s.osm
  });
  return id;
}

/** A place on the map, or nothing when either number cannot be one. */
function pin_(s) {
  var good = function (text, limit) { return text !== '' && isFinite(Number(text)) && Math.abs(Number(text)) <= limit; };
  return good(s.lat, 90) && good(s.lng, 180) ? { lat: s.lat, lng: s.lng } : { lat: '', lng: '' };
}

/**
 * Adds a report to the tree it is about. A photograph, a note or an event is added to what is there. The species, the
 * place and the pin take the place of the old ones, which the review page shows beside them. What is empty changes nothing.
 */
function merge_(s, edit) {
  var tree = find_('Trees', s.treeId);
  if (!tree) throw problem_('no-tree', 'There is no tree ' + s.treeId + ' in the Trees tab, so this change cannot be approved. Reject it.');
  var v = edited_(s, edit);
  var changes = { status: v.status, photos: JSON.stringify(list_(tree.photos).concat(newPhotos_(tree.id, list_(tree.photos), s, v.name))) };
  if (v.status !== tree.status || (v.status !== 'standing' && (v.date || v.reason)))
    changes.history = JSON.stringify(list_(tree.history).concat([{ status: v.status, date: v.date, reason: v.reason }]));
  if (v.notes) {
    var key = thaana_(v.notes) ? 'notesDv' : 'notesEn';
    changes[key] = [tree[key], v.notes].filter(Boolean).join('\n\n');
  }
  if (v.species) {
    changes.species = v.species;
    changes.calledLocally = '';
  } else if (v.speciesText && !tree.species) changes.calledLocally = v.speciesText;
  if (v.place) changes[thaana_(v.place) ? 'placeDv' : 'placeEn'] = v.place;
  if (v.island || v.ward) {
    changes.island = v.island;
    changes.ward = v.island ? '' : v.ward;
  }
  var pin = pin_(s);
  if (pin.lat && !(edit.keepPin === true && tree.lat)) {
    changes.lat = pin.lat;
    changes.lng = pin.lng;
  }
  // a sender can only say that a tree is on private land. Taking that away is for whoever reviews the change.
  if (v.privateLand || typeof edit.privateLand === 'string') changes.privateLand = v.privateLand;
  if (v.verified) changes.verified = 'yes';
  update_('Trees', tree._row, changes);
  return tree.id;
}

function newPhotos_(id, had, s, credit) {
  var last = had.filter(Boolean).reduce(function (max, p) { var m = /-(\d+)\.jpg$/.exec(p.src); return Math.max(max, m ? Number(m[1]) : 0); }, 0);
  return list_(s.photos).filter(Boolean).map(function (p, i) {
    var name = 'photos/' + id + '-' + (last + i + 1);
    return { src: name + '.jpg', thumb: name + '-s.jpg', credit: credit, date: s.received.slice(0, 10), full: p.full, small: p.small, waiting: true };
  });
}

/** The letters in front of a tree's number. The ward decides, and the pin when nobody chose a ward. */
function prefix_(island, ward, lat, lng) {
  if (island) return ELSEWHERE;
  var y = Number(lat);
  var x = Number(lng);
  var part = settings_().otherCodes.filter(function (one) {
    if (ward) return one.wards.indexOf(ward) >= 0;
    // each box is west, south, east, north
    return lat && lng && one.boxes.some(function (b) { return x > b[0] && y > b[1] && x < b[2] && y < b[3]; });
  })[0];
  return part ? part.code : settings_().code;
}

function nextId_(prefix) {
  // the site's last number counts too, so that the number of a row that was deleted is not given to another tree
  var last = highest_(prefix, read_('Trees'), Number(props_().getProperty('LAST_' + prefix)) || 0);
  return prefix + '-' + ('000' + (last + 1)).slice(-Math.max(4, String(last + 1).length));
}

function highest_(prefix, trees, from) {
  return trees.reduce(function (max, t) { return t.id.indexOf(prefix + '-') === 0 ? Math.max(max, Number(t.id.slice(4)) || 0) : max; }, from);
}

function metres_(row, lat, lng) {
  if (!row.lat) return Infinity;
  var y = (Number(row.lat) - lat) * 110574;
  var x = (Number(row.lng) - lng) * 111320 * Math.cos(lat * Math.PI / 180);
  return Math.round(Math.sqrt(x * x + y * y));
}

function nearby_(lat, lng, submission, treeId) {
  var metres = function (row) { return metres_(row, lat, lng); };
  var trees = read_('Trees').filter(function (t) { return t.id !== treeId; }).map(function (t) { return { id: t.id, place: t.placeEn || t.placeDv, metres: metres(t), hidden: t.hidden === 'yes' }; });
  var others = read_('Submissions').filter(function (s) { return s.state === 'new' && s.id !== submission; })
    .map(function (s) { return { id: 'Waiting', place: s.place, metres: metres(s) }; });
  return trees.concat(others).filter(function (x) { return x.metres <= 25; }).sort(function (a, b) { return a.metres - b.metres; }).slice(0, 5);
}

/* ---------- moderators: the app signs in with a code sent by email, and every request says who is asking ---------- */

var SESSION_DAYS = 30;
var CODE_MINUTES = 10;
var CODE_TRIES = 5;
/** Codes that can be sent to one address in six hours, which is as long as Google's cache remembers. */
var CODE_LIMIT = 8;
/** A device where somebody has signed in has a limit of its own, for this many days. */
var DEVICE_DAYS = 400;

function moderate_(body) {
  try {
    if (body.action === 'code') return sendCode_(address_(body.email), body.device);
    if (body.action === 'enter') return enter_(address_(body.email), String(body.code || ''), body.ticket);
    var me = who_(body.token);
    if (!me) return { ok: false, error: 'signin' };
    var id = String(body.id || '');
    var edit = body.edit && typeof body.edit === 'object' ? body.edit : {};
    var act = {
      list: function () { return forModerator_(me); },
      thumbs: function () { return { thumbs: thumbs_(Array.isArray(body.ids) ? body.ids.map(String) : []) }; },
      record: function () { return { record: recordFor_(me, id) }; },
      tree: function () {
        var tree = published_(id);
        if (tree.hidden && !me.owner) throw problem_('gone', 'There is no tree with that number.');
        return { tree: tree };
      },
      approve: function () { mayDecide_(me, id); return outcome_(me, decide_(me.email, id, true, edit)); },
      reject: function () {
        var why = REJECTIONS[text_(body, 'why', 20)];
        if (!why) throw problem_('why', 'Choose a reason.');
        mayDecide_(me, id);
        var note = text_(body, 'note', 300);
        return outcome_(me, decide_(me.email, id, false, null, why + (note ? '. ' + note : '')));
      },
      publish: function () { return outcome_(me, publishAgain_()); },
      leave: function () { props_().deleteProperty(sessionKey_(body.token)); return {}; }
    };
    // moderators decide what comes in. What is already published is yours to change.
    var ownerOnly = {
      rejectMany: function () {
        var why = REJECTIONS[text_(body, 'why', 20)];
        if (!why) throw problem_('why', 'Choose a reason.');
        return rejectMany_(me.email, Array.isArray(body.ids) ? body.ids.slice(0, 50).map(String) : [], why);
      },
      correct: function () { return outcome_(me, correct_(me.email, id, edit)); },
      hide: function () { return outcome_(me, hide_(me.email, id, body.hidden === true)); },
      people: function () { return people_(); },
      invite: function () { return invite_(me, text_(body, 'name', 80), address_(body.email)); },
      remove: function () { return remove_(me, id); },
      decline: function () { return decline_(id); }
    };
    var name = String(body.action);
    var run = Object.prototype.hasOwnProperty.call(act, name) ? act[name]
      : me.owner && Object.prototype.hasOwnProperty.call(ownerOnly, name) ? ownerOnly[name] : null;
    if (!run) return { ok: false, error: 'not-allowed' };
    return Object.assign({ ok: true }, run());
  } catch (err) {
    if (err.code) return { ok: false, error: err.code };
    throw err;
  }
}

var REJECTIONS = {
  repeat: 'Already recorded', 'not-tree': 'Not a tree', photo: 'Photograph not clear', place: 'Wrong or missing place',
  private: 'Shows a person or private detail', other: 'Something else'
};

/** A change to a hidden tree waits for you. A moderator is told that it is not there. */
function mayDecide_(me, id) {
  if (me.owner) return;
  var s = find_('Submissions', id);
  var tree = s && s.treeId ? find_('Trees', s.treeId) : null;
  if (tree && tree.hidden === 'yes') throw problem_('gone', 'That record is no longer in the Sheet.');
}

function problem_(code, message) {
  var err = new Error(message);
  err.code = code;
  return err;
}

function address_(value) {
  var email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return email.length <= 120 && /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(email) ? email : '';
}

/** The person behind an address, if you let them in. You are always let in. */
function person_(email) {
  if (!email) return null;
  if (admins_().indexOf(email) >= 0) return { id: 'owner', email: email, name: 'Owner', owner: true };
  var found = read_('Moderators').filter(function (m) { return m.state === 'active' && m.email === email; })[0];
  return found ? { id: found.id, email: email, name: found.name, owner: false, seen: found.seen, _row: found._row } : null;
}

/**
 * Sends a code, and answers with a ticket that the code belongs to. Only the device that asked has the ticket, so nobody
 * else can use up the tries, and a second code does not end the first one. The answer is the same whether or not the
 * address belongs to a moderator, so nobody can find out who they are. Nothing is kept for an address that does not.
 */
function sendCode_(email, device) {
  if (!email) return { ok: false, error: 'email' };
  if (MailApp.getRemainingDailyQuota() < 1) return { ok: false, error: 'too-many' };
  var ticket = Utilities.getUuid() + Utilities.getUuid();
  var known = false;
  var code = person_(email) ? locked_(function () {
    var cache = CacheService.getScriptCache();
    known = deviceOf_(device) === email;
    var count = 'codes-' + hash_(known ? device : email);
    var sofar = Number(cache.get(count) || 0);
    if (sofar >= CODE_LIMIT) return '';
    cache.put(count, String(sofar + 1), 21600);
    var digits = sixDigits_();
    cache.put('code-' + hash_(ticket), JSON.stringify({ email: email, code: digits, tries: 0, until: Date.now() + CODE_MINUTES * 60000 }), CODE_MINUTES * 60);
    return digits;
  }) : '';
  if (code) {
    MailApp.sendEmail(email, code + ' is your code for Last Trees',
      'Your code is ' + code + '. Write it in the app within ' + CODE_MINUTES + ' minutes.\n\nNobody who runs the register will ask you for it. If you did not ask for a code, you can ignore this email.', { name: 'Last Trees' });
  } else {
    // a device that has been signed in knows the address already, so it can be told
    if (known) return { ok: false, error: 'too-many' };
    // about as long as an email takes, so that the time says nothing either
    Utilities.sleep(500 + Math.floor(Math.random() * 700));
  }
  return { ok: true, ticket: ticket };
}

function enter_(email, code, ticket) {
  if (!email || typeof ticket !== 'string' || ticket.length !== 72) return { ok: false, error: 'code' };
  var key = 'code-' + hash_(ticket);
  // one at a time, so that many guesses sent together are still counted one by one
  return locked_(function () {
    var cache = CacheService.getScriptCache();
    var sent = JSON.parse(cache.get(key) || 'null');
    if (!sent || sent.until < Date.now() || sent.email !== email) return { ok: false, error: 'code' };
    if (sent.code !== code) {
      sent.tries++;
      if (sent.tries >= CODE_TRIES) cache.remove(key);
      else cache.put(key, JSON.stringify(sent), Math.max(1, Math.ceil((sent.until - Date.now()) / 1000)));
      return { ok: false, error: 'code' };
    }
    cache.remove(key);
    var me = person_(email);
    if (!me) return { ok: false, error: 'code' };
    var token = Utilities.getUuid() + Utilities.getUuid();
    var device = Utilities.getUuid() + Utilities.getUuid();
    var until = Date.now() + SESSION_DAYS * 86400000;
    endSessions_(function (session) { return session.until < Date.now(); });
    // only a fingerprint of each key is kept here, so nobody can sign in with what they read in the settings
    props_().setProperty(sessionKey_(token), JSON.stringify({ email: email, until: until }));
    props_().setProperty(deviceKey_(device), JSON.stringify({ email: email, until: Date.now() + DEVICE_DAYS * 86400000 }));
    return { ok: true, token: token, until: until, name: me.name, owner: me.owner, device: device };
  });
}

/** The address that signed in on this device before. It opens nothing: it only gives the device its own limit for codes. */
function deviceOf_(device) {
  if (typeof device !== 'string' || device.length !== 72) return '';
  var kept = JSON.parse(props_().getProperty(deviceKey_(device)) || 'null');
  return kept && kept.until > Date.now() ? kept.email : '';
}

/** Looks the person up again each time, so somebody you remove is out at once. */
function who_(token) {
  if (typeof token !== 'string' || token.length !== 72) return null;
  var session = JSON.parse(props_().getProperty(sessionKey_(token)) || 'null');
  return session && session.until > Date.now() ? person_(session.email) : null;
}

function sessionKey_(token) { return 'SESSION_' + hash_(String(token)); }
function deviceKey_(device) { return 'DEVICE_' + hash_(device); }
/** Sessions, and the devices that are remembered. */
function endSessions_(which) {
  var props = props_();
  var all = props.getProperties();
  Object.keys(all).forEach(function (key) { if (/^(SESSION|DEVICE)_/.test(key) && which(JSON.parse(all[key]))) props.deleteProperty(key); });
}
function hash_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}
function sixDigits_() { return ('00000' + (parseInt(hash_(Utilities.getUuid() + Utilities.getUuid()).slice(0, 12), 16) % 1000000)).slice(-6); }

function forModerator_(me) {
  if (!me.owner && me.seen !== now_().slice(0, 10)) update_('Moderators', me._row, { seen: now_().slice(0, 10) });
  var all = overview_(me);
  return {
    name: me.name, owner: me.owner, fresh: all.fresh, changes: all.changes, trees: all.trees, behind: all.behind,
    // what went wrong is about your keys and your Sheet, which only you can put right
    problem: me.owner ? all.problem : '', activity: activity_(me),
    volunteers: me.owner ? read_('Volunteers').filter(function (v) { return v.state === 'new'; }).length : 0
  };
}

/** What people did lately, by name. Nobody's email address is in it. */
function activity_(me) {
  var names = {};
  read_('Moderators').forEach(function (m) { names[m.email] = m.name; });
  admins_().forEach(function (email) { names[email] = 'Owner'; });
  return read_('Log').slice(-40).reverse().map(function (row) {
    return {
      when: row.when, who: names[row.who.toLowerCase()] || 'Someone', mine: row.who.toLowerCase() === me.email,
      // the long numbers of submissions mean nothing to a reader
      what: row.what.replace(/^Approved \S+ as /, 'Approved ').replace(/^Rejected [^\s:]*-[^\s:]*/, 'Rejected a record')
    };
  });
}

/** Names what a moderator may see, so that a column added to the Sheet later is not shown by accident. */
function recordFor_(me, id) {
  var s = submission_(id);
  if (s.state !== 'new') throw problem_('decided', 'That record has already been decided.');
  if (!me.owner) {
    if (s.tree && s.tree.hidden) throw problem_('gone', 'That record is no longer in the Sheet.');
    s.nearby = s.nearby.filter(function (one) { return !one.hidden; });
  }
  var out = {};
  ['id', 'kind', 'treeId', 'received', 'status', 'date', 'reason', 'place', 'ward', 'island', 'lat', 'lng', 'species', 'speciesText',
    'notes', 'privateLand', 'people', 'name', 'photos', 'nearby', 'tree'].forEach(function (key) { out[key] = s[key]; });
  if (me.owner) out.email = s.email;
  return out;
}

function outcome_(me, result) {
  return { published: result.published, treeId: result.treeId || '', problem: me.owner ? result.problem || '' : '' };
}

function people_() {
  return {
    people: read_('Moderators').filter(function (m) { return m.state === 'active'; }).map(function (m) { return { id: m.id, name: m.name, email: m.email, seen: m.seen }; }),
    volunteers: read_('Volunteers').filter(function (v) { return v.state === 'new'; })
      .map(function (v) { return { id: v.id, received: v.received, name: v.name, email: v.email, message: v.message }; }).reverse()
  };
}

function invite_(me, name, email) {
  if (!name || !email) throw problem_('email', 'Write a name and an email address.');
  locked_(function () {
    makeTab_('Moderators');
    if (person_(email)) throw problem_('already', 'That person is already a moderator.');
    append_('Moderators', { id: Utilities.getUuid(), invited: now_(), state: 'active', name: name, email: email });
    read_('Volunteers').forEach(function (v) { if (v.state === 'new' && v.email === email) update_('Volunteers', v._row, { state: 'invited' }); });
    log_(me.email, 'Invited ' + name);
  });
  var told = true;
  try {
    MailApp.sendEmail(email, 'You can now help check records for Last Trees',
      'Hello ' + name + ',\n\nYou have been invited to check new records for Last Trees of ' + settings_().name.en + ' before they are published.\n\nOpen ' + (props_().getProperty('SITE_URL') || settings_().address) + 'review/in and sign in with this email address. A code will be sent here each time you sign in on a new phone or computer.',
      { name: 'Last Trees' });
  } catch (err) {
    console.warn(err);
    told = false;
  }
  return Object.assign({ told: told }, people_());
}

function remove_(me, id) {
  locked_(function () {
    var gone = find_('Moderators', id);
    if (!gone || gone.state !== 'active') throw problem_('gone', 'That person is not a moderator.');
    update_('Moderators', gone._row, { state: 'removed' });
    // so that an old key does not work again if they are invited again later
    endSessions_(function (session) { return session.email === gone.email; });
    log_(me.email, 'Removed ' + gone.name);
  });
  return people_();
}

function decline_(id) {
  locked_(function () {
    var one = find_('Volunteers', id);
    if (one) update_('Volunteers', one._row, { state: 'declined' });
  });
  return people_();
}

/* ---------- putting the register on the site ---------- */

/** `about` is the tree this is for. When that one is left out, the answer says that it is not on the site. */
function tryPublish_(message, about) {
  try {
    var faults = publish_(message);
    var problem = faults.map(function (f) { return f.what; }).join(' ');
    if (problem) props_().setProperty('PROBLEM', problem.slice(0, 2000));
    else props_().deleteProperty('PROBLEM');
    return { published: !faults.some(function (f) { return f.id === about; }), problem: problem };
  } catch (err) {
    console.error(err);
    props_().setProperty('PROBLEM', String(err.message || err).slice(0, 400));
    return { published: false, problem: String(err.message || err) };
  }
}

/** Returns the trees that could not be brought up to date, each with what is wrong with it. */
function publish_(message) {
  var guard = CacheService.getScriptCache();
  locked_(function () {
    if (guard.get('publishing')) throw new Error('Another update is still on its way to the site. Try again in a minute.');
    guard.put('publishing', '1', 240);
  });
  try {
    // Somebody else may approve a tree while this one is on its way. That one goes straight after it.
    for (var round = 1, faults, finished; round <= 3 && !finished; round++) {
      var asked = props_().getProperty('DIRTY');
      var rows = read_('Trees');
      for (var attempt = 1; ; attempt++) {
        try {
          faults = commit_(rows, message);
          break;
        } catch (err) {
          // Someone else changed the repository in the same second. Start again from what is there now.
          if (!err.moved || attempt === 3) throw err;
        }
      }
      markSent_(rows.filter(function (t) { return !faults.some(function (f) { return f.id === t.id; }); }));
      // in one step, so that a change made in this very moment is not taken for one that was sent
      finished = locked_(function () {
        if (props_().getProperty('DIRTY') !== asked) return false;
        props_().deleteProperty('DIRTY');
        return true;
      });
    }
    return faults;
  } finally {
    guard.remove('publishing');
  }
}

/**
 * Puts the Trees tab on the site in one commit. A tree with a mistake in it stays on the site as it was, or off it when it
 * is new, and the others go on without it. Hiding a tree always works.
 */
function commit_(rows, message) {
  var props = props_();
  var branch = props.getProperty('BRANCH') || 'main';
  var dir = props.getProperty('SITE_DIR') || 'public/';
  var head = github_('get', 'git/ref/heads/' + branch).object.sha;
  var base = github_('get', 'git/commits/' + head).tree.sha;
  var there = github_('get', 'contents/' + dir + DATA + '?ref=' + head, null, 'application/vnd.github.raw+json');
  codes_().forEach(function (prefix) {
    var had = Number(props.getProperty('LAST_' + prefix)) || 0;
    var last = highest_(prefix, there.trees, had);
    if (last > had) props.setProperty('LAST_' + prefix, String(last));
  });

  var faults = [];
  var trees = [];
  var files = [];
  var before = {};
  var known = {};
  there.trees.forEach(function (t) { before[t.id] = t; });
  rows.forEach(function (t) {
    if (known[t.id]) return faults.push({ id: t.id, what: 'Trees tab: there are two rows for ' + t.id + '. The first one is used.' });
    known[t.id] = true;
    if (t.hidden === 'yes') return;
    try {
      var tree = toTree_(t);
      var photos = [];
      list_(t.photos).forEach(function (p) {
        if (!p.waiting) return;
        photos.push({ path: p.src, bytes: photoBytes_({ path: p.src, id: p.full }) });
        photos.push({ path: p.thumb, bytes: photoBytes_({ path: p.thumb, id: p.small || p.full, small: !p.small }) });
      });
      trees.push(tree);
      files = files.concat(photos);
    } catch (err) {
      faults.push({ id: t.id, what: String(err.message || err) + (before[t.id] ? ' The site still shows it as it was.' : ' It is not on the site.') });
      if (before[t.id]) trees.push(before[t.id]);
    }
  });
  there.trees.forEach(function (t) {
    if (known[t.id]) return;
    faults.push({ id: t.id, what: 'The Trees tab is missing ' + t.id + ', which the site still shows. Put the row back, or write yes under "hidden" to take a tree off the site.' });
    trees.push(t);
  });

  var next = { version: 1, updated: there.updated, trees: trees };
  var changed = JSON.stringify(next.trees) !== JSON.stringify(there.trees);
  // photographs of trees that were hidden go too
  var kept = {};
  trees.forEach(function (t) { t.photos.forEach(function (p) { kept[p.src] = kept[p.thumb] = true; }); });
  if (!changed && !files.length) return faults.concat(dropPhotos_(kept));
  next.updated = now_().slice(0, 10);

  files.forEach(function (f) { store_('put', f.path, f.bytes); });
  // written down first, so that a photograph is not forgotten when something goes wrong half way
  var drops = list_(props.getProperty('PHOTO_DROPS'));
  there.trees.forEach(function (t) {
    t.photos.forEach(function (p) { [p.src, p.thumb].forEach(function (path) { if (!kept[path] && drops.indexOf(path) < 0) drops.push(path); }); });
  });
  if (drops.length) props.setProperty('PHOTO_DROPS', JSON.stringify(drops));
  var entries = [entry_(dir + DATA, github_('post', 'git/blobs', { content: JSON.stringify(next, null, 1) + '\n', encoding: 'utf-8' }).sha)];

  var tree = github_('post', 'git/trees', { base_tree: base, tree: entries }).sha;
  var commit = github_('post', 'git/commits', { message: message, tree: tree, parents: [head] }).sha;
  github_('patch', 'git/refs/heads/' + branch, { sha: commit, force: false });
  return faults.concat(dropPhotos_(kept));
}

/** Deletes the photographs that the site no longer shows. What cannot be deleted now is tried again at the next update. */
function dropPhotos_(kept) {
  var props = props_();
  var left = list_(props.getProperty('PHOTO_DROPS')).filter(function (path) {
    if (kept[path]) return false;
    try {
      store_('delete', path);
      return false;
    } catch (err) {
      console.warn(err);
      return true;
    }
  });
  if (!left.length) {
    props.deleteProperty('PHOTO_DROPS');
    return [];
  }
  props.setProperty('PHOTO_DROPS', JSON.stringify(left));
  return [{ id: 'photographs', what: 'Photographs of a hidden tree could not be deleted yet, so somebody with their address can still open them. Open Published in the dashboard and choose "Send changes in the Sheet to the site" to try again.' }];
}

/** Puts one photograph in the photo store, or takes it out. */
function store_(method, path, bytes) {
  var key = props_().getProperty('PHOTO_KEY');
  if (!key) throw new Error('There is no key for the photographs yet. Add PHOTO_KEY under Project Settings, Script properties.');
  var options = { method: method, headers: { Authorization: 'Bearer ' + key }, muteHttpExceptions: true };
  if (bytes) {
    options.contentType = 'image/jpeg';
    options.payload = bytes;
  }
  var code = UrlFetchApp.fetch(settings_().photos + '/' + path, options).getResponseCode();
  if (code >= 300) throw new Error(code === 401 ? 'The photo store did not accept the key. Check PHOTO_KEY under Project Settings, Script properties.' : 'The photo store answered ' + code + '. Try again in a few minutes.');
}

function entry_(path, sha) { return { path: path, mode: '100644', type: 'blob', sha: sha }; }

function photoBytes_(f) {
  var bytes = null;
  try {
    var file = DriveApp.getFileById(f.id);
    var blob = f.small ? file.getThumbnail() || file.getBlob() : file.getBlob();
    bytes = stripJpeg_((blob.getContentType() === 'image/jpeg' ? blob : blob.getAs('image/jpeg')).getBytes());
  } catch (err) {
    console.warn(err);
  }
  if (!bytes) throw new Error('The photograph for ' + f.path + ' could not be read from Drive.');
  return bytes;
}

/** One row of the Trees tab as the app expects it. A mistake typed into the Sheet is found here, and its place is named. */
function toTree_(t) {
  var wrong = function (what) { throw new Error('Trees tab, ' + t.id + ': ' + what); };
  var number = function (key, min, max) {
    if (t[key] === '') return null;
    var n = Number(t[key]);
    if (!isFinite(n) || n < min || n > max) wrong('"' + t[key] + '" cannot be the ' + key + '.');
    return n;
  };
  if (!/^[A-Z]{3}-\d{4,6}$/.test(t.id)) wrong('the number is not written like MLE-0001.');
  if (STATUSES.indexOf(t.status) < 0) wrong('the status "' + t.status + '" is not one of ' + STATUSES.join(', ') + '.');
  if (t.ward && wards_().indexOf(t.ward) < 0) wrong('the ward "' + t.ward + '" is not one of ' + wards_().join(', ') + '.');
  var both = function (en, dv) {
    var text = {};
    if (t[en]) text.en = t[en];
    if (t[dv]) text.dv = t[dv];
    return text;
  };
  var out = { id: t.id, status: t.status, verified: t.verified === 'yes', species: t.species || null };
  var optional = function (key, value) { if (value && (typeof value !== 'object' || Object.keys(value).length)) out[key] = value; };
  optional('calledLocally', t.calledLocally);
  optional('name', both('nameEn', 'nameDv'));
  out.place = both('placeEn', 'placeDv');
  optional('ward', t.ward);
  optional('island', t.island);
  out.lat = number('lat', -90, 90);
  out.lng = number('lng', -180, 180);
  if (out.lat === null || out.lng === null) out.lat = out.lng = null;
  optional('privateLand', t.privateLand === 'yes');
  optional('girthCm', number('girthCm', 1, 3000));
  optional('heightM', number('heightM', 0.1, 80));
  optional('ageYears', number('ageYears', 1, 2000));
  optional('notes', both('notesEn', 'notesDv'));
  out.photos = list_(t.photos, wrong).map(function (p) {
    var photo = { src: p.src, thumb: p.thumb };
    if (p.alt) photo.alt = p.alt;
    if (p.credit) photo.credit = p.credit;
    if (p.date) photo.date = p.date;
    return photo;
  });
  out.history = list_(t.history, wrong).map(function (h) { return { status: h.status, date: h.date || '', reason: h.reason || '' }; });
  out.recorded = t.recorded;
  optional('credit', t.credit);
  optional('sources', list_(t.sources, wrong));
  return out;
}

/** `sent` holds the rows that went to the site as they are. */
function markSent_(sent) {
  locked_(function () {
    var done = {};
    sent.forEach(function (t) { if (t.hidden !== 'yes') list_(t.photos).forEach(function (p) { done[p.src] = true; }); });
    read_('Trees').forEach(function (t) {
      var photos = list_(t.photos);
      // a hidden tree's photographs were taken off the site, so they have to go again if it comes back
      var next = photos.map(function (p) {
        if (!p) return p;
        var copy = JSON.parse(JSON.stringify(p));
        if (done[p.src]) delete copy.waiting;
        else if (t.hidden === 'yes' && p.full) copy.waiting = true;
        return copy;
      });
      if (JSON.stringify(next) !== JSON.stringify(photos)) update_('Trees', t._row, { photos: JSON.stringify(next) });
    });
  });
}

function github_(method, path, payload, accept) {
  var token = props_().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('There is no GitHub key yet. Add GITHUB_TOKEN under Project Settings, Script properties.');
  var options = {
    method: method,
    headers: { Authorization: 'Bearer ' + token, Accept: accept || 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    muteHttpExceptions: true
  };
  if (payload) {
    options.contentType = 'application/json';
    options.payload = JSON.stringify(payload);
  }
  var response = UrlFetchApp.fetch('https://api.github.com/repos/' + repo_() + '/' + path, options);
  var code = response.getResponseCode();
  if (code < 300) return JSON.parse(response.getContentText());
  var err = new Error(
    code === 401 ? 'GitHub did not accept the key. It may have run out. Make a new one and put it in GITHUB_TOKEN.'
      : code === 403 || code === 404 ? 'The GitHub key cannot change this repository, or the branch does not exist (' + code + ').'
        : 'GitHub answered ' + code + '. Try again in a few minutes.');
  err.moved = method === 'patch' && (code === 409 || code === 422);
  throw err;
}

/* ---------- first use ---------- */

/** Run this once from the editor. It makes the Sheet and the folder, and copies in the trees already on record. */
function setup() {
  onlyFromEditor_();
  var props = props_();
  // before anything is made, so that a register is never set up with another island's name and numbers
  var name = settings_().name.en;
  if (!props.getProperty('SHEET_ID')) {
    var book = SpreadsheetApp.create('Last Trees of ' + name);
    props.setProperty('SHEET_ID', book.getId());
  }
  if (!props.getProperty('FOLDER_ID')) props.setProperty('FOLDER_ID', DriveApp.createFolder('Last Trees photographs (private)').getId());
  Object.keys(TABS).forEach(makeTab_);
  var file = book_();
  file.getSheets().forEach(function (sheet) { if (!TABS[sheet.getName()] && sheet.getLastRow() === 0) file.deleteSheet(sheet); });
  if (!read_('Trees').length) seed_();
  if (!props.getProperty('ADMINS')) props.setProperty('ADMINS', Session.getEffectiveUser().getEmail());
  console.log('Ready. The Sheet is ' + file.getUrl());
}

function onlyFromEditor_() {
  var who = Session.getActiveUser().getEmail();
  if (!who || who !== Session.getEffectiveUser().getEmail()) throw new Error('Run this from the script editor.');
}

function makeTab_(name) {
  var book = book_();
  if (book.getSheetByName(name)) return;
  var sheet = book.insertSheet(name);
  // plain text everywhere, so Sheets does not turn a date or a number into something else
  sheet.getRange(1, 1, sheet.getMaxRows(), TABS[name].length).setNumberFormat('@');
  sheet.getRange(1, 1, 1, TABS[name].length).setValues([TABS[name]]).setFontWeight('bold');
  sheet.setFrozenRows(1);
}

function seed_() {
  var site = raw_(props_().getProperty('SITE_DIR') || 'public/');
  // a copy in Drive, so a tree can be hidden and shown again without losing its photographs
  var copy = function (path) { return folder_().createFile(UrlFetchApp.fetch(settings_().photos + '/' + path).getBlob().setName(path.replace('photos/', ''))).getId(); };
  JSON.parse(UrlFetchApp.fetch(site + DATA).getContentText()).trees.forEach(function (t) {
    t.photos.forEach(function (p) { p.full = copy(p.src); p.small = copy(p.thumb); });
    append_('Trees', {
      id: t.id, status: t.status, verified: t.verified ? 'yes' : '', species: t.species, calledLocally: t.calledLocally,
      nameEn: (t.name || {}).en, nameDv: (t.name || {}).dv, placeEn: t.place.en, placeDv: t.place.dv, ward: t.ward, island: t.island,
      lat: t.lat, lng: t.lng, privateLand: t.privateLand ? 'yes' : '', girthCm: t.girthCm, heightM: t.heightM, ageYears: t.ageYears,
      notesEn: (t.notes || {}).en, notesDv: (t.notes || {}).dv, photos: JSON.stringify(t.photos), history: JSON.stringify(t.history),
      recorded: t.recorded, credit: t.credit, sources: t.sources ? JSON.stringify(t.sources) : ''
    });
  });
}

/** Optional. Brings the records from the old form's Sheet into Submissions, so you can review them in the dashboard. */
function importOld() {
  onlyFromEditor_();
  var old = SpreadsheetApp.openById(props_().getProperty('OLD_SHEET_ID') || '15WS4SdPekAjyTJK-HVWDtYJSFPi3fs5TbqWBhABFQlg').getSheets()[0];
  var values = old.getDataRange().getValues();
  var head = values.shift();
  var kinds = { 'Standing': 'standing', 'Cut down': 'lost', 'Cut back': 'cutback' };
  var had = {};
  read_('Submissions').forEach(function (s) { had[s.id] = true; });
  var count = 0;
  values.forEach(function (row) {
    var get = function (name) {
      var value = row[head.indexOf(name)];
      if (value instanceof Date) return Utilities.formatDate(value, 'Indian/Maldives', 'yyyy-MM-dd');
      return String(value === undefined || value === null ? '' : value).trim();
    };
    var id = 'old-' + get('Ref');
    if (!get('Ref') || had[id]) return;
    var photos = get('Photos').split('\n').map(function (link) { return (/[-\w]{25,}/.exec(link) || [''])[0]; }).filter(Boolean);
    var pin = pin_({ lat: get('Lat'), lng: get('Lng') });
    append_('Submissions', {
      id: id, received: get('Received').slice(0, 10), state: 'new', kind: 'new', status: kinds[get('Recording')] || 'standing',
      date: validDate_(get('Happened when')) ? get('Happened when') : '',
      reason: REASONS.indexOf(get('Happened why')) >= 0 ? get('Happened why') : '',
      place: get('Where'), ward: wards_().indexOf(get('Ward')) >= 0 ? get('Ward') : '', lat: pin.lat, lng: pin.lng,
      species: /^[a-z0-9-]{1,60}$/.test(get('Species')) ? get('Species') : '', speciesText: get('Species as named'), notes: get('Notes'), privateLand: get('Private land') ? 'yes' : '',
      name: get('Submitter'), email: get('Email'), people: get('People check') ? 'yes' : '', consent: 'yes',
      photos: JSON.stringify(photos.map(function (file) { return { full: file, small: '' }; })), lang: get('Form language')
    });
    count++;
  });
  console.log(count + ' records brought across. The old Sheet was not changed.');
}

/* ---------- small things ---------- */

function props_() { return PropertiesService.getScriptProperties(); }
function book_() { return SpreadsheetApp.openById(props_().getProperty('SHEET_ID')); }
function folder_() { return DriveApp.getFolderById(props_().getProperty('FOLDER_ID')); }
function stamp_(date) { return Utilities.formatDate(date, 'Indian/Maldives', 'yyyy-MM-dd HH:mm'); }
function now_() { return stamp_(new Date()); }
function json_(value) { return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON); }
function log_(who, what) { append_('Log', { when: now_(), who: who, what: what }); }
function pending_() { return read_('Submissions').filter(function (s) { return s.state === 'new'; }).length; }

function admins_() { return String(props_().getProperty('ADMINS') || '').toLowerCase().split(/[\s,]+/).filter(Boolean); }
function isAdmin_() {
  var who = String(Session.getActiveUser().getEmail() || '').toLowerCase();
  return Boolean(who) && admins_().indexOf(who) >= 0;
}
function requireAdmin_() {
  if (!isAdmin_()) throw new Error('Only the people who run this register can do that.');
  return Session.getActiveUser().getEmail();
}

function list_(text, wrong) {
  if (!text) return [];
  try {
    var value = JSON.parse(text);
    if (Array.isArray(value) && !(wrong && value.some(function (one) { return one === null; }))) return value;
  } catch (err) {
    // handled below
  }
  if (wrong) wrong('photos, history or sources is not written correctly.');
  return [];
}

function picture_(id) {
  try {
    var blob = DriveApp.getFileById(id).getBlob();
    return 'data:' + (/^image\/(jpeg|png|webp)$/.test(blob.getContentType()) ? blob.getContentType() : 'image/jpeg') + ';base64,' + Utilities.base64Encode(blob.getBytes());
  } catch (err) {
    return '';
  }
}

/* ---------- which island this is: island.json in its repository says ---------- */

function repo_() {
  var own = props_().getProperty('REPO');
  if (own) return own;
  // the first register was set up before this was a setting
  if (props_().getProperty('SHEET_ID')) return APP;
  throw new Error('Add the script property REPO first: the name of your repository on GitHub, such as owner/name.');
}

function raw_(path) { return 'https://raw.githubusercontent.com/' + repo_() + '/' + (props_().getProperty('BRANCH') || 'main') + '/' + path; }

var SETTINGS = null;
/** The last copy that worked is kept, so records still arrive when GitHub does not answer. */
function settings_() {
  if (SETTINGS) return SETTINGS;
  var cache = CacheService.getScriptCache();
  var text = cache.get('island');
  if (!text) {
    try {
      text = UrlFetchApp.fetch(raw_('island.json')).getContentText();
      var found = JSON.parse(text);
      if (!/^[A-Z]{3}$/.test(found.code) || !found.name.en || !Array.isArray(found.wards) || !Array.isArray(found.otherCodes)) throw new Error('island.json is not complete.');
      if (props_().getProperty('ISLAND') !== text) props_().setProperty('ISLAND', text);
    } catch (err) {
      text = props_().getProperty('ISLAND');
      if (!text) throw err;
      console.warn(err);
    }
    cache.put('island', text, 3600);
  }
  return SETTINGS = JSON.parse(text);
}

/** The app shows a new ward as soon as it is published, so an unknown one is looked up again, at most once a minute. */
function wardsFor_(ward) {
  if (typeof ward !== 'string' || !/^[a-z][a-z0-9-]{0,39}$/.test(ward) || wards_().indexOf(ward) >= 0) return wards_();
  var cache = CacheService.getScriptCache();
  if (!cache.get('ward')) {
    cache.put('ward', 'looked', 60);
    cache.remove('island');
    SETTINGS = null;
  }
  return wards_();
}

function wards_() { return settings_().wards.map(function (w) { return w.id; }); }
function codes_() { return [settings_().code].concat(settings_().otherCodes.map(function (one) { return one.code; }), ELSEWHERE); }

function species_() {
  var cache = CacheService.getScriptCache();
  var had = cache.get('species');
  if (had) return JSON.parse(had);
  try {
    var list = JSON.parse(UrlFetchApp.fetch('https://raw.githubusercontent.com/' + APP + '/' + (repo_() === APP ? props_().getProperty('BRANCH') || 'main' : 'islands') + '/src/data/species.json').getContentText()).map(function (s) { return { id: s.id, en: s.en, sci: s.sci }; });
    cache.put('species', JSON.stringify(list), 21600);
    return list;
  } catch (err) {
    return [];
  }
}

/* A cell that starts with one of these would run as a formula. An invisible character in front stops that. */
var GUARD = '\u200b';
function toCell_(value) {
  var text = value === undefined || value === null ? '' : String(value);
  return /^[=+\-@\t\r']/.test(text) ? GUARD + text : text;
}
function fromCell_(text) { return text.charAt(0) === GUARD ? text.slice(1) : text; }

function read_(name) {
  var sheet = book_().getSheetByName(name);
  if (!sheet || sheet.getLastRow() < 2) return [];
  var values = sheet.getRange(1, 1, sheet.getLastRow(), sheet.getLastColumn()).getDisplayValues();
  var head = values[0];
  return values.slice(1).map(function (row, i) {
    var record = { _row: i + 2 };
    head.forEach(function (key, c) { if (key) record[key] = fromCell_(row[c]).trim(); });
    return record;
  }).filter(function (record) { return record.id || record.when; });
}
function find_(name, id) { return read_(name).filter(function (r) { return r.id === id; })[0] || null; }

function append_(name, record) {
  var sheet = book_().getSheetByName(name);
  var row = sheet.getLastRow() + 1;
  if (row > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), 200);
  var head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  sheet.getRange(row, 1, 1, head.length).setNumberFormat('@').setValues([head.map(function (key) { return toCell_(record[key]); })]);
}
function update_(name, row, changes) {
  var sheet = book_().getSheetByName(name);
  var head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  Object.keys(changes).forEach(function (key) {
    var column = head.indexOf(key) + 1;
    if (column) sheet.getRange(row, column).setNumberFormat('@').setValue(toCell_(changes[key]));
  });
}
