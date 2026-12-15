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
  adb exec-out screencap -p > "$OUT/$1.png"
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
true
