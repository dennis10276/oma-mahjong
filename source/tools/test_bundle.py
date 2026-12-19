#!/usr/bin/env python3
"""The test app's game files (workflow "Test app", tools/test-app.yml), from the checked-out source/www.

    python3 source/tools/test_bundle.py <build number> <shell hash> <out dir>

1. Gives this build its own version, <app version>.<build number> (for example 1.98.100012), in www/index.html
   (BUILT) and www/js/core/save.js (APP_VERSION), so every test build is newer than the one before. Run it BEFORE
   Gradle builds the APK, so the APK carries the same version.
2. Writes <out dir>/bundle.json (the same shape as release.py's, what update.js stores) and <out dir>/version.json
   ({"v": version, "shell": hash}): the test app takes these in the background when its shell is the same.
Only the runner's checkout is changed; nothing is committed."""
import json, os, re, sys

code, shell, out = sys.argv[1], sys.argv[2], sys.argv[3]
WWW = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'www')
idx_path, save_path = os.path.join(WWW, 'index.html'), os.path.join(WWW, 'js', 'core', 'save.js')
save = open(save_path, encoding='utf-8').read()
base = re.search(r"const APP_VERSION = '([^']*)';", save).group(1)
# A release bumps the version on main only, so `next` keeps an older number (19 Dec 2026: next said 2.02.5 while 2.02.7
# was out, and the owner's test app showed "5.100192", which looked like an old build). The test build therefore counts
# from the newest released version that next.md names ("released as 2.02.7", "## Since 2.02.7") when that is higher.
NEXT_MD = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'analysis', 'next.md')
num = lambda x: tuple(int(n) for n in x.split('.'))
if os.path.exists(NEXT_MD):
    seen = re.findall(r"(?:released as|^## Since) (\d+(?:\.\d+)+)", open(NEXT_MD, encoding='utf-8').read(), re.M)
    base = max([base] + seen, key=num)
v = f'{base}.{code}'
save = re.sub(r"const APP_VERSION = '[^']*';", f"const APP_VERSION = '{v}';", save, count=1)
open(save_path, 'w', encoding='utf-8').write(save)
html = open(idx_path, encoding='utf-8').read()
html, n = re.subn(r"var BUILT = '[^']*'", f"var BUILT = '{v}'", html, count=1)
assert n == 1, 'BUILT not found in index.html'
open(idx_path, 'w', encoding='utf-8').write(html)

files = re.findall(r"'([^']+)'", re.search(r"FILES = \[([^\]]*)\]", html).group(1))
body = html.split('<body>', 1)[1].split('<script id="boot">', 1)[0]
bundle = {'v': v, 'css': open(os.path.join(WWW, 'style.css'), encoding='utf-8').read(), 'body': body,
          'js': [open(os.path.join(WWW, f), encoding='utf-8').read() for f in files]}
os.makedirs(out, exist_ok=True)
json.dump(bundle, open(os.path.join(out, 'bundle.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
json.dump({'v': v, 'shell': shell}, open(os.path.join(out, 'version.json'), 'w'))
print(f'test version {v}, shell {shell}, bundle.json {os.path.getsize(os.path.join(out, "bundle.json")) // 1024} KB, {len(files)} scripts')
