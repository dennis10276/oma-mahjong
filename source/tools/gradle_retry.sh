#!/bin/bash
# Runs ./gradlew with the given tasks and tries again (at most 3 tries, 30 s and 120 s apart) only when the
# build failed on a download: Maven Central "429 Too Many Requests", a POM that could not be fetched, a reset
# connection. A real build error (code that does not compile, a broken manifest) fails at once, the first time.
# Used by the Android workflows (apk.yml, aab.yml, test-app.yml, phone-check.yml), from source/android:
#   bash ../tools/gradle_retry.sh assembleDebug
set -uo pipefail
log=$(mktemp)
for try in 1 2 3; do
  ./gradlew --no-daemon "$@" 2>&1 | tee "$log"
  code=${PIPESTATUS[0]}
  [ "$code" = 0 ] && exit 0
  if ! grep -q -E "status code (429|5[0-9][0-9])|Could not (GET|HEAD|get resource|download|parse POM)|Connection (reset|refused|timed out)|Read timed out|Remote host terminated|Premature end of Content-Length|SocketException|UnknownHostException" "$log"; then
    echo "::error::Gradle failed on the build itself (not a download): no retry."
    exit "$code"
  fi
  [ "$try" = 3 ] && break
  wait=$((try * try * 30))   # 30 s, then 120 s
  echo "::warning::Gradle failed on a download (try $try of 3); trying again in ${wait}s"
  sleep "$wait"
done
echo "::error::Gradle failed on downloads 3 times: an outage at Maven Central or Google's Maven, not the code. Run the workflow again later."
exit "$code"
