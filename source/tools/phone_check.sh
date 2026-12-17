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
shot() {
  timeout 60 adb exec-out screencap -p > "$OUT/$1.png" || echo "SHOT TIMEOUT api$API $1"
  echo "B64 api$API-$1"; base64 -w 76 "$OUT/$1.png"; echo "END api$API-$1"
}
top() { echo "TOP api$API $1: $(adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity' | tr -s ' ')"; }

adb install -r -g "$APK"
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
# The website's invite page copies omajong.nl/uitnodiging/?c=CODE in the tap that downloads the APK; the
# app's very first start reads it once (MainActivity.firstLoad). ClipSet (test app only) plays the page.
FAILS=0
ok() { if eval "$2"; then echo "INVITE OK   api$API: $1"; else echo "INVITE FAIL api$API: $1"; FAILS=$((FAILS+1)); fi; }
store() { adb exec-out run-as $PKG sh -c "find app_webview -path '*Local Storage*' -type f -exec cat {} +" 2>/dev/null > "$OUT/ls.bin"; }
has() { python3 -c "import sys; d=open(sys.argv[1],'rb').read(); c=sys.argv[2]; sys.exit(0 if c.encode() in d or c.encode('utf-16-le') in d else 1)" "$OUT/ls.bin" "$1"; }
log() { adb logcat -d -s OmajongInvite:I; }
clip() { timeout 30 adb shell am start -W -n $PKG/nl.oma.mahjong.ClipSet --es text "'$1'" >/dev/null; sleep 2; }
# The game itself needs a current WebView. Real phones get WebView updates from Play; an emulator image keeps
# the one it shipped with (Android 10's is too old: "Script error"), so there only the app's own part is checked.
WV=$(adb shell dumpsys package com.google.android.webview | grep -m1 versionName | sed 's/.*=//;s/\..*//' | tr -dc 0-9)
echo "WEBVIEW api$API: ${WV:-unknown}"
game() { if [ "${WV:-0}" -ge 90 ]; then ok "$@"; else echo "INVITE SKIP api$API: $1 (WebView ${WV:-unknown} too old for the game)"; fi; }
adb shell am force-stop $PKG; adb shell pm clear $PKG >/dev/null; adb logcat -c
clip 'Doe mee: https://omajong.nl/uitnodiging/?c=ABCD2345&van=Ria'
timeout 60 adb shell am start -W -n $PKG/nl.oma.mahjong.MainActivity >/dev/null; sleep 25
shot 6-invite-first-start
store
ok "first start reads the invite from the clipboard" "log | grep -q 'clipboard invite: ABCD2345'"
game "the game keeps the code" "has ABCD2345"
ok "checked once (prefs)" "adb exec-out run-as $PKG cat shared_prefs/omajong.xml | grep -q 'clipChecked\" value=\"true'"
timeout 30 adb shell am start -W -n $PKG/nl.oma.mahjong.ClipSet --ez read true >/dev/null; sleep 3
ok "the clipboard is cleared after use" "log | grep -q 'clip now: \[\]'"
# a later start never reads the clipboard again
clip 'https://omajong.nl/en/invite/?c=PQRS2345'
adb shell am force-stop $PKG; timeout 60 adb shell am start -W -n $PKG/nl.oma.mahjong.MainActivity >/dev/null; sleep 15
store
ok "a later start leaves the clipboard alone" "! has PQRS2345 && ! log | grep -q PQRS2345"
# the invite page's button when the app is installed: omajong://join?kring=CODE, while open and from cold
timeout 60 adb shell am start -W -a android.intent.action.VIEW -d "'omajong://join?kring=jklm2345'" >/dev/null; sleep 10
store
ok "a link while the app is open reaches the app" "log | grep -q 'link while open: JKLM2345'"
game "and the game keeps that code" "has JKLM2345"
adb shell am force-stop $PKG
timeout 60 adb shell am start -W -a android.intent.action.VIEW -d "'omajong://join?kring=NPQR2345'" >/dev/null; sleep 20
shot 7-invite-cold-link
store
game "a link from cold opens the game with the code" "has NPQR2345"
timeout 60 adb shell am start -W -a android.intent.action.VIEW -d "'omajong://join?kring=<script>'" >/dev/null; sleep 5
ok "a bad code is dropped" "log | grep -q 'link while open: none'"
# the website's family buttons when the app is installed: omajong://family?do=nieuw, while open and from cold
adb logcat -c
timeout 60 adb shell am start -W -a android.intent.action.VIEW -d "'omajong://family?do=nieuw'" >/dev/null; sleep 8
ok "a family link while the app is open is passed on" "log | grep -q 'family link while open: nieuw'"
timeout 60 adb shell am start -W -a android.intent.action.VIEW -d "'omajong://family?do=<script>'" >/dev/null; sleep 4
ok "a bad family link is dropped" "! log | grep -q 'family link while open: <'"
adb shell am force-stop $PKG
timeout 60 adb shell am start -W -a android.intent.action.VIEW -d "'omajong://family?do=nieuw'" >/dev/null; sleep 20
shot 8-family-link-cold
ok "a family link from cold opens the game" "log | grep -q 'family link from cold: nieuw'"
# every other game button on the website: omajong://play brings the installed app up, nothing else
adb logcat -c
timeout 60 adb shell am start -W -a android.intent.action.VIEW -d "'omajong://play'" >/dev/null; sleep 4
ok "a plain game link from the website opens the app" "log | grep -q 'link while open: none'"
echo "INVITE api$API: $FAILS failed"
echo "CRASHES api$API (invites):"; adb logcat -d | grep -E "FATAL EXCEPTION|AndroidRuntime: " | tail -20
[ "$FAILS" = 0 ]
