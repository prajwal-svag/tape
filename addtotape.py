"""Add to Tape: download a YouTube song and send it to your private Tape inbox.

The "Add to Tape" Shortcut runs the latest copy straight from the Tape site:
  python3 -c "import urllib.request as u;exec(u.urlopen('<site>/addtotape.py').read())" "<link>"
Tape picks the song up from the inbox automatically the next time it opens.

Setup (once): Tape > Add music > Auto-import > "Copy a-Shell setup", then paste in a-Shell.
(a-Shell runs one command per line: "&&" and ";" don't work there.)
"""
import base64
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

HOME = os.environ.get('TAPE_HOME') or os.path.expanduser('~/Documents')
MUSIC = os.path.join(HOME, 'Music')
TOKEN_FILE = os.path.join(HOME, '.tape-token')
REPO = 'tape-inbox'
SCRIPT_URL = os.environ.get('TAPE_SCRIPT_URL') or 'https://prajwal-svag.github.io/tape/addtotape.py'

# Same options as the plain yt-dlp command: best m4a audio, title/artist/cover embedded.
YTDLP_ARGS = [
    '-f', 'ba[ext=m4a]/ba', '-x', '--audio-format', 'm4a', '--no-playlist',
    '--embed-metadata', '--embed-thumbnail', '--convert-thumbnails', 'jpg',
    '-P', MUSIC, '-o', '%(artist,uploader)s - %(title)s.%(ext)s',
]
if os.environ.get('TAPE_NO_FFMPEG'):  # for testing on a computer without ffmpeg
    YTDLP_ARGS = ['-f', 'ba[ext=m4a]', '--no-playlist', '-P', MUSIC, '-o', '%(artist,uploader)s - %(title)s.%(ext)s']


def say(msg):
    print(f'[Tape] {msg}', flush=True)


def github(token, method, path, body=None):
    req = urllib.request.Request(
        'https://api.github.com' + path,
        method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={
            'Authorization': f'Bearer {token}',
            'Accept': 'application/vnd.github+json',
            'X-GitHub-Api-Version': '2022-11-28',
            'User-Agent': 'tape-inbox',
        },
    )
    with urllib.request.urlopen(req, timeout=300) as res:
        return json.loads(res.read() or b'null')


def find_link(text):
    m = re.search(r'https?://\S+', text or '')
    return m.group(0).strip('"\'') if m else ''


def download(link):
    from yt_dlp import YoutubeDL, parse_options
    os.makedirs(MUSIC, exist_ok=True)
    opts = parse_options(YTDLP_ARGS + [link]).ydl_opts
    with YoutubeDL(opts) as ydl:
        info = ydl.extract_info(link, download=True)
    if not info:
        raise RuntimeError('see the error above')
    if info.get('_type') == 'playlist' and info.get('entries'):
        info = info['entries'][0]
    path = (info.get('requested_downloads') or [{}])[0].get('filepath') or info.get('filepath')
    if not path or not os.path.exists(path):
        raise RuntimeError('The download finished but the file could not be found.')
    return path


def upload(path, token):
    owner = github(token, 'GET', '/user')['login']
    name = os.path.basename(path)
    # A time prefix keeps names unique; Tape removes it again.
    remote = f'inbox/{int(time.time() * 1000)}__{name}'
    with open(path, 'rb') as f:
        content = base64.b64encode(f.read()).decode()
    say(f'Sending to your Tape inbox ({os.path.getsize(path) // 1024} KB)...')
    github(token, 'PUT', f'/repos/{owner}/{REPO}/contents/' + urllib.parse.quote(remote), {
        'message': f'Add {name}',
        'content': content,
    })


def setup(token):
    try:
        owner = github(token, 'GET', '/user')['login']
    except urllib.error.HTTPError as e:
        say(f'That key was not accepted ({e.code}). Copy the setup again from Tape.')
        return 1
    os.makedirs(MUSIC, exist_ok=True)
    with open(TOKEN_FILE, 'w') as f:
        f.write(token)
    # Save (or update) this script where the "Add to Tape" Shortcut runs it from.
    with urllib.request.urlopen(SCRIPT_URL, timeout=60) as res:
        source = res.read()
    with open(os.path.join(HOME, 'addtotape.py'), 'wb') as f:
        f.write(source)
    say(f'Auto-import is ready ({owner}). Share a song to "Add to Tape" to try it.')
    return 0


def main():
    text = ' '.join(sys.argv[1:])
    if len(sys.argv) > 2 and sys.argv[1] == '--setup':
        return setup(sys.argv[2].strip())
    # Tape's "Connect a-Shell" button runs the Shortcut with "tape-setup:<key>".
    # (Also accepts the older copied setup command, which contains "--setup <key>".)
    m = re.search(r'(?:tape-setup:|--setup\s+)((?:github_pat_|ghp_)\w+)', text)
    if m:
        return setup(m.group(1))
    link = find_link(text)
    if not link:
        say('No YouTube link found. Share a song to "Add to Tape", or copy its link first.')
        return 1
    say(f'Downloading {link}')
    try:
        path = download(link)
    except Exception as e:  # yt-dlp already printed the details
        say(f'Download failed: {e}')
        say('Try updating the downloader:  pip install -U yt-dlp')
        return 1
    say(f'Saved {os.path.basename(path)}')

    token = os.environ.get('TAPE_TOKEN') or (open(TOKEN_FILE).read().strip() if os.path.exists(TOKEN_FILE) else '')
    if not token:
        say('Auto-import is not set up, so import this song in Tape manually (Import button).')
        return 0
    try:
        upload(path, token)
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors='replace')[:200]
        say(f'Upload failed ({e.code}): {detail}')
        if e.code in (401, 403):
            say('Your Tape inbox key is wrong or expired. Make a new one and run the setup again.')
        say('The song is still in a-Shell > Music, so you can import it in Tape by hand.')
        return 1
    except Exception as e:
        say(f'Upload failed: {e}. The song is still in a-Shell > Music.')
        return 1
    say('Done! Open Tape and the song will be there.')
    return 0


if __name__ == '__main__':
    sys.exit(main())
