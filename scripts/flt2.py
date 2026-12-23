import json, re, datetime, unicodedata

STOP = {'fc','cf','ac','as','sc','afc','ss','ssc','us','club','de','the','cd','ud','rc','sv','fk','sk','og','a','s','al','el','le','la','los','las'}


def norm(s):
    s = unicodedata.normalize('NFD', s)
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    s = s.lower().replace('&', ' and ').replace('man', 'manchester').replace('utd', 'united')
    for k, v in {'munchen': 'munich', 'muenchen': 'munich', 'monchengladbach': 'gladbach',
                 'praha': 'prague', 'koln': 'cologne', 'wien': 'vienna', 'athina': 'athens',
                 'lisboa': 'lisbon', 'milano': 'milan', 'torino': 'turin', 'lyonnais': 'lyon',
                 'saint': 'st', 'olympique': ''}.items():
        s = s.replace(k, v)
    s = re.sub(r'[^a-z0-9 ]', ' ', s)
    toks = [t for t in s.split() if t and t not in STOP]
    out, buf = [], ''
    for t in toks:
        if len(t) == 1:
            buf += t
        else:
            if buf:
                out.append(buf)
                buf = ''
            out.append(t)
    if buf:
        out.append(buf)
    return out


def same(a, b):
    A, B = norm(a), norm(b)
    if not A or not B:
        return False
    s, l = (A, B) if len(A) <= len(B) else (B, A)
    hit = 0
    for t in s:
        for u in l:
            if t == u or (len(t) >= 4 and len(u) >= 4 and (u.startswith(t) or t.startswith(u))):
                hit += 1
                break
    if hit / len(s) >= 0.6:
        return True
    # abbreviation: one side is a single short token that equals the other side's initials
    if len(s) == 1 and len(l) >= 2 and 2 <= len(s[0]) <= 5:
        if ''.join(u[0] for u in l) == s[0]:
            return True
    if len(l) == 1 and len(s) >= 2 and 2 <= len(l[0]) <= 5:
        if ''.join(t[0] for t in s) == l[0]:
            return True
    return False


def main():
    g = json.load(open('/tmp/g.json'))['games']
    today = datetime.date.today().isoformat()
    games = []
    for x in g:
        st = datetime.datetime.fromisoformat(x['startTime'])
        if st.strftime('%Y-%m-%d') != today:
            continue
        games.append((x['homeCompetitor']['name'], x['awayCompetitor']['name'], st.hour * 60 + st.minute))
    out = []
    for line in open('/tmp/rows_all.txt', encoding='utf-8'):
        parts = [p.strip() for p in line.split(' | ')]
        if len(parts) < 3:
            continue
        ch, title, tm = parts[0], parts[1], parts[2]
        m = title.split(' - ')[0]
        if ' vs ' not in m:
            continue
        h, a = [z.strip() for z in m.split(' vs ')[:2]]
        mm = re.match(r'(\d\d):(\d\d)-', tm or '')
        if not mm:
            continue
        start = int(mm.group(1)) * 60 + int(mm.group(2))
        best = None
        for gh, ga, k in games:
            if same(h, gh) and same(a, ga):
                d = (start - k + 1440) % 1440
                if d <= 5 or d >= 1380:
                    best = (gh, ga)
                    break
        if best:
            out.append([ch, '%s vs %s' % (best[0], best[1])])
    seen, res = set(), []
    for r in out:
        k = (r[0], r[1])
        if k in seen:
            continue
        seen.add(k)
        res.append(r)
    json.dump(res, open('/tmp/rows5b.json', 'w'), ensure_ascii=False)
    print('rows kept', len(res))
    for r in res:
        print(' ', r[0], '|', r[1])


if __name__ == '__main__':
    main()
