"""Renders every promo cut and format, adds sound, and writes the deliverables to Temp/promo-final.
Run: python tools/promo/make_all.py   (about 15 minutes)"""
import os, shutil, subprocess, sys

TMP = 'C:/Users/Admin/AppData/Local/Temp/'
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = TMP + 'promo-final/'
os.makedirs(OUT, exist_ok=True)

JOBS = [
    ('tour45', '16x9', 'kanvaz-tour-16x9-45s'),
    ('promo30', '1x1', 'kanvaz-promo-1x1-30s'),
    ('promo30', '4x5', 'kanvaz-promo-4x5-30s'),
    ('promo30', '16x9', 'kanvaz-promo-16x9-30s'),
    ('story1', '9x16', 'kanvaz-story-1-of-2-9x16-15s'),
    ('story2', '9x16', 'kanvaz-story-2-of-2-9x16-15s'),
    ('loop15', '16x9', 'kanvaz-loop-16x9-15s'),
]


def run(cmd):
    subprocess.check_call(cmd)


def main():
    only = sys.argv[1:]
    for cut, fmt, name in JOBS:
        if only and name not in only:
            continue
        tag = '%s-%s' % (cut, fmt)
        print('==', tag, flush=True)
        run([sys.executable, HERE + '/render.py', cut, fmt])
        run([sys.executable, HERE + '/audio.py', tag])
        shutil.copy(TMP + 'promo-render/%s.mp4' % tag, OUT + name + '.mp4')
        shutil.copy(TMP + 'promo-render/%s.srt' % tag, OUT + name + '.srt')
        if fmt in ('16x9', '1x1', '4x5') and cut != 'loop15':
            # LinkedIn lists a frame rate under 30, so this copy runs at 29.97
            run(['ffmpeg', '-y', '-loglevel', 'error', '-i', OUT + name + '.mp4', '-vf', 'setpts=1.001*PTS', '-r', '30000/1001', '-af', 'atempo=0.999',
                 '-c:v', 'libx264', '-crf', '17', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', OUT + name + '-linkedin.mp4'])
        if cut == 'loop15':
            run(['ffmpeg', '-y', '-loglevel', 'error', '-i', OUT + name + '.mp4', '-an', '-vf', 'scale=1280:-1', '-c:v', 'libvpx-vp9', '-crf', '34', '-b:v', '0', OUT + name + '.webm'])
        if cut == 'tour45':
            frames = TMP + 'promo-render/%s/' % tag
            run(['ffmpeg', '-y', '-loglevel', 'error', '-i', frames + '00105.jpg', '-q:v', '2', OUT + 'kanvaz-poster.jpg'])
            run(['ffmpeg', '-y', '-loglevel', 'error', '-i', frames + '00105.jpg', '-vf', 'scale=1280:720', '-q:v', '2', OUT + 'kanvaz-thumb-1280x720.jpg'])
    print('done', flush=True)


if __name__ == '__main__':
    main()
