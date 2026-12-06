#!/usr/bin/env python3
"""Rebuilds the bundled templates (run from the repo root: python tools/build-templates.py).
For every existing template it: removes dashes from the text, turns the ALL CAPS headings into frames with a
label, adds a Start here note and a starter task list, and writes audience, level and time into the manifest.
It then writes the new templates from the data below. Running it twice gives the same files."""
import json, os, re, copy

DIR = os.path.join('assets', 'templates')
ACR = {'Vfx': 'VFX', 'Ui': 'UI', 'Ux': 'UX', 'Cg': 'CG', 'Fx': 'FX', 'Hdr': 'HDR', 'Pbr': 'PBR', 'Roto': 'Roto',
       'Lut': 'LUT', 'Aov': 'AOV', 'Lod': 'LOD', 'Uv': 'UV', 'Fps': 'FPS', 'Ik': 'IK', 'Fk': 'FK', 'Gdd': 'GDD', 'Kpi': 'KPI',
       '3d': '3D', '2d': '2D', 'Dcc': 'DCC', 'Exr': 'EXR', 'Dop': 'DOP', 'Bpm': 'BPM', 'Seo': 'SEO', 'Cta': 'CTA'}

def undash(t):
    if not isinstance(t, str): return t
    t = t.replace(' — ', ': ').replace('—', ', ').replace(' – ', ' to ').replace('–', ' to ')
    t = t.replace('�', '')
    t = re.sub(r'(\d) to (\d)', r'\1 to \2', t)
    return t

def sentence(h):
    if h.upper() != h: return h
    w = h.lower().capitalize()
    w = re.sub(r"\b([A-Za-z0-9]+)\b", lambda m: ACR.get(m.group(1).capitalize(), ACR.get(m.group(1), m.group(1))), w)
    return w

META = {
 'filmmaking': ('Directors, DOPs and VFX supervisors', 'Any level', '10 minutes', 'A look board: shots, mood and a palette that the rest of the film leans on.'),
 'game-art': ('Concept artists and art directors', 'Any level', '10 minutes', 'A style board with references, a palette and the rules every asset follows.'),
 'mood-board': ('Anyone collecting inspiration', 'Any level', '5 minutes', 'A loose board to dump, group and pick the images that say it best.'),
 'vfx-beginner': ('Students and first-time compositors', 'Beginner', '30 minutes', 'The order of work for a first shot: plate prep, roto, track, comp.'),
 'vfx-intermediate': ('Freelancers and small crews', 'Intermediate', '30 minutes', 'A shot tracker with bidding logic, statuses and delivery notes.'),
 'vfx-professional': ('Studio leads and production managers', 'Professional', '45 minutes', 'A sequence board across departments, from bid to final delivery.'),
 'game-dev': ('Indie teams and solo developers', 'Any level', '20 minutes', 'Pre-production in the right order: pillars, greybox, art and a technical budget.'),
 'music-production': ('Producers and composers', 'Any level', '15 minutes', 'References, arrangement map and a mix and master checklist.'),
 'animation-pipeline': ('Animators and short film teams', 'Intermediate', '30 minutes', 'Story to render with the lock gates that stop late redesigns.'),
 'photography-concept': ('Photographers and concept artists', 'Any level', '10 minutes', 'Lighting, composition and location references for a shoot or a painting.'),
 'architecture-product': ('Architects and product designers', 'Any level', '20 minutes', 'Materials, form studies and the constraints a design must respect.'),
 'ui-ux-design': ('Product designers and UX researchers', 'Intermediate', '20 minutes', 'Research through a locked design system, in the order product teams work.'),
 'branding-identity': ('Brand designers and studios', 'Any level', '15 minutes', 'Mood, competitors, logo directions and type in one place.'),
 'character-design': ('Character artists and illustrators', 'Any level', '15 minutes', 'Silhouette first, then a locked palette, props and a turnaround.'),
}

TASKS = {
 'filmmaking': ['Gather ten reference stills for the look', 'Write the mood in one line', 'Pick a three colour palette', 'Mark the hero shot and its location'],
 'game-art': ['Collect fifteen style references', 'Lock the palette', 'Write the style rules in one sentence', 'Pick the three hero assets to paint first'],
 'mood-board': ['Drop in twenty images without judging them', 'Group the images by feeling', 'Keep the five that say it best', 'Write one sentence about the board'],
 'vfx-beginner': ['Check plate resolution, frame rate and colour space', 'Roto the subject', 'Track the camera and check the solve', 'Comp in order: key, despill, grade, grain'],
 'vfx-intermediate': ['Bid the shots and write down the assumptions', 'Set a status on every shot', 'Review the first comp with the supervisor', 'Deliver with the agreed naming'],
 'vfx-professional': ['Confirm the bid and the schedule', 'Name a lead for each department', 'Run the first dailies', 'Sign off the final delivery spec'],
 'game-dev': ['Write the three pillars', 'Block out the greybox', 'Set the technical budget', 'Playtest the first loop'],
 'music-production': ['Pick five reference tracks', 'Write the arrangement map', 'Record a full sketch', 'Run the mix checklist', 'Master and export'],
 'animation-pipeline': ['Lock the story', 'Lock the boards', 'Lock the layout', 'Animate and review', 'Light, render and deliver'],
 'photography-concept': ['Collect lighting references', 'Pick the composition', 'Scout the location', 'Write the shot list'],
 'architecture-product': ['Collect material references', 'Write the technical constraints', 'Sketch three forms', 'Pick one and list its risks'],
 'ui-ux-design': ['Write the research questions', 'Map the user flow', 'Lock the design system', 'Test with one real user'],
 'branding-identity': ['List five competitors', 'Describe the brand in three words', 'Explore three logo directions', 'Lock the typography'],
 'character-design': ['Draw ten silhouettes', 'Lock the colour palette', 'Design the props', 'Draw the turnaround'],
}

def start_note(tid, title, desc, x, y):
    steps = ('1. Drop your own pictures and files into the frames.\n2. Replace the guide notes with your own words.\n'
             '3. Tick the tasks as you finish them (the checklist icon on the left).\n\nDelete this note when you are set.')
    return {'id': 'tpl-%s-start' % tid, 'type': 'note', 'name': 'Start here', 'text': 'Start here\n' + desc + '\n\n' + steps,
            'x': x, 'y': y, 'w': 420, 'h': 230, 'z': 900, 'pinned': False}

def framify(cards, conns, tid):
    cards = copy.deepcopy(cards)
    heads = [c for c in cards if c.get('type') == 'text' and c.get('name') == 'Section' and not c.get('frame')]
    remap = {}
    out_frames = []
    used = set()
    for h in heads:
        members = [c for c in cards if c is not h and c['id'] not in used and abs(c['x'] - h['x']) <= 6 and c['y'] >= h['y'] + h['h'] - 8
                   and not (c.get('type') == 'text' and c.get('name') == 'Section')]
        # keep only the cards directly under this heading, before the next heading in the same column
        nxt = [o['y'] for o in heads if o is not h and abs(o['x'] - h['x']) <= 6 and o['y'] > h['y']]
        limit = min(nxt) if nxt else 10 ** 9
        members = [c for c in members if c['y'] < limit]
        if not members: continue
        used.update(c['id'] for c in members)
        # a heading can sit above a row of colour cards, so widen to cover every card in the band
        band = [c for c in cards if c is not h and c['id'] not in used and c['y'] >= h['y'] + h['h'] - 8 and c['y'] < limit
                and c['x'] >= h['x'] - 6 and c['x'] < h['x'] + h['w'] + 8]
        members += [c for c in band if c['type'] in ('color',)]
        used.update(c['id'] for c in members)
        x0 = min(c['x'] for c in members + [h]) - 16
        y0 = h['y'] - 16
        x1 = max(c['x'] + c['w'] for c in members + [h]) + 16
        y1 = max(c['y'] + c['h'] for c in members) + 16
        fid = 'tpl-%s-frame-%s' % (tid, h['id'].split('-')[-1])
        out_frames.append({'id': fid, 'type': 'text', 'frame': True, 'name': 'Frame', 'text': sentence(undash(h['text'])),
                           'x': x0, 'y': y0, 'w': x1 - x0, 'h': y1 - y0, 'z': 0, 'pinned': False, 'annotations': []})
        remap[h['id']] = fid
        cards.remove(h)
    # Heads that did not become a frame stay as sentence-case text cards.
    for c in cards:
        if c.get('type') == 'text' and c.get('name') == 'Section':
            c['text'] = sentence(undash(c['text']))
    for c in cards:
        for k in ('text', 'name'):
            if k in c: c[k] = undash(c[k])
    conns = copy.deepcopy(conns)
    for k in conns:
        for f in ('fromRefId', 'toRefId'):
            if k.get(f) in remap: k[f] = remap[k[f]]
        if 'note' in k: k['note'] = undash(k['note'])
    return out_frames + cards, conns

def bbox(cards):
    return (min(c['x'] for c in cards), min(c['y'] for c in cards), max(c['x'] + c['w'] for c in cards), max(c['y'] + c['h'] for c in cards))

def process_existing(m):
    for e in m:
        tid = e['id']
        if tid not in META: continue
        path = os.path.join(DIR, e['file'])
        d = json.load(open(path, encoding='utf-8'))
        cards = d['cards'] if isinstance(d, dict) else d
        conns = d.get('connections', []) if isinstance(d, dict) else []
        cards = [c for c in cards if c['id'] != 'tpl-%s-start' % tid]
        cards, conns = framify(cards, conns, tid)
        x0, y0, x1, y1 = bbox(cards)
        aud, lvl, tm, got = META[tid]
        e['description'] = undash(e['description'])
        cards.append(start_note(tid, e['name'], got, x0, y0 - 270))
        out = {'cards': cards, 'connections': conns, 'tasks': TASKS[tid]}
        json.dump(out, open(path, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
        e.update({'audience': aud, 'level': lvl, 'time': tm, 'gets': got})

# ---------------- new templates ----------------
def col(tid, n, title, guide, x, y, w=300, h=190, items=None):
    """One frame with a guide note inside it."""
    f = {'id': 'tpl-%s-frame-%d' % (tid, n), 'type': 'text', 'frame': True, 'name': 'Frame', 'text': title, 'x': x - 16, 'y': y - 16,
         'w': w + 32, 'h': h + 32, 'z': 0, 'pinned': False, 'annotations': []}
    c = {'id': 'tpl-%s-%d' % (tid, n), 'type': 'note', 'name': 'Note', 'text': guide, 'x': x, 'y': y, 'w': w, 'h': h, 'z': n + 1, 'pinned': False}
    return [f, c]

def palette(tid, n0, x, y, cols):
    out = []
    for i, hx in enumerate(cols):
        out.append({'id': 'tpl-%s-c%d' % (tid, i), 'type': 'color', 'name': 'Colour %d' % (i + 1), 'color': hx, 'colorFormat': 'hex',
                    'x': x + i * 136, 'y': y, 'w': 120, 'h': 120, 'z': 50 + i, 'pinned': False})
    return out

NEW = {
 '3d-asset': dict(name='3D Asset (Blender)', file='3d-asset.json', aud='3D artists and Blender users', lvl='Any level', tm='15 minutes',
   desc='From reference to a finished model: shapes, topology, textures and the export checks.',
   gets='A production board for one asset: references, blockout, topology, texture and a game or render export check.',
   cols=[('References', 'Pictures of the real thing from three angles, plus the material close ups. Name each one so you can find it later.'),
         ('Blockout and proportions', 'The big shapes only. Note the real size in metres and the polygon budget you are aiming for.'),
         ('Topology and UVs', 'Where the edge loops need to flow, where the seams go, and the texel density you chose.'),
         ('Materials and textures', 'One line for each material: base colour, roughness, anything that glows. Drop the texture sheets here.'),
         ('Export checks', 'Scale applied, normals facing out, no loose parts, names clean, file opens in the target app.'),
         ('Final renders', 'Turntable, close up and a clay render. Keep the best three.')],
   pal=['#3A3F4B', '#B08D57', '#7A9E9F'],
   tasks=['Collect references from three angles', 'Block out the big shapes', 'Fix the topology and unwrap', 'Texture every material', 'Run the export checks', 'Render the turntable']),
 'storyboard': dict(name='Storyboard', file='storyboard.json', aud='Directors, animators and ad makers', lvl='Any level', tm='15 minutes',
   desc='Beats, shots and timing for a film, an ad or an animation, on one wall.',
   gets='A shot by shot wall: the story beats on top, a frame for every shot, and room for timing and sound notes.',
   cols=[('Story in three lines', 'Setup, turn, payoff. If you cannot say it in three lines the boards will wander.'),
         ('Shot 1', 'Drop the frame here. Under it: lens, move, length in seconds, what the sound does.'),
         ('Shot 2', 'Drop the frame here. Under it: lens, move, length in seconds, what the sound does.'),
         ('Shot 3', 'Drop the frame here. Under it: lens, move, length in seconds, what the sound does.'),
         ('Shot 4', 'Drop the frame here. Under it: lens, move, length in seconds, what the sound does.'),
         ('Notes from the review', 'What the team asked to change, and who is changing it.')],
   pal=['#1F2A44', '#E0A458', '#C8553D'],
   tasks=['Write the story in three lines', 'Draw the key frames', 'Time every shot', 'Review with one other person', 'Lock the boards']),
 'illustration-comic': dict(name='Illustration and Comics', file='illustration-comic.json', aud='Illustrators and comic artists', lvl='Any level', tm='15 minutes',
   desc='Page plans, pose references and colour keys for a series of illustrations or a comic.',
   gets='A series board: style, page thumbnails, pose and costume references, and a colour key per scene.',
   cols=[('Style guide', 'Line weight, shading, how you handle backgrounds. Add two finished samples that show it.'),
         ('Page thumbnails', 'Tiny rough layouts for every page so you can see the rhythm before you draw anything big.'),
         ('Pose and costume references', 'Photos and drawings of the poses and clothes you will need. Group them by character.'),
         ('Colour keys', 'One small colour study for each scene, so the mood changes on purpose.'),
         ('Lettering and text', 'Fonts, balloon style and where the sound effects go.'),
         ('Finished pages', 'Drop the finals here as you go. Seeing them together shows what is off.')],
   pal=['#2B2D42', '#EF8354', '#8D99AE'],
   tasks=['Write the style guide', 'Thumbnail every page', 'Collect the pose references', 'Do a colour key for each scene', 'Ink and colour the first page']),
 'motion-graphics': dict(name='Motion Graphics', file='motion-graphics.json', aud='Motion designers and video editors', lvl='Any level', tm='15 minutes',
   desc='Style frames, timing and the asset list for a title sequence, an explainer or a social video.',
   gets='A motion brief: concept, style frames, animation notes, an asset list and the delivery specs.',
   cols=[('Concept in one sentence', 'What the viewer should feel or understand when it ends. Everything else serves this line.'),
         ('Style frames', 'Two or three stills that set the look: colour, type, shapes, texture.'),
         ('Animation notes', 'The movement language: fast or slow, snappy or soft. Pick easing words and keep them.'),
         ('Asset list', 'Every logo, font, footage clip and sound you need, with where each one lives.'),
         ('Timing', 'Second by second: what appears, what moves, where the music hits.'),
         ('Delivery', 'Frame size, frame rate, codec, safe areas and the file name pattern.')],
   pal=['#0B132B', '#5BC0BE', '#F5F5F5'],
   tasks=['Write the concept line', 'Make three style frames', 'Gather every asset', 'Block the timing', 'Animate and review', 'Export and check the specs']),
 'client-review': dict(name='Client Review', file='client-review.json', aud='Freelancers, studios and agencies', lvl='Any level', tm='10 minutes',
   desc='Show work to a client, collect clear feedback and keep track of what changed.',
   gets='A review board: the brief, the work to look at, feedback grouped by round, and a change log.',
   cols=[('The brief', 'What they asked for, in their words, plus the deadline and who signs off.'),
         ('Work to review', 'Drop the current version here. One item per card so comments stay clear.'),
         ('Feedback, round 1', 'Paste the notes as they came. Mark each one: do, discuss or decline.'),
         ('Feedback, round 2', 'Same again. Keep the old round so you can show how far it has come.'),
         ('Change log', 'What you changed, when, and why. This ends most arguments.'),
         ('Approved', 'Drop the signed off version and the date. Done means done.')],
   pal=['#264653', '#2A9D8F', '#E9C46A'],
   tasks=['Paste the brief', 'Upload the first version', 'Collect round 1 feedback', 'Update the change log', 'Get the approval in writing']),
 'study-research': dict(name='Study and Research', file='study-research.json', aud='Students, researchers and writers', lvl='Any level', tm='10 minutes',
   desc='Sources, notes and an argument map for an essay, a thesis or a deep dive.',
   gets='A research wall: the question, sources, key quotes, an argument map and a reading list.',
   cols=[('The question', 'One sentence. If it has an and in it, it is probably two questions.'),
         ('Sources', 'Drop papers, pages and screenshots. Add who wrote it and why you trust it.'),
         ('Key quotes and facts', 'Copy the exact words with the page. Never trust your memory later.'),
         ('Argument map', 'Claim, evidence, objection. Draw lines between cards to show how they connect.'),
         ('Reading list', 'What to read next, in order. Cross out what you finished.'),
         ('Draft outline', 'Headings only. If a heading has no evidence under it, go back to your sources.')],
   pal=['#355070', '#6D597A', '#B56576'],
   tasks=['Write the question', 'Collect eight sources', 'Pull the key quotes', 'Map the argument', 'Write the outline']),
 'content-creator': dict(name='Video and Content Creator', file='content-creator.json', aud='YouTubers, streamers and social creators', lvl='Any level', tm='10 minutes',
   desc='Ideas, hooks, a shoot plan and a posting calendar for a channel or a series.',
   gets='A channel board: idea bank, hook and title tests, the shoot plan, thumbnails and what you learned.',
   cols=[('Idea bank', 'Every idea, however rough. Star the ones you would watch yourself.'),
         ('Hook and title tests', 'Three versions of the first ten seconds and the title. Pick one before you film.'),
         ('Shoot plan', 'Location, gear, shot list and the b roll you will need.'),
         ('Thumbnails', 'Drop two or three options. The best one is readable at the size of a stamp.'),
         ('Posting calendar', 'Dates, platforms and what goes out where.'),
         ('What worked', 'After it is out: views, drop off point, comments. One line you will change next time.')],
   pal=['#101820', '#FEE715', '#E94560'],
   tasks=['Pick the idea', 'Write three hooks', 'Plan the shoot', 'Make two thumbnails', 'Post and note the numbers']),
}

def build_new(m):
    for tid, t in NEW.items():
        cards, conns = [], []
        x0, y0, W, H, G = 40, 40, 300, 190, 70
        for i, (title, guide) in enumerate(t['cols']):
            cx = x0 + (i % 3) * (W + 32 + G)
            cy = y0 + (i // 3) * (H + 32 + G)
            cards += col(tid, i + 1, title, guide, cx, cy, W, H)
        bx0, by0, bx1, by1 = bbox([c for c in cards if not c.get('frame')])
        cards += palette(tid, 0, x0, by1 + 90, t['pal'])
        cards.append(start_note(tid, t['name'], t['gets'], x0, y0 - 270))
        # two connections that show how the board flows
        ids = [c['id'] for c in cards if c['type'] == 'note' and c['id'] != 'tpl-%s-start' % tid]
        if len(ids) >= 3:
            conns.append({'id': 'tpl-%s-conn-1' % tid, 'fromRefId': ids[0], 'toRefId': ids[1], 'type': 'UsedIn', 'note': 'The first box feeds the second'})
            conns.append({'id': 'tpl-%s-conn-2' % tid, 'fromRefId': ids[1], 'toRefId': ids[2], 'type': 'UsedIn', 'note': 'And the second feeds the third'})
        json.dump({'cards': cards, 'connections': conns, 'tasks': t['tasks']}, open(os.path.join(DIR, t['file']), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
        entry = {'id': tid, 'name': t['name'], 'description': t['desc'], 'file': t['file'], 'audience': t['aud'], 'level': t['lvl'], 'time': t['tm'], 'gets': t['gets']}
        for i, e in enumerate(m):
            if e['id'] == tid: m[i] = entry; break
        else: m.append(entry)

def main():
    mp = os.path.join(DIR, 'manifest.json')
    m = json.load(open(mp, encoding='utf-8'))
    process_existing(m)
    build_new(m)
    json.dump(m, open(mp, 'w', encoding='utf-8'), indent=2, ensure_ascii=False)
    print('templates:', len(m))

if __name__ == '__main__':
    main()
