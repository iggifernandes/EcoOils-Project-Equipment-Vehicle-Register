// VERSION 1.9.6 | Heavy Equipment & Vehicle Register backend | 2026-11-28
const VERSION = '1.9.6';
const SESSION_DAYS = 30; // how long a sign-in stays valid on a device
const DOC_FOLDER_ID = '1V4oGSyvksaeVSVuAS5dRdMwiHJoGArPc'; // Drive folder "Equipment-&-Vehicle-Register": uploaded documents are stored here, one subfolder per entry
const ADMIN_EMAIL = 'Ignatius.Ambrosio@ecooils.com.my'; // seeded as first HSSE user by setup()

const EQ_H_BASE = ['ID','Category','Type','MakeModel','PlateSerial','Company','OperatorName','OperatorLicenceClass','Status','LocationStatus','NextInspection','DecisionNote','Remarks','SubmittedBy','SubmittedAt','DecidedBy','DecidedAt','UpdatedAt','YearMfg','CertOutside','AgeOverride','InspBy','InspAt','InspRes','InspChk','InspNote'];
const EQ_H = EQ_H_BASE.concat(['InsMode', 'SiteUse']); // InsMode: 'policy' (insurance policy) or 'ack' (signed Insurance Responsibility Acknowledgement); the other document is hidden for that entry
const DOC_H = ['DocID','ItemID','DocType','Number','Expiry','FileName','FileId','UploadedBy','UploadedAt','Verified','VerifiedBy','VerifiedAt','Note','Current','RemoveReq'];
const ST_H = ['StickerNo','ItemID','Token','IssuedAt','IssuedBy','Status','PrintCount','PrintedAt','PrintedBy','ReprintAllowed','ReprintReason','VoidReason','VoidedBy','VoidedAt'];
const IN_H = ['InspID','ItemID','Date','Inspector','Kind','Result','Checklist','Notes'];
const AU_H = ['Time','User','Action','ItemID','Detail'];
const CT_H = ['ContactID','Company','Role','Name','Email','Active','Reminders'];
const RL_H = ['Key','SentAt'];
const SS_H = ['TokenHash','Email','Expires'];
const CT_ROLES = ['Logistics', 'HR', 'HSSE'];
const REMIND_AT = [30, 14, 7, 3, 0];   // days before expiry when a reminder is sent
const REMIND_LONG = [60, 30, 14, 7, 3, 0]; // documents that take weeks to renew get an earlier first reminder
const LONG_LEAD = ['silo', 'rep', 'sio', 'kir', 'sim', 'stnk', 'swd']; // SILO, PJK3 report, operator SIO, KIR, SIM, STNK
const EXPIRED_EVERY_DAYS = 3;          // after expiry the reminder repeats every 3 days
const MAIL_NAME = 'EcoOils HSSE | Heavy Equipment & Vehicle Register';
const INSPECTION_ALERT_TO = ['Ignatius.Ambrosio@ecooils.com.my']; // who is emailed when an entry is submitted for inspection (add more addresses here)
const REPLY_TO = ADMIN_EMAIL;           // replies to every email from the register land here (your company mailbox)
const MAIL_FROM = ADMIN_EMAIL;         // shown as the sender when it is a verified Gmail "Send mail as" alias, otherwise used as Reply-To
const USER_H = ['Email','Name','Role','Company','Active','Salt','Hash'];
const VF_H = ['VerID','ItemID','Plate','Company','Type','DateTime','By','ByName','ByRole','Result','Reason','Note']; // on-site arrival verifications (append-only)

const MAX_BYTES = 4 * 1024 * 1024;
const MIMES = ['application/pdf', 'image/jpeg', 'image/png'];
// Heavy equipment that travels on public roads on its own wheels: also needs STNK and PKB vehicle tax, like a vehicle.
const ROAD_EQ = ['Truck-mounted crane / boom truck', 'Knuckle boom / loader crane'];
const KIR_EXEMPT = ['Light vehicle', 'Motorcycle'];
// Lifting equipment (needs the rigger / signalman certificate and the wire-rope and hook check). Keep in step with LIFTT in index.html.
const LIFT = ['Mobile crane', 'All-terrain crane', 'Rough-terrain crane', 'Truck-mounted crane / boom truck', 'Knuckle boom / loader crane', 'Pick and carry crane', 'Crawler crane', 'Mini / spider crane', 'Tower crane', 'Overhead / gantry crane', 'Telescopic handler (telehandler)', 'Pipelayer / side boom', 'Hoist / chain block'];
const REINSPECT_DAYS = 30; // periodic (monthly) re-inspection interval: change here
const MAX_AGE = { 'Vehicle': 5, 'Heavy Equipment': 10 }; // maximum age in years (IC HSSE requirement)
// Parking-only units (not used for construction work): HSSE may also mark these items N/A. Brakes, tyres, lights, leaks, body and plate always stay mandatory.
const PARK_NA = ['contain', 'elcb', 'rev', 'chock', 'jack', 'ivms', 'cargo', 'cones', 'rotary', 'spark', 'fire', 'aid', 'triangle', 'horn', 'belts', 'mirrors', 'glass', 'interior', 'hyd', 'steer', 'safety', 'alarms', 'rops', 'guards', 'under', 'rope'];
// HSSE may mark any item N/A. Core items (lights, brakes, tyres, leaks, body, plate) need the reason written in the inspection notes.
const CORE_ITEMS = ['lights', 'brakes', 'tyres', 'leaks', 'body', 'plate'];
function naOk_(k, chk) { return true; }
function coreNa_(chk, notes) { if (chk && CORE_ITEMS.some(k => chk[k] === 'na') && !String(notes || '').trim()) throw new Error('N/A on lights, brakes, tyres, leaks, body or plate needs a reason in the inspection notes'); }
const NA_OK = ['contain', 'elcb', 'rev', 'chock', 'jack', 'ivms', 'cargo', 'cones', 'rotary', 'spark']; // checklist items HSSE may mark N/A where the item does not apply to that vehicle / equipment
const INSP_KINDS = ['Pre-mobilisation', 'Site', 'Monthly'];
function ageInfo(it) {
  const y = parseInt(it.YearMfg, 10), max = MAX_AGE[it.Category] || 10;
  if (!y) return { year: 0, age: null, max: max, over: false };
  const age = parseInt(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy'), 10) - y;
  return { year: y, age: age, max: max, over: age > max };
}

// Required documents. exp: 1 = expiry required, 2 = expiry optional, 0 = none. num: document number required.
const DOCL = { vperm: 'Company transport permit (izin angkutan) or NIB', sim2: 'Second driver SIM', ph_f: 'Photo: front', ph_r: 'Photo: rear', ph_l: 'Photo: left side', ph_rt: 'Photo: right side', end: 'Disnaker Sumut endorsement', ind: 'Driver / operator site induction certificate', swd: 'SWDKLLJ accident fund (Jasa Raharja)', stnk: 'STNK', pkb: 'PKB vehicle tax', own: 'Ownership (BPKB copy) or rental agreement', ins: 'Insurance (policy OR signed Insurance Responsibility Acknowledgement)', insack: 'Insurance Responsibility Acknowledgement (signed)', sim: 'Driver SIM', mcu: 'Medical fit (MCU)', ddc: 'Defensive driving certificate', photo: 'Photos', idplate: 'Equipment identification plate photo', chk: 'Pre-mobilisation checklist', kir: 'KIR periodic test', b3: 'B3 permit / TREM card / SDS', silo: 'SILO', rep: 'PJK3 inspection & load test report', sio: 'Operator SIO', rig: 'Rigger / signalman certificate', man: 'Manual / load chart / data plate', mnt: 'Maintenance record' };

const IDPLATE_FROM = '2026-11-17'; // identification plate photo is required for all Heavy Equipment from this date; entries approved earlier are not penalised until re-inspection
const PHOTO_SIDES = ['ph_f', 'ph_r', 'ph_l', 'ph_rt']; // v1.9.0: four mandatory side photos (front, rear, left, right); 'photo' is now only for extra photos
const PHOTO4_FROM = '2026-11-25'; // entries approved before this date are not penalised for missing side photos until they are inspected again
const OPTIONAL_DOCS = ['own', 'insack', 'photo', 'sim2']; // ownership/rental agreement is a commercial matter between the IC and its vendor
// v1.9.1 Off-site-only vehicles (staff transport outside the project, never enter site): no site induction, QR says OFF-SITE ONLY and is valid to the earliest document expiry.
function offsite_(i) { return i && i.Category === 'Vehicle' && i.SiteUse === 'offsite'; }
function bus_(i) { return offsite_(i) && i.Type === 'Bus / minibus'; } // hired off-site bus (outing / staff transport)
// Insurance mode: 'ack' = signed acknowledgement letter replaces the policy for this entry. Older entries with no choice yet and an acknowledgement on file count as 'ack'.
function insMode_(i, docs) {
  if (i.InsMode === 'ack' || i.InsMode === 'policy') return i.InsMode;
  return docs && docs.some(d => d.ItemID === i.ID && d.DocType === 'insack' && isTrue(d.Current)) ? 'ack' : 'policy';
}
function docRules(i, docs) {
  const R = [], ack = insMode_(i, docs) === 'ack';
  if (i.Category === 'Vehicle') {
    R.push(['stnk', 1, 1], ['pkb', 1, 0], ['swd', 1, 0], ['own', 2, 0], ack ? ['insack', 0, 0] : ['ins', 1, 0], ['sim', 1, 1], ['ind', 2, 1], ['mcu', 1, 0], ['ddc', 1, 0], ['ph_f', 0, 0], ['ph_r', 0, 0], ['ph_l', 0, 0], ['ph_rt', 0, 0], ['photo', 0, 0], ['chk', 0, 0]);
    if (KIR_EXEMPT.indexOf(i.Type) < 0) R.push(['kir', 1, 1]);
    if (bus_(i)) R.push(['vperm', 2, 0], ['sim2', 1, 1]); // v1.9.2: operator's transport permit or NIB; optional second driver
    if (i.Type === 'Tanker truck') R.push(['b3', 2, 0]);
  } else {
    R.push(['idplate', 0, 0]);
    if (ROAD_EQ.indexOf(i.Type) >= 0) R.push(['stnk', 1, 1], ['pkb', 1, 0]);
    R.push(['silo', 1, 1], ['rep', 1, 1]);
    if (i.CertOutside === 'Yes') R.push(['end', 2, 0]); // certificate issued outside Sumatera Utara must be endorsed by Disnaker Sumut
    R.push(['sio', 1, 1], ['ind', 2, 1], ['mcu', 1, 0], ack ? ['insack', 0, 0] : ['ins', 1, 0], ['own', 2, 0], ['man', 0, 0], ['mnt', 0, 0], ['ph_f', 0, 0], ['ph_r', 0, 0], ['ph_l', 0, 0], ['ph_rt', 0, 0], ['photo', 0, 0], ['chk', 0, 0]);
    if (LIFT.indexOf(i.Type) >= 0) R.push(['rig', 1, 1]);
  }
  // Optional documents (not required for approval or fitness): commercial arrangements between the IC and its vendor.
  return R.filter(r => !(r[0] === 'ind' && offsite_(i)) && !(r[0] === 'mcu' && bus_(i))).map(r => ({ k: r[0], exp: r[1], num: !!r[2], opt: (OPTIONAL_DOCS.indexOf(r[0]) >= 0 && r[0] !== 'insack') || (PHOTO_SIDES.indexOf(r[0]) >= 0 && i.Status === 'Approved' && String(i.DecidedAt || '').slice(0, 10) < PHOTO4_FROM) || (r[0] === 'idplate' && i.Status === 'Approved' && String(i.DecidedAt || '').slice(0, 10) < IDPLATE_FROM) }));
}

function inspItems(i) {
  if (i.Category === 'Vehicle') {
    const L = ['lights', 'brakes', 'tyres', 'horn', 'rev', 'belts', 'mirrors', 'leaks', 'fire', 'aid', 'chock', 'triangle', 'jack', 'glass', 'body', 'ivms', 'interior'];
    if (i.Type === 'Truck' || i.Type === 'Tanker truck' || i.Type === 'Pickup / light truck') L.push('cargo');
    if (i.Type === 'Bus / minibus') L.push('pbelts', 'pexit'); // passenger seatbelts, emergency exits and hammer
    if (i.Type === 'Truck' || i.Type === 'Tanker truck' || i.Type === 'Foco truck') L.push('cones', 'rotary', 'spark'); // transporters
    return L;
  }
  return ['hyd', 'steer', 'safety', 'alarms', 'rops', 'guards', 'under', 'fire', 'aid', 'plate', 'leaks', 'spark', 'body', 'chock', 'triangle', 'jack', 'cones', 'rotary', 'contain', 'elcb'].concat(LIFT.indexOf(i.Type) >= 0 ? ['rope'] : []);
}

// ---------- ONE-TIME SETUP: run once from the Apps Script editor ----------
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  [['Equipment', EQ_H], ['Documents', DOC_H], ['Stickers', ST_H], ['Inspections', IN_H], ['Audit', AU_H], ['Contacts', CT_H], ['ReminderLog', RL_H], ['Sessions', SS_H], ['Training', TRAIN_H], ['Warnings', WARN_H], ['Users', USER_H], ['Verifications', VF_H]].forEach(p => {
    const sh = ss.getSheetByName(p[0]) || ss.insertSheet(p[0]);
    if (sh.getLastRow() === 0) sh.appendRow(p[1]); else sh.getRange(1, 1, 1, p[1].length).setValues([p[1]]);
    sh.getRange(2, 1, sh.getMaxRows() - 1, p[1].length).setNumberFormat('@');
  });
  const us = ss.getSheetByName('Users');
  if (us.getLastRow() === 1) us.appendRow([ADMIN_EMAIL, 'Iggy', 'HSSE', 'EcoOils', true, '', '']); // no PIN: set via "Forgot PIN" in the app
  DriveApp.getFolderById(DOC_FOLDER_ID); // fails here if this account cannot open the documents folder
  installTrigger(); // daily 07:00 expiry reminders to the Contacts sheet recipients
}

// ---------- HTTP ----------
function doGet() { return out({ ok: true, service: 'Heavy Equipment & Vehicle Register', version: VERSION }); }

function doPost(e) {
  try {
    const r = JSON.parse(e.postData.contents);
    switch (r.action) {
      case 'requestReset': return out(requestReset(r.email));
      case 'setPin':       return out(setPin(r.email, r.code, r.pin));
      case 'login':        return out(login(r.email, r.pin, r.keep));
      case 'vendorCode':   return out(vendorCode(r.email, r.company));
      case 'vendorRegister': return out(withLock_(() => vendorRegister(r)));
      case 'verify':       return out(verifyPublic(r.id, r.t));
      case 'verifyTraining': return out(verifyTraining(r.id, r.t));
      case 'trainLinkInfo':  return out(trainLinkInfo(r.tl));
      case 'pubGrade':       return out(pubGrade(r.tl, r.answers));
      case 'pubSaveTraining': return out(withLock_(() => pubSaveTraining(r.tl, r)));
      case 'pubGetTraining': return out(pubGetTraining(r.tl, r.trainId, r.t));
      case 'logout':       return out(logout(r.token));
    }
    const user = auth(r.token);
    if (user.officer && MGR_ONLY[r.action]) throw new Error('Only the HSSE Manager can do this');
    const lock = LockService.getScriptLock(); lock.waitLock(30000);
    try {
      switch (r.action) {
        case 'list':           return out(listAll(user));
        case 'saveItem':       return out(saveItem(user, r.item));
        case 'setInsMode':     return out(setInsMode(user, r.itemId, r.mode));
        case 'setLocation':    return out(setLocation(user, r.itemId, r.location));
        case 'deleteItem':     return out(deleteItem(user, r.itemId, r.pin, r.reason));
        case 'submit':         return out(submitItem(user, r.itemId, r.confirmed));
        case 'uploadDoc':      return out(uploadDoc(user, r));
        case 'getFile':        return out(getFile(user, r.docId));
        case 'verifyDoc':      return out(verifyDoc(user, r.docId, r.result, r.note));
        case 'withdrawDoc':    return out(withdrawDoc(user, r.docId));
        case 'requestRemoval': return out(requestRemoval(user, r.docId, r.reason));
        case 'voidDoc':        return out(voidDoc(user, r.docId, r.reason));
        case 'reconsiderDoc':  return out(reconsiderDoc(user, r.docId));
        case 'declineRemoval': return out(declineRemoval(user, r.docId));
        case 'editDocExpiry':  return out(editDocExpiry(user, r.docId, r.expiry, r.reason));
        case 'moveDoc':        return out(moveDoc(user, r.docId, r.toItemId));
        case 'approve':        return out(approve(user, r.itemId, r.checklist, r.notes, r.kind));
        case 'recordInspection': return out(recordInspection(user, r.itemId, r.checklist, r.notes, r.kind, r.result));
        case 'ageOverride':    return out(ageOverride(user, r.itemId, r.reason));
        case 'reject':         return out(reject(user, r.itemId, r.note));
        case 'voidItem':       return out(voidItem(user, r.itemId, r.reason));
        case 'printSticker':   return out(printSticker(user, r.itemId));
        case 'allowReprint':   return out(allowReprint(user, r.itemId, r.reason));
        case 'listOfficers':   return out(listOfficers(user));
        case 'saveOfficer':    return out(saveOfficer(user, r.officer));
        case 'setOfficerActive': return out(setOfficerActive(user, r.email, !!r.on));
        case 'verifyArrival':  return out(verifyArrival(user, r));
        case 'listVerifications': return out(listVerifications(user, r.itemId));
        case 'listContacts':   return out(listContacts(user));
        case 'saveContact':    return out(saveContact(user, r.contact));
        case 'removeContact':  return out(removeContact(user, r.contactId));
        case 'gradeTraining':  return out(gradeTraining(user, r.answers, r.module));
        case 'listVendors':    return out(listVendors(user));
        case 'issueCode':      return out(issueCode(user, r.email, r.send));
        case 'decideVendor':   return out(decideVendor(user, r));
        case 'saveTraining':   return out(saveTraining(user, r));
        case 'createTrainLink': return out(createTrainLink(user, r));
        case 'saveSignature':  return out(saveSignature(user, r));
        case 'getMySignature': return out(getMySignature(user));
        case 'signDoc':        return out(signDoc(user, r));
        case 'getDocSigns':    return out(getDocSigns(user, r.docId));
        case 'removeDocSign':  return out(removeDocSign(user, r.signId));
        case 'addDocNote':     return out(addDocNote(user, r));
        case 'removeDocNote':  return out(removeDocNote(user, r.noteId));
        case 'listTraining':   return out(listTraining(user));
        case 'getTraining':    return out(getTraining(user, r.trainId));
        case 'listWarnings':   return out(listWarnings(user));
        case 'issueWarning':   return out(issueWarning(user, r));
        case 'withdrawWarning': return out(withdrawWarning(user, r.warnId, r.reason));
        case 'forceReminders': return out(forceReminders(user, r.p || {}));
        case 'setContactReminders': return out(setContactReminders(user, r.contactId, !!r.on));
        case 'getRemindSettings': return out(getRemindSettings(user));
        case 'setRemindSettings': return out(setRemindSettings(user, r.hour, !!r.weekdays));
        case 'sendRemindersNow': needHSSE(user); return out({ ok: true, sent: sendReminders() });
      }
    } finally { lock.releaseLock(); }
    return out({ ok: false, error: 'Unknown action' });
  } catch (err) {
    return out({ ok: false, error: String(err.message || err) });
  }
}
// Sends as MAIL_FROM when Gmail has it as a verified alias (Settings > Accounts > Send mail as); otherwise the sender is the
// script owner's account, with MAIL_NAME as the display name and replies going to MAIL_FROM.
function sendMail(to, subject, body) {
  try {
    const al = GmailApp.getAliases().map(a => a.toLowerCase());
    if (al.indexOf(MAIL_FROM.toLowerCase()) >= 0) { GmailApp.sendEmail(to, subject, body, { from: MAIL_FROM, name: MAIL_NAME, replyTo: REPLY_TO }); return 'alias'; }
  } catch (e) { /* Gmail not authorised or alias not set up: use the fallback below */ }
  MailApp.sendEmail(to, subject, body, { name: MAIL_NAME, replyTo: REPLY_TO });
  return 'default';
}
function mailCheck() { // run once from the editor: tells you which sender will be used
  console.log(GmailApp.getAliases().map(a => a.toLowerCase()).indexOf(MAIL_FROM.toLowerCase()) >= 0 ? 'Emails will be sent FROM ' + MAIL_FROM : 'Alias not set up: emails come from the script owner account, replies go to ' + MAIL_FROM);
}
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// ---------- generic sheet helpers ----------
function sheet(n) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(n);
  if (!sh && n === 'Verifications') { // created automatically the first time it is needed
    sh = ss.insertSheet(n);
    sh.appendRow(VF_H);
    sh.getRange(2, 1, sh.getMaxRows() - 1, VF_H.length).setNumberFormat('@');
  }
  return sh;
}
function norm(e) { return String(e || '').trim().toLowerCase(); }
function isTrue(v) { return v === true || String(v).toUpperCase() === 'TRUE'; }
function iso() { return new Date().toISOString(); }
function todayStr() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function plusDays(n) { return Utilities.formatDate(new Date(Date.now() + n * 864e5), Session.getScriptTimeZone(), 'yyyy-MM-dd'); }
function fmtDate(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return v === null || v === undefined ? '' : String(v);
}
var ENS_ = {};
// Adds missing header cells / columns once per run, so a new column (such as InsMode) needs no manual sheet edit.
function ensureCols_(name, H) {
  if (ENS_[name]) return; ENS_[name] = 1;
  const sh = sheet(name); if (!sh) return;
  if (sh.getMaxColumns() < H.length) sh.insertColumnsAfter(sh.getMaxColumns(), H.length - sh.getMaxColumns());
  const hr = sh.getRange(1, 1, 1, H.length), hdr = hr.getValues()[0]; let ch = false;
  H.forEach((h, j) => { if (!hdr[j]) { hdr[j] = h; ch = true; } });
  if (ch) hr.setValues([hdr]);
}
function readAll(name, H) {
  ensureCols_(name, H);
  const v = sheet(name).getDataRange().getValues(), out = [];
  for (let i = 1; i < v.length; i++) {
    const o = { _row: i + 1 };
    H.forEach((h, j) => o[h] = fmtDate(v[i][j]));
    if (o[H[0]]) out.push(o);
  }
  return out;
}
function rowVals(H, o) { return H.map(h => o[h] === undefined || o[h] === null ? '' : o[h]); }
function writeRow(name, H, o) { ensureCols_(name, H); sheet(name).getRange(o._row, 1, 1, H.length).setValues([rowVals(H, o)]); }
function addRow(name, H, o) { ensureCols_(name, H); sheet(name).appendRow(rowVals(H, o)); }
function strip(o) { const c = Object.assign({}, o); delete c._row; return c; }
function audit(user, action, itemId, detail) { addRow('Audit', AU_H, { Time: iso(), User: user.email, Action: action, ItemID: itemId, Detail: detail || '' }); }

// ---------- AUTH (PIN only via email reset) ----------
function findUser(email) {
  const v = sheet('Users').getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    if (norm(v[i][0]) === norm(email) && String(v[i][4]).toUpperCase() !== 'FALSE') return { row: i + 1, vals: v[i] };
  }
  return null;
}
function hash(salt, pin) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, salt + ':' + pin)); }

function requestReset(email) {
  const u = findUser(email);
  if (u) { // same response whether or not the email exists
    const code = String(Math.floor(100000 + Math.random() * 900000));
    CacheService.getScriptCache().put('reset_' + norm(email), code, 900);
    sendMail(email, 'Heavy Equipment & Vehicle Register - PIN reset code',
      'Your one-time code is ' + code + '. It is valid for 15 minutes.\nIf you did not request this, ignore this email.');
  }
  return { ok: true };
}
function setPin(email, code, pin) {
  if (!/^\d{4,8}$/.test(String(pin))) throw new Error('PIN must be 4 to 8 digits');
  const cache = CacheService.getScriptCache(), key = 'reset_' + norm(email), u = findUser(email);
  if (!u || cache.get(key) !== String(code)) throw new Error('Invalid or expired code');
  const salt = Utilities.getUuid();
  sheet('Users').getRange(u.row, 6, 1, 2).setValues([[salt, hash(salt, pin)]]);
  cache.remove(key);
  dropSessions(s => norm(s.Email) === norm(email)); // a PIN reset signs the user out everywhere
  return { ok: true };
}
function login(email, pin, keep) {
  const cache = CacheService.getScriptCache(), fk = 'fail_' + norm(email);
  if (Number(cache.get(fk) || 0) >= 5) throw new Error('Too many attempts. Try again in 15 minutes or reset your PIN.');
  const u = findUser(email);
  if (!u || !u.vals[5] || hash(u.vals[5], String(pin)) !== u.vals[6]) {
    cache.put(fk, String(Number(cache.get(fk) || 0) + 1), 900);
    throw new Error('Wrong email or PIN. Use "Forgot PIN" to set one.');
  }
  cache.remove(fk);
  vendorGuard_(u);
  const user = userObj(u);
  return { ok: true, token: newSession(u.vals[0], keep === false ? 1 : SESSION_DAYS), user: user, days: keep === false ? 1 : SESSION_DAYS };
}
// ---------- sessions (stay signed in for SESSION_DAYS; only a hash of the token is stored) ----------
function tokenHash(t) { return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'tok:' + t)); }
function sessSheet() {
  let sh = sheet('Sessions');
  if (!sh) {
    sh = SpreadsheetApp.getActiveSpreadsheet().insertSheet('Sessions');
    sh.appendRow(SS_H);
    sh.getRange(2, 1, sh.getMaxRows() - 1, SS_H.length).setNumberFormat('@');
  }
  return sh;
}
function dropSessions(pred) { // delete matching rows, bottom first
  const sh = sessSheet(), rows = readAll('Sessions', SS_H).filter(pred).map(r => r._row).sort((a, b) => b - a);
  rows.forEach(r => sh.deleteRow(r));
}
function newSession(email, days) {
  const sh = sessSheet(), now = iso();
  dropSessions(s => s.Expires < now); // tidy expired sessions
  const token = Utilities.getUuid() + Utilities.getUuid();
  sh.appendRow([tokenHash(token), email, new Date(Date.now() + (days || SESSION_DAYS) * 864e5).toISOString()]);
  return token;
}
function auth(token) {
  sessSheet();
  const s = token && readAll('Sessions', SS_H).filter(x => x.TokenHash === tokenHash(token))[0];
  if (!s || s.Expires < iso()) throw new Error('Session expired. Please sign in again.');
  const u = findUser(s.Email); // role changes and deactivation apply immediately
  if (!u) throw new Error('Session expired. Please sign in again.');
  vendorGuard_(u);
  return userObj(u);
}
function logout(token) {
  if (token) { const h = tokenHash(token); dropSessions(s => s.TokenHash === h); }
  return { ok: true };
}
// Manager = the ADMIN_EMAIL account (recognised automatically at sign-in). HSSE Officer = EcoOils user whose Role is "HSSE Officer" (added by the Manager in Admin).
function isManager(u) { return norm(u.email) === norm(ADMIN_EMAIL); }
function needManager(u) { if (!isManager(u)) throw new Error('Manager rights required'); }
function userObj(u) {
  const co = u.vals[3], officer = norm(co) === 'ecooils' && norm(u.vals[2]).indexOf('hsse officer') === 0;
  const o = { email: u.vals[0], name: u.vals[1], role: effRole(u.vals[2], co), company: co, manager: norm(u.vals[0]) === norm(ADMIN_EMAIL), officer: officer };
  if (norm(u.vals[2]) === 'vendor') { const v = vendorRow_(u.vals[0]); o.vendor = true; o.vendorStatus = v ? v.Status : ''; o.tripDate = v ? v.TripDate : ''; }
  return o;
}
// Sheet wording is forgiving: "HSSE Manager", "hsse", "Admin" at EcoOils = HSSE; any contractor company = IC; "viewer" = Viewer.
function effRole(role, company) {
  const r = norm(role), eco = norm(company) === 'ecooils';
  if (r.indexOf('view') === 0) return 'Viewer';
  if (eco && r.indexOf('inspect') === 0) return 'Inspector'; // Inspector: view and record inspections only
  // HSSE Officer (v1.8.9): works as HSSE (view, verify documents, inspect, approve, issue the QR sticker, sign). Manager-only actions are blocked in MGR_ONLY below.
  if (eco) return (r.indexOf('hsse') === 0 || r.indexOf('admin') === 0) ? 'HSSE' : 'Viewer';
  return 'IC';
}
function canSee(u, it) { return u.role === 'HSSE' || u.role === 'Viewer' || u.role === 'Inspector' || (u.role === 'IC' && norm(it.Company) === norm(u.company)); }
function canWork(u, it) { return u.role === 'HSSE' || (u.role === 'IC' && norm(it.Company) === norm(u.company)); }
// Actions an HSSE Officer can NOT do (HSSE Manager only). Everything else the HSSE role can do, an officer can do.
const MGR_ONLY = { deleteItem: 1, voidItem: 1, ageOverride: 1, allowReprint: 1, voidDoc: 1, reconsiderDoc: 1, declineRemoval: 1, editDocExpiry: 1, moveDoc: 1, listOfficers: 1, listVendors: 1, decideVendor: 1, saveOfficer: 1, setOfficerActive: 1, listContacts: 1, saveContact: 1, removeContact: 1, forceReminders: 1, setContactReminders: 1, getRemindSettings: 1, setRemindSettings: 1, sendRemindersNow: 1, issueWarning: 1, withdrawWarning: 1 };
function needHSSE(u) { if (u.role !== 'HSSE') throw new Error('HSSE rights required'); }
function getItem(id) {
  const it = readAll('Equipment', EQ_H).filter(x => x.ID === id)[0];
  if (!it) throw new Error('Entry not found');
  return it;
}

// ---------- document state and fitness ----------
// For each required document: 'ok' needs a HSSE-verified, unexpired document. A newer unverified
// upload (renewal) never replaces a still-valid verified one until HSSE verifies it.
function ruleStates(item, allDocs, today) {
  return docRules(item, allDocs).map(r => {
    const cur = allDocs.filter(d => d.ItemID === item.ID && d.DocType === r.k && isTrue(d.Current))
      .sort((a, b) => a.UploadedAt < b.UploadedAt ? 1 : -1);
    const o = { k: r.k, exp: r.exp, num: r.num, opt: r.opt, s: 'missing', docId: '', pendingId: '' };
    if (!cur.length) return o;
    const good = cur.filter(d => d.Verified === 'Yes' && !(d.Expiry && d.Expiry < today))[0];
    const pend = cur.filter(d => d.Verified === '')[0];
    if (good) { o.s = 'ok'; o.docId = good.DocID; o.pendingId = pend ? pend.DocID : ''; return o; }
    if (pend) { o.s = 'unverified'; o.docId = pend.DocID; return o; }
    o.docId = cur[0].DocID;
    o.s = cur[0].Verified === 'No' ? 'rejected' : 'expired';
    return o;
  }).map((o, n, arr) => {
    // Alternative route: a HSSE-verified signed Insurance Responsibility Acknowledgement satisfies the insurance requirement (project-specific).
    if (o.k === 'ins' && o.s !== 'ok') {
      const a = arr.filter(x => x.k === 'insack')[0];
      if (a && a.s === 'ok') { o.s = 'ok'; o.viaAck = true; o.docId = a.docId; o.pendingId = ''; }
    }
    // Route B for a hired bus: the driver passed the external-road training (link) recorded against this bus, valid 1 year.
    if (o.k === 'ddc' && o.s !== 'ok' && bus_(item)) {
      const tid = trainExtOk_(item.ID, today);
      if (tid) { o.s = 'ok'; o.viaTrain = tid; o.docId = ''; o.pendingId = ''; }
    }
    return o;
  });
}
function fitness(item, allDocs, today) {
  if (item.Status === 'Void') return { state: 'VOID', why: [item.DecisionNote || 'Inspection void: re-inspection required'] };
  if (item.Status !== 'Approved') return { state: 'NOT APPROVED', why: [item.Status] };
  const why = [];
  ruleStates(item, allDocs, today).forEach(r => { if (!r.opt && r.s !== 'ok') why.push((DOCL[r.k] || r.k) + ': ' + r.s); });
  const ag = ageInfo(item);
  if (ag.over && !item.AgeOverride) why.push('Over maximum age (' + ag.age + ' years, maximum ' + ag.max + ')');
  if (item.NextInspection && item.NextInspection < today) why.push('Re-inspection overdue (' + item.NextInspection + ')');
  return { state: why.length ? 'SUSPENDED' : 'FIT', why: why };
}


// ---------- v1.9.2 EXTERNAL VENDOR SELF-REGISTRATION (one-time trips, e.g. a hired outing bus) ----------
// A new vendor opens the same app link, registers with an email code, sets its own PIN, uploads the bus documents and waits for the
// HSSE Manager (only) to approve the vendor. One login per company: names are normalised so "Blue Bird", "PT Blue Bird Group" and
// "BLUEBIRD" count as the same company. The login closes after the trip date and the Manager can re-open it.
const VND_H = ['VendorID', 'Company', 'CompanyKey', 'Contact', 'Phone', 'Email', 'Status', 'TripDate', 'Route', 'Pax', 'Drivers', 'DayPhone', 'SubmittedAt', 'DecidedBy', 'DecidedAt', 'Note', 'ItemID'];
const CORE_COS = ['EcoOils', 'GSB', 'WEN', 'KKS', 'PBS'];
const FREE_MAIL = ['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.co.id', 'ymail.com', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'me.com', 'proton.me', 'protonmail.com', 'aol.com', 'gmx.com', 'mail.com', 'zoho.com', 'rocketmail.com'];
const NOISE_WORDS = ['pt', 'cv', 'tbk', 'ud', 'pd', 'persero', 'group', 'grup', 'the', 'and', 'dan', 'company', 'co', 'ltd', 'inc', 'corp', 'indonesia'];
function vsheet_() { return tsheet('Vendors', VND_H); }
function coKey_(n) {
  return String(n || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').split(/\s+/).filter(w => w && NOISE_WORDS.indexOf(w) < 0).join('');
}
function coSame_(a, b) { return !!a && !!b && (a === b || (Math.min(a.length, b.length) >= 5 && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0))); }
function cleanCo_(n) { return String(n || '').replace(/[\\\/]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 60); }
function vendorRows_() { vsheet_(); return readAll('Vendors', VND_H); }
function vendorRow_(email) { const r = vendorRows_().filter(x => norm(x.Email) === norm(email)); return r[r.length - 1] || null; }
function vendorGate_(company) {
  const rows = vendorRows_().filter(x => norm(x.Company) === norm(company));
  if (rows.length && !rows.some(x => x.Status === 'Approved')) throw new Error('This vendor has not been approved by the HSSE Manager yet');
}
function vendorGuard_(u) {
  if (norm(u.vals[2]) !== 'vendor') return;
  const v = vendorRow_(u.vals[0]);
  if (!v || v.Status === 'Rejected') throw new Error('This vendor account is not active. Contact HSSE.');
  if (v.TripDate && v.TripDate < todayStr()) throw new Error('This vendor login closed after the trip date (' + v.TripDate + '). Contact HSSE to re-open it.');
}
function vendorDup_(company, email) {
  const co = cleanCo_(company), key = coKey_(co), em = norm(email);
  if (key.length < 3) throw new Error('Enter the full company name');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) throw new Error('Enter a valid email address');
  const dom = em.split('@')[1], same = 'A company with this name or email is already registered. Use that account (Sign in / Forgot PIN) or contact HSSE.';
  if (dom.indexOf('ecooils') === 0) throw new Error('Use the vendor\'s own email address, not an EcoOils address');
  if (CORE_COS.some(n => coSame_(key, coKey_(n)))) throw new Error(same);
  const us = sheet('Users').getDataRange().getValues(), eqCo = {};
  readAll('Equipment', EQ_H).forEach(x => { if (x.Status !== 'Void') eqCo[norm(x.Company)] = 1; });
  let reuse = 0;
  for (let i = 1; i < us.length; i++) {
    const mine = norm(us[i][0]) === em, role = norm(us[i][2]), act = String(us[i][4]).toUpperCase();
    // the same person may take over his own row if it is a rejected vendor, or an unused company login (no equipment yet, not an officer)
    const free = mine && !!us[i][3] && CORE_COS.every(n => !coSame_(coKey_(us[i][3]), coKey_(n))) && ((role === 'vendor' && act === 'FALSE') || (['admin', 'hsse', 'ic'].indexOf(role) >= 0 && !eqCo[norm(us[i][3])]));
    if (free) { reuse = i + 1; continue; }
    if (mine) throw new Error(same);
    if (us[i][3] && coSame_(key, coKey_(us[i][3]))) throw new Error(same);
  }
  vendorRows_().forEach(v => {
    if (v.Status === 'Rejected') return;
    if (norm(v.Email) === em || coSame_(key, v.CompanyKey || coKey_(v.Company))) throw new Error(same);
    const vd = norm(v.Email).split('@')[1];
    if (vd && vd === dom && FREE_MAIL.indexOf(dom) < 0) throw new Error(same);
  });
  return { co: co, key: key, em: em, reuse: reuse };
}
function vendorCode(email, company) {
  const d = vendorDup_(company, email), cache = CacheService.getScriptCache(), rk = 'vrl_' + d.em, n = Number(cache.get(rk) || 0);
  if (n >= 3) throw new Error('Too many code requests for this email. Try again in a few hours.');
  cache.put(rk, String(n + 1), 21600);
  const code = String(Math.floor(100000 + Math.random() * 900000));
  cache.put('vreg_' + d.em, code, 900);
  sendMail(d.em, 'Heavy Equipment & Vehicle Register - vendor registration code', 'Your one-time code is ' + code + '. It is valid for 15 minutes.\nIf you did not request this, ignore this email.');
  return { ok: true };
}
function vendorRegister(p) {
  const d = vendorDup_(p.company, p.email), cache = CacheService.getScriptCache(), key = 'vreg_' + d.em;
  if (cache.get(key) !== String(p.code || '').trim()) throw new Error('Invalid or expired code');
  if (!/^\d{4,8}$/.test(String(p.pin || ''))) throw new Error('PIN must be 4 to 8 digits');
  const contact = String(p.contact || '').trim().slice(0, 80), phone = String(p.phone || '').trim().slice(0, 30), day = String(p.dayPhone || '').trim().slice(0, 30);
  if (contact.length < 3) throw new Error('Contact name is required');
  if (!/^\+?[\d\s-]{8,20}$/.test(phone)) throw new Error('Enter a valid phone number');
  const trip = String(p.tripDate || ''), route = String(p.route || '').trim().slice(0, 200), pax = parseInt(p.pax, 10), drivers = String(p.drivers || '').trim().slice(0, 200);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trip) || trip < todayStr() || trip > plusDays(180)) throw new Error('Trip date must be between today and 180 days ahead');
  if (route.length < 3) throw new Error('Route / destination is required');
  if (!(pax >= 1 && pax <= 80)) throw new Error('Number of passengers must be 1 to 80');
  if (drivers.length < 3) throw new Error('Driver name(s) required');
  const plate = String(p.plate || '').trim().toUpperCase(), yr = String(p.year || '').trim(), maxY = parseInt(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy'), 10) + 1;
  if (!plate) throw new Error('Bus plate number is required');
  if (!/^\d{4}$/.test(yr) || +yr < 1970 || +yr > maxY) throw new Error('Year of manufacture must be a 4-digit year');
  const dup = readAll('Equipment', EQ_H).filter(x => x.PlateSerial === plate && x.Status !== 'Void')[0];
  if (dup) throw new Error('This bus is already registered');
  const salt = Utilities.getUuid(), now = iso(), vid = 'VND-' + Utilities.getUuid().slice(0, 6).toUpperCase();
  if (d.reuse) sheet('Users').getRange(d.reuse, 1, 1, 7).setValues([[d.em, contact, 'Vendor', d.co, 'TRUE', salt, hash(salt, String(p.pin))]]);
  else sheet('Users').appendRow([d.em, contact, 'Vendor', d.co, 'TRUE', salt, hash(salt, String(p.pin))]);
  const item = { Status: 'Draft', LocationStatus: 'Off-site', PlateSerial: plate, UpdatedAt: now, Category: 'Vehicle', Type: 'Bus / minibus', MakeModel: String(p.make || '').trim().slice(0, 80), OperatorName: drivers.split(/[,;\n]/)[0].trim(), OperatorLicenceClass: 'B2', YearMfg: yr, CertOutside: '', SiteUse: 'offsite', Company: d.co,
    Remarks: 'One-time trip ' + trip + ' | ' + route + ' | ' + pax + ' passengers | drivers: ' + drivers + ' | day phone: ' + (day || phone) };
  item.ID = nextId('Vehicle');
  addRow('Equipment', EQ_H, item);
  vsheet_();
  addRow('Vendors', VND_H, { VendorID: vid, Company: d.co, CompanyKey: d.key, Contact: contact, Phone: phone + (p.phoneOther ? ' (country code: Other, HSSE to confirm)' : ''), Email: d.em, Status: 'Pending', TripDate: trip, Route: route, Pax: pax, Drivers: drivers, DayPhone: day, SubmittedAt: now, Note: '', ItemID: item.ID });
  cache.remove(key);
  audit({ email: d.em }, 'vendorRegister', item.ID, d.co + ' | trip ' + trip);
  try { alertHSSE('New external vendor registered: ' + d.co, 'Company: ' + d.co + '\nContact: ' + contact + ' ' + phone + ' ' + d.em + '\nTrip: ' + trip + ' | ' + route + ' | ' + pax + ' passengers\nBus: ' + plate + ' (' + item.ID + ')\nOpen the app > Admin > External vendors to review and approve.'); } catch (e) { /* mail failure must not block registration */ }
  const u = findUser(d.em);
  return { ok: true, token: newSession(d.em, 1), user: userObj(u), id: item.ID };
}
// Manager hands a one-time code to someone who cannot receive email (e.g. a hired vendor). The person still sets his OWN PIN via
// Sign in > Forgot PIN > enter email + this code. No PIN is ever typed or stored by the manager. Valid 2 hours, works once.
function issueCode(user, email, send) {
  needManager(user);
  const u = findUser(email);
  if (!u) throw new Error('No login found for this email');
  if (norm(u.vals[0]) === norm(ADMIN_EMAIL)) throw new Error('Not for the Manager account');
  const code = String(Math.floor(100000 + Math.random() * 900000));
  CacheService.getScriptCache().put('reset_' + norm(u.vals[0]), code, 7200);
  audit(user, 'issueCode', '', u.vals[0] + (send ? ' (emailed)' : ''));
  if (send) sendMail(u.vals[0], 'Heavy Equipment & Vehicle Register - one-time login code',
    'HSSE has created a one-time login code for you: ' + code + '\nIt is valid for 2 hours and works once.\n\n1. Open the Heavy Equipment & Vehicle Register link you were given.\n2. Tap "Forgot PIN", then "I already have a code".\n3. Enter this email address, the code, and a PIN of your own choice (4 to 8 digits).\n4. Sign in with your new PIN.');
  return { ok: true, sent: !!send, code: code, email: u.vals[0], name: u.vals[1], company: u.vals[3] };
}
function listVendors(user) {
  needManager(user);
  const eq = {}; readAll('Equipment', EQ_H).forEach(i => eq[i.ID] = i);
  return { ok: true, vendors: vendorRows_().map(v => { const o = strip(v), i = eq[v.ItemID]; o.ItemStatus = i ? i.Status : ''; o.Plate = i ? i.PlateSerial : ''; return o; }).reverse() };
}
function decideVendor(user, p) {
  needManager(user);
  const v = vendorRows_().filter(x => x.VendorID === p.id)[0];
  if (!v) throw new Error('Vendor not found');
  const dec = String(p.decision || ''), why = String(p.reason || '').trim().slice(0, 300), now = iso();
  if (dec === 'approve') {
    if (v.Status === 'Rejected') throw new Error('A rejected vendor must register again');
    v.Status = 'Approved'; v.Note = why;
  } else if (dec === 'reject') {
    if (why.length < 5) throw new Error('Give the reason for rejecting this vendor');
    v.Status = 'Rejected'; v.Note = why;
    const us = sheet('Users').getDataRange().getValues();
    for (let i = 1; i < us.length; i++) if (norm(us[i][0]) === norm(v.Email)) sheet('Users').getRange(i + 1, 5).setValue('FALSE');
    dropSessions(s => norm(s.Email) === norm(v.Email));
  } else if (dec === 'reopen') {
    const nd = String(p.tripDate || '');
    if (v.Status === 'Rejected') throw new Error('A rejected vendor must register again');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nd) || nd < todayStr() || nd > plusDays(180)) throw new Error('New trip date must be between today and 180 days ahead');
    v.TripDate = nd; v.Note = (v.Note ? v.Note + ' | ' : '') + 'Re-opened to ' + nd;
  } else throw new Error('Unknown decision');
  v.DecidedBy = user.email; v.DecidedAt = now; writeRow('Vendors', VND_H, v);
  audit(user, 'vendor_' + dec, v.ItemID, v.Company + (why ? ' | ' + why : ''));
  try { sendMail(v.Email, 'Heavy Equipment & Vehicle Register - ' + (dec === 'reject' ? 'vendor registration not approved' : dec === 'approve' ? 'vendor approved' : 'trip login re-opened'),
    dec === 'reject' ? 'Your vendor registration for ' + v.Company + ' was not approved.\nReason: ' + why : dec === 'approve' ? 'Your company ' + v.Company + ' is approved as a vendor. HSSE will now verify the bus documents and carry out the pre-trip inspection. Sign in to see the status.' : 'Your login is open until ' + v.TripDate + '.'); } catch (e) { /* ignore mail failure */ }
  return { ok: true };
}
let TRX_ = null;
function trainExtOk_(itemId, today) {
  if (!TRX_) { tsheet('Training', TRAIN_H); TRX_ = {}; readAll('Training', TRAIN_H).forEach(r => { if (r.Module === 'ext' && r.Passed === 'Yes' && r.ItemID && String(r.ValidUntil) >= today) TRX_[r.ItemID] = r.TrainID; }); }
  return TRX_[itemId] || '';
}

// ---------- list ----------
function listAll(user) {
  const today = todayStr();
  const items = readAll('Equipment', EQ_H).filter(i => canSee(user, i));
  const docsAll = readAll('Documents', DOC_H).filter(d => isTrue(d.Current));
  const ids = {}; items.forEach(i => ids[i.ID] = 1);
  const outItems = items.map(i => {
    const f = fitness(i, docsAll, today), o = strip(i);
    o.Fit = f.state; o.FitWhy = f.why; o.Rules = ruleStates(i, docsAll, today); o.Check = inspItems(i); o.InsMode = insMode_(i, docsAll);
    return o;
  });
  const docs = docsAll.filter(d => ids[d.ItemID]).map(d => ({ DocID: d.DocID, ItemID: d.ItemID, DocType: d.DocType, Number: user.role === 'Viewer' ? '' : d.Number, Expiry: d.Expiry, FileName: d.FileName, UploadedBy: d.UploadedBy, UploadedAt: d.UploadedAt, Verified: d.Verified, VerifiedBy: d.VerifiedBy, Note: d.Note, RemoveReq: d.RemoveReq || '' }));
  const stickers = readAll('Stickers', ST_H).filter(s => ids[s.ItemID]).map(s => ({ StickerNo: s.StickerNo, ItemID: s.ItemID, Token: (user.role === 'HSSE' || user.role === 'IC') ? s.Token : '', IssuedAt: s.IssuedAt, Status: s.Status, PrintCount: Number(s.PrintCount) || 0, ReprintAllowed: isTrue(s.ReprintAllowed), PrintedAt: s.PrintedAt, PrintedBy: s.PrintedBy }));
  return { ok: true, user: user, items: outItems, docs: docs, stickers: stickers, ver: VERSION };
}

// ---------- items ----------
function nextId(cat) {
  const p = cat === 'Vehicle' ? 'EVR-V-' : 'EVR-E-', all = readAll('Equipment', EQ_H);
  let max = 0;
  all.forEach(i => { if (i.ID.indexOf(p) === 0) max = Math.max(max, Number(i.ID.slice(p.length)) || 0); });
  return p + ('000' + (max + 1)).slice(-3);
}

function saveItem(user, item) {
  if (user.role === 'Viewer') throw new Error('View-only account');
  if (['Vehicle', 'Heavy Equipment'].indexOf(item.Category) < 0) throw new Error('Choose a category');
  if (!item.Type) throw new Error('Choose a type');
  const plate = String(item.PlateSerial || '').trim().toUpperCase();
  if (!plate) throw new Error('Plate / serial number is required');
  const dup = readAll('Equipment', EQ_H).filter(x => x.PlateSerial === plate && x.ID !== item.ID && x.Status !== 'Void')[0];
  if (dup) throw new Error('Already registered as ' + dup.ID);
  const now = iso(), F = ['Category', 'Type', 'MakeModel', 'OperatorName', 'OperatorLicenceClass', 'Remarks'];
  const yr = String(item.YearMfg || '').trim(), maxY = parseInt(Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy'), 10) + 1;
  if (yr && (!/^\d{4}$/.test(yr) || +yr < 1970 || +yr > maxY)) throw new Error('Year of manufacture must be a 4-digit year');
  if (!item.ID && !yr) throw new Error('Year of manufacture is required');
  const su = item.Category === 'Vehicle' && item.SiteUse === 'offsite' ? 'offsite' : '';
  const certOut = item.Category === 'Heavy Equipment' && item.CertOutside === 'Yes' ? 'Yes' : '';
  if (item.ID) {
    const cur = getItem(item.ID);
    if (!canWork(user, cur)) throw new Error('Not allowed');
    if (cur.Status === 'Approved' && (cur.Category !== item.Category || cur.Type !== item.Type || cur.PlateSerial !== plate)) throw new Error('Void the inspection first to change category, type or plate');
    if (user.role === 'IC' && ['Draft', 'Rejected', 'Void'].indexOf(cur.Status) < 0 && (cur.Category !== item.Category || cur.Type !== item.Type)) throw new Error('Entry is locked while with HSSE');
    if (user.role === 'IC' && ['Draft', 'Rejected', 'Void'].indexOf(cur.Status) < 0 && ((yr && cur.YearMfg !== yr) || cur.CertOutside !== certOut || (cur.SiteUse || '') !== su)) throw new Error('Entry is locked while with HSSE');
    F.forEach(f => cur[f] = item[f] || '');
    if (yr && cur.YearMfg !== yr) { cur.YearMfg = yr; cur.AgeOverride = ''; }
    cur.CertOutside = certOut;
    if ((cur.SiteUse || '') !== su) {
      const was = cur.SiteUse || 'site';
      cur.SiteUse = su;
      if (cur.Status === 'Approved') { // the printed pass says the wrong thing now: retire it and send the entry back for HSSE re-verification
        readAll('Stickers', ST_H).filter(s => s.ItemID === cur.ID && s.Status === 'Active').forEach(s => { s.Status = 'Superseded'; writeRow('Stickers', ST_H, s); });
        cur.Status = 'Submitted'; cur.DecisionNote = 'Use changed to ' + (su || 'site') + ': HSSE re-verification and a new QR pass are required';
      }
      audit(user, 'siteUse', cur.ID, was + ' -> ' + (su || 'site'));
    }
    cur.PlateSerial = plate; cur.UpdatedAt = now;
    if (user.role === 'HSSE') { cur.Company = item.Company || cur.Company; cur.LocationStatus = item.LocationStatus || cur.LocationStatus; }
    writeRow('Equipment', EQ_H, cur);
    audit(user, 'saveItem', cur.ID, '');
    return { ok: true, id: cur.ID };
  }
  const o = { Status: 'Draft', LocationStatus: LOCATIONS.indexOf(item.LocationStatus) >= 0 ? item.LocationStatus : 'Off-site', PlateSerial: plate, UpdatedAt: now };
  F.forEach(f => o[f] = item[f] || '');
  o.YearMfg = yr; o.CertOutside = certOut; o.SiteUse = su;
  o.Company = user.role === 'IC' ? user.company : (item.Company || '');
  if (!o.Company) throw new Error('Company is required');
  o.ID = nextId(o.Category);
  addRow('Equipment', EQ_H, o);
  audit(user, 'create', o.ID, plate);
  return { ok: true, id: o.ID };
}

const LOCATIONS = ['On-site', 'Off-site', 'Under repair', 'Removed'];
// Location is operational, so HSSE and the entry's own contractor can change it at any status.
// The small tick on the insurance row: policy or signed acknowledgement. Only one of the two is asked for that entry.
function setInsMode(user, id, mode) {
  if (mode !== 'ack' && mode !== 'policy') throw new Error('Invalid choice');
  const cur = getItem(id);
  if (user.role === 'Viewer' || !canWork(user, cur)) throw new Error('Not allowed');
  if (user.role === 'IC' && ['Draft', 'Rejected', 'Void'].indexOf(cur.Status) < 0) throw new Error('Entry is locked while with HSSE. Ask HSSE to change it');
  const from = insMode_(cur, readAll('Documents', DOC_H).filter(d => isTrue(d.Current)));
  if (from === mode && cur.InsMode === mode) return { ok: true };
  cur.InsMode = mode; cur.UpdatedAt = iso();
  writeRow('Equipment', EQ_H, cur);
  audit(user, 'insMode', id, from + ' -> ' + mode);
  return { ok: true };
}
function setLocation(user, id, loc) {
  if (LOCATIONS.indexOf(loc) < 0) throw new Error('Invalid location');
  const cur = getItem(id);
  if (user.role === 'Viewer' || !canWork(user, cur)) throw new Error('Not allowed');
  if (cur.LocationStatus === loc) return { ok: true };
  const from = cur.LocationStatus;
  cur.LocationStatus = loc; cur.UpdatedAt = iso();
  writeRow('Equipment', EQ_H, cur);
  audit(user, 'location', id, from + ' -> ' + loc);
  return { ok: true };
}

function submitItem(user, id, confirmed) {
  if (confirmed !== true) throw new Error('Confirm that the attached documents have been checked before submitting');
  const it = getItem(id);
  if (!canWork(user, it)) throw new Error('Not allowed');
  if (['Draft', 'Rejected', 'Void'].indexOf(it.Status) < 0) throw new Error('Already submitted');
  const docs = readAll('Documents', DOC_H).filter(d => isTrue(d.Current));
  const miss = ruleStates(it, docs, todayStr()).filter(r => !r.opt && r.s === 'missing').map(r => DOCL[r.k] || r.k);
  if (miss.length) throw new Error('Upload all required documents first. Missing: ' + miss.join(', '));
  const phRej = ruleStates(it, docs, todayStr()).filter(r => PHOTO_SIDES.indexOf(r.k) >= 0 && !r.opt && r.s === 'rejected').map(r => DOCL[r.k]);
  if (phRej.length) throw new Error('Retake the rejected photos first: ' + phRej.join(', '));
  it.Status = 'Submitted'; it.SubmittedBy = user.email; it.SubmittedAt = iso(); it.DecisionNote = ''; it.UpdatedAt = iso();
  writeRow('Equipment', EQ_H, it);
  audit(user, 'submit', id, '');
  try { // alert EcoOils HSSE that an entry is ready for inspection; a mail failure never blocks the submission
    sendMail(INSPECTION_ALERT_TO.join(','), 'Inspection requested: ' + id + ' | ' + (it.Company || '') + ' | ' + (it.PlateSerial || ''),
      'An entry has been submitted for HSSE inspection.\n\nID: ' + id + '\nCompany: ' + (it.Company || '') + '\nType: ' + (it.Type || '') + ' ' + (it.MakeModel || '') + '\nPlate / serial: ' + (it.PlateSerial || '') +
      '\nSubmitted by: ' + user.email + '\nTime: ' + iso() + '\n\nThe submitter has confirmed that the attached documents were checked. Open the Heavy Equipment & Vehicle Register > To verify to review and arrange the inspection.');
  } catch (e) { console.log('Inspection alert failed: ' + e); }
  return { ok: true };
}

// ---------- documents ----------
function subFolder(parent, name) {
  const f = parent.getFoldersByName(name);
  return f.hasNext() ? f.next() : parent.createFolder(name);
}
// Drive layout: root / <Company> / <Light vehicles|Heavy equipment> / <ItemID>
function itemFolder(itemId, company, category) {
  const root = DriveApp.getFolderById(DOC_FOLDER_ID);
  const co = subFolder(root, String(company || 'Other').replace(/[\\\/]/g, '-'));
  return subFolder(subFolder(co, category === 'Vehicle' ? 'Light vehicles' : 'Heavy equipment'), itemId);
}

const YEAR_DOCS = ['mcu', 'ind', 'ddc']; // 1-year validity from issue date
function uploadDoc(user, p) {
  const it = getItem(p.itemId);
  if (!canWork(user, it)) throw new Error('Not allowed');
  const rule = docRules(it, readAll('Documents', DOC_H)).filter(r => r.k === p.docType)[0];
  if (!rule) throw new Error('This document is not required for this entry');
  if (rule.num && !String(p.number || '').trim()) throw new Error('Document number is required');
  // Documents with a fixed 1-year validity (medical fit, site induction, defensive driving certificate): the issue date is required and the validity is issue date + 1 year. The issue date is kept in Note.
  let noteTxt = p.note || '';
  if (YEAR_DOCS.indexOf(p.docType) >= 0) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.issued || '')) throw new Error('Issue date of the certificate is required');
    if (p.issued > todayStr()) throw new Error('Issue date cannot be in the future');
    if (!p.expiry || p.docType !== 'mcu') p.expiry = (parseInt(p.issued.slice(0, 4), 10) + 1) + p.issued.slice(4);
    if (p.expiry <= p.issued) throw new Error('Valid-until must be after the issue date');
    noteTxt = 'Issued: ' + p.issued;
  }
  if (p.expiry && !/^\d{4}-\d{2}-\d{2}$/.test(p.expiry)) throw new Error('Invalid expiry date');
  if (rule.exp === 1 && !p.expiry) throw new Error('Expiry date is required');
  if (p.expiry && p.expiry < todayStr()) throw new Error('This document is already expired');
  if (MIMES.indexOf(p.mime) < 0) throw new Error('Only PDF, JPG or PNG files');
  if (PHOTO_SIDES.indexOf(p.docType) >= 0) { // side photos: landscape JPG/PNG, big enough to read the number plate (size is reported by the app)
    if (p.mime === 'application/pdf') throw new Error('Vehicle photos must be JPG or PNG photos, not PDF');
    const w = Number(p.w), h = Number(p.h);
    if (!(w > 0 && h > 0)) throw new Error('Photo size is missing. Refresh the page (Ctrl+F5) and try again');
    if (w < h) throw new Error('Photo must be landscape (phone sideways)');
    if (Math.max(w, h) < 1280) throw new Error('Photo is too small to read the number plate. Take it again closer or at higher quality');
  }
  if (p.docType === 'idplate' && p.mime === 'application/pdf') throw new Error('The identification plate must be a photo (JPG or PNG), not a PDF');
  const bytes = Utilities.base64Decode(p.b64 || '');
  if (!bytes.length || bytes.length > MAX_BYTES) throw new Error('File must be under 4 MB');
  const safe = String(p.fileName || 'file').replace(/[^\w.\-]+/g, '_').slice(0, 60);
  const docId = 'D-' + Utilities.getUuid().slice(0, 8), now = iso();
  const file = itemFolder(it.ID, it.Company, it.Category).createFile(Utilities.newBlob(bytes, p.mime, it.ID + '_' + p.docType + '_' + docId + '_' + safe));
  let replacedPending = false;
  if (p.docType !== 'photo') { // older rows that were never verified are replaced; a verified one stays until the new one is verified
    readAll('Documents', DOC_H).forEach(d => {
      if (d.ItemID === it.ID && d.DocType === p.docType && isTrue(d.Current) && d.Verified !== 'Yes') { replacedPending = true; d.Current = 'FALSE'; writeRow('Documents', DOC_H, d); }
    });
  }
  addRow('Documents', DOC_H, { DocID: docId, ItemID: it.ID, DocType: p.docType, Number: String(p.number || '').trim(), Expiry: p.expiry || '', FileName: safe, FileId: file.getId(), UploadedBy: user.email, UploadedAt: now, Verified: '', Note: noteTxt, Current: 'TRUE' });
  audit(user, 'upload', it.ID, p.docType + ' ' + docId);
  if (replacedPending && it.Status === 'Submitted' && user.role !== 'HSSE') alertHSSE('Document replaced during inspection wait: ' + it.ID + ' | ' + (it.Company || ''), user.email + ' replaced a pending ' + (DOCL[p.docType] || p.docType) + ' upload on ' + it.ID + ' (' + (it.PlateSerial || '') + '), which is already submitted for inspection.');
  return { ok: true, docId: docId };
}

// ---------- document corrections: withdraw (pending only), request removal (verified), HSSE void / decline / move ----------
// Nothing is hard-deleted: the row stays with Current = FALSE, the Drive file stays, and the audit log records who / when / why.
function alertHSSE(subject, body) {
  try { sendMail(INSPECTION_ALERT_TO.join(','), subject, body); } catch (e) { console.log('Alert failed: ' + e); }
}
function getDocRow(docId) {
  const d = readAll('Documents', DOC_H).filter(x => x.DocID === docId)[0];
  if (!d) throw new Error('Document not found');
  return d;
}
function withdrawDoc(user, docId) {
  const d = getDocRow(docId), it = getItem(d.ItemID);
  if (!canWork(user, it)) throw new Error('Not allowed');
  if (!isTrue(d.Current)) throw new Error('This document is no longer current');
  if (d.Verified === 'Yes') throw new Error('A verified document cannot be withdrawn. Upload a corrected one, or request removal.');
  if (it.Status === 'Submitted' && user.role !== 'HSSE') throw new Error('This entry is with HSSE for inspection. Upload a replacement instead of withdrawing.');
  d.Current = 'FALSE'; d.Note = (d.Note ? d.Note + ' | ' : '') + 'Withdrawn by ' + user.email + ' ' + iso();
  writeRow('Documents', DOC_H, d);
  audit(user, 'withdrawDoc', it.ID, d.DocType + ' ' + docId);
  if (it.Status === 'Approved') alertHSSE('Document withdrawn: ' + it.ID + ' | ' + (it.Company || ''), user.email + ' withdrew a pending ' + (DOCL[d.DocType] || d.DocType) + ' upload on approved entry ' + it.ID + ' (' + (it.PlateSerial || '') + '). Any verified document is unaffected.');
  return { ok: true };
}
function requestRemoval(user, docId, reason) {
  const d = getDocRow(docId), it = getItem(d.ItemID);
  if (!canWork(user, it)) throw new Error('Not allowed');
  if (!isTrue(d.Current) || d.Verified !== 'Yes') throw new Error('Only a verified document needs a removal request');
  reason = String(reason || '').trim();
  if (!reason) throw new Error('Give a reason for the removal request');
  d.RemoveReq = reason + ' | ' + user.email + ' | ' + iso();
  writeRow('Documents', DOC_H, d);
  audit(user, 'requestRemoval', it.ID, d.DocType + ' ' + docId + ': ' + reason);
  alertHSSE('Document removal requested: ' + it.ID + ' | ' + (it.Company || ''), user.email + ' asks to remove the verified ' + (DOCL[d.DocType] || d.DocType) + ' on ' + it.ID + ' (' + (it.PlateSerial || '') + ').\nReason: ' + reason + '\n\nOpen the entry in the Register to void it or decline the request. Until you act, the document stays valid.');
  return { ok: true };
}
function voidDoc(user, docId, reason) {
  needHSSE(user);
  const d = getDocRow(docId), it = getItem(d.ItemID);
  reason = String(reason || '').trim();
  if (!reason) throw new Error('Give a reason for voiding the document');
  d.Current = 'FALSE'; d.RemoveReq = ''; d.Note = (d.Note ? d.Note + ' | ' : '') + 'Voided by ' + user.email + ' ' + iso() + ': ' + reason;
  writeRow('Documents', DOC_H, d);
  audit(user, 'voidDoc', it.ID, d.DocType + ' ' + docId + ': ' + reason);
  return { ok: true };
}
// Undo a rejection made by mistake: the document goes back to 'To verify' so HSSE can verify or reject it again.
function reconsiderDoc(user, docId) {
  needHSSE(user);
  const d = getDocRow(docId);
  if (!isTrue(d.Current) || d.Verified !== 'No') throw new Error('Only a current, rejected document can be reconsidered');
  d.Verified = ''; d.VerifiedBy = ''; d.VerifiedAt = ''; d.Note = (d.Note ? d.Note + ' | ' : '') + 'Rejection reconsidered by ' + user.email + ' ' + iso();
  writeRow('Documents', DOC_H, d);
  audit(user, 'reconsiderDoc', d.ItemID, d.DocType + ' ' + docId);
  return { ok: true };
}
function declineRemoval(user, docId) {
  needHSSE(user);
  const d = getDocRow(docId);
  d.RemoveReq = ''; writeRow('Documents', DOC_H, d);
  audit(user, 'declineRemoval', d.ItemID, d.DocType + ' ' + docId);
  return { ok: true };
}
// Move a document uploaded to the wrong entry. It must be re-verified on the new entry (Verified reset), so nothing is trusted by default.
// HSSE corrects a wrong valid-until date typed by the contractor (reason required, logged in Note and Audit).
function editDocExpiry(user, docId, expiry, reason) {
  needHSSE(user);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(expiry || ''))) throw new Error('Use the date format YYYY-MM-DD');
  if (!String(reason || '').trim()) throw new Error('Give the reason for the correction');
  const d = readAll('Documents', DOC_H).filter(x => x.DocID === docId)[0];
  if (!d) throw new Error('Document not found');
  const old = d.Expiry || '';
  d.Expiry = expiry; d.Note = (d.Note ? d.Note + ' | ' : '') + 'Valid-until corrected ' + (old || '-') + ' to ' + expiry + ' by ' + user.email + ': ' + String(reason).trim().slice(0, 120);
  writeRow('Documents', DOC_H, d);
  const it = getItem(d.ItemID);
  if (it.Status === 'Approved' && old && String(it.NextInspection) === old) {
    const ex = readAll('Documents', DOC_H).filter(x => x.ItemID === it.ID && isTrue(x.Current) && x.Expiry).map(x => x.Expiry).sort();
    it.NextInspection = ex.length ? ex[0] : ''; it.UpdatedAt = iso(); writeRow('Equipment', EQ_H, it);
  }
  audit(user, 'editDocExpiry', d.ItemID, d.DocType + ' ' + old + ' > ' + expiry);
  return { ok: true };
}
function moveDoc(user, docId, toItemId) {
  needHSSE(user);
  const d = getDocRow(docId), from = getItem(d.ItemID), to = getItem(String(toItemId || '').trim());
  if (!to) throw new Error('Target entry not found');
  if (to.ID === from.ID) throw new Error('Choose a different entry');
  if (!docRules(to, readAll('Documents', DOC_H)).filter(r => r.k === d.DocType)[0]) throw new Error('The target entry does not use this document type');
  try { DriveApp.getFileById(d.FileId).moveTo(itemFolder(to.ID, to.Company, to.Category)); } catch (e) { console.log('Drive move failed: ' + e); }
  if (d.DocType !== 'photo') readAll('Documents', DOC_H).forEach(o => { if (o.ItemID === to.ID && o.DocType === d.DocType && isTrue(o.Current) && o.DocID !== d.DocID) { o.Current = 'FALSE'; writeRow('Documents', DOC_H, o); } });
  d.ItemID = to.ID; d.Verified = ''; d.VerifiedBy = ''; d.VerifiedAt = ''; d.RemoveReq = ''; d.Note = (d.Note ? d.Note + ' | ' : '') + 'Moved from ' + from.ID + ' by ' + user.email + ' ' + iso();
  writeRow('Documents', DOC_H, d);
  audit(user, 'moveDoc', to.ID, d.DocType + ' ' + docId + ' from ' + from.ID);
  return { ok: true };
}

function getFile(user, docId) {
  const d = readAll('Documents', DOC_H).filter(x => x.DocID === docId)[0];
  if (!d) throw new Error('Document not found');
  const it = getItem(d.ItemID);
  if (!canWork(user, it)) throw new Error('Not allowed');
  const blob = DriveApp.getFileById(d.FileId).getBlob();
  audit(user, 'viewDoc', it.ID, docId);
  return { ok: true, name: d.FileName, mime: blob.getContentType(), b64: Utilities.base64Encode(blob.getBytes()) };
}

function verifyDoc(user, docId, result, note) {
  needHSSE(user);
  if (['Yes', 'No'].indexOf(result) < 0) throw new Error('Invalid result');
  const d = readAll('Documents', DOC_H).filter(x => x.DocID === docId)[0];
  if (!d) throw new Error('Document not found');
  if (result === 'No' && !String(note || '').trim()) throw new Error('Give a reason for rejecting the document');
  if (d.UploadedBy === user.email) throw new Error('A different HSSE user must verify a document you uploaded');
  d.Verified = result; d.VerifiedBy = user.email; d.VerifiedAt = iso(); d.Note = note || d.Note;
  writeRow('Documents', DOC_H, d);
  if (result === 'Yes' && d.DocType !== 'photo') {
    readAll('Documents', DOC_H).forEach(o => {
      if (o.ItemID === d.ItemID && o.DocType === d.DocType && o.DocID !== d.DocID && isTrue(o.Current)) { o.Current = 'FALSE'; writeRow('Documents', DOC_H, o); }
    });
  }
  audit(user, 'verifyDoc', d.ItemID, d.DocType + ' ' + result);
  return { ok: true };
}

// ---------- inspection, approval, sticker ----------
function approve(user, id, checklist, notes, kindIn) {
  needHSSE(user);
  const it = getItem(id), today = todayStr();
  if (['Submitted', 'Approved'].indexOf(it.Status) < 0) throw new Error('Entry is not submitted for inspection');
  if (it.Status === 'Submitted' && it.SubmittedBy === user.email && String(user.email).toLowerCase() !== ADMIN_EMAIL.toLowerCase()) throw new Error('A different HSSE user must approve an entry you submitted');
  vendorGate_(it.Company);
  const docs = readAll('Documents', DOC_H).filter(d => isTrue(d.Current));
  const rs = ruleStates(it, docs, today), bad = rs.filter(r => !r.opt && r.s !== 'ok');
  if (bad.length) throw new Error('Cannot approve. ' + bad.map(r => (DOCL[r.k] || r.k) + ' (' + r.s + ')').join(', '));
  const ag = ageInfo(it);
  if (!ag.year) throw new Error('Year of manufacture is required: ask the contractor to fill it in');
  if (ag.over && !it.AgeOverride) throw new Error('Over the maximum age (' + ag.age + ' years, maximum ' + ag.max + '). Record an HSSE override with a reason first');
  const cut = String(it.DecidedAt || '') > String(it.SubmittedAt || '') ? it.DecidedAt : it.SubmittedAt;
  if ((!checklist || inspItems(it).some(k => !(checklist[k] === true || checklist[k] === 'na'))) && it.InspRes === 'Pass' && it.InspChk && String(it.InspAt) >= String(cut || '')) { try { checklist = JSON.parse(it.InspChk); } catch (e) {} }
  const need = inspItems(it), failed = need.filter(k => !checklist || !(checklist[k] === true || (naOk_(k, checklist) && checklist[k] === 'na')));
  if (failed.length) throw new Error('Physical inspection incomplete: ' + failed.length + ' checklist item(s) not passed');
  coreNa_(checklist, notes);
  const offs = offsite_(it);
  let minExp = offs ? '9999-12-31' : plusDays(REINSPECT_DAYS);
  rs.forEach(r => { const d = docs.filter(x => x.DocID === r.docId)[0]; if (d && d.Expiry && d.Expiry < minExp) minExp = d.Expiry; });
  if (minExp === '9999-12-31') minExp = plusDays(REINSPECT_DAYS);
  const kind = INSP_KINDS.indexOf(kindIn) >= 0 ? kindIn : (it.Status === 'Submitted' ? 'Pre-mobilisation' : 'Monthly');
  addRow('Inspections', IN_H, { InspID: 'I-' + Utilities.getUuid().slice(0, 8), ItemID: id, Date: iso(), Inspector: user.email, Kind: kind, Result: 'Pass', Checklist: JSON.stringify(checklist), Notes: notes || '' });
  it.Status = 'Approved'; it.NextInspection = minExp; it.DecidedBy = user.email; it.DecidedAt = iso(); it.DecisionNote = notes || ''; it.UpdatedAt = iso();
  writeRow('Equipment', EQ_H, it);
  const sts = readAll('Stickers', ST_H), active = sts.filter(s => s.ItemID === id && s.Status === 'Active')[0];
  let stickerNo = active ? active.StickerNo : '', created = false;
  if (!active) {
    const yr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy');
    stickerNo = 'EVR-S-' + yr + '-' + ('0000' + (sts.length + 1)).slice(-4);
    addRow('Stickers', ST_H, { StickerNo: stickerNo, ItemID: id, Token: Utilities.getUuid().replace(/-/g, '').slice(0, 16), IssuedAt: today, IssuedBy: user.email, Status: 'Active', PrintCount: 0, ReprintAllowed: 'FALSE' });
    created = true;
  }
  audit(user, 'approve', id, kind + ' ' + stickerNo + (created ? ' issued' : ''));
  return { ok: true, stickerNo: stickerNo, created: created, nextInspection: minExp };
}

// Inspector (e.g. site HSSE colleague, read-only otherwise) records the physical inspection; HSSE Manager still approves and issues the sticker.
function recordInspection(user, id, checklist, notes, kindIn, result) {
  if (user.role !== 'Inspector' && user.role !== 'HSSE') throw new Error('Inspector rights required');
  const it = getItem(id);
  if (['Submitted', 'Approved'].indexOf(it.Status) < 0) throw new Error('Entry is not submitted for inspection');
  const pass = result !== 'Fail', need = inspItems(it);
  if (pass) {
    const failed = need.filter(k => !checklist || !(checklist[k] === true || (naOk_(k, checklist) && checklist[k] === 'na')));
    if (failed.length) throw new Error('Physical inspection incomplete: ' + failed.length + ' checklist item(s) not passed');
    coreNa_(checklist, notes);
  } else if (!String(notes || '').trim()) throw new Error('Give the reason it did not pass');
  const kind = INSP_KINDS.indexOf(kindIn) >= 0 ? kindIn : (it.Status === 'Submitted' ? 'Pre-mobilisation' : 'Monthly');
  addRow('Inspections', IN_H, { InspID: 'I-' + Utilities.getUuid().slice(0, 8), ItemID: id, Date: iso(), Inspector: user.email, Kind: kind, Result: pass ? 'Pass' : 'Fail', Checklist: JSON.stringify(checklist || {}), Notes: notes || '' });
  it.InspBy = user.email; it.InspAt = iso(); it.InspRes = pass ? 'Pass' : 'Fail'; it.InspChk = JSON.stringify(checklist || {}); it.InspNote = String(notes || '').slice(0, 300); it.UpdatedAt = iso();
  writeRow('Equipment', EQ_H, it);
  audit(user, 'recordInspection', id, kind + ' ' + (pass ? 'Pass' : 'Fail'));
  alertHSSE('Physical inspection ' + (pass ? 'PASSED' : 'NOT PASSED') + ': ' + it.PlateSerial + ' (' + it.Company + ')', 'Inspected by ' + user.email + ' (' + kind + ').\nEntry: ' + id + ' ' + it.Type + ' ' + it.PlateSerial + '\nResult: ' + (pass ? 'Pass' : 'Not passed') + '\nNotes: ' + (notes || '-') + '\n\nOpen the register to approve and issue the sticker.');
  return { ok: true, result: pass ? 'Pass' : 'Fail' };
}

function ageOverride(user, id, reason) {
  needHSSE(user);
  const it = getItem(id), ag = ageInfo(it);
  if (!ag.over) throw new Error('This unit is within the maximum age');
  if (!String(reason || '').trim()) throw new Error('Give the reason for the override');
  it.AgeOverride = user.email + ' | ' + todayStr() + ' | ' + String(reason).trim().slice(0, 200); it.UpdatedAt = iso();
  writeRow('Equipment', EQ_H, it);
  audit(user, 'ageOverride', id, it.AgeOverride);
  return { ok: true };
}

function reject(user, id, note) {
  needHSSE(user);
  const it = getItem(id);
  if (it.Status !== 'Submitted') throw new Error('Entry is not awaiting inspection');
  if (!String(note || '').trim()) throw new Error('Give the reason for rejecting');
  it.Status = 'Rejected'; it.DecisionNote = note; it.DecidedBy = user.email; it.DecidedAt = iso(); it.UpdatedAt = iso();
  writeRow('Equipment', EQ_H, it);
  audit(user, 'reject', id, note);
  return { ok: true };
}

function voidItem(user, id, reason) {
  needHSSE(user);
  if (!String(reason || '').trim()) throw new Error('Give the reason (damage or defect found)');
  const it = getItem(id);
  if (it.Status !== 'Approved') throw new Error('Only an approved entry can be voided');
  it.Status = 'Void'; it.DecisionNote = reason; it.DecidedBy = user.email; it.DecidedAt = iso(); it.UpdatedAt = iso();
  writeRow('Equipment', EQ_H, it);
  readAll('Stickers', ST_H).forEach(s => {
    if (s.ItemID === id && s.Status === 'Active') { s.Status = 'Void'; s.VoidReason = reason; s.VoidedBy = user.email; s.VoidedAt = iso(); writeRow('Stickers', ST_H, s); }
  });
  audit(user, 'void', id, reason);
  return { ok: true };
}

// Delete an entry: HSSE only, and the PIN must be typed again. Rows go; Drive files go to the Drive bin (recoverable ~30 days).
function deleteItem(user, id, pin, reason) {
  needHSSE(user);
  const cache = CacheService.getScriptCache(), fk = 'fail_' + norm(user.email);
  if (Number(cache.get(fk) || 0) >= 5) throw new Error('Too many wrong PINs. Try again in 15 minutes.');
  const u = findUser(user.email);
  if (!u || !u.vals[5] || hash(u.vals[5], String(pin || '')) !== u.vals[6]) {
    cache.put(fk, String(Number(cache.get(fk) || 0) + 1), 900);
    throw new Error('Wrong PIN. The entry was not deleted.');
  }
  cache.remove(fk);
  if (!String(reason || '').trim()) throw new Error('Give a reason for deleting');
  const it = getItem(id);
  const rowsOf = (name, H, pred) => readAll(name, H).filter(pred).map(r => r._row).sort((a, b) => b - a);
  rowsOf('Documents', DOC_H, d => d.ItemID === id).forEach(r => sheet('Documents').deleteRow(r));
  rowsOf('Stickers', ST_H, s => s.ItemID === id).forEach(r => sheet('Stickers').deleteRow(r)); // QR link stops working
  sheet('Equipment').deleteRow(it._row);
  try {
    const root = DriveApp.getFolderById(DOC_FOLDER_ID), co = root.getFoldersByName(String(it.Company || 'Other'));
    if (co.hasNext()) { const cats = co.next().getFolders(); while (cats.hasNext()) { const h = cats.next().getFoldersByName(id); while (h.hasNext()) h.next().setTrashed(true); } }
    const old = root.getFoldersByName(id); while (old.hasNext()) old.next().setTrashed(true); // entries uploaded before v1.3.0
  } catch (e) { /* files stay in Drive if the folder cannot be reached */ }
  audit(user, 'delete', id, it.PlateSerial + ' | ' + reason);
  return { ok: true };
}

function activeSticker(id) {
  const s = readAll('Stickers', ST_H).filter(x => x.ItemID === id && x.Status === 'Active')[0];
  if (!s) throw new Error('No active sticker for this entry');
  return s;
}

function printSticker(user, id) {
  const it = getItem(id), s = activeSticker(id);
  if (!canWork(user, it)) throw new Error('Not allowed');
  if (it.Status !== 'Approved') throw new Error('Entry is not approved');
  const printed = Number(s.PrintCount) || 0;
  s.PrintCount = printed + 1; s.PrintedAt = iso(); s.PrintedBy = user.email;
  writeRow('Stickers', ST_H, s);
  audit(user, 'print', id, s.StickerNo + ' #' + s.PrintCount);
  return { ok: true, sticker: { StickerNo: s.StickerNo, Token: s.Token, IssuedAt: s.IssuedAt }, item: strip(it) };
}

function allowReprint(user, id, reason) {
  needHSSE(user);
  if (!String(reason || '').trim()) throw new Error('Give the reason for the reprint (lost, damaged, misprint)');
  const s = activeSticker(id);
  if (!(Number(s.PrintCount) > 0)) throw new Error('Not printed yet');
  s.ReprintAllowed = 'TRUE'; s.ReprintReason = reason;
  writeRow('Stickers', ST_H, s);
  audit(user, 'allowReprint', id, reason);
  return { ok: true };
}

// ---------- public QR verification (no sign-in; limited, non-personal data) ----------
function verifyPublic(id, tok) {
  if (!id || !tok) throw new Error('Invalid QR code');
  const it = readAll('Equipment', EQ_H).filter(x => x.ID === id)[0];
  const st = readAll('Stickers', ST_H).filter(s => s.ItemID === id && s.Token === tok)[0];
  if (!it || !st) throw new Error('Invalid QR code');
  const today = todayStr(), docs = readAll('Documents', DOC_H).filter(d => isTrue(d.Current));
  let f = fitness(it, docs, today);
  if (st.Status !== 'Active') f = { state: 'VOID', why: [st.Status === 'Void' ? (st.VoidReason || 'Sticker void') : 'Superseded sticker'] };
  // Live, public-safe view: document status and validity dates only. No document numbers, file links, driver names or remarks.
  const rs = ruleStates(it, docs, today).filter(r => !r.opt).map(r => {
    const d = r.docId ? docs.filter(x => x.DocID === r.docId)[0] : null, exp = d && d.Expiry ? d.Expiry : '';
    return { k: r.k, s: r.s, exp: exp, days: exp ? daysBetween(today, exp) : null, pending: !!r.pendingId };
  });
  return { ok: true, v: { ID: it.ID, Category: it.Category, Type: it.Type, MakeModel: it.MakeModel, PlateSerial: it.PlateSerial, Company: it.Company, StickerNo: st.StickerNo, IssuedAt: st.IssuedAt, NextInspection: it.NextInspection, SiteUse: offsite_(it) ? 'offsite' : '', ValidUntil: offsite_(it) ? it.NextInspection : '', Fit: f.state, Why: f.why, Docs: rs, AsOf: iso() } };
}

// ---------- contacts (who receives reminders) ----------
function listContacts(user) {
  needHSSE(user);
  return { ok: true, contacts: readAll('Contacts', CT_H).filter(c => isTrue(c.Active)).map(strip) };
}
function saveContact(user, c) {
  needHSSE(user);
  const email = String(c.Email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address');
  c.Role = String(c.Role || '').trim();
  if (!c.Role || c.Role.length > 40 || !/^[\w &\/().,-]+$/.test(c.Role)) throw new Error('Choose or type a valid role (up to 40 characters)');
  if (!String(c.Company || '').trim()) throw new Error('Company is required');
  const all = readAll('Contacts', CT_H);
  if (c.ContactID) {
    const cur = all.filter(x => x.ContactID === c.ContactID)[0];
    if (!cur) throw new Error('Contact not found');
    cur.Company = c.Company; cur.Role = c.Role; cur.Name = c.Name || ''; cur.Email = email;
    writeRow('Contacts', CT_H, cur);
  } else {
    if (all.filter(x => isTrue(x.Active) && x.Email === email && x.Company === c.Company && x.Role === c.Role)[0]) throw new Error('This contact already exists');
    addRow('Contacts', CT_H, { ContactID: 'C-' + Utilities.getUuid().slice(0, 6), Company: c.Company, Role: c.Role, Name: c.Name || '', Email: email, Active: 'TRUE', Reminders: 'TRUE' });
  }
  audit(user, 'saveContact', '', c.Company + ' ' + c.Role + ' ' + email);
  return { ok: true };
}
function removeContact(user, id) {
  needHSSE(user);
  const cur = readAll('Contacts', CT_H).filter(x => x.ContactID === id)[0];
  if (!cur) throw new Error('Contact not found');
  cur.Active = 'FALSE'; writeRow('Contacts', CT_H, cur);
  audit(user, 'removeContact', '', cur.Company + ' ' + cur.Email);
  return { ok: true };
}

// ---------- HSSE Officers (Manager only) and on-site arrival verification ----------
function listOfficers(user) {
  needManager(user);
  const v = sheet('Users').getDataRange().getValues(), vf = readAll('Verifications', VF_H), out = [];
  for (let i = 1; i < v.length; i++) {
    if (norm(v[i][2]).indexOf('hsse officer') !== 0) continue;
    const em = norm(v[i][0]), mine = vf.filter(x => norm(x.By) === em);
    out.push({ Email: v[i][0], Name: v[i][1], Active: String(v[i][4]).toUpperCase() !== 'FALSE', HasPin: !!v[i][5], Verified: mine.length, Last: mine.length ? mine[mine.length - 1].DateTime : '' });
  }
  return { ok: true, officers: out };
}
function saveOfficer(user, o) {
  needManager(user);
  const email = norm(o && o.Email), name = String((o && o.Name) || '').trim().slice(0, 60);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address');
  if (!name) throw new Error('Enter the officer name');
  if (email === norm(ADMIN_EMAIL)) throw new Error('This is the Manager account');
  const sh = sheet('Users'), v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    if (norm(v[i][0]) !== email) continue;
    if (norm(v[i][2]).indexOf('hsse officer') !== 0) throw new Error('This email already has another role in the Users sheet. Change it there first.');
    sh.getRange(i + 1, 2).setValue(name); sh.getRange(i + 1, 5).setValue(true);
    audit(user, 'saveOfficer', '', email + ' reactivated');
    return { ok: true };
  }
  sh.appendRow([email, name, 'HSSE Officer', 'EcoOils', true, '', '']); // no PIN: the officer sets it via "Forgot PIN"
  audit(user, 'saveOfficer', '', email + ' added');
  return { ok: true };
}
function setOfficerActive(user, email, on) {
  needManager(user);
  const sh = sheet('Users'), v = sh.getDataRange().getValues();
  for (let i = 1; i < v.length; i++) {
    if (norm(v[i][0]) === norm(email) && norm(v[i][2]).indexOf('hsse officer') === 0) {
      sh.getRange(i + 1, 5).setValue(!!on);
      if (!on) dropSessions(s => norm(s.Email) === norm(email)); // signed out immediately; past verifications stay on record
      audit(user, 'setOfficerActive', '', norm(email) + (on ? ' activated' : ' deactivated'));
      return { ok: true };
    }
  }
  throw new Error('Officer not found');
}
// Records who accepted or rejected a vehicle on arrival. Entries are never edited or deleted: a correction is a new entry.
function verifyArrival(user, p) {
  if (!(user.role === 'HSSE' || user.officer)) throw new Error('Only the HSSE Manager or an HSSE Officer can verify arrivals');
  const res = p.result === 'Rejected' ? 'Rejected' : 'Accepted';
  const reason = String(p.reason || '').trim().slice(0, 300), note = String(p.note || '').trim().slice(0, 300);
  const it = getItem(p.itemId);
  if (res === 'Rejected' && reason.length < 5) throw new Error('Give the reason for rejecting this vehicle');
  if (res === 'Accepted') {
    if (offsite_(it)) throw new Error('OFF-SITE ONLY vehicle: not allowed on site. Do not accept it.');
    if (it.Status !== 'Approved') throw new Error('This entry is not approved by HSSE yet');
    const f = fitness(it, readAll('Documents', DOC_H).filter(d => isTrue(d.Current)), todayStr());
    if (f.state !== 'FIT') throw new Error('Cannot accept: not FIT. ' + (f.why || []).join('; '));
  }
  const by = user.name || user.email;
  addRow('Verifications', VF_H, { VerID: 'V-' + Utilities.getUuid().slice(0, 8), ItemID: it.ID, Plate: it.PlateSerial, Company: it.Company, Type: it.Type, DateTime: iso(), By: user.email, ByName: by, ByRole: isManager(user) ? 'Manager' : (user.officer ? 'HSSE Officer' : 'HSSE'), Result: res, Reason: reason, Note: note });
  audit(user, 'verifyArrival', it.ID, res + (reason ? ' | ' + reason : ''));
  if (res === 'Rejected') alertHSSE('Vehicle REJECTED on arrival: ' + it.PlateSerial + ' (' + it.Company + ')', 'Rejected by ' + by + ' (' + user.email + ').\nEntry: ' + it.ID + ' ' + it.Type + ' ' + it.PlateSerial + '\nReason: ' + reason + (note ? '\nNote: ' + note : ''));
  return { ok: true, result: res };
}
function listVerifications(user, itemId) {
  const rows = readAll('Verifications', VF_H).filter(r => canSeeCo(user, r.Company) && (!itemId || r.ItemID === itemId)).map(strip);
  rows.sort((a, b) => a.DateTime < b.DateTime ? 1 : -1);
  return { ok: true, verifications: rows.slice(0, 500) };
}

// ---------- reminders: run daily by a trigger (run installTrigger() once) ----------
function installTrigger() {
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'sendReminders') ScriptApp.deleteTrigger(t); });
  const hv = PropertiesService.getScriptProperties().getProperty('REMIND_HOUR'), hr = hv === null ? 7 : Number(hv);
  ScriptApp.newTrigger('sendReminders').timeBased().everyDays(1).atHour(hr >= 0 && hr <= 23 ? hr : 7).inTimezone('Asia/Jakarta').create();
}
function daysBetween(a, b) { return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5); }

// Returns the key suffix when a reminder is due today, else ''.
function reminderStage(days, long) {
  if (days < 0) return 'X' + Math.floor(-days / EXPIRED_EVERY_DAYS); // expired: repeats every few days
  const t = (long ? REMIND_LONG : REMIND_AT).filter(x => x >= days).sort((a, b) => a - b)[0];
  return t === undefined ? '' : 'T' + t;
}

function sendReminders() {
  const wk = PropertiesService.getScriptProperties().getProperty('REMIND_WEEKDAYS') === '1', dow = new Date().getDay();
  if (wk && (dow === 0 || dow === 6)) return 0; // weekdays-only setting
  const today = todayStr();
  const items = readAll('Equipment', EQ_H).filter(i => i.Status === 'Approved');
  const docs = readAll('Documents', DOC_H).filter(d => isTrue(d.Current));
  const contacts = readAll('Contacts', CT_H).filter(c => isTrue(c.Active) && c.Reminders !== 'FALSE');
  const sent = {}; readAll('ReminderLog', RL_H).forEach(r => sent[r.Key] = 1);
  const byCo = {};
  items.forEach(i => {
    const entries = [];
    ruleStates(i, docs, today).filter(r => !r.opt).forEach(r => {
      const d = docs.filter(x => x.DocID === r.docId)[0];
      if (d && d.Expiry) entries.push({ what: DOCL[r.k] || r.k, date: d.Expiry, base: i.ID + '|' + r.k + '|' + d.Expiry, long: LONG_LEAD.indexOf(r.k) >= 0 });
    });
    if (i.NextInspection) entries.push({ what: 'EcoOils approval / re-inspection', date: i.NextInspection, base: i.ID + '|APPROVAL|' + i.NextInspection });
    entries.forEach(e => {
      const days = daysBetween(today, e.date), stage = reminderStage(days, e.long);
      if (!stage) return;
      const key = e.base + '|' + stage;
      if (sent[key]) return;
      (byCo[i.Company] = byCo[i.Company] || []).push({ item: i, what: e.what, date: e.date, days: days, key: key });
    });
  });
  const hsse = contacts.filter(c => c.Company === 'EcoOils').map(c => c.Email);
  let mails = 0;
  Object.keys(byCo).forEach(co => {
    const to = contacts.filter(c => c.Company === co).map(c => c.Email);
    const rec = to.concat(hsse).filter((e, i, a) => a.indexOf(e) === i);
    if (!rec.length) return; // nobody to tell: do not log, so it is retried once contacts exist
    const lines = byCo[co].sort((a, b) => a.days - b.days).map(x =>
      '- ' + x.item.ID + ' | ' + x.item.PlateSerial + ' (' + x.item.Type + ') | ' + x.what + ' | ' + x.date + ' | ' + (x.days < 0 ? 'EXPIRED ' + (-x.days) + ' day(s) ago' : x.days === 0 ? 'expires TODAY' : 'expires in ' + x.days + ' day(s)'));
    const body = 'Heavy Equipment & Vehicle Register reminder for ' + co + '.\n\n' + lines.join('\n') +
      '\n\nExpired items are suspended at the gate (the sticker QR will show SUSPENDED). Please upload the renewed document in the register, or request re-inspection for the approval, so HSSE can verify it.' +
      (to.length ? '' : '\n\n(No contacts are registered for ' + co + ' yet: add them in the Contacts tab.)');
    sendMail(rec.join(','), '[EVR] ' + byCo[co].length + ' expiry reminder(s) - ' + co, body);
    mails++;
  });
  // log only the keys of companies that actually had a recipient
  Object.keys(byCo).forEach(co => {
    const has = contacts.some(c => c.Company === co) || hsse.length;
    if (has) byCo[co].forEach(x => addRow('ReminderLog', RL_H, { Key: x.key, SentAt: iso() }));
  });
  return mails;
}


// Manual / forced reminders: choose contractors, window, recipients and an optional note; sends regardless of what was sent before. dry=true only previews.
function forceReminders(user, p) {
  needHSSE(user);
  const today = todayStr(), win = Math.max(0, Math.min(365, Number(p.windowDays) || 30)), cos = (p.companies || []).map(String);
  const all = readAll('Contacts', CT_H).filter(c => isTrue(c.Active));
  const pick = (p.recipients || []).map(e => String(e).toLowerCase());
  const docs = readAll('Documents', DOC_H).filter(d => isTrue(d.Current));
  const items = readAll('Equipment', EQ_H).filter(i => i.Status === 'Approved' && (!p.itemId || i.ID === p.itemId) && (!cos.length || cos.indexOf(i.Company) >= 0));
  const byCo = {};
  items.forEach(i => {
    const es = [];
    ruleStates(i, docs, today).filter(r => !r.opt).forEach(r => { const d = docs.filter(x => x.DocID === r.docId)[0]; if (d && d.Expiry) es.push({ what: DOCL[r.k] || r.k, date: d.Expiry }); });
    if (i.NextInspection) es.push({ what: 'EcoOils approval / re-inspection', date: i.NextInspection });
    es.forEach(e => { const days = daysBetween(today, e.date); if (days > win || (days < 0 && !p.includeExpired)) return; (byCo[i.Company] = byCo[i.Company] || []).push({ item: i, what: e.what, date: e.date, days: days }); });
  });
  const hsse = p.copyHsse ? all.filter(c => c.Company === 'EcoOils').map(c => c.Email) : [];
  const out2 = []; let mails = 0;
  Object.keys(byCo).forEach(co => {
    const to = all.filter(c => c.Company === co && pick.indexOf(String(c.Email).toLowerCase()) >= 0).map(c => c.Email);
    const rec = to.concat(hsse).filter((e, i, a) => a.indexOf(e) === i);
    const rows = byCo[co].sort((a, b) => a.days - b.days);
    out2.push({ company: co, count: rows.length, recipients: rec });
    if (p.dry || !to.length) return;
    const lines = rows.map(x => '- ' + x.item.ID + ' | ' + x.item.PlateSerial + ' (' + x.item.Type + ') | ' + x.what + ' | ' + x.date + ' | ' + (x.days < 0 ? 'EXPIRED ' + (-x.days) + ' day(s) ago' : x.days === 0 ? 'expires TODAY' : 'expires in ' + x.days + ' day(s)'));
    const note = String(p.extra || '').trim().slice(0, 600);
    const body = (note ? note + '\n\n' : '') + 'Heavy Equipment & Vehicle Register reminder for ' + co + '.\n\n' + lines.join('\n') + '\n\nExpired items are suspended at the gate (the sticker QR will show SUSPENDED). Please upload the renewed document in the register, or request re-inspection for the approval, so HSSE can verify it.\n\nReplies to this email go to ' + REPLY_TO + '.';
    sendMail(rec.join(','), '[EVR] ' + rows.length + ' reminder(s) - ' + co, body); mails++;
  });
  if (!p.dry) audit(user, 'forceReminders', p.itemId || '', mails + ' mail(s): ' + out2.map(o => o.company + ' ' + o.count).join(', '));
  return { ok: true, sent: mails, plan: out2, dry: !!p.dry };
}
function setContactReminders(user, id, on) {
  needHSSE(user);
  const cur = readAll('Contacts', CT_H).filter(x => x.ContactID === id)[0];
  if (!cur) throw new Error('Contact not found');
  cur.Reminders = on ? 'TRUE' : 'FALSE'; writeRow('Contacts', CT_H, cur);
  audit(user, 'setContactReminders', '', cur.Email + ' ' + (on ? 'on' : 'off'));
  return { ok: true };
}
function getRemindSettings(user) {
  needHSSE(user);
  const pr = PropertiesService.getScriptProperties(), h = pr.getProperty('REMIND_HOUR');
  return { ok: true, hour: h === null ? 7 : Number(h), weekdays: pr.getProperty('REMIND_WEEKDAYS') === '1', replyTo: REPLY_TO, tz: 'Asia/Jakarta' };
}
function setRemindSettings(user, hour, weekdays) {
  needHSSE(user);
  const h = Number(hour); if (isNaN(h) || h < 0 || h > 23) throw new Error('Hour must be 0 to 23');
  const pr = PropertiesService.getScriptProperties(); pr.setProperty('REMIND_HOUR', String(h)); pr.setProperty('REMIND_WEEKDAYS', weekdays ? '1' : '0');
  installTrigger(); audit(user, 'setRemindSettings', '', h + ':00 ' + (weekdays ? 'weekdays' : 'daily'));
  return getRemindSettings(user);
}

// ---------- DRIVER TRAINING (defensive driving, No Flagman No Movement, Life-Saving Rules) ----------
const TRAIN_H = ['TrainID', 'Time', 'Company', 'DriverName', 'DriverID', 'ItemID', 'Plate', 'Score', 'Total', 'Passed', 'Lang', 'Signature', 'RecordedBy', 'ValidUntil', 'Photo', 'Token', 'Module'];
const WARN_H = ['WarnID', 'Time', 'Company', 'DriverName', 'DriverID', 'ItemID', 'Plate', 'Violation', 'Level', 'Details', 'IssuedBy', 'Status', 'WithdrawnReason', 'WithdrawnBy'];
// Correct option index for each of the 10 quiz questions (the page holds the questions; the answer key stays here).
const QUIZ_KEY = [1, 2, 3, 0, 2, 1, 1, 0, 2, 2, 1, 1];
const QUIZ_KEY_X = [1, 2, 0, 1, 2, 0, 1, 2, 1, 0]; // v1.9.2 external-road module (passenger bus, public roads): 10 questions, no flagman rule
const CRIT_Q = [1, 10]; // flagman questions: must be answered correctly to pass (no flagman = stop driving)
const TRAIN_PASS = 0.8;       // 80% to pass
const TRAIN_VALID_DAYS = 365; // refresher interval
const WARN_MONTHS_DAYS = 365; // warnings count towards the next level for this long
const VIOLATIONS = ['nofm', 'spd', 'phone', 'belt', 'susp', 'lof', 'alc', 'jmp', 'other'];

function tsheet(name, H) {
  let sh = sheet(name);
  if (!sh) { sh = SpreadsheetApp.getActiveSpreadsheet().insertSheet(name); sh.appendRow(H); sh.getRange(2, 1, sh.getMaxRows() - 1, H.length).setNumberFormat('@'); }
  return sh;
}
function dkey(company, id, name) { return norm(company) + '|' + norm(id || name); }
function gradeAnswers(a, mod) {
  a = Array.isArray(a) ? a : [];
  const ext = mod === 'ext', K = ext ? QUIZ_KEY_X : QUIZ_KEY;
  let score = 0; K.forEach((k, i) => { if (Number(a[i]) === k) score++; });
  const crit = ext ? true : CRIT_Q.every(i => Number(a[i]) === QUIZ_KEY[i]);
  return { score: score, total: K.length, crit: crit, passed: crit && score / K.length >= TRAIN_PASS };
}
function gradeTraining(user, answers, mod) { return Object.assign({ ok: true }, gradeAnswers(answers, user && user.vendor ? 'ext' : mod)); }
function trainCompany(user, p) {
  const co = user.role === 'IC' ? user.company : String(p.company || '').trim();
  if (!co) throw new Error('Company is required');
  return co;
}
function saveTraining(user, p) {
  if (user.role !== 'HSSE' && user.role !== 'IC') throw new Error('Not allowed');
  const name = String(p.driverName || '').trim();
  if (!name) throw new Error('Driver name is required');
  if (!/^\d{12,16}$/.test(String(p.driverId || '').trim()) && String(p.driverId || '').trim()) throw new Error('SIM / KTP number must be digits only, 12 to 16 digits');
  if (!/^data:image\/png;base64,[A-Za-z0-9+\/=]+$/.test(String(p.signature || '')) || p.signature.length > 45000) throw new Error('Signature is required');
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(String(p.photo || '')) || p.photo.length > 45000) throw new Error('A selfie photo of the driver is required');
  if (p.agreed !== true) throw new Error('The driver must accept the declaration');
  const mod = (user.vendor || p.module === 'ext') ? 'ext' : 'site';
  const g = gradeAnswers(p.answers, mod);
  if (!g.passed) throw new Error(g.crit ? 'Quiz not passed (' + g.score + '/' + g.total + ')' : 'The flagman questions must be answered correctly');
  tsheet('Training', TRAIN_H);
  const id = 'T-' + Utilities.getUuid().slice(0, 8), co = trainCompany(user, p), tk = Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase();
  addRow('Training', TRAIN_H, { TrainID: id, Time: iso(), Company: co, DriverName: name, DriverID: String(p.driverId || '').trim(), ItemID: p.itemId || '', Plate: p.plate || '', Score: g.score, Total: g.total, Passed: 'Yes', Lang: p.lang || '', Signature: p.signature, RecordedBy: user.email, ValidUntil: plusDays(TRAIN_VALID_DAYS), Photo: p.photo, Token: tk, Module: mod });
  audit(user, 'training', id, name + ' ' + g.score + '/' + g.total);
  return { ok: true, trainId: id, token: tk };
}
// Public QR check for a driver training certificate: name, company, dates, selfie. No ID numbers.
function verifyTraining(id, tok) {
  if (!id || !tok) throw new Error('Invalid QR code');
  tsheet('Training', TRAIN_H);
  const r = readAll('Training', TRAIN_H).filter(x => x.TrainID === id && x.Token === tok)[0];
  if (!r) throw new Error('Invalid QR code');
  const exp = r.ValidUntil || '';
  return { ok: true, v: { TrainID: r.TrainID, DriverName: r.DriverName, Company: r.Company, Date: String(r.Time || '').slice(0, 10), ValidUntil: exp, Score: r.Score, Total: r.Total, Photo: r.Photo || '', Valid: r.Passed === 'Yes' && exp >= todayStr() } };
}
// ---------- HSSE signature on uploaded documents ----------
// The HSSE user saves a signature image once. Signing a document places that image where the user clicks and stamps the signer name and the SERVER date and time.
// Each stamp is a permanent record (signature image snapshot, who, when, where). Removing a stamp only switches it off; the row stays.
const SIG_H = ['Email', 'Name', 'Signature', 'UpdatedAt'];
const DS_H = ['SignID', 'DocID', 'ItemID', 'Page', 'X', 'Y', 'W', 'Name', 'Email', 'Role', 'At', 'Signature', 'Active'];
function needSigner_(user) { if (user.role !== 'HSSE') throw new Error('HSSE rights required'); }
function mySigRow_(user) { tsheet('Signatures', SIG_H); return readAll('Signatures', SIG_H).filter(x => norm(x.Email) === norm(user.email))[0]; }
function saveSignature(user, p) {
  needSigner_(user);
  const sig = String(p.sig || '');
  if (!/^data:image\/png;base64,[A-Za-z0-9+\/=]+$/.test(sig) || sig.length > 45000) throw new Error('The signature must be a PNG picture, small enough to store');
  const m = mySigRow_(user);
  if (m) { m.Signature = sig; m.Name = user.name || user.email; m.UpdatedAt = iso(); writeRow('Signatures', SIG_H, m); }
  else addRow('Signatures', SIG_H, { Email: user.email, Name: user.name || user.email, Signature: sig, UpdatedAt: iso() });
  audit(user, 'signature', '', 'saved');
  return { ok: true };
}
function getMySignature(user) {
  needSigner_(user);
  const m = mySigRow_(user);
  return { ok: true, sig: m ? m.Signature : '', name: user.name || user.email };
}
function signDoc(user, p) {
  needSigner_(user);
  const d = getDocRow(p.docId), it = getItem(d.ItemID);
  const m = mySigRow_(user);
  if (!m || !m.Signature) throw new Error('Save your signature first');
  const page = Math.max(1, Math.min(200, parseInt(p.page, 10) || 1)), x = Number(p.x), y = Number(p.y);
  if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) throw new Error('Choose a position on the document');
  const w = Math.min(0.5, Math.max(0.08, Number(p.w) || 0.25)), id = 'S-' + Utilities.getUuid().slice(0, 8);
  addRow('DocSigns', DS_H, { SignID: id, DocID: d.DocID, ItemID: d.ItemID, Page: page, X: x.toFixed(4), Y: y.toFixed(4), W: w.toFixed(4), Name: user.name || user.email, Email: user.email, Role: user.role, At: iso(), Signature: m.Signature, Active: 'TRUE' });
  audit(user, 'signDoc', it.ID, d.DocType + ' ' + d.DocID + ' ' + id);
  return { ok: true, signId: id };
}
function getDocSigns(user, docId) {
  const d = getDocRow(docId), it = getItem(d.ItemID);
  if (!canSee(user, it)) throw new Error('Not allowed');
  tsheet('DocSigns', DS_H);
  const signs = readAll('DocSigns', DS_H).filter(r => r.DocID === docId && isTrue(r.Active)).map(r => ({ SignID: r.SignID, Page: Number(r.Page) || 1, X: Number(r.X), Y: Number(r.Y), W: Number(r.W), Name: r.Name, Role: r.Role, At: r.At, Signature: r.Signature, Mine: norm(r.Email) === norm(user.email) }));
  signs.sort((a, b) => a.At < b.At ? -1 : 1);
  tsheet('DocNotes', NT_H);
  const notes = readAll('DocNotes', NT_H).filter(r => r.DocID === docId && isTrue(r.Active)).map(r => ({ NoteID: r.NoteID, Page: Number(r.Page) || 1, X: Number(r.X), Y: Number(r.Y), W: Number(r.W), Text: r.Text, Name: r.Name, Role: r.Role, At: r.At, Mine: norm(r.Email) === norm(user.email) }));
  notes.sort((a, b) => a.At < b.At ? -1 : 1);
  return { ok: true, signs: signs, notes: notes };
}
// Notes written on a document copy by HSSE (for example a question to the contractor). Visible to everyone who can see the item. Removing only switches the note off.
const NT_H = ['NoteID', 'DocID', 'ItemID', 'Page', 'X', 'Y', 'W', 'Text', 'Name', 'Email', 'Role', 'At', 'Active'];
function addDocNote(user, p) {
  needSigner_(user);
  const d = getDocRow(p.docId), it = getItem(d.ItemID);
  const text = String(p.text || '').replace(/\r/g, '').trim().slice(0, 500);
  if (!text) throw new Error('Write a note first');
  const page = Math.max(1, Math.min(200, parseInt(p.page, 10) || 1)), x = Number(p.x), y = Number(p.y);
  if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) throw new Error('Choose a position on the document');
  const w = Math.min(0.6, Math.max(0.15, Number(p.w) || 0.3)), id = 'N-' + Utilities.getUuid().slice(0, 8);
  tsheet('DocNotes', NT_H);
  addRow('DocNotes', NT_H, { NoteID: id, DocID: d.DocID, ItemID: d.ItemID, Page: page, X: x.toFixed(4), Y: y.toFixed(4), W: w.toFixed(4), Text: text, Name: user.name || user.email, Email: user.email, Role: user.role, At: iso(), Active: 'TRUE' });
  audit(user, 'docNote', it.ID, d.DocType + ' ' + d.DocID + ' ' + id);
  return { ok: true, noteId: id };
}
function removeDocNote(user, noteId) {
  needSigner_(user);
  tsheet('DocNotes', NT_H);
  const r = readAll('DocNotes', NT_H).filter(x => x.NoteID === noteId)[0];
  if (!r) throw new Error('Note not found');
  if (norm(r.Email) !== norm(user.email) && !user.manager) throw new Error('Only the person who wrote it can delete it');
  r.Active = 'FALSE'; writeRow('DocNotes', NT_H, r);
  audit(user, 'removeDocNote', r.ItemID, r.DocID + ' ' + noteId);
  return { ok: true };
}
function removeDocSign(user, signId) {
  needSigner_(user);
  tsheet('DocSigns', DS_H);
  const r = readAll('DocSigns', DS_H).filter(x => x.SignID === signId)[0];
  if (!r) throw new Error('Signature not found');
  if (norm(r.Email) !== norm(user.email) && !user.manager) throw new Error('Only the person who signed can remove it');
  r.Active = 'FALSE'; writeRow('DocSigns', DS_H, r);
  audit(user, 'removeDocSign', r.ItemID, r.DocID + ' ' + signId);
  return { ok: true };
}

// ---------- shareable Defensive Driving training link (no login for the driver) ----------
// HSSE or an IC creates a link for one company. Anyone holding the link can take the training and sign, and the record is
// stored against that company with RecordedBy = "link:<creator>". The link expires, and each link is capped at 300 uses.
const TL_H = ['LinkID', 'Token', 'Company', 'CreatedBy', 'CreatedAt', 'ExpiresAt', 'Active', 'Uses', 'Module', 'ItemID'];
function withLock_(fn) { const lock = LockService.getScriptLock(); lock.waitLock(30000); try { return fn(); } finally { lock.releaseLock(); } }
function createTrainLink(user, p) {
  if (user.role !== 'HSSE' && user.role !== 'IC') throw new Error('Not allowed');
  const co = trainCompany(user, p), days = Math.min(60, Math.max(1, parseInt(p.days, 10) || 14));
  tsheet('TrainLinks', TL_H);
  const tok = Utilities.getUuid().replace(/-/g, '').slice(0, 20), exp = plusDays(days);
  const mod = (user.vendor || p.module === 'ext') ? 'ext' : 'site';
  let itemId = '';
  if (mod === 'ext') { // the external-road certificate is recorded against the bus entry it belongs to
    const mine = readAll('Equipment', EQ_H).filter(x => norm(x.Company) === norm(co) && x.Category === 'Vehicle' && x.Status !== 'Void' && (!p.itemId || x.ID === p.itemId));
    if (mine.length) itemId = mine[mine.length - 1].ID;
  }
  addRow('TrainLinks', TL_H, { LinkID: 'L-' + Utilities.getUuid().slice(0, 6), Token: tok, Company: co, CreatedBy: user.email, CreatedAt: iso(), ExpiresAt: exp, Active: 'TRUE', Uses: '0', Module: mod, ItemID: itemId });
  audit(user, 'trainlink', '', co + ' until ' + exp);
  return { ok: true, token: tok, company: co, expires: exp, module: mod };
}
function getTrainLink_(tok) {
  tok = String(tok || '');
  if (tok.length < 12) throw new Error('This training link is not valid');
  tsheet('TrainLinks', TL_H);
  const l = readAll('TrainLinks', TL_H).filter(x => x.Token === tok)[0];
  if (!l || !isTrue(l.Active)) throw new Error('This training link is not valid');
  if (String(l.ExpiresAt) < todayStr()) throw new Error('This training link has expired. Ask your HSSE officer for a new one');
  if ((Number(l.Uses) || 0) >= 300) throw new Error('This training link has reached its limit. Ask your HSSE officer for a new one');
  return l;
}
function trainLinkInfo(tok) { const l = getTrainLink_(tok); return { ok: true, company: l.Company, expires: l.ExpiresAt, module: l.Module === 'ext' ? 'ext' : 'site' }; }
function pubGrade(tok, answers) { const l = getTrainLink_(tok); return gradeTraining(null, answers, l.Module); }
function pubSaveTraining(tok, p) {
  const l = getTrainLink_(tok);
  p.module = l.Module === 'ext' ? 'ext' : 'site'; if (l.ItemID) { p.itemId = l.ItemID; if (!p.plate) { const it = readAll('Equipment', EQ_H).filter(x => x.ID === l.ItemID)[0]; if (it) p.plate = it.PlateSerial; } }
  const r = saveTraining({ role: 'IC', company: l.Company, email: 'link:' + l.CreatedBy, name: 'Training link' }, p);
  l.Uses = String((Number(l.Uses) || 0) + 1); writeRow('TrainLinks', TL_H, l);
  return r;
}
function pubGetTraining(tok, id, t) {
  const l = getTrainLink_(tok);
  tsheet('Training', TRAIN_H);
  const r = readAll('Training', TRAIN_H).filter(x => x.TrainID === id)[0];
  if (!r || !t || r.Token !== t || norm(r.Company) !== norm(l.Company)) throw new Error('Record not found');
  return { ok: true, record: strip(r) };
}
function canSeeCo(user, co) { return user.role === 'HSSE' || user.role === 'Viewer' || user.role === 'Inspector' || (user.role === 'IC' && norm(co) === norm(user.company)); }
function listTraining(user) {
  tsheet('Training', TRAIN_H);
  const rows = readAll('Training', TRAIN_H).filter(r => canSeeCo(user, r.Company)).map(r => { const o = strip(r); o.HasSig = !!o.Signature; delete o.Signature; delete o.Photo; delete o.Token; return o; });
  rows.sort((a, b) => a.Time < b.Time ? 1 : -1);
  return { ok: true, training: rows };
}
function getTraining(user, id) {
  tsheet('Training', TRAIN_H);
  const r = readAll('Training', TRAIN_H).filter(x => x.TrainID === id)[0];
  if (!r || !canSeeCo(user, r.Company)) throw new Error('Record not found');
  return { ok: true, record: strip(r) };
}

// ---------- VIOLATION WARNINGS (SP1 / SP2 / SP3) ----------
// SP1 written warning + re-training; SP2 driving suspended + re-training; SP3 removed from site pending HSSE Manager decision.
function listWarnings(user) {
  tsheet('Warnings', WARN_H); tsheet('Training', TRAIN_H);
  const all = readAll('Warnings', WARN_H).filter(w => canSeeCo(user, w.Company));
  const since = new Date(Date.now() - WARN_MONTHS_DAYS * 864e5).toISOString();
  const tr = readAll('Training', TRAIN_H).filter(x => x.Passed === 'Yes');
  const by = {};
  all.forEach(w => {
    const k = dkey(w.Company, w.DriverID, w.DriverName), d = by[k] || (by[k] = { Company: w.Company, DriverName: w.DriverName, DriverID: w.DriverID, Active: 0, Level: 0, Last: '' });
    if (w.Status === 'Active' && w.Time >= since) { d.Active++; d.Level = Math.max(d.Level, Number(w.Level) || 0); if (w.Time > d.Last) d.Last = w.Time; }
  });
  const drivers = Object.keys(by).map(k => {
    const d = by[k];
    const lastT = tr.filter(x => dkey(x.Company, x.DriverID, x.DriverName) === k).map(x => x.Time).sort().pop() || '';
    d.Retrain = d.Level > 0 && lastT < d.Last;
    return d;
  }).filter(d => d.Active > 0).sort((a, b) => b.Level - a.Level);
  const warnings = all.map(strip).sort((a, b) => a.Time < b.Time ? 1 : -1);
  return { ok: true, warnings: warnings, drivers: drivers };
}
function issueWarning(user, p) {
  needHSSE(user);
  tsheet('Warnings', WARN_H);
  const co = String(p.company || '').trim(), name = String(p.driverName || '').trim();
  if (!co || !name) throw new Error('Company and driver name are required');
  if (!/^\d{12,16}$/.test(String(p.driverId || '').trim()) && String(p.driverId || '').trim()) throw new Error('SIM / KTP number must be digits only, 12 to 16 digits');
  if (VIOLATIONS.indexOf(p.violation) < 0) throw new Error('Choose the violation');
  if (!String(p.details || '').trim()) throw new Error('Describe what happened');
  const k = dkey(co, p.driverId, name), since = new Date(Date.now() - WARN_MONTHS_DAYS * 864e5).toISOString();
  const prior = readAll('Warnings', WARN_H).filter(w => w.Status === 'Active' && w.Time >= since && dkey(w.Company, w.DriverID, w.DriverName) === k).length;
  let level = Math.min(3, prior + 1);
  if ([1, 2, 3].indexOf(Number(p.level)) >= 0) level = Number(p.level); // HSSE may set the level for a serious breach
  const id = 'W-' + Utilities.getUuid().slice(0, 8);
  addRow('Warnings', WARN_H, { WarnID: id, Time: iso(), Company: co, DriverName: name, DriverID: String(p.driverId || '').trim(), ItemID: p.itemId || '', Plate: String(p.plate || '').trim(), Violation: p.violation, Level: level, Details: String(p.details).trim(), IssuedBy: user.email, Status: 'Active' });
  audit(user, 'warning', id, name + ' SP' + level + ' ' + p.violation);
  return { ok: true, warnId: id, level: level };
}
function withdrawWarning(user, id, reason) {
  needHSSE(user);
  if (!String(reason || '').trim()) throw new Error('Give a reason for withdrawing');
  tsheet('Warnings', WARN_H);
  const w = readAll('Warnings', WARN_H).filter(x => x.WarnID === id)[0];
  if (!w) throw new Error('Warning not found');
  w.Status = 'Withdrawn'; w.WithdrawnReason = reason; w.WithdrawnBy = user.email;
  writeRow('Warnings', WARN_H, w);
  audit(user, 'warnWithdraw', id, reason);
  return { ok: true };
}
