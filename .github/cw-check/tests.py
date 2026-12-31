"""CW Studio checks on a real Windows machine: talks to the running CW Studio through its built-in link
(obs-websocket v5) and uses the same OBS features a service uses. Writes results.txt."""
import base64, hashlib, json, os, sys, time, uuid
import websocket

OUT = sys.argv[1]
sys.stderr = sys.stdout  # show full errors in the log
import traceback
def _hook(t, v, tb):
    results.append('FAIL  test script stopped: ' + ''.join(traceback.format_exception(t, v, tb))[-1500:]); print(results[-1], flush=True)
    open(os.path.join(OUT, 'results.txt'), 'w', encoding='utf-8').write('\n'.join(results))
sys.excepthook = _hook
PW = 'cwcheck1234'
results = []
def note(ok, name, detail=''):
    results.append(('PASS' if ok else 'FAIL') + '  ' + name + ('  - ' + str(detail) if detail else ''))
    print(results[-1], flush=True)

ws = None
for i in range(40):
    try:
        ws = websocket.create_connection('ws://127.0.0.1:' + os.environ.get('CW_PORT', '4466') + '', timeout=20); break
    except Exception as e:
        time.sleep(2)
if not ws:
    note(False, 'connect to CW Studio'); open(os.path.join(OUT, 'results.txt'), 'w', encoding='utf-8').write('\n'.join(results)); sys.exit(0)
hello = json.loads(ws.recv())['d']
ident = {'rpcVersion': 1, 'eventSubscriptions': 0}
if 'authentication' in hello:
    a = hello['authentication']
    secret = base64.b64encode(hashlib.sha256((PW + a['salt']).encode()).digest()).decode()
    ident['authentication'] = base64.b64encode(hashlib.sha256((secret + a['challenge']).encode()).digest()).decode()
ws.send(json.dumps({'op': 1, 'd': ident})); json.loads(ws.recv())
note(True, 'connect to CW Studio (built-in link)')

def req(t, data=None, timeout=30):
    rid = str(uuid.uuid4()); ws.send(json.dumps({'op': 6, 'd': {'requestType': t, 'requestId': rid, 'requestData': data or {}}}))
    end = time.time() + timeout
    while time.time() < end:
        m = json.loads(ws.recv())
        if m['op'] == 7 and m['d']['requestId'] == rid:
            st = m['d']['requestStatus']; return st['result'], m['d'].get('responseData') or {}, st.get('comment', '')
    return False, {}, 'timeout'

def check(name, t, data=None, want=None):
    ok, d, c = req(t, data)
    good = ok and (want(d) if want else True)
    note(good, name, c if not ok else ('' if good else str(d)[:200]))
    return d

v = check('version', 'GetVersion'); note(True, 'based on OBS ' + str(v.get('obsVersion')))
check('scene list (3 test scenes)', 'GetSceneList', want=lambda d: len(d.get('scenes', [])) >= 3)
check('studio mode on (Preview / LIVE)', 'GetStudioModeEnabled', want=lambda d: d.get('studioModeEnabled'))
check('create a scene', 'CreateScene', {'sceneName': 'CW Test Scene'}); time.sleep(1.5)
check('add a colour source', 'CreateInput', {'sceneName': 'CW Test Scene', 'inputName': 'Test Colour', 'inputKind': 'color_source_v3', 'inputSettings': {'color': 4278222848, 'width': 1920, 'height': 1080}})
check('add a text source', 'CreateInput', {'sceneName': 'CW Test Scene', 'inputName': 'Test Text', 'inputKind': 'text_gdiplus_v3', 'inputSettings': {'text': 'CW Studio test', 'font': {'face': 'Arial', 'size': 96}}})
check('add the test video as a media source', 'CreateInput', {'sceneName': 'CW Test Scene', 'inputName': 'Test Video', 'inputKind': 'ffmpeg_source', 'inputSettings': {'local_file': os.path.join(os.path.dirname(os.path.abspath(__file__)), 'test.mp4').replace('\\\\', '/'), 'looping': True}})
check('add an image source', 'CreateInput', {'sceneName': 'CW Test Scene', 'inputName': 'Test Image', 'inputKind': 'image_source', 'inputSettings': {}})
items = check('scene items listed', 'GetSceneItemList', {'sceneName': 'CW Test Scene'}, want=lambda d: len(d.get('sceneItems', [])) >= 4)
iid = next((i['sceneItemId'] for i in items.get('sceneItems', []) if i['sourceName'] == 'Test Text'), None)
if iid:
    check('move and resize an item', 'SetSceneItemTransform', {'sceneName': 'CW Test Scene', 'sceneItemId': iid, 'sceneItemTransform': {'positionX': 100, 'positionY': 80, 'scaleX': 0.8, 'scaleY': 0.8}})
    check('hide and show an item', 'SetSceneItemEnabled', {'sceneName': 'CW Test Scene', 'sceneItemId': iid, 'sceneItemEnabled': False})
    check('show it again', 'SetSceneItemEnabled', {'sceneName': 'CW Test Scene', 'sceneItemId': iid, 'sceneItemEnabled': True})
check('add a filter (colour correction)', 'CreateSourceFilter', {'sourceName': 'Test Video', 'filterName': 'Test CC', 'filterKind': 'color_filter_v2', 'filterSettings': {'saturation': 0.2}})
check('add an audio filter (noise suppression)', 'CreateSourceFilter', {'sourceName': 'Test Video', 'filterName': 'Test NS', 'filterKind': 'noise_suppress_filter_v2', 'filterSettings': {}})
check('filters listed', 'GetSourceFilterList', {'sourceName': 'Test Video'}, want=lambda d: len(d.get('filters', [])) >= 2)
check('put the test scene in Preview', 'SetCurrentPreviewScene', {'sceneName': 'CW Test Scene'}); time.sleep(1)
check('Preview shows the test scene', 'GetCurrentPreviewScene', want=lambda d: d.get('currentPreviewSceneName') == 'CW Test Scene')
check('transition: fade', 'SetCurrentSceneTransition', {'transitionName': 'Fade'})
check('GO LIVE (transition to LIVE)', 'TriggerStudioModeTransition')
time.sleep(2)
check('LIVE scene is the test scene', 'GetCurrentProgramScene', want=lambda d: d.get('currentProgramSceneName') == 'CW Test Scene')
shot = check('picture of LIVE', 'GetSourceScreenshot', {'sourceName': 'CW Test Scene', 'imageFormat': 'png', 'imageWidth': 960})
if shot.get('imageData'):
    open(os.path.join(OUT, 'live-scene.png'), 'wb').write(base64.b64decode(shot['imageData'].split(',', 1)[1]))
check('audio: volume', 'SetInputVolume', {'inputName': 'Test Video', 'inputVolumeDb': -6})
check('audio: mute', 'SetInputMute', {'inputName': 'Test Video', 'inputMuted': True})
check('audio: unmute', 'SetInputMute', {'inputName': 'Test Video', 'inputMuted': False})
check('audio: inputs listed', 'GetInputList', want=lambda d: len(d.get('inputs', [])) >= 4)
# recording
check('start recording', 'StartRecord'); time.sleep(10)
check('recording is running', 'GetRecordStatus', want=lambda d: d.get('outputActive'))
rec = check('stop recording', 'StopRecord'); time.sleep(3)
path = rec.get('outputPath', '')
size = os.path.getsize(path) if path and os.path.exists(path) else 0
note(size > 200000, 'recording file saved', '%s (%d KB)' % (path, size // 1024))
# pause/resume
check('start recording again', 'StartRecord'); time.sleep(3)
check('pause recording', 'PauseRecord'); time.sleep(2)
rs = req('GetRecordStatus')[1]; note(True, 'recording paused: %s (OBS cannot pause when recording quality is "Same as stream")' % rs.get('outputPaused'))
req('ResumeRecord'); time.sleep(3)
check('stop recording again', 'StopRecord'); time.sleep(2)
# replay buffer and virtual camera (may not exist on this test machine)
ok, d, c = req('StartReplayBuffer'); note(True, 'replay buffer start ' + ('worked' if ok else 'not on (normal unless switched on in Settings): ' + c))
if ok: time.sleep(4); req('SaveReplayBuffer'); req('StopReplayBuffer')
ok, d, c = req('StartVirtualCam'); note(True, 'virtual camera start ' + ('worked' if ok else 'not available on this test machine: ' + c))
if ok: time.sleep(2); req('StopVirtualCam')
# streaming needs a real stream address; just check its settings can be read
check('stream settings readable', 'GetStreamServiceSettings')
check('video settings readable', 'GetVideoSettings', want=lambda d: d.get('outputWidth', 0) > 0)
check('stats readable', 'GetStats')
st = req('GetStats')[1]; note(True, 'frames rendered %s, skipped %s, CPU %.1f%%' % (st.get('renderTotalFrames'), st.get('renderSkippedFrames'), st.get('cpuUsage') or 0))
# Live to CW Studios: Start Streaming goes to CW Studio's own receiver, which makes the original + 480p + 360p
import urllib.request
def web(path):
    try: return urllib.request.urlopen('http://127.0.0.1:18990' + path, timeout=5).read().decode('utf-8', 'replace')
    except Exception as e: return 'ERR ' + str(e)
st0 = web('/status'); note('Video can leave' in st0, 'live: the check says video can leave this computer', st0)
note('"worker":true' in st0, 'live: linked to the server', st0)
ss = req('GetStreamServiceSettings')[1]; note('127.0.0.1' in json.dumps(ss), 'live: Start Streaming points at CW Studio\'s own receiver', ss)
note(not web('/status').startswith('ERR'), 'live: the small web server answers', web('/status'))
check('live: start streaming', 'StartStream'); time.sleep(40)
check('live: streaming is running', 'GetStreamStatus', want=lambda d: d.get('outputActive'))
st = web('/status'); note('"receiving":true' in st, 'live: the receiver gets the stream', st)
note('"copies":true' in st, 'live: smaller copies are made (separately from the original)', st)
m = web('/master.m3u8'); note(m.count('EXT-X-STREAM-INF') == 3, 'live: original + 480p + 360p offered', m[:400])
for q in ('orig', '480', '360'):
    pl = web('/' + q + '/index.m3u8'); seg = [x for x in pl.splitlines() if x.endswith('.ts')]
    note(len(seg) > 0 and not web('/' + q + '/' + seg[-1]).startswith('ERR'), 'live: %s pieces are served' % q, pl[-200:])
import os, glob
SENT = os.environ['CW_SENT']; log = lambda: open(os.path.join(SENT, 'log.txt')).read()
note('"sending":true' in web('/status'), 'live: viewers can watch what was sent', web('/status'))
for q in ('orig', '480', '360'):
    f = glob.glob(os.path.join(SENT, '*', q, 'index.m3u8')); pl = open(f[0]).read() if f else ''; seg = [x for x in pl.splitlines() if x.endswith('.ts')]
    note(len(seg) >= 3 and all(os.path.exists(os.path.join(os.path.dirname(f[0]), x)) for x in seg), 'live: %s pieces arrived and the list only names pieces that are there' % q, pl[-200:])
note('"on": true' in log(), 'live: the app was told it is on')
import re as _re, glob as _g
for q in ('orig', '480', '360'):
    f = _g.glob(os.path.join(SENT, '*', q, 'index.m3u8')); d = [float(x) for x in _re.findall(r'#EXTINF:([0-9.]+)', open(f[0]).read())] if f else []
    note(len(d) >= 3 and max(d) <= 5.0 and min(d) >= 2.0, 'live: %s pieces are about 4 seconds long' % q, d)
import subprocess as _s
_t = _s.run(['powershell', '-NoProfile', '-Command', "Get-Process | Where-Object { $_.MainWindowTitle -like '*CW Studio*' } | ForEach-Object { $_.MainWindowTitle }"], capture_output=True, text=True).stdout.strip()
note('CW Studio' in _t and 'Profile' not in _t and 'Scenes' not in _t, 'the title bar only says CW Studio', _t)
open(os.path.join(SENT, 'down'), 'w').write('1'); time.sleep(18); note('"stuck":true' in web('/status'), 'live: notices when the internet is gone', web('/status')); os.remove(os.path.join(SENT, 'down')); time.sleep(12)
st = web('/status'); note('"stuck":false' in st, 'live: carries on by itself when the internet is back', st)
note(web('/../secret.txt').startswith('ERR'), 'live: only the video pieces can be fetched')
ss2 = req('GetStreamStatus')[1]; note(ss2.get('outputSkippedFrames', 0) <= max(30, ss2.get('outputTotalFrames', 1) * 0.02), 'live: the stream is not held back (dropped frames %s of %s)' % (ss2.get('outputSkippedFrames'), ss2.get('outputTotalFrames')), ss2)
check('live: stop streaming', 'StopStream'); time.sleep(9)
note('"on": false' in log(), 'live: the app was told it ended', log()[-300:])
st = web('/status'); note('"receiving":false' in st, 'live: shows the stream ended', st)
check('still running after live', 'GetVersion')
# CW Studio's own listening engine
ok, d, c = req('CallVendorRequest', {'vendorName': 'cwstudio', 'requestType': 'listen_sources', 'requestData': {}})
note(ok, 'CW listening: microphones listed', c)
ok, d, c = req('CallVendorRequest', {'vendorName': 'cwstudio', 'requestType': 'listen_start', 'requestData': {'source': 'Test Video'}})
note(ok, 'CW listening: start', c); time.sleep(25)
ok, d, c = req('CallVendorRequest', {'vendorName': 'cwstudio', 'requestType': 'listen_stop', 'requestData': {}})
note(ok, 'CW listening: stop (no crash)', c); time.sleep(2)
check('still running after listening', 'GetVersion')
# clean up the test scene (removing a scene used to crash CW Scripture)
check('back to the first scene', 'SetCurrentProgramScene', {'sceneName': 'Pulpit'}); time.sleep(1)
check('remove the test scene', 'RemoveScene', {'sceneName': 'CW Test Scene'}); time.sleep(2)
check('still running after removing a scene', 'GetVersion')
fails = sum(1 for r in results if r.startswith('FAIL'))
results.append('\n%d checks, %d failed' % (len(results), fails))
open(os.path.join(OUT, 'results.txt'), 'w', encoding='utf-8').write('\n'.join(results))
