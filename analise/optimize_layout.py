"""Offline layout optimisation for a single-pointer (mouse) keyboard.

Uses ONLY the training phrases of corpus.js. Cost = expected Fitts movement
time per character, MT = a + b*log2(D/W + 1), over the bigram distribution
(space included). Simulated annealing over letter positions on a 3x10 grid.
Then reports the same model on QWERTY geometry and on held-out phrases.
"""
import collections, math, random, re, sys

src = open(sys.argv[1], encoding='utf8').read()
i_train = src.find('\n  training:')
train = re.findall(r"'([a-z ]{15,})'", src[i_train:])
held = re.findall(r"text:\s*'([a-z ]+)'", src[src.find('\n  practice:'):i_train])

A, B = 0.1, 0.15  # seconds; only relative values matter

def bigrams(phrases):
    c = collections.Counter()
    for p in phrases:
        for x, y in zip(p, p[1:]):
            c[(x, y)] += 1
    return c

def mt(p, q):
    (x1, y1, _, _), (x2, y2, w, h) = p, q
    d = math.hypot(x2 - x1, y2 - y1)
    return A + B * math.log2(d / min(w, h) + 1)

def cost(pos, bg):
    """pos: char -> list of (cx, cy, w, h) targets (space may have several)."""
    tot = n = 0
    for (x, y), k in bg.items():
        best = min(mt(p, q) for p in pos[x] for q in pos[y])
        tot += k * best; n += k
    return tot / n

# ---- Proposed grid geometry (px), matches our-style.css ----
COLS, ROWS = 10, 3
GAP = 6
W = (870 - (COLS - 1) * GAP) / COLS   # ~81.6
H = 66
def cell(r, c, span=1):
    w = W * span + GAP * (span - 1)
    return (c * (W + GAP) + w / 2, r * (H + GAP) + H / 2, w, H)

SPACE_CELLS = [(1, 4), (1, 5)]
FIXED = {(0, 9): 'Apagar', (2, 9): 'Concluir'}
free = [(r, c) for r in range(ROWS) for c in range(COLS)
        if (r, c) not in SPACE_CELLS and (r, c) not in FIXED]
letters = 'abcdefghijklmnopqrstuvwxyz'
assert len(free) == 26

bg = bigrams(train)
uni = collections.Counter(ch for p in train for ch in p)
centre = cell(1, 4.5)

def layout_cost(assign):
    pos = {ch: [cell(*rc)] for ch, rc in assign.items()}
    pos[' '] = [cell(*rc) for rc in SPACE_CELLS]
    c = cost(pos, bg)
    # tiny tie-breaker: unused letters (k, w, y...) drift to the edges
    c += 1e-4 * sum(math.hypot(cell(*rc)[0] - centre[0], cell(*rc)[1] - centre[1]) / W
                    * (1 if uni[ch] == 0 else 0) for ch, rc in assign.items())
    return c

random.seed(int(sys.argv[2]) if len(sys.argv) > 2 else 1)
best_assign, best_c = None, 1e9
for restart in range(12):
    cells = free[:]; random.shuffle(cells)
    assign = dict(zip(letters, cells)); c = layout_cost(assign)
    T = 0.05
    for it in range(25000):
        a, b = random.sample(letters, 2)
        assign[a], assign[b] = assign[b], assign[a]
        c2 = layout_cost(assign)
        if c2 < c or random.random() < math.exp((c - c2) / T):
            c = c2
        else:
            assign[a], assign[b] = assign[b], assign[a]
        T *= 0.9997
    if c < best_c:
        best_c, best_assign = c, dict(assign)

grid = [['' for _ in range(COLS)] for _ in range(ROWS)]
for ch, (r, c) in best_assign.items(): grid[r][c] = ch
for rc in SPACE_CELLS: grid[rc[0]][rc[1]] = '_'
for rc, name in FIXED.items(): grid[rc[0]][rc[1]] = name[0]
print('PROPOSED')
for row in grid: print(' '.join(f'{x:>1}' for x in row))
print('rows:', [''.join(x for x in row if len(x) == 1 and x.isalpha() and x not in 'AC') for row in grid])

# ---- QWERTY geometry from base.css (frame content 870px) ----
KW, KH, KG, RG = 0.086 * 870, 49, 7, 9
def qrow(keys, r, widths=None):
    widths = widths or [KW] * len(keys)
    total = sum(widths) + KG * (len(keys) - 1)
    x = (870 - total) / 2; out = {}
    for k, w in zip(keys, widths):
        out[k] = (x + w / 2, r * (KH + RG) + KH / 2, w, KH); x += w + KG
    return out
q = {}
for r, row in enumerate(['qwertyuiop', 'asdfghjkl', 'zxcvbnm']):
    q.update(qrow(row, r))
q.update(qrow(['B', ' ', 'F'], 3, [0.19 * 870, 0.42 * 870, 0.19 * 870]))
qpos = {k: [v] for k, v in q.items()}

ppos = {ch: [cell(*rc)] for ch, rc in best_assign.items()}
ppos[' '] = [cell(*rc) for rc in SPACE_CELLS]

def dist(pos, bg):
    tot = n = 0
    for (x, y), k in bg.items():
        p, qq = min(((p, qq) for p in pos[x] for qq in pos[y]),
                    key=lambda t: math.hypot(t[0][0] - t[1][0], t[0][1] - t[1][1]))
        tot += k * math.hypot(p[0] - qq[0], p[1] - qq[1]); n += k
    return tot / n

for name, bgs in [('training', bg), ('held-out', bigrams(held))]:
    cq, cp = cost(qpos, bgs), cost(ppos, bgs)
    dq, dp = dist(qpos, bgs), dist(ppos, bgs)
    print(f'{name:9s} MT/char QWERTY {cq*1000:.0f} ms  proposed {cp*1000:.0f} ms  '
          f'({(cp-cq)/cq:+.0%})   mean distance {dq:.0f}px -> {dp:.0f}px ({(dp-dq)/dq:+.0%})')
print('JS rows:', [''.join(x if len(x) == 1 else '' for x in row) for row in grid])
