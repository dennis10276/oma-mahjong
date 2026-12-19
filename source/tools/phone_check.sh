#!/bin/bash
# Phone check on an emulator (workflow "Phone check", tools/phone-check.yml): installs the test APK
# (nl.oma.mahjong.test), switches to gesture navigation, opens the game, presses back a few times and
# takes a screenshot after every step. Screenshots go to phone-check/api<N>/ (an artifact) and, as
# base64 between "B64 <name>" and "END <name>" lines, into the log, so an agent without artifact access
# can read them too.
#   bash source/tools/phone_check.sh <apk> <api level>
set -u
APK=$1; API=$2; PKG=nl.oma.mahjong.test; OUT=phone-check/api$API
mkdir -p "$OUT"
# the marker that the check itself started (the emulator is up): phone-check.yml retries a failed run only without it
date -u +%FT%TZ > "$OUT/started"
shot() {
  timeout 60 adb exec-out screencap -p > "$OUT/$1.png" || echo "SHOT TIMEOUT api$API $1"
  echo "B64 api$API-$1"; base64 -w 76 "$OUT/$1.png"; echo "END api$API-$1"
}
top() { echo "TOP api$API $1: $(adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | tr -s ' ')"; }

adb install -r -g "$APK"
# A slow emulator's own launcher often stops answering ("Pixel Launcher isn't responding"); that system pop-up takes
# the focus from the app and made the clipboard checks fail (17 Dec 2026, API 35). Error pop-ups off, as test labs do;
# anr_closed (below) closes one that shows anyway.
adb shell settings put global hide_error_dialogs 1 >/dev/null 2>&1 || true
anr_closed() {
  local f; f=$(adb shell dumpsys window 2>/dev/null | grep -m1 -E "mCurrentFocus=.*(Not Responding|isn't responding)" | tr -s ' ')
  [ -n "$f" ] || return 1
  echo "SYSTEM POP-UP api$API (not the app; closed):$f"; adb shell input keyevent KEYCODE_BACK; sleep 1
}
adb shell cmd overlay enable com.android.internal.systemui.navbar.gestural >/dev/null 2>&1 || true
adb shell settings put secure navigation_mode 2 >/dev/null 2>&1 || true
sleep 3
adb shell am start -W -n $PKG/nl.oma.mahjong.MainActivity
sleep 25                                   # the WebView loads the game and its first pop-up
shot 1-start; top 1-start
# back must close a pop-up first: open Instellingen (the gear, top right on a 1080 x 2400 screen)
adb shell input tap 966 234; sleep 3
shot 1b-settings; top 1b-settings
adb shell input keyevent KEYCODE_BACK; sleep 3
shot 1c-back-closes-settings; top 1c-back-closes-settings
for i in 2 3 4; do
  adb shell input keyevent KEYCODE_BACK; sleep 3
  shot $i-back; top $i-back
done
echo "RUNNING api$API: $(adb shell pidof $PKG || echo no)"
adb shell am start -W -n $PKG/nl.oma.mahjong.MainActivity; sleep 5
shot 5-reopen; top 5-reopen
echo "CRASHES api$API:"; adb logcat -d | grep -E "FATAL EXCEPTION|AndroidRuntime: |Uncaught" | tail -20

# ---- invites (2.01): an invite survives the install, and a link opens the app with its code ----
# The website's invite page copies omajong.nl/uitnodiging/?c=CODE (also on omasmahjong.nl, for older apps) in the tap that downloads the APK; the
# app's very first start reads it once (MainActivity.firstLoad). ClipSet (test app only) plays the page.
FAILS=0
ok() { if eval "$2"; then echo "INVITE OK   api$API: $1"; else echo "INVITE FAIL api$API: $1"; FAILS=$((FAILS+1)); fi; }
# wait_ok "what" "condition" <seconds>: like ok, but tries the condition every second until it holds or the time is up
# (a slow emulator gets the time it needs, a fast one goes on at once; a fixed sleep did either too little or too much)
wait_ok() {
  local end=$((SECONDS + $3))
  until eval "$2"; do
    anr_closed && end=$((end + 5))
    if [ $SECONDS -ge $end ]; then echo "INVITE FAIL api$API: $1 (waited $3 s)"; FAILS=$((FAILS+1)); return; fi
    sleep 1
  done
  echo "INVITE OK   api$API: $1 ($((SECONDS + $3 - end)) s)"
}
store() { adb exec-out run-as $PKG sh -c "find app_webview -path '*Local Storage*' -type f -exec cat {} +" 2>/dev/null > "$OUT/ls.bin"; }
has() { python3 -c "import sys; d=open(sys.argv[1],'rb').read(); c=sys.argv[2]; sys.exit(0 if c.encode() in d or c.encode('utf-16-le') in d else 1)" "$OUT/ls.bin" "$1"; }
log() { adb logcat -d -s OmajongInvite:I; }
clip() { timeout 30 adb shell am start -W -n $PKG/nl.oma.mahjong.ClipSet --es text "'$1'" >/dev/null; sleep 2; }
# The game itself needs a current WebView. Real phones get WebView updates from Play; an emulator image keeps
# the one it shipped with (Android 10's is too old: "Script error"), so there only the app's own part is checked.
WV=$(adb shell dumpsys package com.google.android.webview | grep -m1 versionName | sed 's/.*=//;s/\..*//' | tr -dc 0-9)
echo "WEBVIEW api$API: ${WV:-unknown}"
game() { if [ "${WV:-0}" -ge 90 ]; then wait_ok "$1" "$2" "${3:-30}"; else echo "INVITE SKIP api$API: $1 (WebView ${WV:-unknown} too old for the game)"; fi; }
adb shell am force-stop $PKG; adb shell pm clear $PKG >/dev/null; adb logcat -c
clip 'Doe mee: https://omajong.nl/uitnodiging/?c=ABCD2345&van=Ria'
timeout 60 adb shell am start -W -n $PKG/nl.oma.mahjong.MainActivity >/dev/null
wait_ok "first start reads the invite from the clipboard" "log | grep -q 'clipboard invite: ABCD2345'" 60
game "the game keeps the code" "store; has ABCD2345" 60
shot 6-invite-first-start
wait_ok "checked once (prefs)" "adb exec-out run-as $PKG cat shared_prefs/omajong.xml | grep -q 'clipChecked\" value=\"true'" 20
timeout 30 adb shell am start -W -n $PKG/nl.oma.mahjong.ClipSet --ez read true >/dev/null
wait_ok "the clipboard is cleared after use" "log | grep -q 'clip now: \[\]'" 20
# the same from the new address (omasmahjong.nl since 19 Dec 2026; the site still copies the omajong.nl form for older apps)
adb shell am force-stop $PKG; adb shell pm clear $PKG >/dev/null; adb logcat -c
clip 'Doe mee: https://omasmahjong.nl/uitnodiging/?c=WXYZ2345&van=Ria'
timeout 60 adb shell am start -W -n $PKG/nl.oma.mahjong.MainActivity >/dev/null
wait_ok "an omasmahjong.nl invite on the clipboard is read too" "log | grep -q 'clipboard invite: WXYZ2345'" 60
# a later start never reads the clipboard again
clip 'https://omajong.nl/en/invite/?c=PQRS2345'
adb shell am force-stop $PKG; timeout 60 adb shell am start -W -n $PKG/nl.oma.mahjong.MainActivity >/dev/null; sleep 15
store
ok "a later start leaves the clipboard alone" "! has PQRS2345 && ! log | grep -q PQRS2345"
# the invite page's button when the app is installed: omajong://join?kring=CODE, while open and from cold
timeout 60 adb shell am start -W -a android.intent.action.VIEW -d "'omajong://join?kring=jklm2345'" >/dev/null
wait_ok "a link while the app is open reaches the app" "log | grep -q 'link while open: JKLM2345'" 30
game "and the game keeps that code" "store; has JKLM2345" 30
adb shell am force-stop $PKG
timeout 60 adb shell am start -W -a android.intent.action.VIEW -d "'omajong://join?kring=NPQR2345'" >/dev/null
game "a link from cold opens the game with the code" "store; has NPQR2345" 60
shot 7-invite-cold-link
timeout 60 adb shell am start -W -a android.intent.action.VIEW -d "'omajong://join?kring=<script>'" >/dev/null
wait_ok "a bad code is dropped" "log | grep -q 'link while open: none'" 20
# the website's family buttons when the app is installed: omajong://family?do=nieuw, while open and from cold
adb logcat -c
timeout 60 adb shell am start -W -a android.intent.action.VIEW -d "'omajong://family?do=nieuw'" >/dev/null
wait_ok "a family link while the app is open is passed on" "log | grep -q 'family link while open: nieuw'" 30
timeout 60 adb shell am start -W -a android.intent.action.VIEW -d "'omajong://family?do=<script>'" >/dev/null; sleep 4
ok "a bad family link is dropped" "! log | grep -q 'family link while open: <'"
adb shell am force-stop $PKG
timeout 60 adb shell am start -W -a android.intent.action.VIEW -d "'omajong://family?do=nieuw'" >/dev/null
wait_ok "a family link from cold opens the game" "log | grep -q 'family link from cold: nieuw'" 60
shot 8-family-link-cold
# every other game button on the website: omajong://play brings the installed app up, nothing else
adb logcat -c
timeout 60 adb shell am start -W -a android.intent.action.VIEW -d "'omajong://play'" >/dev/null
wait_ok "a plain game link from the website opens the app" "log | grep -q 'link while open: none'" 20
echo "INVITE api$API: $FAILS failed"
echo "CRASHES api$API (invites):"; adb logcat -d | grep -E "FATAL EXCEPTION|AndroidRuntime: " | tail -20

# ---- reminders (2.02, Reminders.java): a planned reminder shows at its time, a tap opens the game, it is not shown
# while the game is on screen, and nothing shows (and nothing crashes) without the permission (Android 13+).
# RemindTest (test app only) plans one reminder through the same path the game uses (Reminders.set). WorkManager may
# run it a little late, so the waits are generous. Same counter as the invites (FAILS).
rlog() { adb logcat -d -s OmajongRemind:I; }
# our reminder in the shade now (only the live list: dumpsys also keeps an archive of removed ones)
notes() { adb shell dumpsys notification --noredact 2>/dev/null | awk '/[Aa]rchive|Snoozed|Enqueued/{f=0;next} /Notification List:/{f=1;next} f' | grep -cE "pkg=$PKG .*id=700[1-6]"; }
note() { adb shell dumpsys notification --noredact 2>/dev/null | awk '/[Aa]rchive|Snoozed|Enqueued/{f=0;next} /Notification List:/{f=1;next} f' | grep -E "pkg=$PKG .*id=700[1-6]" | head -1; }
# remind_in <seconds> <id>: one reminder planned that far ahead. A broadcast, so the game is not paused and resumed:
# the game plans afresh whenever it comes back (opening the game cancels what was planned), which would drop it.
# (flags: include a stopped app, deliver at once)
remind_in() { timeout 30 adb shell am broadcast -f 0x01000020 -n $PKG/nl.oma.mahjong.RemindTest --ei in "$1" --ei id "$2" >/dev/null; }
# where the reminder's text is on the screen (the notification shade open): "x y" for adb input tap
remind_xy() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1; adb exec-out cat /sdcard/ui.xml > "$OUT/ui.xml" 2>/dev/null
  python3 - "$OUT/ui.xml" <<'PY'
import re, sys
d = open(sys.argv[1], encoding='utf-8', errors='ignore').read()
for m in re.finditer(r'<node [^>]*?text="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', d):
    if 'Nieuwe dagpuzzel' in m.group(1) or 'Verlies je reeks' in m.group(1):   # (title or line: the card draws its title)
        print((int(m.group(2)) + int(m.group(4))) // 2, (int(m.group(3)) + int(m.group(5))) // 2); break
PY
}
adb shell am force-stop $PKG; adb logcat -c
# the invite checks wiped the app's data (pm clear), which also takes back its runtime permissions: on Android 13+
# give the notification permission again, as the player's "Ja, graag" would
[ "$API" -ge 33 ] && adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS
timeout 60 adb shell am start -W -n $PKG/nl.oma.mahjong.MainActivity >/dev/null
game "reminder: the game talks to the reminder bridge at start" "rlog | grep -qE 'plan (cleared|set)'" 60
adb shell input keyevent KEYCODE_HOME; sleep 2
remind_in 30 1
wait_ok "reminder: one planned (the plan path)" "rlog | grep -q 'test plan 1 in 30 s: 1'" 20
wait_ok "reminder: it shows at its time (dumpsys notification)" "rlog | grep -q 'OmajongRemind: shown daily 1' && [ -n \"\$(note)\" ]" 240
echo "REMIND api$API: $(note)"
if ! rlog | grep -q 'OmajongRemind: shown daily 1'; then   # what JobScheduler says about the waiting job (why it did not run)
  echo "REMIND JOBS api$API:"; adb shell dumpsys jobscheduler 2>/dev/null | grep -B2 -A14 "$PKG" | grep -A16 -i "systemjob\|androidx.work" | head -60
  echo "REMIND STANDBY api$API: $(adb shell am get-standby-bucket $PKG 2>/dev/null)"
fi
adb shell cmd statusbar expand-notifications >/dev/null 2>&1; sleep 3
shot 9-reminder-shade
# the game itself handed the app its look at start (REMIND_RULES.look: the chat style, the app logo top left, the
# tiles and the button as a picture in the message); the old emulator's WebView cannot run the game and a chat needs
# Android 11, so there the app shows its plain look
[ "$API" -ge 30 ] && ok "reminder: it wears the look the game handed over (chat style with the picture)" "rlog | grep -q 'shown daily 1 (own look) chat pic'"
# ... and the picture in it shows the player's own tiles: the game drew it and handed it over (Android 12 and up use it)
[ "$API" -ge 30 ] && ok "reminder: the game drew the picture with the player's own tiles for it" "adb shell run-as $PKG ls files/remind-look/ 2>/dev/null | tr -d '\r' | grep -c -x -e pic -e chat | grep -qx 2"
XY=$(remind_xy); echo "REMIND api$API: text at ${XY:-not found}"
adb logcat -c
[ -n "$XY" ] && adb shell input tap $XY
wait_ok "reminder: a tap opens the game" "rlog | grep -q 'opened from reminder: daily'" 30
wait_ok "reminder: the game is in front" "adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | grep -q $PKG/nl.oma.mahjong.MainActivity" 20
wait_ok "reminder: gone from the shade once the game is open" "[ -z \"\$(note)\" ]" 20
sleep 3; shot 10-reminder-opened
game "reminder: the game counted the tap (remind open in its log queue)" "store; has '\"a\":\"open\",\"rk\":\"daily\"'" 30
# (the game went to the front for the tap; these need it away again)
adb shell input keyevent KEYCODE_HOME; sleep 2
# another look handed over from outside, as a later game update could (Reminders.look): the next reminder wears it,
# without a new app; then back to the built-in look
remind_look() { timeout 30 adb shell am broadcast -f 0x01000020 -n $PKG/nl.oma.mahjong.RemindTest --es look "$1" >/dev/null; }
# the chat style (Android 11 and up): a picture in colour in the top left corner (here my avatar, which the game
# handed over; the test helper keeps it)
if [ "$API" -ge 30 ]; then
  remind_look chat
  wait_ok "reminder look: chat style asked for" "rlog | grep -q 'test look chat: true'" 20
  remind_in 15 6
  wait_ok "reminder look: the next reminder is a chat line from the game" "rlog | grep -q 'shown daily 6 (own look) chat pic'" 240
  adb shell cmd statusbar expand-notifications >/dev/null 2>&1; sleep 3
  shot 9d-reminder-chat
  # the same with the reminder's own pictures: "chat" in place of the look's picture (the game's button with the
  # calendar leaf of that day) and "fold", a small one last, which a folded reminder shows beside its words
  timeout 30 adb shell am broadcast -f 0x01000020 -n $PKG/nl.oma.mahjong.RemindTest --ei in 15 --ei id 5 --ez fold true --ez own true >/dev/null
  wait_ok "reminder look: the chat line brings the reminder's own picture, and its small one last" "rlog | grep -q 'shown daily 5 (own look) chat pic own fold'" 240
  adb shell cmd statusbar expand-notifications >/dev/null 2>&1; sleep 3
  shot 9i-reminder-chat-fold
  # (No look at it folded: a tap on the arrow found in the screen's layout opened the game on Android 15 and 16,
  # and with the game on screen every later reminder is skipped, so the rest of the check failed. The folded row
  # is the phone's own layout; the owner's phone showed it.)
  echo "REMIND CHAT api$API: $(adb shell dumpsys notification --noredact 2>/dev/null | grep -m3 -iE 'id=7006|isConversation|shortcut=remind')"
fi
remind_look own
wait_ok "reminder look: the app took another look (a colour, an icon, a picture)" "rlog | grep -q 'look set: 3'" 20
remind_in 15 4
wait_ok "reminder look: the next reminder wears it" "rlog | grep -q 'shown daily 4 (own look)'" 240
[ "$API" -ge 31 ] && ok "reminder look: it is an Oma's Mahjong card too (Android 12 and up)" "rlog | grep -q 'shown daily 4 (own look) card'"
ok "reminder look: its colour is on the notification" "adb shell dumpsys notification --noredact | grep -qi 'id=7004 .*color=0xff14804b'"
adb shell cmd statusbar expand-notifications >/dev/null 2>&1; sleep 3
shot 9b-reminder-own-look
# the way out, should the card ever misbehave on some phone: the plain look, asked for from outside
remind_look plain
wait_ok "reminder look: plain asked for" "rlog | grep -q 'look set: 1'" 20
remind_in 15 5
wait_ok "reminder look: the next reminder is plain" "rlog | grep -q 'shown daily 5 (own look) plain'" 240
ok "reminder: one at a time (the older one made room)" "[ \"\$(notes)\" = 1 ]"
adb shell cmd statusbar expand-notifications >/dev/null 2>&1; sleep 3
shot 9c-reminder-plain
# the plain look without the logo on the right ("bare"): for phones that put the app's own icon top left themselves
remind_look bare
wait_ok "reminder look: bare asked for" "rlog | grep -q 'test look bare: true'" 20
remind_in 15 3
wait_ok "reminder look: the next reminder is bare" "rlog | grep -q 'shown daily 3 (own look) bare'" 240
adb shell cmd statusbar expand-notifications >/dev/null 2>&1; sleep 3
shot 9e-reminder-bare
# the message with the picture, without a chat picture of its own ("chat-bare", Android 11 and up)
if [ "$API" -ge 30 ]; then
  remind_look chat-bare
  wait_ok "reminder look: chat-bare asked for" "rlog | grep -q 'test look chat-bare: true'" 20
  remind_in 15 2
  wait_ok "reminder look: the next reminder is a message without a chat picture" "rlog | grep -q 'shown daily 2 (own look) chat bare pic'" 240
  adb shell cmd statusbar expand-notifications >/dev/null 2>&1; sleep 3
  shot 9f-reminder-chat-bare
  # the same message with the player's own picture as the sender (the phone's app icon stays on top, apart from it)
  remind_look chat-bare-me
  wait_ok "reminder look: chat-bare with my picture asked for" "rlog | grep -q 'test look chat-bare-me: true'" 20
  remind_in 15 4
  wait_ok "reminder look: the message shows my picture as the sender" "rlog | grep -q 'shown daily 4 (own look) chat bare me pic'" 240
  adb shell cmd statusbar expand-notifications >/dev/null 2>&1; sleep 3
  shot 9h-reminder-chat-bare-me
fi
# a reminder that brings its own pictures ("art"): any look a later game update draws, without a new app
timeout 30 adb shell am broadcast -f 0x01000020 -n $PKG/nl.oma.mahjong.RemindTest --ei in 15 --ei id 1 --ez art true >/dev/null
wait_ok "reminder look: a reminder with its own pictures is shown as those pictures" "rlog | grep -q 'shown daily 1.* art'" 240
adb shell cmd statusbar expand-notifications >/dev/null 2>&1; sleep 3
shot 9g-reminder-art
remind_look off
wait_ok "reminder look: back to the built-in look" "rlog | grep -q 'look set: 0'" 20
adb shell cmd statusbar collapse >/dev/null 2>&1
timeout 60 adb shell am start -W -n $PKG/nl.oma.mahjong.MainActivity >/dev/null
wait_ok "reminder look: the game is in front again" "adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | grep -q $PKG/nl.oma.mahjong.MainActivity" 20
# due while the game is on screen: not shown
remind_in 15 2
wait_ok "reminder: not shown while the game is on screen" "rlog | grep -q 'skipped daily 2: the game is on screen'" 200
ok "reminder: and nothing in the shade" "[ -z \"\$(note)\" ]"
# switched off (Android 13+: the permission taken away): nothing shows, nothing crashes
if [ "$API" -ge 33 ]; then
  adb shell input keyevent KEYCODE_HOME; sleep 1
  adb shell pm revoke $PKG android.permission.POST_NOTIFICATIONS; sleep 2
  remind_in 15 3
  wait_ok "reminder: without the permission nothing is shown" "rlog | grep -q 'not shown daily 3: notifications are off'" 200
  ok "reminder: and nothing in the shade" "[ -z \"\$(note)\" ]"
  shot 11-reminder-denied
  adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS
else
  echo "REMIND SKIP api$API: no notification permission below Android 13"
fi
ok "reminder: no crash" "! adb logcat -d | grep -qE 'FATAL EXCEPTION'"
echo "REMIND LOG api$API:"; rlog | tail -25

# ---- other screen sizes and big text (19 Dec 2026), on one emulator only (keeps the runner PC light) ----
# Many older players set "display size: large" or big text. The layout itself is checked size by size in the test
# suite (tests/t_phone_sizes.js); here the real app on the real Android: it starts, stays in front, does not crash,
# with a screenshot per size for a look. The phone is put back to normal afterwards.
if [ "$API" = 35 ]; then
  size_shot() {   # size_shot <name>: restart the game and wait until it is in front, then a screenshot
    adb shell am force-stop $PKG; sleep 1
    timeout 60 adb shell am start -W -n $PKG/nl.oma.mahjong.MainActivity >/dev/null
    wait_ok "sizes: the game is in front ($1)" "adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | grep -q $PKG/nl.oma.mahjong.MainActivity" 30
    sleep 15; shot "12-size-$1"
  }
  adb logcat -c
  adb shell wm density 560; size_shot display-large            # Pixel 6 with the largest display size: about 308 px wide
  adb shell wm density reset
  adb shell wm size 720x1280; adb shell wm density 320; size_shot small-phone   # a small phone: 360 x 640
  adb shell wm size reset; adb shell wm density reset
  adb shell settings put system font_scale 1.3; size_shot big-text            # the game keeps its own text size (setTextZoom)
  adb shell settings put system font_scale 1.0
  ok "sizes: no crash on other sizes or with big text" "! adb logcat -d | grep -qE 'FATAL EXCEPTION'"
fi
echo "REMIND api$API: $FAILS failed (invites and reminders together)"
[ "$FAILS" = 0 ]
