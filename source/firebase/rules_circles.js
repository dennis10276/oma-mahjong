#!/usr/bin/env node
/* Database rules for circles, invites, the first-250 counter, blocks, reports, private heart messages and ad gifts.
   The rules are long expressions, so they are written here with small helpers and merged into rules.json:

     node source/firebase/rules_circles.js          rewrite these top-level nodes in rules.json
     node source/firebase/rules_circles.js --check  fail when rules.json is out of date (run by the tests)

   Only the nodes listed in NODES are touched; everything else in rules.json (scores, hearts, plays, replays,
   owners, admins ... from the database lock) is left as it is.
   Who is who (from the lock): owners/<pid>/uid = the signed-in phone of player <pid>, pidOf/<uid> = pid,
   admins/<uid> = true for the admin's dashboard. The game's logic for these writes is www/js/features/circles/circles.js.
   Tests: tests/circles_rules_emulator.js (the real Firebase emulator). */
'use strict';
const fs = require('fs'), path = require('path');

const ME = "root.child('pidOf/' + auth.uid).val()";
const SIGNED = `auth != null && root.child('pidOf/' + auth.uid).exists()`;
const ADMIN = "auth != null && root.child('admins/' + auth.uid).val() === true";
const own = pid => `(auth != null && root.child('owners/' + ${pid} + '/uid').val() === auth.uid)`;
const or = (...a) => a.map(x => `(${x})`).join(' || ');
const and = (...a) => a.map(x => `(${x})`).join(' && ');
const str = (max, min = 0) => `newData.isString() && newData.val().length >= ${min} && newData.val().length <= ${max}`;
const num = (lo, hi) => `newData.isNumber() && newData.val() >= ${lo} && newData.val() <= ${hi}`;
const CIRCLE_NAME = 24, CAP = 8, BONUS = 2, MAX_CAP = 20, PASS_CAP = 24, FOUNDERS = 250, SEATS = 1000000, SEAT_LEVEL = 10, GIFT_LEVEL = 85;

// inside circles/$cid/<field>: the circle before and after this write
const OLD = "data.parent()", NEW = "newData.parent()";
const creating = `!${OLD}.child('owner').exists() && ${NEW}.child('owner').val() === ${ME} && ${SIGNED}`;
const isOwner = `${OLD}.child('owner').val() === ${ME} && ${SIGNED}`;
// a member leaves or is removed in this write: 'gone' names them
const gone = `${NEW}.child('gone').val()`;
const someoneLeft = and(`${OLD}.child('members/' + ${gone}).exists()`, `!${NEW}.child('members/' + ${gone}).exists()`);
const iJoin = and(SIGNED, `${NEW}.child('members/' + ${ME}).exists()`, `!${OLD}.child('members/' + ${ME}).exists()`);
// a new bonus appears in this write (lastBonus names the player whose own circle earns it)
const lb = `${NEW}.child('lastBonus').val()`;
const newBonus = and(`${NEW}.child('bonus/' + ${lb}).exists()`, `!${OLD}.child('bonus/' + ${lb}).exists()`);

const card = {
  '.write': or(ADMIN,
    // my own card: update it any time, leave any time, create it only by starting or joining (not the legacy circle)
    and(own('$pid'), or("data.exists()", "!newData.exists()", "data.parent().parent().child('kind').val() !== 'legacy' && newData.parent().parent().child('kind').val() !== 'legacy'")),
    // the owner removes a member (not from the legacy circle: only the admin does that)
    and("!newData.exists()", `data.parent().parent().child('owner').val() === ${ME}`, SIGNED, "data.parent().parent().child('kind').val() !== 'legacy'")),
  '.validate': and(
    "newData.hasChildren(['name', 'avatar', 'points', 'level', 'j', 't'])",
    or("data.exists()", ADMIN,
      // starting the circle
      "!data.parent().parent().child('owner').exists() && newData.parent().parent().child('owner').val() === $pid",
      // joining with an invite of this circle while there is room
      and("root.child('invites/' + newData.child('via').val() + '/cid').val() === $cid",
        "newData.parent().parent().child('n').val() === data.parent().parent().child('n').val() + 1"))),
  name: { '.validate': str(24, 1) },
  avatar: { '.validate': str(8) },
  points: { '.validate': num(0, 10000000) },
  level: { '.validate': num(1, 100000) },
  stars: { '.validate': num(0, 100000) },
  t: { '.validate': "newData.isNumber() && (!data.exists() || newData.val() === data.val())" },
  j: { '.validate': "newData.isNumber() && (!data.exists() || newData.val() === data.val())" },
  via: { '.validate': "newData.isString() && newData.val().length <= 8 && (!data.exists() || newData.val() === data.val())" },
  online: { '.validate': "newData.isNumber() && newData.val() >= 0" },
  frame: { '.validate': str(16) },
  wk: { '.validate': str(10) },
  wkPts: { '.validate': num(0, 10000000) },
  wkV: { '.validate': num(1, 10) },
  perfect: { '.validate': 'newData.isBoolean()' },
  sun: { '.validate': 'newData.isBoolean()' },   // the level is a sunny-route one (2026-12-15)
  fig: { '.validate': str(24) },   // the dressed figure's code (features/figure/figure.js, 2026-12-16)
  title: { '.validate': str(16) },
  daily: { '.validate': str(10) },
  prevWk: { '.validate': str(10) },
  prevWkPts: { '.validate': num(0, 100000) },
  dPts: { '.validate': str(16) },   // today and the week points earned today, "2026-12-17:40" (family/race.js, 2.02)
  gp: { '.validate': "newData.isString() && (newData.val() === 'oma' || newData.val() === 'opa')" },   // the oma/opa mark, only when she said so herself (grandma/grandma.js, 2.02 H)
  stLv: { '.validate': num(1, 100000) },   // the steep route's level, sent once both routes are played (the card shows both, 2026-12-19)
  zLv: { '.validate': num(1, 100000) },    // the sunny route's level, likewise
  $other: { '.validate': false },
};

const circle = {
  // members read their circles; the last member out removes the whole circle
  '.read': or(ADMIN, and(SIGNED, `data.child('members/' + ${ME}).exists()`)),
  '.write': or(ADMIN, and("!newData.exists()", "data.child('n').val() === 1", "data.child('kind').val() !== 'legacy'", SIGNED, `data.child('members/' + ${ME}).exists()`)),
  // name, kind and the number of places can be read by anyone signed in: the invite screen shows them before joining
  name: {
    '.read': 'auth != null',
    '.write': or(ADMIN, creating, isOwner),
    '.validate': str(CIRCLE_NAME, 1),
  },
  owner: {
    // set when starting; an owner who leaves hands it to a remaining member
    '.write': or(ADMIN, creating, and(isOwner, `!${NEW}.child('members/' + ${ME}).exists()`, `${NEW}.child('members/' + newData.val()).exists()`, `${OLD}.child('kind').val() !== 'legacy'`)),
    '.validate': 'newData.isString()',
  },
  kind: {
    '.read': 'auth != null',
    // creating; or the owner's own extra circle becomes their free one when they take a seat among the first 250
    // (a family started before level 10; circles.js freeOnSeat). The founder checks below apply to both.
    '.write': or(ADMIN, creating, and(isOwner, "data.val() === 'extra'", "newData.val() === 'founder'")),
    '.validate': or(ADMIN, "newData.val() === 'extra'",
      // a family started during the free launch (2.01) stays free; only while fewer than 250 lifetime places are taken
      and("newData.val() === 'launch'", `!(root.child('founders/count').val() >= ${FOUNDERS})`),
      // the founder circle: only with a seat among the first 250, once (founders/free is set in the same write)
      // (owner 17 Dec 2026: the gifts go to the first ${FOUNDERS}; seats go on counting every player, for the ads at 500)
      and("newData.val() === 'founder'", `root.child('founders/of/' + ${ME}).exists()`, `root.child('founders/of/' + ${ME}).val() <= ${FOUNDERS}`, `!root.child('founders/free/' + ${ME}).exists()`)),
  },
  cap: {
    '.read': 'auth != null',
    '.write': or(ADMIN, creating, and(SIGNED, newBonus)),
    '.validate': or(ADMIN, and(creating, `newData.val() === ${CAP}`), and(`newData.val() === data.val() + ${BONUS}`, `newData.val() <= ${MAX_CAP}`)),
  },
  n: {
    '.read': 'auth != null',
    '.write': or(ADMIN, creating, iJoin, and(SIGNED, someoneLeft, or(`${gone} === ${ME}`, isOwner))),
    '.validate': or(ADMIN,
      and(creating, 'newData.val() === 1'),
      // a lifetime pass 'big' (sold until player 250) gives room for ${PASS_CAP}; a yearly pass and "2 more families" keep
      // the family's own places (owner, 16 Dec 2026). The stored cap stays: when a pass is taken back nobody is removed.
      and(iJoin, 'newData.val() === data.val() + 1', or(`newData.val() <= ${NEW}.child('cap').val()`,
        and(`${NEW}.child('pass/until').val() > now`, `${NEW}.child('pass/life').val() === 'big'`, `newData.val() <= ${PASS_CAP}`))),
      and(someoneLeft, 'newData.val() === data.val() - 1', 'newData.val() >= 1')),
  },
  gone: {
    '.write': or(ADMIN, and(SIGNED, `${OLD}.child('members/' + newData.val()).exists()`, `!${NEW}.child('members/' + newData.val()).exists()`, or(`newData.val() === ${ME}`, isOwner))),
    '.validate': 'newData.isString()',
  },
  t: { '.write': or(ADMIN, creating), '.validate': 'newData.isNumber() && newData.val() <= now' },
  from: {
    '.write': or(ADMIN, creating),
    '.validate': `newData.isString() && root.child('circles/' + newData.val() + '/members/' + ${ME}).exists()`,
  },
  // the free week of an 'extra' circle: started once by a member when it is due (circles.js trialDue)
  trial: {
    start: {
      '.write': or(ADMIN, and("!data.exists()", SIGNED, `root.child('circles/' + $cid + '/members/' + ${ME}).exists()`)),
      '.validate': 'newData.isNumber() && newData.val() <= now && newData.val() >= now - 600000',
    },
    $other: { '.validate': false },
  },
  // the Familiepas: written only by the purchase check (server, as admin), never by a phone
  // (functions/lib/ledger.js: until, who paid, play|mollie, and one entry per payment so a payment counts once)
  pass: {
    // until + life: readable before joining (a lifetime 'big' gives room for ${PASS_CAP}, the invite screen checks it)
    '.write': ADMIN, until: { '.read': 'auth != null', '.validate': 'newData.isNumber()' }, by: { '.validate': str(40) }, src: { '.validate': str(8) },
    orders: { $k: { '.validate': 'newData.isNumber()' } },
    // lifetime passes (sold until player 250): life 'big' | 'more' | 'credit'; room = 8 (the family keeps its places)
    life: { '.read': 'auth != null', '.validate': "newData.val() === 'big' || newData.val() === 'more' || newData.val() === 'credit'" },
    room: { '.read': 'auth != null', '.validate': num(1, MAX_CAP) },
    $other: { '.validate': false },
  },
  // the inviter's bonus: bonus/<pid> = the circle <pid> started after being invited from here, once per player
  bonus: {
    $pid: {
      '.write': or(ADMIN, and('!data.exists()', own('$pid'),
        "data.parent().parent().child('members/' + $pid + '/via').exists()",
        "newData.parent().parent().parent().child(newData.val() + '/owner').val() === $pid",
        "newData.parent().parent().parent().child(newData.val() + '/from').val() === $cid")),
      '.validate': 'newData.isString()',
    },
  },
  lastBonus: {
    '.write': or(ADMIN, and(own('newData.val()'), newBonus)),
    '.validate': 'newData.isString()',
  },
  members: { $pid: card },
  $other: { '.validate': false },
};

// The Familiepas ledger, the purchases Google told us about, and the website's orders: only the server
// (Cloud Functions, as admin) writes them; the dashboard (admin) may read them for support questions.
const serverOnly = { '.read': ADMIN, '.write': false };

// Health notes for the live dashboard (dash/live/), e.g. ops/archive from the hub's nightly replay archive.
// Written only with the database secret (that bypasses the rules) or by the admin by hand.
const opsNode = { '.read': ADMIN, '.write': false };

const NODES = {
  ops: opsNode,
  passOrders: serverOnly,
  passPending: serverOnly,
  passCheckout: serverOnly,
  // the admin dashboards list every circle at once (a read at circles/ needs its own rule: the $cid rule only
  // covers one circle at a time); a phone still reads only the circles it is in
  circles: { '.read': ADMIN, $cid: circle },
  myCircles: {
    $pid: {
      '.read': or(ADMIN, own('$pid')),
      '.write': or(ADMIN, own('$pid')),
      $cid: { '.validate': "newData.isNumber() && newData.parent().parent().parent().child('circles/' + $cid + '/members/' + $pid).exists()" },
    },
  },
  invites: {
    '.read': ADMIN,   // the live dashboard's "who brought whom" panel reads them all
    $code: {
      '.read': 'auth != null',
      // a member makes an invite for their circle; the circle's owner can withdraw it; never for the legacy circle
      '.write': or(ADMIN,
        and('!data.exists()', SIGNED, `newData.child('by').val() === ${ME}`,
          `newData.parent().parent().child('circles/' + newData.child('cid').val() + '/members/' + ${ME}).exists()`,
          `newData.parent().parent().child('circles/' + newData.child('cid').val() + '/kind').val() !== 'legacy'`),
        and('!newData.exists()', SIGNED, or(`data.child('by').val() === ${ME}`, `root.child('circles/' + data.child('cid').val() + '/owner').val() === ${ME}`))),
      '.validate': "newData.hasChildren(['cid', 'by', 't']) && $code.matches(/^[A-HJ-NP-Z2-9]{8}$/)",
      cid: { '.validate': 'newData.isString()' },
      by: { '.validate': 'newData.isString()' },
      bn: { '.validate': str(24) },
      t: { '.validate': 'newData.isNumber() && newData.val() <= now' },
      $other: { '.validate': false },
    },
  },
  founders: {
    count: {
      '.read': true,
      '.write': or(ADMIN, and(SIGNED, `newData.parent().child('seats/' + newData.val()).val() === ${ME}`, `!data.parent().child('of/' + ${ME}).exists()`)),
      '.validate': or(ADMIN, and(`newData.val() === (data.exists() ? data.val() : 0) + 1`, `newData.val() <= ${SEATS}`)),
    },
    seats: {
      '.read': ADMIN,
      $n: {
        '.write': or(ADMIN, and('!data.exists()', SIGNED, `newData.val() === ${ME}`, "newData.parent().parent().child('count').val() + '' === $n")),
        '.validate': 'newData.isString()',
      },
    },
    of: {
      $pid: {
        '.read': or(ADMIN, own('$pid')),
        '.write': or(ADMIN, and('!data.exists()', own('$pid'),
          "newData.parent().parent().child('seats/' + newData.val()).val() === $pid",
          `root.child('scores/' + $pid + '/level').val() > ${SEAT_LEVEL}`)),
        '.validate': `newData.isNumber() && newData.val() >= 1 && newData.val() <= ${SEATS}`,
      },
    },
    free: {
      $pid: {
        '.read': or(ADMIN, own('$pid')),
        '.write': or(ADMIN, and(own('$pid'), or(
          and('!data.exists()', "newData.parent().parent().parent().child('circles/' + newData.val() + '/kind').val() === 'founder'",
            "newData.parent().parent().parent().child('circles/' + newData.val() + '/owner').val() === $pid"),
          and('!newData.exists()', "!newData.parent().parent().parent().child('circles/' + data.val()).exists()")))),
        '.validate': 'newData.isString()',
      },
    },
    $other: { '.validate': false },
  },
  blocks: {
    '.read': ADMIN,   // the live dashboard counts blocks; a phone reads only its own list
    $pid: {
      '.read': or(ADMIN, own('$pid')),
      '.write': or(ADMIN, own('$pid')),
      $other: { '.validate': 'newData.isNumber()' },
    },
  },
  // reports go to the admin dashboard; a player can add one, never read or change them
  reports: {
    '.read': ADMIN,
    $id: {
      '.write': or(ADMIN, and('!data.exists()', SIGNED, `newData.child('by').val() === ${ME}`)),
      '.validate': "newData.hasChildren(['by', 'about', 'what', 't'])",
      by: { '.validate': 'newData.isString()' },
      about: { '.validate': str(40, 1) },
      what: { '.validate': "newData.val() === 'name' || newData.val() === 'avatar' || newData.val() === 'message' || newData.val() === 'other'" },
      text: { '.validate': str(300) },
      cid: { '.validate': str(40) },
      t: { '.validate': 'newData.isNumber() && newData.val() <= now' },
      done: { '.validate': 'newData.isBoolean()' },
      $other: { '.validate': false },
    },
  },
  // heart messages and postcards, readable only by the receiver; only from someone who shares circle c and isn't blocked
  msgs: {
    '.read': ADMIN,   // removing a player looks for the messages they sent (site/dash/remove-player.js)
    $to: {
      '.read': or(ADMIN, own('$to')),
      // the whole inbox at once: only emptied, by the admin (removing a player) or by its owner (delete my data)
      '.write': or(ADMIN, and('!newData.exists()', own('$to'))),
      $id: {
        '.write': or(ADMIN,
          and('!data.exists()', own("newData.child('from').val()"),
            "!root.child('blocks/' + $to + '/' + newData.child('from').val()).exists()",
            "root.child('circles/' + newData.child('c').val() + '/members/' + $to).exists()",
            "root.child('circles/' + newData.child('c').val() + '/members/' + newData.child('from').val()).exists()"),
          and('!newData.exists()', or(own('$to'), own("data.child('from').val()")))),
        '.validate': "newData.hasChildren(['k', 't', 'from', 'c'])",
        k: { '.validate': "newData.val() === 'msg'" },
        t: { '.validate': 'newData.isNumber() && newData.val() <= now + 300000' },
        from: { '.validate': 'newData.isString()' },
        c: { '.validate': 'newData.isString()' },
        name: { '.validate': str(24) },
        $piece: { '.validate': "($piece.matches(/^m[0-9]$/) && newData.isString() && newData.val().length <= 40) || ($piece.matches(/^(gid|pc|day)$/) && newData.isString() && newData.val().length <= 40)" },
      },
    },
  },
  // what is on sale now: written only from the admin dashboard or the Firebase console, read by every game and the
  // website, so the Familiepas goes on sale without a new release (features/circles passSale, website site.js)
  sale: {
    '.read': true,
    '.write': ADMIN,
    pass: { '.validate': 'newData.isBoolean()' },
    $other: { '.validate': false },
  },
  // "2 more families" of a lifetime Familiepas: how many its owner can still give; only the server writes it
  lifeCredits: {
    $pid: { '.read': or(ADMIN, own('$pid')), '.write': ADMIN },
  },
  // the solo ad-free pass (features/ads): only the server writes it (functions/lib/ledger.js); the player reads their own
  adFree: {
    $pid: { '.read': or(ADMIN, own('$pid')), '.write': ADMIN },
  },
  // ads (www/js/features/ads): a month without ads for both, once a player invited by $to (or who invited $to) wins level 85.
  // Only the invited player writes, in their own name, both entries in one PATCH; the value is the invite code that
  // links them: it must be the code the invited player joined with, made by the other one.
  adGifts: {
    $to: {
      '.read': or(ADMIN, own('$to')),
      $from: {
        '.write': or(ADMIN, and('!data.exists()', SIGNED, or(
          // the gift to the inviter: I am $from, the invite is $to's
          and(`$from === ${ME}`, "root.child('invites/' + newData.val() + '/by').val() === $to"),
          // my own half: I am $to, the invite is $from's
          and(`$to === ${ME}`, "root.child('invites/' + newData.val() + '/by').val() === $from")),
          // the invited player (me) joined with this code and has won level ${GIFT_LEVEL}
          `root.child('circles/' + root.child('invites/' + newData.val() + '/cid').val() + '/members/' + ${ME} + '/via').val() === newData.val()`,
          `root.child('scores/' + ${ME} + '/level').val() > ${GIFT_LEVEL}`)),
        '.validate': "newData.isString() && newData.val().matches(/^[A-HJ-NP-Z2-9]{8}$/)",
      },
    },
  },
  // "someone passed you" seintjes (functions/lib/passed.js): the phone's push address and what the server needs to keep
  // to the limits (the player's language, usual time, clock; today's count, the night's passes). The player's own phone
  // writes its fields (a PATCH: it never resets the count); only the server sends. Nobody else reads it.
  push: {
    $pid: {
      '.read': or(ADMIN, own('$pid')),
      '.write': or(ADMIN, own('$pid')),
      tok: { '.validate': str(4096, 1) },
      lang: { '.validate': "newData.val() === 'nl' || newData.val() === 'en'" },
      min: { '.validate': num(0, 1439) },
      tz: { '.validate': num(-900, 900) },
      up: { '.validate': num(0, 16777215) },   // the hours she often plays (bits 0-23): those are never quiet
      t: { '.validate': 'newData.isNumber()' },
      day: { '.validate': str(10) },
      n: { '.validate': num(0, 100) },
      later: { $i: { '.validate': str(24) } },
      lastBy: { '.validate': str(24) },
      lastAt: { '.validate': 'newData.isNumber()' },
      $other: { '.validate': false },
    },
  },
  // "Daag iemand uit" (www/js/features/circles/challenge.js, owner 19 Dec 2026: the sender must hear every result):
  // the sender makes it once in their own name and may only lower their own time; anyone signed in reads it and
  // adds or improves only their own result (a win: name, seconds, the server's time). Nobody else changes anything.
  challenges: {
    $code: {
      // whoever has the link reads the challenge itself; the results only the sender (and each player their own)
      '.read': ADMIN,
      '.write': or(ADMIN, and('!data.exists()', SIGNED, `newData.child('by').val() === ${ME}`)),
      '.validate': "newData.hasChildren(['by', 'lv', 's', 't', 'b']) && $code.matches(/^[A-HJ-NP-Z2-9]{8}$/)",
      by: { '.read': 'auth != null', '.validate': '!data.exists() || newData.val() === data.val()' },
      bn: { '.read': 'auth != null', '.validate': str(24) },
      lv: { '.read': 'auth != null', '.validate': `${num(1, 100000)} && (!data.exists() || newData.val() === data.val())` },
      // the sender's time; the sender may lower it later (Ik probeer het nog eens)
      s: {
        '.read': 'auth != null',
        '.write': and(SIGNED, `data.parent().child('by').val() === ${ME}`),
        '.validate': `${num(1, 36000)} && (!data.exists() || newData.val() <= data.val())`,
      },
      // the board as dealt (circles/challenge.js chalOpts), and 1 for a sunny level
      b: { '.read': 'auth != null', '.validate': "newData.isString() && newData.val().length <= 12000 && (!data.exists() || newData.val() === data.val())" },
      z: { '.read': 'auth != null', '.validate': 'newData.val() === 1 && (!data.exists() || newData.val() === data.val())' },
      ic: { '.read': 'auth != null', '.validate': "newData.isString() && newData.val().matches(/^[A-HJ-NP-Z2-9]{8}$/) && (!data.exists() || newData.val() === data.val())" },
      t: { '.read': 'auth != null', '.validate': 'newData.isNumber() && newData.val() <= now && (!data.exists() || newData.val() === data.val())' },
      r: {
        '.read': and(SIGNED, `data.parent().child('by').val() === ${ME}`),
        $pid: {
          '.read': and(SIGNED, `$pid === ${ME}`),
          '.write': and(SIGNED, `$pid === ${ME}`, `data.parent().parent().exists()`),
          '.validate': "newData.hasChildren(['n', 's', 't'])",
          n: { '.validate': str(24, 1) },
          s: { '.validate': num(1, 36000) },
          t: { '.validate': 'newData.isNumber() && newData.val() <= now' },
          $other: { '.validate': false },
        },
      },
      $other: { '.validate': false },
    },
  },
  // "delete my data": the phone asks (the time, once); the admin approves on the family dashboard ({ t, ok }) or turns
  // it down (removes it). The nightly job finishes approved ones (archived replays) and adds done; the phone reads its
  // own answer. Only the admin can write the approval (the owner, 18 Dec 2026: "would need a click from me").
  deletions: {
    '.read': 'auth != null',
    $pid: {
      '.write': or(ADMIN, and('!data.exists()', own('$pid'))),
      '.validate': or('newData.isNumber() && newData.val() <= now + 300000', and(ADMIN, "newData.hasChildren(['t', 'ok'])")),
      t: { '.validate': 'newData.isNumber()' },
      ok: { '.validate': 'newData.isNumber() && newData.val() <= now + 300000' },
      done: { '.validate': 'newData.isNumber()' },
      $other: { '.validate': false },
    },
  },
};

function merged(rules) {
  const out = { rules: { ...rules.rules } };
  for (const [k, v] of Object.entries(NODES)) out.rules[k] = v;
  return out;
}
/* rules.json as text: the other nodes keep their own layout (the lock thread edits them by hand);
   these nodes are always the last ones and are rewritten from here. */
function mergedText(text) {
  // the test app's area (rules_test.js) stays the last node: taken off here, put back at the end
  const whole = JSON.parse(text);
  if (whole.rules.test) {
    const { test, ...rest } = whole.rules;
    return require('./rules_test').withTest(mergedText(JSON.stringify({ ...whole, rules: rest }, null, 2) + '\n'), test);
  }
  const cur = whole, names = Object.keys(NODES);
  const firstOwn = Object.keys(cur.rules).findIndex(k => names.includes(k));
  let head = text;
  if (firstOwn >= 0) {
    const at = text.indexOf('\n    "' + Object.keys(cur.rules)[firstOwn] + '": {');
    if (at < 0) throw new Error('cannot find the circle nodes in rules.json');
    head = text.slice(0, at).replace(/,\s*$/, '') + '\n  }\n}\n';
  }
  const body = names.map(n => '    ' + JSON.stringify(n) + ': ' + JSON.stringify(NODES[n], null, 2).replace(/\n/g, '\n    ')).join(',\n');
  const out = head.replace(/\n  }\n}\s*$/, ',\n' + body + '\n  }\n}\n');
  const parsed = JSON.parse(out);
  for (const k of Object.keys(cur.rules)) if (!names.includes(k) && JSON.stringify(parsed.rules[k]) !== JSON.stringify(cur.rules[k])) throw new Error('merge changed ' + k);
  return out;
}

if (require.main === module) {
  const file = path.join(__dirname, 'rules.json');
  const text = fs.readFileSync(file, 'utf8'), next = mergedText(text);
  if (process.argv.includes('--check')) {
    if (text !== next) { console.error('rules.json is out of date: run node source/firebase/rules_circles.js'); process.exit(1); }
    console.log('rules.json has the current circle rules');
  } else { fs.writeFileSync(file, next); console.log('rules.json updated'); }
}
module.exports = { NODES, merged, mergedText, CAP, BONUS, MAX_CAP, FOUNDERS, SEAT_LEVEL };
