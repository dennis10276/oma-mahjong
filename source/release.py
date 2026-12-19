#!/usr/bin/env python3
"""Release a new version of Oma's Mahjong.

  python3 release.py 1.6 --deploy    the usual way: new game files (phones update themselves)
                                     AND a fresh APK on the download page, so new installs
                                     always get the newest version too
  python3 release.py --dashboard-only --deploy  publish dashboard changes without a game release

  --no-apk                           skip the APK (only for quick tests)
  python3 release.py --web-only <dir> only build the browser game of the current version into <dir>
                                     (the omajong.nl website puts it at /play/; changes nothing else;
                                     --preview-move adds play-old/ to try the move on a preview)

The APK is built with Gradle (android/). With the key in android/keystore/ (never in git) and Android
Studio installed, release.py builds and signs it here and checks the certificate. Otherwise (a fresh
Claude or Codex session, no Android Studio, or the local build fails) GitHub builds and signs it right
after the push (workflow "APK", tools/apk.yml, key in the repository secrets OMA_KEYSTORE and
OMA_KEYSTORE_PASSWORD); it is on the download page a few minutes later. The Play bundle comes from the
workflow "AAB" (tools/aab.yml).
  --no-tests                         skip the test suite (tests/run.js), which otherwise must pass first

What it does:
  - sets the version in www/js/core/save.js (APP_VERSION) and www/index.html (the boot loader)
  - writes site/play/ (the game in the browser, scripts in play/v/<version>/) + site/play/bundle.json
    (what the app downloads)
  - bumps versionCode/versionName, builds the APK here or leaves it to GitHub (unless --no-apk)
"""
import json, os, re, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
WWW, SITE = os.path.join(ROOT, 'www'), os.path.join(ROOT, 'site')
# The repository holds the source in source/ (this folder) and the published site at its root.
# Run from a checkout of the repository: then the site goes to the root of that same checkout.
_PARENT = os.path.dirname(ROOT)
REPO = os.environ.get('PAGES_REPO') or (_PARENT if os.path.isdir(os.path.join(_PARENT, '.git')) else '/home/claude/repo-oma')
IN_REPO = os.path.abspath(os.path.join(REPO, 'source')) == os.path.abspath(ROOT)   # the source is in this checkout
KEEP_VERSIONS = 5       # how many web versions (play/v/<version>/) stay online


def game_files():
    """The game scripts in load order, as listed in the boot loader of www/index.html."""
    html = open(os.path.join(WWW, 'index.html'), encoding='utf-8').read()
    m = re.search(r"FILES = \[([^\]]*)\]", html)
    return re.findall(r"'([^'?]+)'", m.group(1))


def run_tests():
    """Every release is checked the same way first: the whole offline test suite must pass."""
    env = dict(os.environ)
    nm = os.path.join(ROOT, 'tests', 'node_modules')
    if os.path.isdir(nm):
        env['NODE_PATH'] = nm
    print('running the tests (tests/run.js)...')
    r = subprocess.run(['node', os.path.join(ROOT, 'tests', 'run.js')], env=env)
    if r.returncode != 0:
        sys.exit('tests failed: nothing was released. Fix them, or use --no-tests if you really must.')


def shown_version(v):
    """The name players see: 2.02 is "1.0", 2.02.1 is "1.0.1", 2.03 is "1.1" (the owner, 2026-12-17: "we want to name
    2.02 1.0"). The real number stays in APP_VERSION, version.json and bundle.json, because phones compare it to find an
    update (1.0 would be older than 2.01.5). The same rule as shownVersion in www/js/core/save.js."""
    a = v.split('.')
    if a[0] == '2' and len(a) > 1 and int(a[1]) >= 2:
        return '.'.join(['1', str(int(a[1]) - 2)] + [str(int(x)) for x in a[2:]])
    return v


def sub(path, pattern, repl, count=1):
    s = open(path, encoding='utf-8').read()
    s2, n = re.subn(pattern, repl, s, count=count)
    if n == 0:
        sys.exit(f'pattern not found in {path}: {pattern}')
    open(path, 'w', encoding='utf-8').write(s2)


# The certificate every Oma's Mahjong APK has carried: another key would make updates fail on the phones.
APK_CERT = '91771ed348fb7795c6a2afa1eb43d8d7bdc3d583e39e85f060519efe58907476'


def build_apk_here():
    """Build and sign the APK on this computer with Gradle, when the key and the Android tools are here.
    Returns the APK path, or None (then GitHub builds it after the push, workflow "APK").
    Needs: android/keystore/oma-mahjong.jks + password.txt, a JDK 17+ (JAVA_HOME, or Android Studio's
    own) and the Android SDK (ANDROID_HOME, or Android Studio's default place)."""
    android = os.path.join(ROOT, 'android')
    ks, pw = (os.path.join(android, 'keystore', f) for f in ('oma-mahjong.jks', 'password.txt'))
    if not (os.path.exists(ks) and os.path.exists(pw)):
        print('no signing key here: GitHub builds the APK')
        return None
    env = dict(os.environ)
    home = os.path.expanduser('~')
    local = os.environ.get('LOCALAPPDATA', '')
    if not env.get('ANDROID_HOME'):
        for d in [os.path.join(local, 'Android', 'Sdk'), os.path.join(home, 'Library', 'Android', 'sdk'),
                  os.path.join(home, 'Android', 'Sdk')]:
            if os.path.isdir(os.path.join(d, 'platforms')):
                env['ANDROID_HOME'] = d
                break
    if not env.get('JAVA_HOME'):
        for d in [r'C:\Program Files\Android\Android Studio\jbr', '/Applications/Android Studio.app/Contents/jbr/Contents/Home',
                  os.path.join(home, 'android-studio', 'jbr')]:
            if os.path.isdir(d):
                env['JAVA_HOME'] = d
                break
    sdk = env.get('ANDROID_HOME')
    if not sdk or not (env.get('JAVA_HOME') or shutil.which('java')):
        print('Android Studio (JDK + Android SDK) not found here: GitHub builds the APK')
        return None
    env['OMA_SIGN_STORE'] = ks
    env['OMA_SIGN_ALIAS'] = 'oma'
    env['OMA_SIGN_PASSWORD'] = open(pw, encoding='utf-8').read().strip()
    gradlew = os.path.join(android, 'gradlew.bat' if os.name == 'nt' else 'gradlew')
    try:
        subprocess.run([gradlew, '--no-daemon', 'assembleRelease'], cwd=android, env=env, check=True)
    except (subprocess.CalledProcessError, OSError) as e:
        print(f'local APK build failed ({e}): GitHub builds the APK')
        return None
    apk = os.path.join(android, 'build', 'outputs', 'apk', 'release', 'OmasMahjong-release.apk')
    tools = os.path.join(sdk, 'build-tools')
    newest = sorted(os.listdir(tools), key=lambda v: [int(x) if x.isdigit() else 0 for x in re.split(r'[.-]', v)])[-1]
    signer = os.path.join(tools, newest, 'apksigner.bat' if os.name == 'nt' else 'apksigner')
    out = subprocess.run([signer, 'verify', '--print-certs', apk], env=env, capture_output=True, text=True).stdout
    if f'SHA-256 digest: {APK_CERT}' not in out:
        sys.exit('the APK is signed with the WRONG key: not published (check android/keystore/)')
    return apk


def build_web(v, FILES, play):
    """The browser game of version v in the folder play (index.html, v/<v>/, sw.js, bundle.json, version.json)."""
    # the browser version. Every version gets its own folder play/v/<version>/ with the scripts, the
    # style and the fonts, and index.html points there. A page that is still open (or an index.html
    # the browser kept) then always loads the scripts of ITS OWN version, never a mix of old and new
    # (a mix gave errors like "Can't find variable"). The last KEEP_VERSIONS folders stay online.
    old_v = {}
    for src in [os.path.join(REPO, 'play', 'v'), os.path.join(play, 'v')]:
        if os.path.isdir(src):
            for d in os.listdir(src):
                if d != v and re.fullmatch(r'\d+(\.\d+)*', d):
                    old_v.setdefault(d, os.path.join(src, d))
    keep = sorted(old_v, key=lambda d: [int(x) for x in d.split('.')])[-(KEEP_VERSIONS - 1):]
    tmp = os.path.join(ROOT, 'build', 'old-v')
    shutil.rmtree(tmp, ignore_errors=True)
    for d in keep:
        shutil.copytree(old_v[d], os.path.join(tmp, d))
    shutil.rmtree(play, ignore_errors=True)
    shutil.copytree(WWW, play)          # the files in the root stay too, for pages from before 1.27
    vdir = os.path.join(play, 'v', v)
    for f in FILES + ['style.css']:
        os.makedirs(os.path.dirname(os.path.join(vdir, f)), exist_ok=True)
        shutil.copy(os.path.join(WWW, f), os.path.join(vdir, f))
    shutil.copytree(os.path.join(WWW, 'fonts'), os.path.join(vdir, 'fonts'))
    for d in keep:
        shutil.copytree(os.path.join(tmp, d), os.path.join(play, 'v', d))
    shutil.rmtree(tmp, ignore_errors=True)
    idx = os.path.join(play, 'index.html')
    s = open(idx, encoding='utf-8').read()
    s = re.sub(r'href="style\.css"', f'href="v/{v}/style.css"', s)
    s = re.sub(r"FILES = \[[^\]]*\]", "FILES = [" + ", ".join(f"'v/{v}/{f}'" for f in FILES) + "]", s, count=1)
    open(idx, 'w', encoding='utf-8').write(s)
    # offline: the service worker saves every file of this version when it installs (see www/sw.js)
    offline = [f'v/{v}/{f}' for f in FILES + ['style.css']]
    offline += [f'v/{v}/fonts/{f}' for f in sorted(os.listdir(os.path.join(WWW, 'fonts')))]
    offline += [f'icons/{f}' for f in sorted(os.listdir(os.path.join(WWW, 'icons')))] + ['manifest.webmanifest']
    sw = os.path.join(play, 'sw.js')
    sub(sw, r"const VERSION = '[^']*';", f"const VERSION = '{v}';")
    sub(sw, r"const FILES = \[[^\]]*\];", 'const FILES = ' + json.dumps(offline) + ';')
    print(f'web version in play/v/{v}/ (kept: {", ".join(keep) or "none"}; {len(offline)} files saved for offline)')

    # what installed apps download
    html = open(os.path.join(WWW, 'index.html'), encoding='utf-8').read()
    body = html.split('<body>', 1)[1].split('<script id="boot">', 1)[0]
    bundle = {
        'v': v,
        'css': open(os.path.join(WWW, 'style.css'), encoding='utf-8').read(),
        'body': body,
        'js': [open(os.path.join(WWW, f), encoding='utf-8').read() for f in FILES],
    }
    json.dump(bundle, open(os.path.join(play, 'bundle.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(f'bundle.json {os.path.getsize(os.path.join(play, "bundle.json")) // 1024} KB, version {v}')
    # the tiny file the app checks every minute
    json.dump({'v': v}, open(os.path.join(play, 'version.json'), 'w'))


def move_home():
    """RULES.move.home in www/js/rules.js: where the game lives (omasmahjong.nl/play/ since 19 Dec 2026)."""
    return re.search(r"move: Object\.assign\(\{[^}]*?home: '([^']+)'", open(os.path.join(WWW, 'js', 'rules.js'), encoding='utf-8').read()).group(1)


MOVE_HOME = move_home()


def moved():
    """True once RULES.move.on is set in www/js/rules.js: the game lives at RULES.move.home (features/move/move.js)."""
    return bool(re.search(r"move: Object\.assign\(\{ on: true\b", open(os.path.join(WWW, 'js', 'rules.js'), encoding='utf-8').read()))


def check_move_home():
    """A release that moves the game needs the game live at RULES.move.home first: phones follow it right away
    (Android takes its updates there, the old web address sends players there)."""
    import urllib.request
    try:
        with urllib.request.urlopen(MOVE_HOME + 'version.json', timeout=15) as r:
            json.load(r)
    except Exception as e:
        sys.exit(f'RULES.move.on is set, but {MOVE_HOME}version.json does not answer ({e}).\n'
                 'Put the website live with the game first (source/website/README.md, "Moving the game"), '
                 'or add --skip-move-check if you are sure.')


def web_only(out, preview_move=False):
    """The browser game of the current version (APP_VERSION) into out, for the omajong.nl website.
    preview_move (website previews only): the move can be tried on the preview address. out/ acts as the new
    address, and a copy next to it, play-old/, acts as the old address with RULES.move.on (same origin, so both
    share the browser's storage: this tests the code, the database rules and the screens, not the separate storage)."""
    v = re.search(r"const APP_VERSION = '([^']*)'", open(os.path.join(WWW, 'js', 'core', 'save.js'), encoding='utf-8').read()).group(1)
    out = os.path.abspath(out)
    build_web(v, game_files(), out)
    with open(os.path.join(ROOT, 'website', 'config.json'), encoding='utf-8') as config:
        settings = json.load(config)
    # (selling the Familiepas does not end the family launch: owner, 16 Dec 2026. Until 17 Dec passOnSale switched the
    # families off in the website's game, so "Speel met je familie" opened a game without families.)
    launch_free = settings.get('familyLaunch') is True and settings.get('circlesPublic') is True
    if launch_free:
        sub(os.path.join(out, 'index.html'), r'<script id="boot">',
            '<script>window.__familyLaunch = true;</script>\n<script id="boot">')
    if not preview_move:
        return
    old = os.path.join(os.path.dirname(out), 'play-old')
    shutil.rmtree(old, ignore_errors=True)
    shutil.copytree(out, old)
    if launch_free:
        sub(os.path.join(old, 'index.html'), r'<script>window\.__familyLaunch = true;</script>\n', '')
    for folder, on in [(out, 'false'), (old, 'true')]:
        sub(os.path.join(folder, 'index.html'), r'<script id="boot">',
            f'<script>window.__move = {{ on: {on}, home: location.origin + "/play/" }};</script>\n<script id="boot">')
    print(f'preview: the new address is /play/, the old address (move switched on) is /play-old/')


def dashboard_only(deploy):
    """Publish the dashboard source, with no phone/app version change."""
    if deploy:
        branch = subprocess.check_output(['git', '-C', REPO, 'branch', '--show-current'], text=True).strip()
        dirty = subprocess.check_output(['git', '-C', REPO, 'status', '--porcelain'], text=True).strip()
        if branch != 'main' or dirty:
            sys.exit('Dashboard releases require a clean main. Commit source changes and update main first.')
    run_tests()
    shutil.copytree(os.path.join(SITE, 'dash'), os.path.join(REPO, 'dash'), dirs_exist_ok=True)
    if deploy:
        subprocess.run(['git', '-C', REPO, 'add', '--', 'dash'], check=True)
        if subprocess.run(['git', '-C', REPO, 'diff', '--cached', '--quiet']).returncode == 0:
            print('dashboard already matches source')
            return
        subprocess.run(['git', '-C', REPO, 'commit', '-m', 'Publish dashboard update'], check=True)
        subprocess.run(['git', '-C', REPO, 'push', 'origin', 'main'], check=True)
        print('dashboard deployed')


def main():
    if '--web-only' in sys.argv:
        args = [a for a in sys.argv[1:] if not a.startswith('--')]
        if len(args) != 1:
            sys.exit('--web-only <folder>')
        web_only(args[0], '--preview-move' in sys.argv)
        return
    if '--dashboard-only' in sys.argv:
        if any(not a.startswith('--') for a in sys.argv[1:]):
            sys.exit('--dashboard-only takes no game version')
        dashboard_only('--deploy' in sys.argv)
        return
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    if len(args) != 1 or not re.fullmatch(r'\d+(\.\d+)*', args[0]):
        sys.exit(__doc__)
    v, apk, deploy = args[0], '--no-apk' not in sys.argv, '--deploy' in sys.argv
    if moved() and deploy and '--skip-move-check' not in sys.argv:
        check_move_home()
    if '--no-tests' not in sys.argv:
        run_tests()

    sub(os.path.join(WWW, 'js', 'core', 'save.js'), r"const APP_VERSION = '[^']*'", f"const APP_VERSION = '{v}'")
    FILES = game_files()
    sub(os.path.join(WWW, 'index.html'), r"var BUILT = '[^']*'", f"var BUILT = '{v}'")

    play = os.path.join(SITE, 'play')
    build_web(v, FILES, play)

    built = False
    if apk:
        man = os.path.join(ROOT, 'android', 'src', 'main', 'AndroidManifest.xml')
        code = int(re.search(r'android:versionCode="(\d+)"', open(man).read()).group(1)) + 1
        sub(man, r'android:versionCode="\d+"', f'android:versionCode="{code}"')
        sub(man, r'android:versionName="[^"]*"', f'android:versionName="{shown_version(v)}"')   # what Android and Play show
        sub(os.path.join(SITE, 'index.html'), r'Versie [0-9.]+ ·', f'Versie {shown_version(v)} ·')
        made = build_apk_here()
        if made:
            shutil.copy(made, os.path.join(SITE, 'OmasMahjong.apk'))
            built = True
            # which APK this is, next to it (the must-update screen reads it from the website: www/js/core/update.js)
            json.dump({'code': code, 'name': shown_version(v)}, open(os.path.join(REPO, 'apk.json'), 'w'))
            print(f'APK built here: version {v} (code {code})')
        else:
            print(f'GitHub builds and signs APK {v} (code {code}) right after the push '
                  '(workflow "APK"); it is on the download page a few minutes later')

    if deploy:
        for f in ['index.html', 'privacy.html', 'terms.html', 'favicon.png', 'sw-home.js'] + (['OmasMahjong.apk'] if built else []):
            shutil.copy(os.path.join(SITE, f), os.path.join(REPO, f))
        # after the move the old download page becomes a signpost to omajong.nl (site/moved.html). play/ stays
        # published here too: every version shows "Oma's Mahjong verhuist" at this address, and Android phones that
        # were offline still find bundle.json here, with the version that sends them on.
        if moved():
            shutil.copy(os.path.join(SITE, 'moved.html'), os.path.join(REPO, 'index.html'))
        shutil.rmtree(os.path.join(REPO, 'play'), ignore_errors=True)
        shutil.copytree(play, os.path.join(REPO, 'play'))
        # the family dashboard (live play data); it loads play/js/rules.js, so it always matches the game
        shutil.rmtree(os.path.join(REPO, 'dash'), ignore_errors=True)
        shutil.copytree(os.path.join(SITE, 'dash'), os.path.join(REPO, 'dash'))
        if not IN_REPO:     # (an old-style separate source folder: copy the source into the checkout)
            shutil.copy(os.path.join(ROOT, 'android', 'src', 'main', 'AndroidManifest.xml'), os.path.join(REPO, 'source', 'android', 'src', 'main', 'AndroidManifest.xml'))
            for f in ['README.md', 'release.py']:
                shutil.copy(os.path.join(ROOT, f), os.path.join(REPO, 'source', f))
        # the tools, and the GitHub workflows that stay
        if not IN_REPO:
            shutil.rmtree(os.path.join(REPO, 'source', 'tools'), ignore_errors=True)
            shutil.copytree(os.path.join(ROOT, 'tools'), os.path.join(REPO, 'source', 'tools'), ignore=shutil.ignore_patterns('__pycache__'))
        os.makedirs(os.path.join(REPO, '.github', 'workflows'), exist_ok=True)
        # the nightly replay archive runs in the private oma-mahjong-hub now (recordings stay out of this public repo)
        old_wf = os.path.join(REPO, '.github', 'workflows', 'replay-retention.yml')
        if os.path.exists(old_wf):
            os.remove(old_wf)
        shutil.copy(os.path.join(ROOT, 'tools', 'apk.yml'), os.path.join(REPO, '.github', 'workflows', 'apk.yml'))
        shutil.copy(os.path.join(ROOT, 'tools', 'aab.yml'), os.path.join(REPO, '.github', 'workflows', 'aab.yml'))
        shutil.copy(os.path.join(ROOT, 'tools', 'phone-check.yml'), os.path.join(REPO, '.github', 'workflows', 'phone-check.yml'))
        shutil.copy(os.path.join(ROOT, 'tools', 'website.yml'), os.path.join(REPO, '.github', 'workflows', 'website.yml'))
        shutil.copy(os.path.join(ROOT, 'tools', 'functions.yml'), os.path.join(REPO, '.github', 'workflows', 'functions.yml'))
        shutil.copy(os.path.join(ROOT, 'tools', 'deploy.yml'), os.path.join(REPO, '.github', 'workflows', 'deploy.yml'))
        shutil.copy(os.path.join(ROOT, 'tools', 'test-app.yml'), os.path.join(REPO, '.github', 'workflows', 'test-app.yml'))
        shutil.copy(os.path.join(ROOT, 'tools', 'tests.yml'), os.path.join(REPO, '.github', 'workflows', 'tests.yml'))
        shutil.copy(os.path.join(ROOT, 'tools', 'branches.yml'), os.path.join(REPO, '.github', 'workflows', 'branches.yml'))
        if not IN_REPO:
            shutil.rmtree(os.path.join(REPO, 'source', 'tests'), ignore_errors=True)
            shutil.copytree(os.path.join(ROOT, 'tests'), os.path.join(REPO, 'source', 'tests'), ignore=shutil.ignore_patterns('node_modules'))
        msg = f'Version {v}' + (' (game update + fresh APK on the download page)' if built else
                                ' (game update; GitHub signs the APK)' if apk else ' (game update only)')
        subprocess.run(['git', '-C', REPO, 'add', '-A'], check=True)
        trailer = os.environ.get('COMMIT_TRAILER', '').strip()
        subprocess.run(['git', '-C', REPO, 'commit', '-q', '-m', msg + ('\n\n' + trailer if trailer else '')], check=True)
        subprocess.run(['git', '-C', REPO, 'push', '-q', 'origin', 'HEAD'], check=True)
        print('deployed')


if __name__ == '__main__':
    main()
